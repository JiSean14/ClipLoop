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
# As many as fit on one screen at the smallest size, over days that differ, so every size lies elsewhere.
DAYS = {0: 13, 5: 7, 6: 10, 7: 11}

# How much of the clips' part of the screen is only background, from 0 to 1.
GONE = 0.97
EMPTY = 0.25
# How much one frame differs from the one before, from 0 to 255. A glide ends with steps far below LEAP.
MOVES, LEAP = 1.5, 14


def add_clips(folder):
    """Clips of plain colors with a number. The app reads their pictures and never needs the videos here."""
    adb('shell', 'am', 'force-stop', app.APP)
    for end in ('', '-wal', '-shm'):
        adb('pull', f'{FILES}/SQLite/clipterval.db{end}', str(folder / f'clipterval.db{end}'))
    db = sqlite3.connect(folder / 'clipterval.db')
    now = int(time.time() * 1000)
    pictures = folder / 'clips'
    pictures.mkdir()
    db.execute('DELETE FROM clips')
    db.execute("INSERT INTO sessions (id, made_by_user, created_at) VALUES ('film', 0, ?)", (now,))
    number = 0
    for day, many in DAYS.items():
        for nth in range(many):
            clip = f'film_{number}'
            color = tuple(int(c) for c in cv2.cvtColor(np.uint8([[[number * 67 % 180, 200, 70 + number * 37 % 120]]]), cv2.COLOR_HSV2RGB)[0][0])
            wide = number % 4 == 1
            picture = Image.new('RGB', (960, 540) if wide else (540, 960), color)
            ImageDraw.Draw(picture).text((180, 180), str(number), fill='white', font_size=220)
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
        yield video.get(cv2.CAP_PROP_POS_MSEC), frame[int(height * part[0]):int(height * part[1]), int(width * 0.02):int(width * 0.96)]


def judge(film, part, background):
    small, times, empty = [], [], []
    for at, frame in frames_of(film, part):
        small.append(cv2.resize(frame, (120, 200), interpolation=cv2.INTER_AREA).astype(float))
        empty.append((np.abs(frame[::6, ::6].astype(int) - background).max(2) < 12).mean())
        times.append(at)
    steps = [0.0] + [float(np.abs(one - two).mean()) for one, two in zip(small, small[1:])]
    moving = [number for number, step in enumerate(steps) if step > MOVES]
    if not moving:
        return times, small, 0, ['nothing moved']
    faults = []
    # The clips glide to rest, so the last change must be a small one.
    last = moving[-1]
    if steps[last] > LEAP:
        faults.append(f'jumped by {steps[last]:.0f} at {times[last]:.0f} ms, after {times[last] - (times[moving[-2]] if len(moving) > 1 else 0):.0f} ms of rest')
    gone = [number for number, part_empty in enumerate(empty) if part_empty > GONE]
    if gone:
        faults.append(f'blinked at {times[gone[0]]:.0f} ms ({len(gone)} frames)')
    most = int(np.argmax(empty))
    allowed = max(empty[0], empty[-1]) + EMPTY
    if not gone and empty[most] > allowed:
        long = sum(1 for one in empty if one > allowed)
        faults.append(f'{empty[most]:.0%} empty at {times[most]:.0f} ms ({long} frames), {empty[0]:.0%} before and {empty[-1]:.0%} after')
    worst = gone[0] if gone else last if steps[last] > LEAP else most
    return times, small, worst, faults


def print_strip(name, times, small, worst):
    chosen = [n for n in range(worst - 5, worst + 5) if 0 <= n < len(small)]
    strip = Image.new('RGB', (124 * len(chosen), 214), 'white')
    for place, number in enumerate(chosen):
        strip.paste(Image.fromarray(small[number].astype('uint8')[:, :, ::-1]), (124 * place, 14))
        ImageDraw.Draw(strip).text((124 * place, 1), f'{times[number]:.0f} ms', fill='red')
    packed = io.BytesIO()
    strip.save(packed, 'JPEG', quality=60)
    print(f'PICTURE {name}: {base64.b64encode(packed.getvalue()).decode()}', flush=True)


def main():
    folder = pathlib.Path(tempfile.mkdtemp())
    add_clips(folder)
    adb('shell', 'monkey', '-p', app.APP, '-c', 'android.intent.category.LAUNCHER', '1')
    tap('^Sessions$', 60)
    time.sleep(3)
    tap('^All$', last=True)  # Below the clips. The first one opens the grid of sessions.
    width, height = map(int, re.search(r'(\d+)x(\d+)', adb('shell', 'wm', 'size')).groups())
    device, most = clips.touch_screen()
    for _ in range(2):
        drag = [[(width / 2, height * (0.8 - 0.03 * number)), None] for number in range(16)]
        clips.touch(device, most, (width, height), [*drag, [None, None]])
        time.sleep(2)
    app.show('All clips')
    top = app.wait('^Account$')[3][3] / height + 0.01
    bottom = app.wait('^All$', last=True)[3][1] / height - 0.03
    shot = np.array(Image.open(io.BytesIO(adb('exec-out', 'screencap', '-p', binary=True))).convert('RGB'))
    background = shot[int(height * (top - 0.004)), int(width * 0.006)][::-1].astype(int)
    print(f'Clips from {top:.0%} to {bottom:.0%} down, background {background}', flush=True)

    # Close to the bottom, where the clips under the fingers lie furthest from the top at the next size.
    low, middle, high = (width * 0.3, height * 0.55), (width * 0.5, height * 0.5), (width * 0.6, height * 0.42)
    together = lambda at, steps=16: clips.pinch(420, 110, at, steps)
    apart = lambda at, steps=16: clips.pinch(110, 400, at, steps)
    rounds = [
        ('all the way together', together(middle, 24)),
        ('all the way together', together(middle, 24)),
        ('apart from the smallest', clips.pinch(120, 190, low, 14)),
        ('back to the smallest', clips.pinch(330, 150, middle, 14)),
        ('apart from the smallest, higher', clips.pinch(120, 190, middle, 14)),
        ('further apart', clips.pinch(120, 210, high, 14)),
        ('to the largest', apart(middle)),
        ('from the largest', together(middle, 10)),
        ('to the smallest', together(low, 10)),
        ('all the way apart', apart(low, 24)),
        ('quickly together', together(middle, 5)),
        ('quickly apart', apart(middle, 5)),
    ]
    failed = []
    for turn in range(2):
        for number, (name, steps) in enumerate(rounds):
            name = f'{turn + 1}.{number + 1} {name}'
            filming = subprocess.Popen(['adb', 'shell', 'screenrecord', '--time-limit', '9', '--bit-rate', '16000000', '/sdcard/film.mp4'])
            time.sleep(1.5)
            clips.touch(device, most, (width, height), steps)
            time.sleep(2.5)
            adb('shell', 'pkill', '-INT', 'screenrecord')
            filming.wait(20)
            time.sleep(0.5)
            adb('pull', '/sdcard/film.mp4', str(folder / 'film.mp4'))
            times, small, worst, faults = judge(folder / 'film.mp4', (top, bottom), background)
            print(f'{name}: {len(times)} frames, {"; ".join(faults) or "smooth"}', flush=True)
            if faults:
                failed.append(name)
                print_strip(name, times, small, worst)
        if not adb('shell', 'pidof', app.APP).strip():
            app.fail('the app closed')
    if failed:
        print(f'\nFAILED: {len(failed)} of {2 * len(rounds)} pinches were not smooth')
        sys.exit(1)
    print('\nEvery pinch was smooth.')


main()
