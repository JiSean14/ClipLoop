#!/usr/bin/env python3
"""Films the screen while pinching the clips, and looks at every frame for what a still picture cannot show.

Fails when the clips are gone for a moment (a blink), when they leap after they came to rest (a jump), or when much of
the screen stays empty on the way. Run it after open-on-android.sh.
"""
import base64
import importlib.util
import io
import pathlib
import re
import sqlite3
import subprocess
import sys
import tempfile
import time

import cv2
import numpy as np
from PIL import Image, ImageDraw

spec = importlib.util.spec_from_file_location('clips', pathlib.Path(__file__).with_name('pinch-clips.py'))
clips = importlib.util.module_from_spec(spec)
spec.loader.exec_module(clips)
app = clips.app
adb, tap = app.adb, app.tap

FILES = f'/data/data/{app.APP}/files'
DAY = 86_400_000
# First as many as fit on one screen at the smallest size, over days that differ, so every size lies elsewhere. Then
# so many that no size leaves much of the screen empty by itself.
FEW = {0: 13, 5: 7, 6: 10, 7: 11}
MANY = {0: 31, 2: 40, 5: 27, 6: 50, 7: 44, 9: 48}

# How much of the clips' part of the screen is only background, from 0 to 1.
GONE = 0.97
EMPTY = 0.25
# How much one frame differs from the one before, from 0 to 255. A glide ends with steps far below LEAP.
MOVES, LEAP = 1.5, 14
REST = 90  # In ms.


def add_clips(folder, days):
    """Clips of speckled colors with a number. The app reads their pictures and never needs the videos here."""
    adb('shell', 'am', 'force-stop', app.APP)
    for end in ('', '-wal', '-shm'):
        adb('pull', f'{FILES}/SQLite/clipterval.db{end}', str(folder / f'clipterval.db{end}'))
    db = sqlite3.connect(folder / 'clipterval.db')
    now = int(time.time() * 1000)
    pictures = folder / 'clips'
    pictures.mkdir(exist_ok=True)
    # Speckled, or they would be far quicker to read than real pictures.
    speckles = np.random.default_rng(1).integers(-25, 26, (1920, 1920, 1))
    db.execute('DELETE FROM clips')
    db.execute("INSERT OR IGNORE INTO sessions (id, made_by_user, created_at) VALUES ('film', 0, ?)", (now,))
    number = 0
    for day, many in days.items():
        for nth in range(many):
            clip = f'film_{number}'
            color = tuple(int(c) for c in cv2.cvtColor(np.uint8([[[number * 67 % 180, 200, 70 + number * 37 % 120]]]), cv2.COLOR_HSV2RGB)[0][0])
            wide = number % 4 == 1
            wide_by_high = (1920, 1080) if wide else (1080, 1920)
            dots = speckles[:wide_by_high[1], :wide_by_high[0]] + np.array(color)
            picture = Image.fromarray(dots.clip(0, 255).astype('uint8'))
            ImageDraw.Draw(picture).text((360, 360), str(number), fill='white', font_size=440)
            picture.save(pictures / f'{clip}-0.jpg')
            (pictures / f'{clip}.mp4').write_bytes(b'-')
            db.execute(
                'INSERT INTO clips (id, session_id, file_name, started_at, length_ms, width, height, size_bytes) VALUES (?,?,?,?,?,?,?,1)',
                (clip, 'film', f'{clip}.mp4', now - day * DAY - nth * 1000, 5000, *picture.size),
            )
            number += 1
    db.commit()
    db.execute('PRAGMA wal_checkpoint(TRUNCATE)')
    db.close()
    adb('shell', 'rm', '-f', f'{FILES}/SQLite/clipterval.db-wal', f'{FILES}/SQLite/clipterval.db-shm')
    adb('push', str(folder / 'clipterval.db'), f'{FILES}/SQLite/clipterval.db')
    adb('shell', 'mkdir', '-p', f'{FILES}/clips')
    adb('push', f'{pictures}/.', f'{FILES}/clips/')
    owner = adb('shell', 'stat', '-c', '%U', FILES).strip()
    adb('shell', f'chown -R {owner}:{owner} {FILES} && restorecon -R {FILES}')


def frames_of(film, part):
    video = cv2.VideoCapture(str(film))
    while True:
        there, frame = video.read()
        if not there:
            return
        height, width = frame.shape[:2]
        # From the clips' first line down to the bar, and without the scroll bar.
        lines = slice(int(height * part[0]), int(height * part[1]))
        # Beside them lie the bars of film-marks.tsx.
        yield video.get(cv2.CAP_PROP_POS_MSEC), frame[lines, int(width * 0.02):int(width * 0.96)], frame[lines, int(width * 0.97):]


