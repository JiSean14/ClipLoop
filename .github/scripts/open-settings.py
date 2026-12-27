#!/usr/bin/env python3
"""Opens the app and its session settings again and again, and counts how often the panel does not come.
First it films the app opening, and follows whether the buttons at the top and the record button stay where they first appear."""
import importlib.util
import pathlib
import subprocess
import sys
import tempfile
import time

spec = importlib.util.spec_from_file_location('app', pathlib.Path(__file__).with_name('use-full-app.py'))
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
from PIL import Image  # noqa: E402

ROUNDS, OPENINGS, FILMS = 15, 10, 10


def comes(words, seconds):
    until = time.time() + seconds
    while time.time() < until:
        found = [node for node in app.nodes() if node[0] == words]
        if found:
            return found[-1]
        time.sleep(0.5)
    return None


def rests(words, seconds):
    """The same, once it has stopped moving. As the app opens, its buttons are above their place for a moment, below the
    phone's own bar, and a tap there goes to that bar."""
    before = None
    until = time.time() + seconds
    while time.time() < until:
        now = comes(words, seconds)
        if now and before and now[1:3] == before[1:3]:
            return now
        before = now
    return None


def start():
    app.adb('shell', 'am', 'force-stop', app.APP)
    app.adb('shell', 'monkey', '-p', app.APP, '-c', 'android.intent.category.LAUNCHER', '1')


def marks(picture, box, color):
    """Where a color is in a part of the picture: left, top, right and bottom. None when it is not there."""
    left, start = int(picture.width * box[0]), int(picture.height * box[1])
    part = picture.crop((left, start, int(picture.width * box[2]), int(picture.height * box[3])))
    found = [(x, y) for y in range(part.height) for x in range(part.width)
             if all(abs(a - b) < 40 for a, b in zip(part.getpixel((x, y)), color))]
    if len(found) < 40:
        return None
    across, down = zip(*found)
    return left + min(across), start + min(down), left + max(across), start + max(down)


def places_in(picture):
    """The two yellow switches at the top, Sound and Grid, and the lower edge of the record button. The ruler's marker
    above that button has nearly the same color."""
    record = marks(picture, (0.4, 0.8, 0.6, 1), (255, 138, 107))
    return marks(picture, (0, 0, 1, 0.25), (168, 112, 10)), record and record[3]


def moved_from(now, before):
    """Whether something that was there before is somewhere else now."""
    (switches, record), (old_switches, old_record) = now, before
    return any(abs(a - b) > 3 for a, b in zip(switches, old_switches)) or bool(
        record and old_record and abs(record - old_record) > 3)


def film_the_start():
    """The places the switches and the record button had while the app opened, in order, with their pictures."""
    app.adb('shell', 'am', 'force-stop', app.APP)
    time.sleep(3)  # Android slides the closed app away first, which looks like buttons that move.
    film = subprocess.Popen(['adb', 'shell', 'screenrecord', '--time-limit', '30', '--size', '540x1200', '/sdcard/start.mp4'])
    time.sleep(1.5)
    start()
    rests('Session settings', 60)
    app.adb('shell', 'pkill', '-INT', 'screenrecord')
    film.wait()
    with tempfile.TemporaryDirectory() as folder:
        app.adb('pull', '/sdcard/start.mp4', f'{folder}/start.mp4')
        subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{folder}/start.mp4', '-fps_mode', 'passthrough', f'{folder}/%05d.png'], check=True)
        places = []
        for frame in sorted(pathlib.Path(folder).glob('*.png')):
            with Image.open(frame) as picture:
                picture = picture.convert('RGB')
                switches, record = places_in(picture)
                if not switches:
                    continue
                if places and not record:
                    record = places[-1][0][1]
                if not places or moved_from((switches, record), places[-1][0]):
                    places.append(((switches, record), picture))
                elif record and not places[-1][0][1]:
                    places[-1] = ((switches, record), picture)
    return places


def main():
    moved = 0
    for number in range(FILMS):
        places = film_the_start()
        if not places or not places[-1][0][1]:
            app.fail('the buttons were never seen in the film')
        moved += len(places) > 1
        print(f'Start {number + 1}: the switches were at {[place[0] for place, _ in places]}, the record button at {[place[1] for place, _ in places]}')
        # One picture of a good start as well, to see that the film shows what it should.
        for step, (_, picture) in enumerate(places if len(places) > 1 or number == 0 else []):
            app.keep(f'Start {number + 1}, place {step + 1}', picture)
    print(f'The buttons moved in {moved} of {FILMS} starts.\n')

    missing = tried = 0
    for number in range(ROUNDS):
        start()
        button = rests('Session settings', 60)
        if not button:
            app.fail('the camera never came')
        for opening in range(OPENINGS):
            tried += 1
            app.adb('shell', 'input', 'tap', str(button[1]), str(button[2]))
            close = comes('Close settings', 12)
            if not close:
                missing += 1
                app.show(f'Round {number + 1}, opening {opening + 1}: no panel')
                break
            app.adb('shell', 'input', 'tap', str(close[1]), str(close[2]))
            time.sleep(1)
    print(f'\nThe panel did not come {missing} of {tried} times.')
    sys.exit(missing > 0 or moved > 0)


if __name__ == '__main__':
    main()
