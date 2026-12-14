"""One-click launcher: reuse this project server or start it in the background."""
import hashlib
import json
import os
import signal
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
INSTANCE_ID = hashlib.sha256(str(ROOT).encode()).hexdigest()[:12]
PORT = 4174
INTERPRETER_VERSION = 11


def status(port):
    try:
        with urllib.request.urlopen(f'http://127.0.0.1:{port}/api/status', timeout=6) as response:
            return json.load(response)
    except (OSError, ValueError, urllib.error.URLError):
        return None


def available(port):
    with socket.socket() as sock:
        try:
            sock.bind(('127.0.0.1', port))
            return True
        except OSError:
            return False


def current_server(info):
    return (info.get('instance') == INSTANCE_ID and info.get('settingsVersion') == 2
            and info.get('interpreterVersion') == INTERPRETER_VERSION
            and info.get('model') == 'gpt-6-luna' and info.get('reasoning') == 'high')


def restart_verified_server(info):
    # A launcher update must never kill another program using the same port.
    if (sys.platform != 'darwin' or info.get('app') != 'planview'
            or info.get('instance') != INSTANCE_ID or info.get('settingsVersion') != 2
            or info.get('interpreterVersion') not in (8, 9, 10)):
        return False

    def inspect(*args):
        return subprocess.check_output(args, text=True, timeout=5, stderr=subprocess.DEVNULL).strip()
    try:
        listener = ('/usr/sbin/lsof', '-nP', '-t', '-a', f'-iTCP@127.0.0.1:{PORT}', '-sTCP:LISTEN')
        pid = inspect(*listener)
        if not pid.isdecimal() or int(pid) < 2:
            return False
        cwd = inspect('/usr/sbin/lsof', '-a', '-p', pid, '-d', 'cwd', '-Fn').splitlines()
        command = inspect('/bin/ps', '-p', pid, '-o', 'command=')
        if (f'n{ROOT}' not in cwd or not command.endswith(f' {ROOT / "server.py"} {PORT}')
                or 'python' not in command.split(' ', 1)[0].lower()):
            return False
        # A current request may still be using the old server. Leave it intact.
        active = subprocess.run(['/usr/sbin/lsof','-nP','-a','-p',pid,'-iTCP','-sTCP:ESTABLISHED'],
                                capture_output=True, timeout=5)
        if active.returncode != 1 or active.stderr or inspect(*listener) != pid:
            return False
        os.kill(int(pid), signal.SIGTERM)
    except (OSError, subprocess.SubprocessError):
        return False
    for _ in range(50):
        if available(PORT):
            return True
        time.sleep(0.1)
    return False


def main():
    port = PORT
    info = status(port) or {}
    if not current_server(info):
        if info and not restart_verified_server(info):
            raise SystemExit('PlanView could not safely restart the existing server. Close active requests and retry on port 4174.')
        if not available(port):
            raise SystemExit('PlanView needs 127.0.0.1:4174. The port is busy or local connections are unavailable.')
        log_path = ROOT / 'planview-server.log'
        with log_path.open('ab') as log:
            process = subprocess.Popen([sys.executable, '-u', str(ROOT / 'server.py'), str(port)],
                                       cwd=ROOT, stdin=subprocess.DEVNULL, stdout=log,
                                       stderr=subprocess.STDOUT, start_new_session=True,
                                       close_fds=True)
        for _ in range(60):
            if current_server(status(port) or {}):
                break
            if process.poll() is not None:
                raise SystemExit(f'PlanView could not start. See {log_path}')
            time.sleep(0.1)
        else:
            raise SystemExit(f'PlanView did not become ready. See {log_path}')
    url = f'http://127.0.0.1:{port}/'
    print(f'PlanView ready: {url}')
    info = status(port) or {}
    print('AI: GPT-6 Luna · High reasoning via Codex CLI' if info.get('backend') == 'codex-cli'
          else 'AI: GPT-6 Luna · High reasoning via API' if info.get('backend') == 'openai-api'
          else 'AI: local text interpreter (Codex sign-in not found)')
    if '--no-browser' not in sys.argv:
        if sys.platform == 'darwin':
            subprocess.run(['/usr/bin/open', url], check=True)
        else:
            webbrowser.open(url, new=2)


if __name__ == '__main__':
    main()
