"""Archive a clean, tagged Mood Garden release without exporting local data."""
import argparse
import os
import re
import subprocess
from pathlib import Path

def git(*args):
    return subprocess.check_output(['git', *args])

parser=argparse.ArgumentParser()
parser.add_argument('--dest',type=Path)
parser.add_argument('--tests',required=True)
parser.add_argument('--issues',required=True)
args=parser.parse_args()
root=Path(git('rev-parse','--show-toplevel').decode().strip())
os.chdir(root)
version=re.search(r"MOOD_GARDEN_VERSION = '([0-9.]+)'",Path('version.js').read_text())[1]
tag='v'+version
if git('status','--porcelain').strip() or git('rev-parse','HEAD')!=git('rev-parse',tag+'^{commit}'):
    raise SystemExit('Archive requires a clean checkout at the matching release tag. Preserve uncommitted work separately.')
dest=(args.dest or root.parent/'Version Archive').resolve()/('Mood-Garden-'+tag)
if dest.is_relative_to(root):raise SystemExit('Choose a destination outside the repository.')
files=[Path(f.decode()) for f in git('ls-files','-z').split(b'\0') if f]
allowed={'.html','.css','.js','.mjs','.md','.py','.sh','.png','.jpg','.webmanifest','.woff2'}
for p in files:
    if (p.suffix not in allowed and p.name not in {'vercel.json','package.json','package-lock.json'}) or any(x.startswith('.') or x in {'node_modules','dist','build'} for x in p.parts) or p.is_symlink():
        raise SystemExit('Review archive policy for '+str(p))
sensitive=re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|(?:AKIA|ASIA)[A-Z0-9]{16}')
for p in files:
    if p.suffix not in {'.png','.jpg','.woff2'} and sensitive.search(git('show','HEAD:'+p.as_posix())):
        raise SystemExit('Review possible credential in '+str(p))
try:
    dest.mkdir(parents=True,exist_ok=False)
except FileExistsError:
    raise SystemExit('Archive already exists: '+str(dest))
for p in files:
    data=git('show','HEAD:'+p.as_posix());out=dest/p;out.parent.mkdir(exist_ok=True,parents=True);out.write_bytes(data)
    if out.read_bytes()!=data:raise SystemExit('Copy verification failed: '+str(p))
for name in ['version.js','index.html','reflection.html','universe.html','vercel.json','sw.js','DEPLOYMENT.md']:
    if not (dest/name).exists():raise SystemExit('Missing '+name)
changes=Path('CHANGELOG.md').read_text().split('## '+version+'\n')[1].split('\n## ')[0].strip()
(dest/'RELEASE.md').write_text(f"# Mood Garden {version}\n\nVerified tagged source archive\n\nRelease date {git('log','-1','--format=%cs').decode().strip()}\n\nCommit {git('rev-parse','HEAD').decode().strip()}\n\nTag {tag}\n\nDeployment https://mood-garden-alpha.vercel.app\n\n{changes}\n\nTests: {args.tests}\n\nKnown issues: {args.issues}\n\nRun python3 -m http.server 4173 --bind 127.0.0.1 here and open http://localhost:4173. See DEPLOYMENT.md for Vercel and optional SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REDIRECT_URI. No dependency installation required.\n")
print(dest)
