#!/usr/bin/env python3
"""Stage the pinned native qualification inputs without expanding acquisition."""
import argparse
import json
from pathlib import Path
import re
import runpy
import shutil
import subprocess

ROOT = Path(__file__).resolve().parent.parent
ARCHIVE_NAME = "qualification-bottleneck.tgz"


def bottleneck_pin():
    manifest = json.loads((ROOT / "test/fixtures/pinned-ingress/dependencies.json").read_text())
    entries = [entry for entry in manifest["packages"] if entry["location"] == "node_modules/bottleneck"]
    if len(entries) != 1:
        raise ValueError("expected one Bottleneck fixture")
    item = entries[0]
    if (item["name"] != "bottleneck" or item["version"] != "2.19.5"
            or not re.fullmatch(r"[a-f0-9]{64}\.tgz", item["file"])
            or type(item["bytes"]) is not int or not 0 < item["bytes"] <= 128 * 1024**2):
        raise ValueError("invalid Bottleneck archive identity")
    return item


def stage_bottleneck(owner, directory, destination):
    item = bottleneck_pin()
    owner["verified_dependency"](directory, item)
    with (directory / item["file"]).open("rb") as source, destination.open("xb") as output:
        shutil.copyfileobj(source, output)


def stage_diagnostic(owner, destination):
    destination.mkdir(parents=True, exist_ok=False)
    auxiliary = destination / "auxiliary"
    auxiliary.mkdir()
    item = bottleneck_pin()
    owner["download"](item["url"], auxiliary / item["file"], item["bytes"], item["bytes"])
    stage_bottleneck(owner, auxiliary, auxiliary / ARCHIVE_NAME)
    (auxiliary / item["file"]).unlink()

    result = subprocess.run(["python3", str(ROOT / "scripts/prepare-upstream.py"), "--verify-qualification-source"],
                            cwd=ROOT, check=True, capture_output=True, text=True, timeout=180)
    verified = json.loads(result.stdout)
    provenance = json.loads((ROOT / "provenance/upstreams.json").read_text())
    upstream = next(item for item in provenance["upstreams"] if item["id"] == "omniroute")
    release = upstream["release"]
    archive = ROOT / ".agents/state/omp-provider-release/upstream" / "omniroute-v{}-{}.tar.gz".format(release["version"], release["peeled_commit"])
    source = Path(verified["root"])
    effective = destination / "effective"
    effective.mkdir()
    shutil.copytree(source, effective / source.name)
    shutil.copyfile(str(source) + ".receipt.json", effective / (source.name + ".receipt.json"))
    (destination / "source").mkdir()
    shutil.copyfile(archive, destination / "source/source.tar.gz")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    sub = parser.add_subparsers(dest="mode", required=True)
    bottleneck = sub.add_parser("bottleneck")
    bottleneck.add_argument("--dependency-dir", type=Path, required=True)
    bottleneck.add_argument("--output", type=Path, required=True)
    diagnostic = sub.add_parser("diagnostic")
    diagnostic.add_argument("--output-dir", type=Path, required=True)
    args = parser.parse_args()
    owner = runpy.run_path(str(ROOT / "scripts/pinned-ingress.py"))
    if args.mode == "bottleneck":
        stage_bottleneck(owner, args.dependency_dir, args.output)
    else:
        stage_diagnostic(owner, args.output_dir)


if __name__ == "__main__":
    main()
