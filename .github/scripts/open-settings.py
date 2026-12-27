#!/usr/bin/env python3
"""Opens the app and its session settings again and again, and counts how often the panel does not come."""
import importlib.util
import pathlib
import sys
import time

spec = importlib.util.spec_from_file_location('app', pathlib.Path(__file__).with_name('use-full-app.py'))
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)

ROUNDS, OPENINGS = 15, 10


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


missing = tried = 0
for number in range(ROUNDS):
    app.adb('shell', 'am', 'force-stop', app.APP)
    app.adb('shell', 'monkey', '-p', app.APP, '-c', 'android.intent.category.LAUNCHER', '1')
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
sys.exit(missing > 0)
