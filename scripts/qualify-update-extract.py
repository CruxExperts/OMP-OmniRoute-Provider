"""Extract a bounded Actions artifact without following links or unsafe paths."""
import pathlib
import stat
import sys
import zipfile

archive = zipfile.ZipFile(sys.argv[1])
root = pathlib.Path(sys.argv[2])
seen = set()
total = 0
for entry in archive.infolist():
    path = pathlib.PurePosixPath(entry.filename)
    mode = entry.external_attr >> 16
    if (path.is_absolute() or not path.parts or any(part in ("..", ".") for part in path.parts)
            or "\\" in entry.filename or entry.filename in seen or stat.S_ISLNK(mode)):
        raise ValueError("unsafe archive member")
    seen.add(entry.filename)
    total += entry.file_size
    if total > 200_000_000 or len(seen) > 1_000:
        raise ValueError("archive too large")
    output = root.joinpath(*path.parts)
    if entry.is_dir():
        output.mkdir(parents=True, exist_ok=True)
        continue
    output.parent.mkdir(parents=True, exist_ok=True)
    with archive.open(entry) as source, output.open("xb") as destination:
        while chunk := source.read(1_048_576):
            destination.write(chunk)
