#!/usr/bin/env python3
"""Remove a caller-owned tree without following links; emit bounded categories only."""
import json
import os
from pathlib import Path
import shutil
import stat
import sys

REPARSE = getattr(stat, 'FILE_ATTRIBUTE_REPARSE_POINT', 0x400)
MAX_ENTRIES = 100000
CATEGORIES = {'workspace', 'profile', 'node_modules', 'approved-auxiliary', 'regression-host', 'package'}


def is_reparse(info):
    return stat.S_ISLNK(info.st_mode) or bool(getattr(info, 'st_file_attributes', 0) & REPARSE)


def category(root, path):
    try:
        relative = Path(path).relative_to(root)
    except (TypeError, ValueError):
        return 'outside'
    parts = relative.parts
    if not parts:
        return 'root'
    for part in parts:
        if part in CATEGORIES:
            return part
    return 'other'


def number(value, maximum):
    return value if type(value) is int and 0 <= value <= maximum else None


def result(status, stage, root, path=None, error=None, kind='unknown', entries=0):
    read_only = reparse = None
    if path is not None:
        try:
            info = os.lstat(path)
            attributes = getattr(info, 'st_file_attributes', None)
            read_only = bool(attributes & 1) if attributes is not None else not bool(info.st_mode & stat.S_IWUSR)
            reparse = is_reparse(info)
        except OSError:
            pass
    return {'status': status, 'stage': stage, 'category': category(root, path) if path is not None else 'root',
            'kind': kind, 'winError': number(getattr(error, 'winerror', None), 65535),
            'errno': number(getattr(error, 'errno', None), 4096), 'entries': min(entries, MAX_ENTRIES),
            'readOnly': read_only, 'reparse': reparse}


def remove_owned(root):
    if not root.is_absolute() or root == root.parent or ".." in root.parts:
        return result('error', 'validate', root)
    entries = 0
    stage = 'validate'
    try:
        # Reject reparse points in the target and every existing parent as well as
        # inside the tree. Do not descend into any link, junction or mount point.
        for path in reversed((root, *root.parents)):
            try:
                info = os.lstat(path)
            except FileNotFoundError:
                if path == root:
                    return result('ok', 'already-absent', root)
                raise
            if is_reparse(info):
                return result('error', 'validate', root, path, kind='reparse', entries=entries)
        if not stat.S_ISDIR(os.lstat(root).st_mode):
            return result('error', 'validate', root, root, kind='non-directory', entries=entries)
        stage = 'scan'
        pending = [root]
        while pending:
            directory = pending.pop()
            with os.scandir(directory) as iterator:
                for entry in iterator:
                    entries += 1
                    if entries > MAX_ENTRIES:
                        return result('error', 'scan', root, directory, kind='entry-limit', entries=entries)
                    info = entry.stat(follow_symlinks=False)
                    if is_reparse(info):
                        return result('error', 'scan', root, entry.path, kind='reparse', entries=entries)
                    if stat.S_ISDIR(info.st_mode):
                        pending.append(Path(entry.path))
        stage = 'remove'
        shutil.rmtree(root)
        return result('ok', 'removed', root, entries=entries)
    except OSError as error:
        failed = getattr(error, 'filename', None)
        kind = 'unknown'
        if failed:
            try:
                info = os.lstat(failed)
                kind = 'reparse' if is_reparse(info) else 'directory' if stat.S_ISDIR(info.st_mode) else 'file'
            except OSError:
                kind = 'missing'
        return result('error', stage, root, failed, error, kind=kind, entries=entries)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        print(json.dumps(result('error', 'validate', Path('.')))); sys.exit(2)
    outcome = remove_owned(Path(sys.argv[1]))
    print(json.dumps(outcome, separators=(',', ':')))
    sys.exit(0 if outcome['status'] == 'ok' else 1)
