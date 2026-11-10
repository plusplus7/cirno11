#!/usr/bin/env python3
"""Build a deterministic offline root-operator bundle; never downloads or executes code."""
import argparse
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import struct
import tarfile
import tempfile

REQUIRED = ('traffic-operator.py', 'nginx-traffic.py', 'nginx-loading.py',
            'traffic-diagnostics.py', 'traffic-runtime.py',
            'traffic-diagnostics.service', 'traffic-diagnostics.timer',
            'traffic-logrotate.conf', 'THIRD_PARTY_NOTICES.txt', 'goaccess-BUILD.md')
MAX_FILE_BYTES = 32 * 1024 * 1024
MAX_ARCHIVE_BYTES = 64 * 1024 * 1024


def digest(data):
    return hashlib.sha256(data).hexdigest()


def regular_bytes(path, max_bytes=MAX_FILE_BYTES):
    path = Path(path)
    try:
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or info.st_size > max_bytes:
            raise ValueError('Bundle input must be a bounded regular file')
        fd = os.open(str(path), os.O_RDONLY | getattr(os, 'O_NOFOLLOW', 0))
        with os.fdopen(fd, 'rb') as stream:
            opened = os.fstat(stream.fileno())
            if (opened.st_dev, opened.st_ino) != (info.st_dev, info.st_ino):
                raise ValueError('Bundle input changed during inspection')
            data = stream.read(max_bytes + 1)
            if len(data) > max_bytes:
                raise ValueError('Bundle input exceeds size limit')
            return data
    except OSError:
        raise ValueError('Cannot read required bundle input')


def validate_elf(data):
    if len(data) < 64 or data[:4] != b'\x7fELF':
        raise ValueError('GoAccess input must be a Linux x86_64 ELF binary')
    if data[4:7] != bytes([2, 1, 1]) or data[7] not in (0, 3):
        raise ValueError('GoAccess input must use ELF64 little endian Linux/System V ABI')
    kind, machine, version = struct.unpack_from('<HHI', data, 16)
    if kind not in (2, 3) or machine != 62 or version != 1:
        raise ValueError('GoAccess input must target Linux x86_64')


def json_bytes(value):
    return (json.dumps(value, sort_keys=True, indent=2) + '\n').encode('utf-8')


def build_bundle(source_dir, output, goaccess=None, goaccess_sha256=None, replace=False, goaccess_notices=None):
    source_dir, output = Path(source_dir), Path(output)
    if output.is_symlink():
        raise ValueError('Output cannot be a symbolic link')
    if output.exists() and (not replace or not output.is_file()):
        raise ValueError('Output exists; explicit replacement is required')
    if goaccess_sha256 and not goaccess:
        raise ValueError('A binary checksum requires a binary input')
    files = {name: regular_bytes(source_dir / name) for name in REQUIRED}
    binary = {'included': False}
    if goaccess:
        if not isinstance(goaccess_sha256, str) or not re.match(r'^[a-f0-9]{64}$', goaccess_sha256):
            raise ValueError('An explicit lowercase SHA256 is required for the GoAccess input')
        data = regular_bytes(goaccess)
        if digest(data) != goaccess_sha256:
            raise ValueError('GoAccess input checksum mismatch')
        validate_elf(data)
        if not goaccess_notices:raise ValueError('Redistribution notices required for binary bundle')
        files['goaccess-LICENSES.txt'] = regular_bytes(goaccess_notices, 65536)
        files['goaccess'] = data
        binary = {'included': True, 'filename': 'goaccess', 'sha256': digest(data),
                  'versionRequired': '1.12', 'elfMachine': 'x86_64', 'noticesFilename': 'goaccess-LICENSES.txt'}
    if sum(len(content) for content in files.values()) > MAX_ARCHIVE_BYTES - 1024 * 1024:
        raise ValueError('Total bundle payload exceeds size limit')
    manifest = {'schemaVersion': 1,
                'files': {name: digest(data) for name, data in sorted(files.items())},
                'goaccess': binary}
    files['manifest.json'] = json_bytes(manifest)
    files['SHA256SUMS'] = ''.join('{}  {}\n'.format(digest(data), name)
                                  for name, data in sorted(files.items())).encode('ascii')
    output.parent.mkdir(parents=True, exist_ok=True)
    fd, temporary = tempfile.mkstemp(prefix='.traffic-bundle-', suffix='.tmp', dir=str(output.parent))
    try:
        with os.fdopen(fd, 'wb') as raw:
            with gzip.GzipFile(filename='', mode='wb', compresslevel=9, fileobj=raw, mtime=0) as compressed:
                with tarfile.open(fileobj=compressed, mode='w', format=tarfile.USTAR_FORMAT) as archive:
                    for name, data in sorted(files.items()):
                        info = tarfile.TarInfo(name)
                        info.size, info.mtime, info.uid, info.gid = len(data), 0, 0, 0
                        info.uname = info.gname = 'root'
                        info.mode = 0o755 if name.endswith('.py') or name == 'goaccess' else 0o644
                        archive.addfile(info, io.BytesIO(data))
            raw.flush()
            os.fsync(raw.fileno())
        data = regular_bytes(temporary, MAX_ARCHIVE_BYTES)
        if replace:
            if output.is_symlink():
                raise ValueError('Output changed into a symbolic link')
            os.replace(temporary, str(output))
        else:
            try:
                os.link(temporary, str(output))
            except FileExistsError:
                raise ValueError('Output appeared while preparing the bundle')
        return {'path': str(output.resolve()), 'sha256': digest(data), 'bytes': len(data),
                'manifestSha256': digest(files['manifest.json']), 'binaryIncluded': bool(goaccess)}
    finally:
        if os.path.exists(temporary):
            os.unlink(temporary)


