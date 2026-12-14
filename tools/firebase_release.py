"""Build Firebase publication from canonical app/ only; never collect local settings."""
import argparse,hashlib,html,json,os,re,shutil,subprocess,tempfile
from pathlib import Path
from urllib.parse import parse_qsl,urlencode,urlsplit,urlunsplit
from cloud_release import ROOT,assets,validate
BUILD=ROOT/'.firebase-build'
GENERATED=ROOT/'firebase/functions/generated'

def version_browser_assets(markup,public):
    """Changed local scripts/styles get new URLs even in browsers with old cache headers."""
    def replace(match):
        reference=html.unescape(match.group(2));parts=urlsplit(reference)
        if parts.scheme or parts.netloc or not parts.path.endswith(('.js','.css')):return match.group(0)
        file=(public/parts.path.lstrip('/')).resolve()
        if not file.is_relative_to(public.resolve()) or not file.is_file():raise ValueError('Missing or unsafe browser asset')
        version=hashlib.sha256(file.read_bytes()).hexdigest()[:16]
        query=[(key,value) for key,value in parse_qsl(parts.query,keep_blank_values=True) if key not in {'v','pv'}]+[('pv',version)]
        url=urlunsplit((parts.scheme,parts.netloc,parts.path,urlencode(query),parts.fragment))
        return match.group(1)+html.escape(url,quote=True)+match.group(3)
    return re.sub(r'(\b(?:src|href)=[\"\'])([^\"\']+)([\"\'])',replace,markup)

PROJECT='planview-ecf9b'
MANIFEST='firebase-release.json'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def tree_digest(directory,files):
    digest=hashlib.sha256()
    for path in sorted(files):
        if path.is_symlink():raise ValueError('Refusing symlink '+str(path))
        digest.update(path.relative_to(directory).as_posix().encode()+b'\0')
        digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()

def component_versions(public,generated,root=ROOT):
    # Version each target independently. The API embeds its own version and
    # Hosting publishes the expected tuple, not proof of a successful rollout.
    hosting=tree_digest(public,[p for p in public.rglob('*') if p.is_file() and p!=public/MANIFEST])
    backend=list((root/'firebase/functions').glob('*.mjs'))
    backend.extend(root/name for name in ['firebase/functions/package.json','firebase/functions/package-lock.json','firebase/deployment-settings.json'])
    libs=tree_digest(generated,[p for p in generated.rglob('*') if p.is_file() and p!=generated/'api-release.txt'])
    api=sha((tree_digest(root,backend)+libs).encode())
    parts={'hosting':hosting,'api':api,'rules':sha((root/'firebase/firestore.rules').read_bytes()),
           'indexes':sha((root/'firebase/firestore.indexes.json').read_bytes()),
           'config':tree_digest(root,[root/'.firebaserc',root/'firebase.json'])}
    return parts,sha(json.dumps(parts,sort_keys=True,separators=(',',':')).encode())

def verify(public=None,generated=None):
    if public is None:public=BUILD/'public'
    if generated is None:generated=GENERATED
    expected=json.loads((public/MANIFEST).read_text())
    parts,digest=component_versions(public,generated)
    if (expected.get('projectId')!=PROJECT or expected.get('components')!=parts
        or expected.get('fingerprint')!=digest or expected.get('version')!='Firebase '+digest[:12]
        or (generated/'api-release.txt').read_text().strip()!=parts['api']):
        raise ValueError('Firebase release mismatch. Stop deployment.')
    markup=(public/'index.html').read_text()
    if version_browser_assets(markup,public)!=markup or '/firebase-auth.js?pv=' not in markup:
        raise ValueError('Unversioned browser asset or missing Firebase bootstrap')
    return expected

def write_settings(project,settings):
    env_file=ROOT/f'firebase/functions/.env.{project}'
    if env_file.is_symlink():raise ValueError('Refusing linked environment file')
    # Preserve unmanaged parameters and comments verbatim. No values are logged.
    lines=env_file.read_text().splitlines(keepends=True) if env_file.exists() else []
    kept=''.join(line for line in lines if line.partition('=')[0].strip() not in settings)
    if kept and not kept.endswith('\n'):kept+='\n'
    with tempfile.NamedTemporaryFile(mode='w',dir=env_file.parent,delete=False) as fresh:
        fresh.write(kept+''.join(f'{key}={json.dumps(value)}\n' for key,value in settings.items()))
    os.replace(fresh.name,env_file)

