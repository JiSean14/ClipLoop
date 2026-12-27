#!/usr/bin/env python3
"""Opens the app and its session settings again and again, and counts how often the panel does not come.
First it films the app opening, and follows whether the buttons at the top stay where they first appear. Android can also
slide the whole app in. Then the record button at the bottom slides along, and that is no fault of the app."""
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


def marks(picture, start, end, color):
    """Where a color is between two heights: left, top, right and bottom. None when it is not there."""
    part = picture.convert('RGB').crop((0, int(picture.height * start), picture.width, int(picture.height * end)))
    found = [(x, y) for y in range(part.height) for x in range(part.width)
             if all(abs(a - b) < 40 for a, b in zip(part.getpixel((x, y)), color))]
    if len(found) < 40:
        return None
    across, down = zip(*found)
    above = int(picture.height * start)
    return min(across), above + min(down), max(across), above + max(down)


def places_in(picture):
    """The two yellow switches at the top, Sound and Grid, and the record button at the bottom."""
    return marks(picture, 0, 0.25, (168, 112, 10)), marks(picture, 0.75, 1, (255, 138, 107))


def far(one, other):
    return any(abs(a - b) > 3 for a, b in zip(one, other))


def in_the_app(place, record, last, last_record):
    """Whether the switches moved by themselves, and not together with the record button."""
    if abs(place[0] - last[0]) > 3:
        return True
    if not record or not last_record:
        return True  # Cannot be told, so it counts.
    # Its lower edge, because the ruler's marker above it has nearly the same color.
    return abs((place[1] - last[1]) - (record[3] - last_record[3])) > 3


def film_the_start():
    """The places the switches and the record button had while the app opened, in order, with their pictures."""
    app.adb('shell', 'am', 'force-stop', app.APP)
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
                place, record = places_in(picture)
                if place and (not places or far(place, places[-1][0])):
                    places.append((place, record, picture.convert('RGB')))
    return places


def main():
    moved = slid = 0
    for number in range(FILMS):
        places = film_the_start()
        if not places:
            app.fail('the switches were never seen in the film')
        steps = [in_the_app(*now[:2], *before[:2]) for before, now in zip(places, places[1:])]
        moved += any(steps)
        slid += bool(steps) and not any(steps)
        print(f'Start {number + 1}: the switches were at {[place for place, *_ in places]}, '
              f'the record button at {[record for _, record, _ in places]}')
        for step, (*_, picture) in enumerate(places if steps else []):
            app.keep(f'Start {number + 1}, place {step + 1}', picture)
    print(f'The top buttons moved in {moved} of {FILMS} starts. Android slid the whole app in {slid}.\n')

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
