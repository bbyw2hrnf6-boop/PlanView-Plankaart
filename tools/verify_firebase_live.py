"""Post-release read-only checks for the fixed Firebase target. No user sessions or AI calls."""
import hashlib
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.request
from firebase_release import BUILD, MANIFEST, PROJECT, verify

ORIGIN = f'https://{PROJECT}.web.app'
RULES = f'https://firebaserules.googleapis.com/v1/projects/{PROJECT}'


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def get(url, headers=None, status=200):
    req = urllib.request.Request(url, headers={'Cache-Control': 'no-cache', **(headers or {})})
    try:
        response = urllib.request.build_opener(NoRedirect).open(req, timeout=20)
    except urllib.error.HTTPError as error:
        response = error
    with response:
        if response.status != status:
            raise ValueError(f'Unexpected HTTP {response.status} for {req.host}')
        return response.read(), response.headers


def check_rules(expected, token):
    auth = {'Authorization': 'Bearer ' + token}
    active = json.loads(get(RULES + '/releases/cloud.firestore', auth)[0])
    name = active.get('rulesetName', '')
    if not re.fullmatch(rf'projects/{PROJECT}/rulesets/[a-zA-Z0-9_-]+', name):
        raise ValueError('Unexpected Firestore ruleset')
    ruleset = json.loads(get(RULES + '/rulesets/' + name.rsplit('/', 1)[1], auth)[0])
    files = ruleset['source']['files']
    if len(files) != 1 or hashlib.sha256(files[0]['content'].encode()).hexdigest() != expected:
        raise ValueError('Active Firestore rules differ from this release')


def check_web(release):
    suffix = '?verify=' + str(time.time_ns())
    if json.loads(get(ORIGIN + '/' + MANIFEST + suffix)[0]) != release:
        raise ValueError('Hosting manifest mismatch')
    for asset in ('index.html', 'firebase-auth.js', 'firebase-runtime.json'):
        if get(ORIGIN + '/' + asset + suffix)[0] != (BUILD / 'public' / asset).read_bytes():
            raise ValueError('Hosting mismatch in ' + asset)
    api = f'https://europe-west1-{PROJECT}.cloudfunctions.net/planviewApi/api/status'
    body, headers = get(api, {'Origin': ORIGIN}, status=401)
    if headers.get('X-PlanView-API') != release['components']['api'] or json.loads(body).get('error') != 'sign_in_required':
        raise ValueError('API version or sign-in requirement mismatch')


if __name__ == '__main__':
    release = verify()
    token = os.environ.get('PLANVIEW_RULES_TOKEN') or subprocess.check_output(
        ['gcloud', 'auth', 'print-access-token'], text=True).strip()
    if not token:
        raise SystemExit('Missing credentials for Firestore verification')
    for attempt in range(5):
        try:
            check_web(release)
            check_rules(release['components']['rules'], token)
            print(json.dumps({'verified': ['hosting', 'api', 'rules'], 'fingerprint': release['fingerprint']}))
            break
        except (ValueError, KeyError, OSError):
            if attempt == 4:
                raise
            time.sleep(5)
