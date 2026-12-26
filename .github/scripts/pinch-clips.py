#!/usr/bin/env python3
"""Records a few clips on the virtual phone and pinches them, with two fingers that the phone takes for real ones.

Fails with the phone's own report when the app closes, and when the clips do not change size.
"""
import importlib.util
import pathlib
import re
import struct
import subprocess
import sys
import tempfile
import time

spec = importlib.util.spec_from_file_location('app', pathlib.Path(__file__).with_name('use-full-app.py'))
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
adb, tap, wait, show, fail = app.adb, app.tap, app.wait, app.show, app.fail

def touch_screen():
    """The phone has several, one for each display. The first belongs to the one in use."""
    found, path, label = [], None, ''
    for line in adb('shell', 'getevent', '-pl').splitlines():
        if line.startswith('add device'):
            path = line.split()[-1]
        elif line.strip().startswith('name:'):
            label = line.split('"')[1]
        elif 'ABS_MT_POSITION_X' in line:
            found.append((label, path, int(re.search(r'max (\d+)', line)[1])))
    print('Touch screens:', found, flush=True)
    if not found:
        fail('no touch screen')
    _, path, most = next((one for one in found if one[0].endswith('_1')), found[0])
    return path, most


def touch(device, most, size, steps):
    """Returns how long it took, in ms."""
    """Each step is a list of places, one for each finger that is down, or None for one that is not."""
    width, height = size
    down = [False, False]
    with tempfile.TemporaryDirectory() as folder:
        for number, step in enumerate(steps):
            out = b''
            def event(kind, code, value):
                nonlocal out
                out += struct.pack('<qqHHi', 0, 0, kind, code, value)
            for slot, place in enumerate(step):
                if place is None and not down[slot]:
                    continue
                event(3, 0x2F, slot)
                if place is None:
                    event(3, 0x39, -1)
                    down[slot] = False
                    continue
                if not down[slot]:
                    event(3, 0x39, 100 + slot)
                    down[slot] = True
                event(3, 0x35, int(place[0] * most / width))
                event(3, 0x36, int(place[1] * most / height))
                event(3, 0x3A, 50)
            if any(down) and not getattr(touch, 'key', False):
                event(1, 0x14A, 1)
                touch.key = True
            if not any(down) and getattr(touch, 'key', False):
                event(1, 0x14A, 0)
                touch.key = False
            event(0, 0, 0)
            pathlib.Path(folder, f'{number:03}').write_bytes(out)
        adb('shell', 'rm', '-rf', '/data/local/tmp/fingers')
        adb('push', folder, '/data/local/tmp/fingers')
    began = time.time()
    adb('shell', f'for f in /data/local/tmp/fingers/*; do cat $f > {device}; sleep 0.012; done')
    return (time.time() - began) * 1000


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
    tap('^One clip every, ', at=0.05, last=True)
    tap('^Session, ', at=0.05)  # An hour of these does not fit on the virtual phone.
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