def verify_bundle(directory):
    """Validate an already extracted flat directory without executing any payload."""
    directory = Path(directory)
    if directory.is_symlink():
        raise ValueError('Bundle directory cannot be a symbolic link')
    try:
        manifest_data = regular_bytes(directory / 'manifest.json')
        manifest = json.loads(manifest_data.decode('utf-8'))
        if set(manifest) != {'schemaVersion', 'files', 'goaccess'} or manifest['schemaVersion'] != 1:
            raise ValueError('Unsupported bundle manifest')
        files, binary = manifest['files'], manifest['goaccess']
        expected = set(REQUIRED)
        if binary.get('included') is True:
            expected.update(['goaccess', 'goaccess-LICENSES.txt'])
            if binary != {'included': True, 'filename': 'goaccess', 'sha256': files.get('goaccess'),
                          'versionRequired': '1.12', 'elfMachine': 'x86_64', 'noticesFilename': 'goaccess-LICENSES.txt'}:
                raise ValueError('Invalid binary manifest')
        elif binary != {'included': False}:
            raise ValueError('Invalid binary manifest')
        if not isinstance(files, dict) or set(files) != expected:
            raise ValueError('Incomplete or unexpected bundle files')
        if {p.name for p in directory.iterdir()} != expected | {'manifest.json', 'SHA256SUMS'}:
            raise ValueError('Unexpected files in extracted bundle')
        checks = {'manifest.json': digest(manifest_data)}
        for name in sorted(expected):
            content = regular_bytes(directory / name)
            if not isinstance(files[name], str) or digest(content) != files[name]:
                raise ValueError('Bundle payload checksum mismatch')
            if name == 'goaccess':
                validate_elf(content)
            checks[name] = digest(content)
        checksum_data = ''.join('{}  {}\n'.format(value, name)
                                for name, value in sorted(checks.items())).encode('ascii')
        if regular_bytes(directory / 'SHA256SUMS') != checksum_data:
            raise ValueError('Bundle checksum list mismatch')
        return manifest
    except (OSError, KeyError, TypeError, AttributeError, UnicodeError):
        raise ValueError('Invalid offline bundle')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source-dir', default=str(Path(__file__).resolve().parent))
    parser.add_argument('--output', required=True)
    parser.add_argument('--goaccess')
    parser.add_argument('--goaccess-sha256')
    parser.add_argument('--goaccess-notices')
    parser.add_argument('--replace', action='store_true')
    args = parser.parse_args()
    try:
        result = build_bundle(args.source_dir, args.output, args.goaccess, args.goaccess_sha256, args.replace, args.goaccess_notices)
    except ValueError as error:
        parser.exit(1, str(error) + '\n')
    print(json.dumps(result, sort_keys=True))


if __name__ == '__main__':
    main()
