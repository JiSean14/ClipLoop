#!/usr/bin/env python3
"""Closes and opens the app again and again, and taps its session settings as soon as they can be read.

Counts how often that first tap does nothing. For each time it does, says which window got the tap, whether the button
had moved, and whether a second tap works.
"""
import importlib.util
import pathlib
import sys
import time

spec = importlib.util.spec_from_file_location('app', pathlib.Path(__file__).with_name('use-full-app.py'))
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)

MINUTES = 22


def comes(words, seconds):
    until = time.time() + seconds
    while time.time() < until:
        found = [node for node in app.nodes() if node[0] == words]
        if found:
            return found[-1]
        time.sleep(0.3)
    return None


missing = moved = tried = 0
end = time.time() + MINUTES * 60
while time.time() < end:
    tried += 1
    app.adb('shell', 'am', 'force-stop', app.APP)
    app.adb('logcat', '-b', 'all', '-c')
    app.adb('shell', 'monkey', '-p', app.APP, '-c', 'android.intent.category.LAUNCHER', '1')
    began = time.time()
    button = comes('Session settings', 60)
    if not button:
        app.fail('the camera never came')
    after = time.time() - began
    app.adb('shell', 'input', 'tap', str(button[1]), str(button[2]))
    close = comes('Close settings', 10)
    if not close:
        missing += 1
        app.show(f'Start {tried}: no panel, tapped {after:.1f} s after the start')
        log = app.adb('logcat', '-b', 'all', '-d', '-v', 'time')
        for line in log.splitlines():
            if any(part in line for part in ('input_interaction', 'Displayed com.clip', 'Splash', 'input_focus', 'ReactNativeJS', 'input_cancel')):
                print('   LOG', line[:220])
        now = comes('Session settings', 10)
        print(f'   The button was at {button[1:3]} and is at {now and now[1:3]}')
        if now:
            app.adb('shell', 'input', 'tap', str(now[1]), str(now[2]))
            close = comes('Close settings', 10)
            print(f'   A second tap {"works" if close else "does nothing either"}', flush=True)
    if close:
        app.adb('shell', 'input', 'tap', str(close[1]), str(close[2]))
        again = comes('Session settings', 10)
        moved += bool(again and again[1:3] != button[1:3])
print(f'\nThe first tap did nothing {missing} of {tried} times. The button had moved {moved} times.')
