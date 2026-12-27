#!/usr/bin/env python3
"""Goes through the full app on the virtual phone with the largest text on a narrow screen, as a screen reader sees it.

On each screen it prints what can be reached, in order, and lists buttons without a name and buttons that are too
small to touch. While recording it prints what the app has read aloud. Fails when a button has no name, when a
screen cannot be reached, and when the app closes.
"""
import importlib.util
import pathlib
import re
import subprocess
import tempfile
import time
import xml.etree.ElementTree as ET

spec = importlib.util.spec_from_file_location('app', pathlib.Path(__file__).with_name('use-full-app.py'))
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
adb, tap, wait, show, fail = app.adb, app.tap, app.wait, app.show, app.fail

DENSITY = 480 # A screen 360 wide, as on narrow phones.
SMALLEST = 44
nameless = []


def words_of(node):
    own = node.get('content-desc') or node.get('text') or node.get('hint')
    return own or ' '.join(filter(None, (words_of(one) for one in node)))


def look(step):
    """What a screen reader stops at, in its order."""
    show(step)
    for _ in range(4):
        # Compressed leaves out what a screen reader skips, such as the area around a panel.
        adb('shell', 'uiautomator', 'dump', '--compressed', '/sdcard/all.xml')
        try:
            tree = ET.fromstring(adb('shell', 'cat', '/sdcard/all.xml'))
            break
        except ET.ParseError:
            time.sleep(1)
    else:
        return print('   could not be read')
    _, _, width, height = map(int, re.findall(r'\d+', tree.find('node').get('bounds')))
    for node in tree.iter('node'):
        if node.get('package') != app.APP:
            continue
        if not (node.get('clickable') == 'true' or node.get('focusable') == 'true') or node.get('scrollable') == 'true':
            continue
        box = [int(n) for n in re.findall(r'-?\d+', node.get('bounds'))]
        wide, high = ((box[2] - box[0]) * 160 // DENSITY, (box[3] - box[1]) * 160 // DENSITY)
        kind = node.get('class').split('.')[-1]
        words = words_of(node).replace('\n', ' ')
        state = ''.join(f' [{name}]' for name in ('checked', 'selected') if node.get(name) == 'true')
        state += ' [off]' if node.get('enabled') == 'false' else ''
        notes = []
        if not words:
            notes.append('NO NAME')
            nameless.append(f'{step}: {kind} at {box}')
        # At the edge of a list it is only partly there.
        if (wide < SMALLEST or high < SMALLEST) and 0 < box[1] and box[3] < height - 200:
            notes.append(f'SMALL {wide}x{high}')
        print(f'   {kind}: {words[:90]}{state} {" ".join(notes)}')


def swipe(start, end):
    _, _, width, height = SCREEN
    adb('shell', 'input', 'swipe', str(width // 2), str(int(height * start)), str(width // 2), str(int(height * end)), '600')
    time.sleep(2)


def back():
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
    time.sleep(2)


def main():
    global SCREEN
    SCREEN = (0, 0, *map(int, re.search(r'(\d+)x(\d+)', adb('shell', 'wm', 'size')).groups()))
    print('Screen readers on this phone:', adb('shell', 'pm list packages | grep -iE "talkback|marvin|accessib"').split() or 'none')
    adb('shell', 'wm', 'density', str(DENSITY))
    adb('shell', 'settings', 'put', 'system', 'font_scale', '2.0')
    adb('shell', 'am', 'force-stop', app.APP)
    adb('shell', 'monkey', '-p', app.APP, '-c', 'android.intent.category.LAUNCHER', '1')
    wait('^Sessions$', 60)
    time.sleep(3)
    look('Record setup')
    tap('^Session settings$')
    wait('^Close settings$')
    time.sleep(1)
    look('Session settings')
    tap('^One clip every, ', at=0.05, last=True)
    swipe(0.7, 0.3)
    look('Session settings, further down')
    if any(re.search('^Session, ', words) for words, *_ in app.nodes()):
        tap('^Session, ', at=0.05)
    if any(words == '1080p' for words, *_ in app.nodes()):
        tap('^1080p$', last=True)
    tap('^Close settings$', last=True)
    time.sleep(2)

    _, x, y, _ = wait('^Start session$')
    # Reading the screen would hold up what is read aloud, so for a while this only listens.
    with tempfile.TemporaryFile() as heard:
        listener = subprocess.Popen(['adb', 'shell', 'uiautomator', 'events'], stdout=heard, stderr=subprocess.STDOUT)
        time.sleep(4)
        adb('shell', 'input', 'tap', str(x), str(y))
        time.sleep(75)
        for _ in range(2):
            adb('shell', 'input', 'tap', str(int(SCREEN[2] * 0.76)), str(int(SCREEN[3] * 0.86)))
            time.sleep(3)
        listener.terminate()
        adb('shell', 'pkill', '-f', 'uiautomator')
        heard.seek(0)
        lines = heard.read().decode(errors='replace').splitlines()
    print('\n== Read aloud while recording')
    for line in lines:
        if 'ANNOUNCEMENT' in line or 'VIEW_FOCUSED' in line or 'VIEW_ACCESSIBILITY_FOCUSED' in line:
            text = re.search(r'Text: \[(.*?)\]', line)
            print('  ', re.search(r'EventType: (\w+)', line)[1], '|', text[1] if text else '', flush=True)
    if not any('Recording clip' in line for line in lines if 'ANNOUNCEMENT' in line):
        print('   (the start of a clip was not read aloud)')
    look('Asked to stop')
    tap('^End session$', 60)
    wait('^Suggested edit$', 60)
    time.sleep(2)
    look('Session clips')
    tap('^Select all$')
    look('Clips selected')
    tap('^Clear$')
    tap('^Clip from', at=0.3)
    time.sleep(3)
    look('Clip preview')
    tap('^Close$')
    tap('^Suggested edit$')
    look('Suggested edit')
    tap('^Make suggested edit$')
    wait('^Make reel$', 240)
    time.sleep(2)
    look('Editor')
    app.wait('^Place in the reel')  # Only the editor of this commit has it, not one that was published before.
    swipe(0.7, 0.3)
    look('Editor, further down')
    swipe(0.3, 0.7)
    tap('^Clip 1 of')
    time.sleep(8) # Until the clip has played to its end: the screen cannot be read while it moves.
    look('Editor, one clip chosen')
    back()
    if any(re.search('(?i)^discard$', words) for words, *_ in app.nodes()):
        look('Asked to discard')
        tap('(?i)^Discard$')
    for _ in range(3):
        if any(words == 'Edit session' for words, *_ in app.nodes()):
            break
        back()
    tap('^Edit session$')
    time.sleep(2)
    look('Edit session')
    back()
    back()

    adb('shell', 'am', 'force-stop', app.APP)
    adb('shell', 'monkey', '-p', app.APP, '-c', 'android.intent.category.LAUNCHER', '1')
    tap('^Sessions$', 60)
    time.sleep(3)
    look('Sessions')
    tap('^New$')
    look('New session')
    back()
    if not any(words == 'All' for words, *_ in app.nodes()):
        back()
    tap('^All$')
    time.sleep(2)
    look('All sessions')
    tap('^Back to Sessions$')
    time.sleep(1)
    swipe(0.75, 0.25)
    look('Recent clips')
    tap('^Account$')
    look('Account')
    swipe(0.75, 0.25)
    look('Account, further down')
    swipe(0.3, 0.8)
    tap('^Get minutes$')
    look('Get minutes')
    swipe(0.75, 0.25)
    look('Get minutes, further down')
    back()
    tap('^Sign in$')
    look('Sign in')
    swipe(0.75, 0.25)
    look('Sign in, further down')
    crash = adb('logcat', '-d', '-b', 'crash')
    if app.APP in crash:
        fail('there is a crash in the log')
    if nameless:
        print('\nWithout a name:', *nameless, sep='\n   ')
        fail(f'buttons without a name: {len(nameless)}')
    print('\nEvery screen could be reached.')


main()