def judge(film, part, background, touched):
    """`touched` is how long the fingers were down, in ms."""
    small, marks, times, empty = [], [], [], []
    for at, frame, bars in frames_of(film, part):
        small.append(cv2.resize(frame, (120, 200), interpolation=cv2.INTER_AREA).astype(float))
        empty.append((np.abs(frame[::6, ::6].astype(int) - background).max(2) < 12).mean())
        marks.append(cv2.resize(bars, (24, 200), interpolation=cv2.INTER_AREA))
        times.append(at)
    steps = [0.0] + [float(np.abs(one - two).mean()) for one, two in zip(small, small[1:])]
    moving = [number for number, step in enumerate(steps) if step > MOVES]
    if not moving:
        return times, small, marks, 0, ['nothing moved']
    faults = []
    # Once the fingers left, the clips glide to rest with ever smaller steps. A large one out of rest is a leap.
    # The bar that never rests gives a frame for every one the phone draws, so few frames mean a slow phone, not rest.
    def rests(number, way):
        near, at = [], number + way
        while 0 <= at < len(steps) and (len(near) < 2 or abs(times[at] - times[number]) < REST):
            near.append(steps[at])
            at += way
        return len(near) >= 2 and max(near) < max(MOVES, steps[number] / 10)

    left = times[moving[0]] + touched
    leaps = [n for n in moving if steps[n] > LEAP and times[n] > left and rests(n, -1) and rests(n, 1)]
    last = leaps[0] if leaps else moving[-1]
    if leaps:
        faults.append(f'jumped by {steps[last]:.0f} at {times[last]:.0f} ms, after {times[last] - max((times[number] for number in moving if number < last), default=0):.0f} ms of rest')
    if float(np.abs(small[0] - small[-1]).mean()) < MOVES:
        print('The size did not change: the slow virtual phone saw too little of the pinch.')
    gone = [number for number, part_empty in enumerate(empty) if part_empty > GONE]
    if gone:
        faults.append(f'blinked at {times[gone[0]]:.0f} ms ({len(gone)} frames)')
    most = int(np.argmax(empty))
    allowed = max(empty[0], empty[-1]) + EMPTY
    if not gone and empty[most] > allowed:
        long = sum(1 for one in empty if one > allowed)
        faults.append(f'{empty[most]:.0%} empty at {times[most]:.0f} ms ({long} frames), {empty[0]:.0%} before and {empty[-1]:.0%} after')
    worst = gone[0] if gone else last if leaps else most
    return times, small, marks, worst, faults


def print_strip(name, times, small, marks, worst):
    chosen = [n for n in range(worst - 5, worst + 5) if 0 <= n < len(small)]
    strip = Image.new('RGB', (148 * len(chosen), 214), 'white')
    for place, number in enumerate(chosen):
        strip.paste(Image.fromarray(small[number].astype('uint8')[:, :, ::-1]), (148 * place, 14))
        strip.paste(Image.fromarray(marks[number][:, :, ::-1]), (148 * place + 121, 14))
        ImageDraw.Draw(strip).text((148 * place, 1), f'{times[number]:.0f} ms', fill='red')
    packed = io.BytesIO()
    strip.save(packed, 'JPEG', quality=75)
    print(f'PICTURE {name}: {base64.b64encode(packed.getvalue()).decode()}', flush=True)


def steps_of_app():
    """What the app wrote of its pinches since the log was last emptied: noteStep in film-marks.tsx."""
    return re.findall(r"'STEP', (\d+), '([^']*)'", adb('logcat', '-d', '-s', 'ReactNativeJS'))


def wait_for_end():
    """Until the app is done with a pinch. This phone translates the app's code, so that takes far longer than on a real one."""
    # Pictures that were on their way can still arrive after the end.
    ended = lambda: [step for _, step in steps_of_app() if step in ('start', 'end')][-1:] == ['end']  # noqa: E731
    until = time.time() + 40
    time.sleep(1.5)
    while time.time() < until:
        if ended():
            time.sleep(1)
            if ended():
                return True
        time.sleep(0.5)
    return False


def open_clips(folder, days):
    add_clips(folder, days)
    adb('shell', 'monkey', '-p', app.APP, '-c', 'android.intent.category.LAUNCHER', '1')
    tap('^Sessions$', 60)
    time.sleep(3)
    # A phone still busy with opening the app can miss a tap.
    if any(name == 'Start session' for name, *_ in app.nodes()):
        tap('^Sessions$')
        time.sleep(3)
    tap('^All$', last=True)  # Below the clips. The first one opens the grid of sessions.


