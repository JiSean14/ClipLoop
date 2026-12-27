#!/usr/bin/env python3
"""Asks for a virtual-phone check of Clipterval, and brings back what it saw.

  verify.py ask phone "why"            writes .github/run/phone. Commit and push it, and GitHub starts the check.
  verify.py result phone folder        waits for the check of the commit you are on, prints it, and saves its log and
                                       pictures in the folder. Exit code 1 when the check failed.
"""
import base64
import json
import pathlib
import re
import subprocess
import sys
import time

CHECKS = {
    'phone': 'Android phone check',
    'pinch': 'Android pinch check',
    'easy-to-use': 'Android easy to use check',
    'settings': 'Android settings check',
}
REPO = 'repos/JiSean14/ClipLoop/actions'
TELLS = re.compile(r'^== |FAILED|did not come|the switches were|buttons moved|smooth|NO NAME|Pinching worked|The whole way|^OK \(|stayed online|online again')


def out(*command):
    return subprocess.run(command, check=True, capture_output=True, text=True).stdout


def api(path):
    return json.loads(out('gh', 'api', f'{REPO}/{path}'))


def ask(check, why):
    path = pathlib.Path(out('git', 'rev-parse', '--show-toplevel').strip(), '.github/run', check)
    path.write_text(f'{time.strftime("%Y-%m-%d %H:%M", time.gmtime())} {why}\n')
    print(f'Now commit and push {path}.')


def result(check, folder):
    sha = out('git', 'rev-parse', 'HEAD').strip()
    until = time.time() + 100 * 60
    while True:
        runs = [run for run in api(f'runs?head_sha={sha}&per_page=50')['workflow_runs'] if run['name'] == CHECKS[check]]
        if runs and runs[0]['status'] == 'completed':
            break
        if time.time() > until:
            sys.exit(f'No finished {check} check for {sha[:7]}: {runs[0]["status"] if runs else "never started"}')
        time.sleep(30)
    folder = pathlib.Path(folder)
    folder.mkdir(parents=True, exist_ok=True)
    for job in api(f'runs/{runs[0]["id"]}/jobs?per_page=50')['jobs']:
        name = re.split(r', com', job['name'])[0].replace('(', '').replace(')', '').replace(' ', '-')
        print(f'\n{job["name"]}: {job["conclusion"]}')
        lines = [line[29:] for line in out('gh', 'api', f'{REPO}/jobs/{job["id"]}/logs').splitlines()]
        (folder / f'{name}.txt').write_text('\n'.join(line for line in lines if not line.startswith('PICTURE ')))
        for number, line in enumerate(lines):
            picture = re.match(r'PICTURE (.*?): ([A-Za-z0-9+/=]{200,})$', line)
            if picture:
                (folder / f'{name}-{number:05}-{re.sub("[^A-Za-z0-9]+", "-", picture[1])}.jpg').write_bytes(base64.b64decode(picture[2]))
            elif TELLS.search(line):
                print('  ', line[:200])
    print(f'\n{runs[0]["html_url"]}\nPictures and logs: {folder}')
    sys.exit(runs[0]['conclusion'] != 'success')


if len(sys.argv) != 4 or sys.argv[1] not in ('ask', 'result') or sys.argv[2] not in CHECKS:
    sys.exit(__doc__)
(ask if sys.argv[1] == 'ask' else result)(*sys.argv[2:])