def prepare():
    BUILD.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=BUILD,prefix='stage-') as name:
        stage=Path(name)
        public=stage/'public'
        generated=stage/'generated'
        settings=build(public,generated)
        release=verify(public,generated)
        pinned=os.environ.get('PLANVIEW_EXPECTED_RELEASE')
        if pinned and release['fingerprint']!=pinned:raise ValueError('Source drift since testing. Stop deployment.')
        # All generation and checks finish before replacing either previous output.
        moved=[]
        try:
            for source,target in [(generated,GENERATED),(public,BUILD/'public')]:
                if target.is_symlink():raise ValueError('Refusing linked build path')
                old=stage/('previous-'+target.name)
                if target.exists():target.rename(old)
                moved.append((source,target,old))
                source.rename(target)
            write_settings(PROJECT,settings)
        except Exception:
            for source,target,old in reversed(moved):
                if target.exists():target.rename(source)
                if old.exists():old.rename(target)
            raise
    print(json.dumps({'prepared':True,'project':PROJECT,'fingerprint':release['fingerprint'],'components':release['components']}))

def build(public,generated):
    project=json.loads((ROOT/'.firebaserc').read_text())['projects']['default']
    if project!=PROJECT:raise ValueError('Invalid Firebase project ID')
    settings=json.loads((ROOT/'firebase/deployment-settings.json').read_text())
    settings.setdefault('PLANVIEW_TEST_USER_03_UID','')
    if not re.fullmatch(r'[0-9]{1,9}(?:\.[0-9]{1,6})?',str(settings.get('PLANVIEW_DAILY_AI_BUDGET_USD',''))):raise ValueError('Invalid daily AI budget')
    if set(settings)!={'PLANVIEW_DAILY_AI_BUDGET_USD','PLANVIEW_ALLOWED_EMAILS','PLANVIEW_EXTRA_ORIGINS','PLANVIEW_TEST_USER_UID','PLANVIEW_TEST_USER_03_UID','PLANVIEW_CREDENTIAL_OWNER_UID'} or not all(isinstance(v,str) for v in settings.values()):raise ValueError('Invalid public deployment settings')
    if not settings['PLANVIEW_ALLOWED_EMAILS'].strip():raise ValueError('An explicit account allowlist is required')
    identities = [settings[key] for key in ('PLANVIEW_TEST_USER_UID','PLANVIEW_TEST_USER_03_UID','PLANVIEW_CREDENTIAL_OWNER_UID') if settings[key]]
    if len(identities)!=len(set(identities)):raise ValueError('Tester and owner identities must be distinct')
    for name in ['PLANVIEW_TEST_USER_UID','PLANVIEW_TEST_USER_03_UID','PLANVIEW_CREDENTIAL_OWNER_UID']:
        if settings[name] and not re.fullmatch(r'[A-Za-z0-9_-]{1,128}',settings[name]):raise ValueError('Invalid account UID')
    markup=(ROOT/'index.html').read_text()
    referenced={urlsplit(ref).path.lstrip('./') for ref in re.findall(r'(?:src|href)=["\']([^"\']+)["\']',markup)}
    files=[p for p in assets() if (ROOT/'cloud' not in p.parents or p.parent==ROOT/'cloud/lib')
           and p.name!='.nojekyll' and (p.parent!=ROOT or p.suffix not in {'.js','.css','.html'}
               or p.name in referenced or p.name in ('briefing.html','index.html'))]
    validate(files)
    public.mkdir(parents=True)
    for source in files:
        relative=source.relative_to(ROOT)
        if relative.parts[0]=='cloud':continue
        target=public/relative;target.parent.mkdir(parents=True,exist_ok=True)
        if relative.as_posix() in ('vendor/leaflet.css','vendor/leaflet-LICENSE.txt'):
            # These upstream files are CRLF locally and LF in a clean Git export.
            target.write_bytes(source.read_bytes().replace(b'\r\n',b'\n'))
        else:shutil.copy2(source,target)
    # Firebase-only login bootstrap. Canonical localhost/Sites HTML is unchanged.
    html=(public/'index.html').read_text()
    html=html.replace('<head>','<head>\n  <script src="/firebase-auth.js"></script>',1)
    (public/'index.html').write_text(html)
    # Keep the Firebase settings footer on this deployment, while localhost and
    # the older Sites target retain their own canonical runtime metadata.
    runtime_file=public/'cloud-runtime.js'
    runtime=runtime_file.read_text()
    runtime,count=re.subn(r"const cloudUrl='https://[^']+';",'const cloudUrl=location.origin;',runtime,count=1)
    if count!=1 or "fetch('./release.json'" not in runtime:raise ValueError('Cloud runtime metadata changed; review Firebase adaptation')
    runtime_file.write_text(runtime.replace("fetch('./release.json'","fetch('./firebase-release.json'",1))
    esbuild=ROOT/'firebase/node_modules/.bin/esbuild'
    if not esbuild.exists():raise ValueError('First run: npm ci --prefix firebase')
    # The locked SDK replaces this module at install time. Reject uninitialized
    # or machine-configured builds before publishing their browser defaults.
    defaults=ROOT/'firebase/node_modules/@firebase/util/dist/postinstall.mjs'
    if not defaults.is_file() or sha(defaults.read_bytes())!='a0ec9b2db0b68e1c8a6d8753b806aea69e81a5371db59be0ac2b4ed01809af96':
        raise ValueError('Unexpected Firebase SDK defaults. Unset FIREBASE_WEBAPP_CONFIG and run npm ci --prefix firebase with lifecycle scripts enabled.')
    subprocess.run([str(esbuild),str(ROOT/'firebase/browser/auth.mjs'),'--bundle','--minify','--format=iife','--target=es2022','--outfile='+str(public/'firebase-auth.js')],check=True)
    index=public/'index.html'
    index.write_text(version_browser_assets(index.read_text(),public))
    (public/'firebase-runtime.json').write_text(json.dumps({'projectId':project,'apiBase':f'https://europe-west1-{project}.cloudfunctions.net/planviewApi'})+'\n')
    (generated/'lib').mkdir(parents=True)
    for source in (ROOT/'cloud/lib').glob('*.mjs'):
        if not source.name.endswith('-cli.mjs'):shutil.copy2(source,generated/'lib'/source.name)
    for name in ['search_config.json','search_filters.schema.json']:shutil.copy2(ROOT/name,generated/name)
    parts,digest=component_versions(public,generated)
    (generated/'api-release.txt').write_text(parts['api']+'\n')
    release={'projectId':project,'version':'Firebase '+digest[:12],'fingerprint':digest,'components':parts,
             'source':'canonical app, expected deployment versions','authentication':'Firebase Google and pinned testers',
             'credentialStorage':'owner-managed shared encrypted Firestore' if settings['PLANVIEW_CREDENTIAL_OWNER_UID'] else 'per-user encrypted Firestore'}
    (public/MANIFEST).write_text(json.dumps(release,sort_keys=True)+'\n')
    return settings