def main():
    folder = pathlib.Path(tempfile.mkdtemp())
    width, height = map(int, re.search(r'(\d+)x(\d+)', adb('shell', 'wm', 'size')).groups())
    # Half as many pixels each way, or the virtual phone draws about five frames a second.
    dots = int(re.search(r'\d+', adb('shell', 'wm', 'density'))[0])
    width, height = width // 2, height // 2
    adb('shell', 'wm', 'size', f'{width}x{height}')
    adb('shell', 'wm', 'density', str(dots // 2))
    pinch = lambda start, end, middle, count: clips.pinch(start / 2, end / 2, middle, count)  # noqa: E731
    device, most = clips.touch_screen()
    low, middle, high = (width * 0.3, height * 0.55), (width * 0.5, height * 0.5), (width * 0.6, height * 0.42)
    # Starts at the usual size. Every one ends at another size than it began.
    rounds = [
        ('to the smallest', pinch(420, 90, middle, 24)),
        ('apart from the smallest', pinch(120, 190, low, 14)),
        ('back to the smallest', pinch(330, 150, middle, 14)),
        ('apart from the smallest, higher', pinch(120, 190, middle, 14)),
        ('further apart', pinch(120, 210, high, 14)),
        ('to the largest', pinch(110, 420, middle, 16)),
        ('from the largest', pinch(330, 170, middle, 10)),
        ('to the smallest from low', pinch(420, 90, low, 10)),
        ('all the way apart', pinch(80, 440, low, 24)),
        ('all the way together', pinch(440, 60, middle, 16)),
        ('quickly apart', pinch(110, 330, middle, 5)),
        ('quickly together', pinch(330, 110, middle, 5)),
        ('apart to the usual size', pinch(110, 240, middle, 14)),
    ]
    failed, count = [], 0
    for title, days in (('few', FEW), ('few again', FEW), ('many', MANY)):
        open_clips(folder, days)
        drag = [[(width / 2, height * (0.8 - 0.03 * number)), None] for number in range(16)]
        for _ in range(2):
            clips.touch(device, most, (width, height), [*drag, [None, None]])
            time.sleep(2)
        app.show(f'All clips, {title}')
        top = app.wait('^Account$')[3][3] / height + 0.01
        bottom = app.wait('^All$', last=True)[3][1] / height - 0.03
        shot = np.array(Image.open(io.BytesIO(adb('exec-out', 'screencap', '-p', binary=True))).convert('RGB'))
        background = shot[int(height * (top - 0.004)), int(width * 0.006)][::-1].astype(int)
        print(f'Clips from {top:.0%} to {bottom:.0%} down, background {background}', flush=True)
        # From whatever size it had to the usual one.
        for steps in (pinch(80, 440, middle, 24), pinch(330, 170, middle, 10)):
            adb('logcat', '-c')
            clips.touch(device, most, (width, height), steps)
            wait_for_end()
        for number, (name, steps) in enumerate(rounds):
            name = f'{title} {number + 1} {name}'
            count += 1
            adb('shell', 'rm', '-f', '/sdcard/film.mp4')
            (folder / 'film.mp4').unlink(missing_ok=True)
            filming = subprocess.Popen(['adb', 'shell', 'screenrecord', '--time-limit', '60', '--bit-rate', '16000000', '/sdcard/film.mp4'])
            time.sleep(1.5)
            adb('logcat', '-c')
            touched = clips.touch(device, most, (width, height), steps)
            ended = wait_for_end()
            adb('shell', 'pkill', '-INT', 'screenrecord')
            filming.wait(20)
            time.sleep(0.5)
            adb('pull', '/sdcard/film.mp4', str(folder / 'film.mp4'))
            if not (folder / 'film.mp4').exists():
                app.fail(f'no film of {name}')
            times, small, marks, worst, faults = judge(folder / 'film.mp4', (top, bottom), background, touched)
            if not ended:
                faults.append('never finished')
            print(f'{name}: {len(times)} frames, fingers {touched:.0f} ms, {"; ".join(faults) or "smooth"}', flush=True)
            if faults:
                failed.append(name)
            steps_taken = steps_of_app()
            if steps_taken:
                print('  Steps in ms:', ', '.join(f'{int(at) - int(steps_taken[0][0])} {step}' for at, step in steps_taken))
            if faults or title == 'many':
                print_strip(name, times, small, marks, worst)
        if not adb('shell', 'pidof', app.APP).strip():
            app.fail('the app closed')
    if failed:
        print(f'\nFAILED: {len(failed)} of {count} pinches were not smooth')
        sys.exit(1)
    print('\nEvery pinch was smooth.')


if __name__ == '__main__':
    main()
