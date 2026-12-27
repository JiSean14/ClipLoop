#!/usr/bin/env python3
"""Opens the app and its session settings again and again, and counts how often the panel does not come.
First it films the app opening, and follows whether the buttons at the top stay where they first appear."""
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

ROUNDS, OPENINGS, FILMS = 15, 10, 5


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


def switches(picture):
    """Where the two yellow switches, Sound and Grid, are at the top: left, top, right and bottom. None before they come."""
    top = picture.convert('RGB').crop((0, 0, picture.width, picture.height // 5))
    marks = [(x, y) for y in range(top.height) for x in range(top.width)
             if all(abs(a - b) < 40 for a, b in zip(top.getpixel((x, y)), (168, 112, 10)))]
    if len(marks) < 40:
        return None
    across, down = zip(*marks)
    return min(across), min(down), max(across), max(down)


def film_the_start():
    """The places the switches had while the app opened, in order."""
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
                place = switches(picture)
            if place and (not places or any(abs(a - b) > 3 for a, b in zip(place, places[-1]))):
                places.append(place)
    return places


moved = 0
for number in range(FILMS):
    places = film_the_start()
    if not places:
        app.fail('the switches were never seen in the film')
    moved += len(places) > 1
    print(f'Start {number + 1}: the switches were at {places}')
print(f'The top buttons moved in {moved} of {FILMS} starts.\n')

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