def audit():
    candidates=subprocess.check_output(['git','ls-files','--cached','--others','--exclude-standard','-z'],cwd=ROOT).split(b'\0')
    problems=[]
    for raw in set(candidates):
        if not raw:continue
        path=ROOT/raw.decode()
        if not path.is_file() or path.is_symlink():continue
        if path.stat().st_size>100_000_000:problems.append({'path':str(path.relative_to(ROOT)),'problem':'GitHub file over 100 MB; do not push before resolving'})
        if path.suffix not in {'.js','.mjs','.ts','.tsx','.py','.json','.html','.yml','.yaml','.md','.txt'}:continue
        if path.stat().st_size>10_000_000:continue
        text=path.read_text(errors='replace')
        if re.search(r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bsk-(?:proj-)?[A-Za-z0-9_-]{35,}\b|\bgh[pousr]_[A-Za-z0-9]{30,}\b',text):problems.append({'path':str(path.relative_to(ROOT)),'problem':'Possible credential/private key. Review locally; value not printed.'})
    print(json.dumps({'ok':not problems,'problems':problems},indent=2))
    if problems:raise SystemExit(1)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('command',choices=['prepare','audit','verify']);args=parser.parse_args()
    if args.command=='verify':print(verify()['fingerprint'])
    else:{'prepare':prepare,'audit':audit}[args.command]()
