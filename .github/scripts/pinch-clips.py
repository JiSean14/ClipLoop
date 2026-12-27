#!/usr/bin/env python3
"""Records a few clips on the virtual phone and pinches them, with two fingers that the phone takes for real ones.

Fails with the phone's own report when the app closes, and when the clips do not change size.
"""
import importlib.util
import pathlib
import re
import sys
import time

spec = importlib.util.spec_from_file_location('app', pathlib.Path(__file__).with_name('use-full-app.py'))
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
adb, tap, wait, show, fail = app.adb, app.tap, app.wait, app.show, app.fail
touch_screen, touch = app.touch_screen, app.touch


def fingers(device, most, size, steps, name):
    touch(device, most, size, steps)
    time.sleep(2)
    if not adb('shell', 'pidof', app.APP).strip():
        fail(f'the app closed: {name}')
    show(name)


def pinch(start, end, middle, count=20):
    x, y = middle
    steps = [[(x, y - start), None], [(x, y - start), (x, y + start)]]
    for number in range(count + 1):
        apart = start + (end - start) * number / count
        steps.append([(x, y - apart), (x, y + apart)])
    return [*steps, [None, None]]


def clip_width():
    boxes = [box for words, _, _, box in app.nodes() if words.startswith('Clip from')]
    return min((box[2] - box[0] for box in boxes), default=0)


def main():
    wait('^Sessions$', 60)
    tap('^Session settings$')
    wait('^Close settings$')
    time.sleep(1)
    app.to_first('One clip every')
    app.to_first('Session')  # An hour of these does not fit on the virtual phone.
    if any(words == '1080p' for words, *_ in app.nodes()):
        tap('^1080p$', last=True)
    wait('^One clip every, 30 sec', 10)
    tap('^Close settings$', last=True)
    time.sleep(2)
    width, height = map(int, re.search(r'(\d+)x(\d+)', adb('shell', 'wm', 'size')).groups())
    tap('Start session')
    time.sleep(100)
    # The clock keeps moving, so the screen can rarely be read here. The first tap brightens it.
    for _ in range(2):
        adb('shell', 'input', 'tap', str(int(width * 0.72)), str(int(height * 0.86)))
        time.sleep(2)
    show('Asked to stop')
    tap('^End session$', 90)
    wait('^Suggested edit$', 40)
    adb('shell', 'am', 'force-stop', app.APP)
    adb('shell', 'monkey', '-p', app.APP, '-c', 'android.intent.category.LAUNCHER', '1')
    tap('^Sessions$', 60)
    time.sleep(3)
    adb('logcat', '-c')
    device, most = touch_screen()
    def go(steps, name):
        fingers(device, most, (width, height), steps, name)

    drag = lambda a, b: [[(width / 2, a + (b - a) * n / 15), None] for n in range(16)] + [[None, None]]
    middle = (width * 0.5, height * 0.6)
    go(drag(height * 0.8, height * 0.3), 'Scrolled to the clips')
    widths = [clip_width()]

    def changes(steps, name, larger):
        """A pinch, and whether the clips are really another size after it."""
        go(steps, name)
        widths.append(clip_width())
        if not (widths[-1] > widths[-2] if larger else 0 < widths[-1] < widths[-2]):
            fail(f'the clips did not change size: {name}, {widths}')

    changes(pinch(500, 150, middle), 'Pinched together', False)
    changes(pinch(120, 700, middle), 'Pinched apart', True)
    changes(pinch(700, 90, middle, 30), 'All the way together', False)
    # So quick that the other sizes are hardly drawn when the fingers leave.
    changes(pinch(100, 330, middle, 3), 'Quickly apart', True)
    changes(pinch(330, 100, middle, 3), 'Quickly together', False)
    # Two fingers that rest and leave: nothing changes, and the next pinch and taps still work.
    x, y = middle
    go([[(x, y - 100), (x, y + 100)]] * 6 + [[None, None]], 'Two fingers at rest')
    if clip_width() != widths[-1]:
        fail('two resting fingers changed the size')
    # A second finger while the first one scrolls.
    x, y = middle
    late = [[(x, y - 10 * n), None] for n in range(12)]
    late += [[(x, y - 120 - 12 * n), (x, y + 100 + 12 * n)] for n in range(20)] + [[None, None]]
    go(late, 'Pinched while scrolling')
    go(drag(height * 0.5, height * 0.8), 'Scrolled back')
    go([*pinch(400, 150, middle, 8), *pinch(150, 400, middle, 8)] * 4, 'Again and again')
    print(adb('shell', 'dumpsys', 'meminfo', app.APP)[:2500])

    # The size is kept, and a tap still opens a clip.
    widths.append(clip_width())
    if widths[-1] > min(widths):
        changes(pinch(700, 90, middle, 30), 'Another size', False)
    else:
        changes(pinch(120, 700, middle), 'Another size', True)
    adb('shell', 'am', 'force-stop', app.APP)
    adb('shell', 'monkey', '-p', app.APP, '-c', 'android.intent.category.LAUNCHER', '1')
    tap('^Sessions$', 60)
    time.sleep(3)
    go(drag(height * 0.8, height * 0.3), 'Opened again')
    if clip_width() != widths[-1]:
        fail(f'the size was not kept: {clip_width()}, not {widths[-1]}')
    tap('^Clip from')
    wait('^Next clip$|^Close the preview$', 20)
    print('Widths of the clips:', widths)
    crash = adb('logcat', '-d', '-b', 'crash').strip()
    if app.APP in crash:
        fail('there is a crash in the log')
    print('\nPinching worked.')


if __name__ == '__main__':
    main()
