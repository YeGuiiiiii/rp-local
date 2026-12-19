"""Build a signed cumulative web update for one exact, signed formal APK (Java 17)."""
import argparse
import base64
import getpass
import hashlib
import io
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

PACKAGE = 'com.rphub.local2'
APK_SITE = 'assets/local-site/'
MAX_ZIP, MAX_EXPANDED, MAX_ENTRIES = 16 << 20, 40 << 20, 256
PATH = re.compile(r'(?:index\.html|assets/(?:js|css|themes|images)/(?:[A-Za-z0-9_-][A-Za-z0-9_.-]*/)*[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:js|css|html|json|png|jpg|jpeg|webp|gif|svg|ico|woff2))')
VERSION = re.compile(rb"window\.RP_LOCAL_VERSION = '([0-9]+\.[0-9]+\.[0-9]+)'; window\.RP_LOCAL_RELEASE = ([0-9]+);")
ANDROID_BUILD = re.compile(r'(?:android/|native/|scripts/(?:build\.ps1|compile-native\.ps1|finalize-apk\.py)(?:$|/))')


def run(*argv, **kwargs):
    return subprocess.check_output([str(arg) for arg in argv], **kwargs)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def site(archive, prefix):
    result = {}
    for info in archive.infolist():
        if not info.is_dir() and info.filename.startswith(prefix):
            name = info.filename.removeprefix(prefix)
            if name in result:
                raise ValueError(f'Duplicate resource: {name}')
            result[name] = archive.read(info)
    return result


def verify_base(apk, base):
    if apk != base:
        changed = set(apk) ^ set(base) | {name for name in apk.keys() & base.keys() if apk[name] != base[name]}
        raise ValueError(f'The signed APK does not match the base Git tree: {sorted(changed)[:8]}')
    if {'review.html', 'review/index.html'} & set(apk) or b'setReviewCapture(false)' not in apk.get('index.html', b''):
        raise ValueError('Only the formal edition can publish to this feed')
    version = VERSION.findall(apk['index.html'])
    if len(version) != 1 or (code := int(version[0][1])) < 600 or code % 2:
        raise ValueError('The base APK does not identify a compatible formal shell')
    return version[0][0].decode('ascii'), code


def make_patch(base, candidate, changed_paths):
    if any(ANDROID_BUILD.match(path) for path in changed_paths):
        raise ValueError('This revision changes the Android shell or its build; ship a new APK')
    if bytes_version(candidate) != bytes_version(base) or b'setReviewCapture(false)' not in candidate.get('index.html', b''):
        raise ValueError('A web patch cannot change APK version or edition')
    if removed := base.keys() - candidate.keys():
        raise ValueError(f'Removed assets require a new APK: {sorted(removed)[:8]}')
    paths = sorted(name for name in candidate if base.get(name) != candidate[name])
    if not paths or len(paths) > MAX_ENTRIES or sum(len(candidate[p]) for p in paths) > MAX_EXPANDED:
        raise ValueError('No eligible change or web patch exceeds its resource budget')
    seen = {name.lower(): name for name in base}
    target = io.BytesIO()
    with ZipFile(target, 'w', allowZip64=False) as z:
        for path in paths:
            lower = path.lower()
            if not PATH.fullmatch(path) or len(path) > 240 or seen.get(lower, path) != path:
                raise ValueError(f'Resource needs a full APK update: {path}')
            seen[lower] = path
            info = ZipInfo(path)
            info.external_attr = 0o100644 << 16
            z.writestr(info, candidate[path], compress_type=ZIP_DEFLATED, compresslevel=9)
    if len(target.getbuffer()) > MAX_ZIP:
        raise ValueError('Compressed web patch exceeds 16 MiB')
    return target.getvalue(), paths


def bytes_version(files):
    info = VERSION.findall(files.get('index.html', b''))
    return info[0] if len(info) == 1 else None


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ('base-ref', 'candidate-ref', 'alias'):
        parser.add_argument('--' + name, required=True)
    for name in ('apk', 'aapt', 'apksigner', 'keystore', 'notes', 'out'):
        parser.add_argument('--' + name, required=True, type=Path)
    parser.add_argument('--java', default='java')
    parser.add_argument('--revision', type=int, required=True)
    args = parser.parse_args()
    if not 0 < args.revision <= 99_999_999:
        raise ValueError('Revision must be a positive, increasing integer for this exact APK')
    base_ref, candidate_ref = (run('git', 'rev-parse', '--verify', ref + '^{commit}').decode().strip()
                               for ref in (args.base_ref, args.candidate_ref))
    run('git', 'merge-base', '--is-ancestor', base_ref, candidate_ref)
    changed = run('git', 'diff', '--name-only', '--no-renames', '-z', base_ref, candidate_ref).decode().strip('\0').split('\0')
    apk = args.apk.read_bytes()
    with ZipFile(io.BytesIO(apk)) as installed, ZipFile(io.BytesIO(run('git', 'archive', '--format=zip', base_ref, 'web'))) as source:
        old = site(installed, APK_SITE)
        version, code = verify_base(old, site(source, 'web/'))
    badge = run(args.aapt, 'dump', 'badging', args.apk).decode('utf-8', errors='replace')
    if not badge.startswith(f"package: name='{PACKAGE}' versionCode='{code}' versionName='{version}'"):
        raise ValueError('APK identity differs from the base resources')
    certs = re.findall(r'Signer #\d+ certificate SHA-256 digest: ([0-9a-f]{64})',
                       run(args.java, '-jar', args.apksigner, 'verify', '--print-certs', args.apk).decode())
    if len(certs) != 1:
        raise ValueError('The verified base APK must have one signer')
    with ZipFile(io.BytesIO(run('git', 'archive', '--format=zip', candidate_ref, 'web'))) as target:
        data, paths = make_patch(old, site(target, 'web/'), changed)
    notes = args.notes.read_text(encoding='utf-8').strip()
    if not notes or len(notes.encode('utf-16-le')) > 2400 * 2:
        raise ValueError('Provide concise UTF-8 user-facing notes (2400 UTF-16 code units maximum)')
    info = {'schema': 1, 'channel': 'web-stable', 'packageName': PACKAGE, 'shellCode': code,
            'apkSha256': sha(apk), 'revision': args.revision, 'size': len(data), 'sha256': sha(data), 'notes': notes}
    payload = json.dumps(info, ensure_ascii=False, separators=(',', ':')).encode()
    env = os.environ.copy()
    if not env.get('RPHUB_WEB_SIGN_PASS'):
        if not sys.stdin.isatty():
            raise ValueError('Use the signing machine’s local secret or run the signer interactively')
        env['RPHUB_WEB_SIGN_PASS'] = getpass.getpass('Signing key password: ')
    signer = Path(__file__).with_name('WebUpdateSigner.java')
    proof = run(args.java, signer, args.keystore, args.alias, certs[0], env=env, input=payload).decode('ascii').strip()
    base64.b64decode(proof, validate=True)
    envelope = json.dumps({'payload': base64.b64encode(payload).decode('ascii'), 'signature': proof}, separators=(',', ':')) + '\n'
    if len(envelope.encode()) > 16 << 10:
        raise ValueError('Signed manifest exceeds the client limit')
    args.out.mkdir(parents=True, exist_ok=False)
    (args.out / f'patch-{args.revision}-{info["sha256"]}.zip').write_bytes(data)
    (args.out / 'latest.json').write_bytes(envelope.encode('ascii'))
    print(json.dumps({'shellCode': code, 'revision': args.revision, 'zipBytes': len(data), 'paths': paths}, ensure_ascii=False))


if __name__ == '__main__':
    main()
