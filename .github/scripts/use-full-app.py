#!/usr/bin/env python3
"""Uses the full app on the virtual phone that open-on-android.sh started, the way a person would.

Prints what is on the screen after each step. With `pictures` after it, also prints small screenshots
as text, because the log is all that can be read from outside GitHub. Fails at the first step that
does not show what it should.
"""
import base64
import pathlib
import re
import struct
import subprocess
import sys
import tempfile
import time
import xml.etree.ElementTree as ET

APP = 'com.clipterval.preview'
PICTURES = 'pictures' in sys.argv


def adb(*args, binary=False):
    done = subprocess.run(['adb', *args], capture_output=True, timeout=60)
    return done.stdout if binary else done.stdout.decode(errors='replace')


def nodes():
    """What a screen reader reaches: (words, middle x, middle y, box)."""
    for _ in range(4):
        # While something moves the dump can fail, and the last screen would be read as this one.
        adb('shell', 'rm', '-f', '/sdcard/screen.xml')
        adb('shell', 'uiautomator', 'dump', '--compressed', '/sdcard/screen.xml')
        text = adb('shell', 'cat', '/sdcard/screen.xml')
        try:
            tree = ET.fromstring(text)
            break
        except ET.ParseError:
            time.sleep(1)
    else:
        return []
    found = []
    for node in tree.iter('node'):
        words = node.get('content-desc') or node.get('text')
        box = [int(n) for n in re.findall(r'\d+', node.get('bounds', ''))]
        if words and len(box) == 4:
            found.append((words, (box[0] + box[2]) // 2, (box[1] + box[3]) // 2, box))
    return found


def keep(name, picture):
    """Pictures travel in the log, where `verify.py result` finds them."""
    from io import BytesIO
    picture.thumbnail((360, 800))
    small = BytesIO()
    picture.save(small, 'JPEG', quality=55)
    print(f'PICTURE {name}: {base64.b64encode(small.getvalue()).decode()}', flush=True)


def show(step):
    print(f'\n== {step} ({time.strftime("%H:%M:%S")})\n   ' + ' | '.join(words for words, *_ in nodes()), flush=True)
    if PICTURES:
        from io import BytesIO
        from PIL import Image
        picture = Image.open(BytesIO(adb('exec-out', 'screencap', '-p', binary=True))).convert('RGB')
        keep(step, picture)


def fail(message):
    show('FAILED')
    print(f'FAILED: {message}')
    # The start says what went wrong and where, and so does each cause below it.
    crash = adb('logcat', '-d', '-b', 'crash').splitlines()
    print('\n'.join(crash[:60]))
    print('\n'.join(line for number, line in enumerate(crash) if any('Caused by' in one for one in crash[max(0, number - 12):number + 1])))
    print('\n'.join(adb('logcat', '-d', '*:W').splitlines()[-150:]))
    sys.exit(1)


def wait(pattern, seconds=30, last=False):
    """The first match, or the last: what lies on top comes last."""
    end = time.time() + seconds
    while time.time() < end:
        found = [node for node in nodes() if re.search(pattern, node[0])]
        if found:
            return found[-1 if last else 0]
        if not adb('shell', 'pidof', APP).strip():
            fail('the app closed')
        time.sleep(1)
    fail(f'"{pattern}" never came')


def tap(pattern, seconds=30, at=None, last=False):
    _, x, y, box = wait(pattern, seconds, last)
    if at is not None:
        x = int(box[0] + (box[2] - box[0]) * at)
    adb('shell', 'input', 'tap', str(x), str(y))
    time.sleep(1.5)


def leave_reel():
    """From a reel that is not saved, back to where its edit began."""
    tap('^Back$')
    tap('(?i)^Discard$')
    time.sleep(1)


def pause():
    """Stops the video, because the screen cannot be read while it moves. Pause is where Play was."""
    for _ in range(3):
        adb('shell', 'input', 'tap', *PLAY)
        time.sleep(1.5)
        # It may have come to its end just before, and then this started it again.
        if any(words == 'Play' for words, *_ in nodes()):
            return
    fail('the video did not pause')


PLAY = []


def drag(x, y, to_x, milliseconds, hold=0):
    if not hold:
        adb('shell', 'input', 'swipe', *map(str, (x, y, to_x, y, milliseconds)))
    else:
        # Down, wait, move in steps, up.
        steps = [('DOWN', x)] + [('MOVE', x + (to_x - x) * step // 12) for step in range(1, 13)] + [('UP', to_x)]
        lines = [f'input motionevent {kind} {at} {y}' + (f'; sleep {hold}' if kind == 'DOWN' else '') for kind, at in steps]
        adb('shell', '; '.join(lines))
    time.sleep(2)


def slide(setting, part, milliseconds):
    """Drags a ruler of the settings by a part of its length: up to larger values, below 0 to smaller. Says both values."""
    before, x, y, box = wait(f'^{setting}, ', last=True)
    wide, high = box[2] - box[0], box[3] - box[1]
    if high > wide: # The phone is held sideways.
        adb('shell', 'input', 'swipe', *map(str, (x, int(y + high * part / 2), x, int(y - high * part / 2), milliseconds)))
    else:
        adb('shell', 'input', 'swipe', *map(str, (int(x + wide * part / 2), y, int(x - wide * part / 2), y, milliseconds)))
    time.sleep(2)
    after = wait(f'^{setting}, ', last=True)[0]
    print(f'SLID {part} in {milliseconds} ms: {before} -> {after}', flush=True)
    return before.split(', ', 1)[1], after.split(', ', 1)[1]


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


def touch(device, most, size, steps, quick=False):
    """Each step is a list of places, one for each finger that is down, or None for one that is not.

    Returns how long it took, in ms. With `quick` at the speed of a real flick, and also the longest wait.
    """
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
    if quick:
        with tempfile.TemporaryDirectory() as folder:
            source = pathlib.Path(__file__).with_name('quick-finger.c')
            subprocess.run(['gcc', '-static', '-O2', '-o', f'{folder}/quick-finger', str(source)], check=True)
            adb('push', f'{folder}/quick-finger', '/data/local/tmp/quick-finger')
        adb('shell', 'chmod', '755', '/data/local/tmp/quick-finger')
        said = adb('shell', f'/data/local/tmp/quick-finger {device} /data/local/tmp/fingers/* 2>&1; echo "end $?"')
        times = re.match(r'(\d+) (\d+)\s+end 0', said)
        if not times:
            fail(f'the quick finger did not work: {said}')
        return int(times[1]), int(times[2])
    began = time.time()
    adb('shell', f'for f in /data/local/tmp/fingers/*; do cat $f > {device}; sleep 0.012; done')
    return (time.time() - began) * 1000


def flick(setting, part, count):
    """The same as a drag, by a finger on the touch screen itself, that is still moving when it leaves."""
    before, x, y, box = wait(f'^{setting}, ', last=True)
    device, most = touch_screen()
    size = tuple(map(int, re.search(r'(\d+)x(\d+)', adb('shell', 'wm', 'size')).groups()))
    far = (box[2] - box[0]) * part
    took, longest = touch(device, most, size, [[(x + far / 2 - far * n / count, y)] for n in range(count + 1)] + [[None]], quick=True)
    time.sleep(2)
    after = wait(f'^{setting}, ', last=True)[0]
    print(f'FLICKED {part} in {count} steps, {took} ms, longest wait {longest} ms: {before} -> {after}', flush=True)
    return before.split(', ', 1)[1], after.split(', ', 1)[1], longest


def two_fingers(setting, last):
    """A quick pinch must not move a ruler, whichever finger leaves last: 0 for the left one."""
    before, x, y, box = wait(f'^{setting}, ', last=True)
    device, most = touch_screen()
    size = tuple(map(int, re.search(r'(\d+)x(\d+)', adb('shell', 'wm', 'size')).groups()))
    left, right = x - (box[2] - box[0]) * 0.25, x + (box[2] - box[0]) * 0.25
    steps = [[(left, y), None], [(left, y), (right, y)]]
    steps += [[(left - 8 * n, y), (right + 8 * n, y)] for n in range(10)]
    steps += [[place if finger == last else None for finger, place in enumerate(steps[-1])], [None, None]]
    touch(device, most, size, steps, quick=True)
    time.sleep(2)
    after = wait(f'^{setting}, ', last=True)[0]
    print(f'TWO FINGERS, {last} last: {before} -> {after}', flush=True)
    if after != before:
        fail('two fingers moved the ruler')


def to_first(setting):
    """Taps the left end of a ruler until it has come to its smallest value."""
    before = None
    for _ in range(12):
        now = wait(f'^{setting}, ', last=True)[0]
        if now == before:
            return
        before = now
        tap(f'^{setting}, ', at=0.05, last=True)
    fail(f'{setting} did not come to its end')


def seconds_of(words):
    return sum(int(number) * (60 if unit == 'min' else 1) for number, unit in re.findall(r'(\d+) (min|sec)', words))


def use_rulers():
    """A slow drag is exact, a flick goes far, and one setting moves the other. Also with the phone on its side."""
    before, after = map(seconds_of, slide('Each clip lasts', 0.3, 1500))
    if not before + 6 <= after <= before + 10: # The finger goes a little more than 8 ticks.
        fail('a slow drag was not exact')
    show('Ruler dragged')
    # Half the ruler is 14 ticks. The swipe command stops its finger before it lifts it, so that goes no further.
    to_first('Each clip lasts')
    before, after = map(seconds_of, slide('Each clip lasts', 0.5, 120))
    if after < before + 12:
        fail('a quick drag lost a part of the way')
    # A finger that is still moving when it leaves makes the ruler go on. One that waited over 40 ms says nothing.
    went = []
    for count in (6, 10, 16, 6, 10, 16):
        to_first('Each clip lasts')
        before, after, longest = flick('Each clip lasts', 0.5, count)
        if longest < 35:
            went.append(seconds_of(after) - seconds_of(before))
    if not went:
        fail('the virtual phone was too slow to flick')
    if min(went) < 12 or max(went) < 19:
        fail(f'a flick did not go on: {went}')
    for last in (0, 1):
        two_fingers('Each clip lasts', last)
    slide('Each clip lasts', 0.5, 120)
    to_first('One clip every')
    if '15 sec' not in wait('^Each clip lasts, ', last=True)[0]:
        fail('a short gap did not make the clip shorter')
    show('Rulers pushed')
    adb('emu', 'sensor', 'set', 'acceleration', '9.77:0:0')
    time.sleep(3)
    _, _, _, box = wait('^Each clip lasts, ', last=True)
    if box[3] - box[1] > box[2] - box[0]:
        show('Sideways')
        places = [seconds_of(words) for part, time_ in ((-0.3, 1500), (0.3, 1500), (0.4, 120)) for words in slide('One clip every', part, time_)]
        first, less, _, more, _, far = places
        if not (less <= first and less < more < far):
            fail('sideways the ruler went the wrong way')
        show('Sideways dragged')
    else:
        print('NOT COVERED: the virtual phone did not turn', flush=True)
    adb('emu', 'sensor', 'set', 'acceleration', '0:9.77:0.8')
    time.sleep(3)
    wait('^Each clip lasts, ', last=True)


def order():
    return [words for words, *_ in nodes() if re.search(r'^Clip \d+ of', words)]


def clips():
    """How many there are in the reel."""
    return int(re.search(r'of (\d+)', order()[0])[1])


def edit_reel():
    """Every part of the timeline, with real touches."""
    _, _, _, box = wait('^Rotate reel$')
    if box[3] - box[1] < 150:
        fail('the tools of the editor do not fit on the screen')
    _, x, y, _ = wait('^Play$')
    PLAY[:] = [str(x), str(y)]
    tap('^Play$')
    time.sleep(3)
    pause()
    show('Editor after playing')

    _, _, y, _ = wait('^Clip 1 of')
    drag(900, y, 300, 400)
    show('Timeline slid')
    tap('^Clip . of', at=0.5)
    pause()
    show('One clip chosen')
    before = order()[0]
    # Its start is under the line when it is tapped, and it has played a little since. Bring that end into the middle.
    _, _, y, _ = wait('^Clip . of')
    drag(300, y - 130, 1000, 600) # On the ruler, where no handle is in the way.
    show('Back at its start')
    _, x, y, _ = wait('^Start of the clip')
    drag(x, y, x + 200, 700)
    show('Start trimmed')
    if before in order():
        fail('dragging an end trimmed nothing')
    tap('^Undo$')
    if before not in order():
        fail('Undo did not bring the clip back')
    tap('^Redo$')
    if before in order():
        fail('Redo did not trim it again')

    # The trimmed clip is the only one of its length, so its number tells where it is.
    length = min((words.split(', ')[1] for words in order()), key=lambda words: float(words.split()[0]))
    at = next(node for node in nodes() if node[0].startswith('Clip') and node[0].endswith(length))
    left, right = max(at[3][0], 150), min(at[3][2], 930)
    was = at[0]
    first = was.startswith('Clip 1 ')
    x = (left + right) // 2
    drag(x, y, x + 200 if first else x - 200, 300, hold=0.6)
    show('A clip held and moved')
    if was in order():
        fail('holding a clip did not move it')
    tap('^Undo$')
    tap('^Undo$')

    tap('^Clip . of', at=0.5)
    if not any(words == 'Split' for words, *_ in nodes()):
        tap('^Clip . of', at=0.5)
    time.sleep(2)
    pause()
    many = clips()
    tap('^Split$')
    show('Split')
    if clips() != many + 1:
        fail('Split did not make two clips of one')
    tap('^Undo$')
    if clips() != many:
        fail('Undo did not make them one again')
    show('Editor at the end')


def main():
    # Like the person's phone: a newer version that Expo has comes while the app is open, and shows the next time.
    time.sleep(30)
    adb('shell', 'am', 'force-stop', APP)
    adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1')
    wait('^Sessions$', 60)
    time.sleep(3)
    show('Record setup')
    for look in ('Dark', 'Light', 'Automatic'):
        tap('^Account$')
        tap(f'^{look}$')
        time.sleep(2)
        show(f'{look} account')
        adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
        time.sleep(2)
        show(f'{look} camera')
    tap('^Session settings$')
    wait('^Close settings$')
    time.sleep(1)
    show('Settings')
    use_rulers()
    to_first('One clip every')
    to_first('Session') # An hour of these does not fit on the virtual phone.
    if any(words == '1080p' for words, *_ in nodes()):
        tap('^1080p$', last=True)
    show('Settings changed')
    wait('^One clip every, 30 sec', 10)
    tap('^Close settings$', last=True)
    time.sleep(2)
    tap('Start session')
    if any('Not enough space' in words for words, *_ in nodes()):
        fail('no space for the session')
    time.sleep(8)
    show('Recording')
    # Looking at the screen takes long here, so this waits for the third clip by the clock.
    time.sleep(100)
    if any('Brighten' in words for words, *_ in nodes()):
        show('Dimmed')
        tap('Brighten')
    wait(r'([3-9]|[1-9][0-9]) of [0-9]+ saved|clip ([4-9]|[1-9][0-9]) of', 240)
    if any('Brighten' in words for words, *_ in nodes()):
        tap('Brighten')
    tap('^Stop$')
    show('Asked to stop')
    tap('^End session$')
    wait('^Suggested edit$', 40)
    show('Session clips')

    tap('^Clip from', at=0.3)
    time.sleep(3)
    show('Clip player')
    tap('^Close$')
    tap('^Suggested edit$')
    show('Suggested edit')
    tap('^Make suggested edit$')
    wait('^Make reel$', 180)
    time.sleep(2)
    show('Suggested edit made')
    tap('^Make reel$')
    wait('^Your reel$', 600)
    time.sleep(2)
    show('Suggested reel')
    leave_reel()
    tap('^Suggested edit$')
    tap('^Back$')

    tap('^Select all$')
    tap('^Compile')
    time.sleep(3)
    show('Editor')
    edit_reel()
    tap('^Make reel$')
    wait('^Your reel$', 120)
    time.sleep(2)
    show('Reel of whole clips')
    tap('^Edit$')
    tap('^Clip 1 of')
    pause()
    tap('^Rotate$')
    tap('^Make reel$')
    wait('^Your reel$', 600)
    time.sleep(2)
    show('Reel with one clip turned')
    tap('^Save to Gallery$')
    wait('^Saved to Gallery$', 60)
    show('Saved')

    # Every main screen once more in the dark, then with the largest text.
    for name, on, off in (
        ('dark', ('cmd', 'uimode', 'night', 'yes'), ('cmd', 'uimode', 'night', 'no')),
        ('largest text', ('settings', 'put', 'system', 'font_scale', '2.0'), ('settings', 'put', 'system', 'font_scale', '1.0')),
    ):
        adb('shell', *on)
        adb('shell', 'am', 'force-stop', APP)
        adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1')
        wait('^Sessions$', 60)
        time.sleep(3)
        show(f'Record setup, {name}')
        tap('^Sessions$')
        time.sleep(2)
        show(f'Sessions, {name}')
        tap('^Account$')
        show(f'Account, {name}')
        adb('shell', *off)
    print('\nThe whole way through worked.')


if __name__ == '__main__':
    main()
