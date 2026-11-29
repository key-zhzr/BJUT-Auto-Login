#!/usr/bin/env python3
"""Resolve the App release matrix and assemble the selected artifacts."""

from datetime import datetime, timezone
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time


DESKTOP = {
    "macos": [
        ("macos-latest", "--target aarch64-apple-darwin"),
        ("macos-latest", "--target x86_64-apple-darwin"),
    ],
    "windows": [
        ("windows-latest", "--target x86_64-pc-windows-msvc"),
        ("windows-latest", "--target aarch64-pc-windows-msvc"),
        ("windows-latest", "--target x86_64-pc-windows-msvc -c tauri.offline.conf.json"),
    ],
    "linux": [("ubuntu-22.04", "")],
}
ALL = [*DESKTOP, "android"]
INSTALLERS = {
    "macos": ["macOS_arm64.dmg", "macOS_x64.dmg"],
    "windows": ["Windows_arm64.exe", "Windows_x64.exe", "Windows_x64_Offline.exe"],
    "linux": ["Linux_x64.deb", "Linux_x64.AppImage"],
    "android": ["Android_arm64.apk", "Android_x86_64.apk"],
}
UPDATERS = {
    "macos": {"darwin-aarch64": "macOS_arm64.tar.gz", "darwin-x86_64": "macOS_x64.tar.gz"},
    "windows": {"windows-aarch64": "Windows_arm64.exe", "windows-x86_64": "Windows_x64.exe"},
    "linux": {"linux-x86_64": "Linux_x64.AppImage"},
}
VERSION = re.compile(r"(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)*)?")


def release_plan(version, branch_tag, selections, channel, build_only, run, attempt):
    if not VERSION.fullmatch(version):
        raise ValueError("Invalid App version")
    if branch_tag:
        if branch_tag != f"v{version}":
            raise ValueError("Git tag must match the App version")
        selections = ALL
        channel = "prerelease" if "-" in version else "stable"
    if not selections or set(selections) - set(ALL):
        raise ValueError("Select at least one supported platform")
    if channel not in ("prerelease", "stable"):
        raise ValueError("Invalid release channel")
    prerelease = channel == "prerelease"
    if not build_only and not prerelease and (set(selections) != set(ALL) or "-" in version):
        raise ValueError("Stable releases require all platforms and a stable App version")
    asset_version = version
    if prerelease and not branch_tag and not build_only:
        separator = "." if "-" in version else "-"
        asset_version = f"{version}{separator}pre.{int(run)}.{int(attempt)}"
    desktop = [
        {"platform": platform, "args": args}
        for os_name in selections
        for platform, args in DESKTOP.get(os_name, [])
    ]
    return {
        "timestamp": int(time.time()),
        "version": version,
        "asset_version": asset_version,
        "tag": f"v{asset_version}",
        "prerelease": prerelease,
        "publish": not build_only,
        "platforms": selections,
        "desktop_matrix": {"include": desktop},
        "desktop": bool(desktop),
        "android": "android" in selections,
    }


def verify_existing_tag(tag, commit):
    ref = f"refs/tags/{tag}"
    rows = subprocess.check_output(
        ["git", "ls-remote", "--tags", "origin", ref, ref + "^{}"], text=True,
    ).splitlines()
    references = {name: sha for sha, name in (row.split() for row in rows)}
    existing = references.get(ref + "^{}", references.get(ref))
    if existing and existing != commit:
        raise ValueError(f"Release tag {tag} already points to a different commit")


def github_plan():
    version = json.loads(Path("package.json").read_text())["version"]
    pushed_tag = os.environ.get("GITHUB_EVENT_NAME") == "push" and os.environ["GITHUB_REF_TYPE"] == "tag"
    branch_tag = os.environ["GITHUB_REF_NAME"] if pushed_tag else ""
    selections = [value for value in ALL if os.environ.get(f"BUILD_{value.upper()}") == "true"]
    plan = release_plan(version, branch_tag, selections, os.environ.get("CHANNEL") or "prerelease",
                        os.environ.get("BUILD_ONLY") == "true", os.environ["GITHUB_RUN_NUMBER"],
                        os.environ["GITHUB_RUN_ATTEMPT"])
    plan["commit"] = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    if plan["publish"]:
        verify_existing_tag(plan["tag"], plan["commit"])
    with open(os.environ["GITHUB_OUTPUT"], "a") as output:
        for key, value in plan.items():
            data = value if isinstance(value, str) else json.dumps(value, separators=(",", ":"))
            output.write(f"{key}={data}\n")


def assemble(source, destination, selections, version, tag, prerelease, timestamp, repository):
    files = {}
    for file in source.rglob("*"):
        if file.is_file():
            if file.name in files:
                raise ValueError(f"Duplicate artifact {file.name}")
            files[file.name] = file
    installer_suffixes = [suffix for platform in selections for suffix in INSTALLERS[platform]]
    updater_suffixes = {target: suffix for platform in selections for target, suffix in UPDATERS.get(platform, {}).items()}

    def name(suffix):
        return f"BJUT-Auto-Login_{tag.removeprefix('v')}_{suffix}"

    required = {name(suffix) for suffix in installer_suffixes}
    for suffix in updater_suffixes.values():
        required.update((name(suffix), name(suffix) + ".sig"))
    missing = sorted(filename for filename in required if filename not in files or not files[filename].stat().st_size)
    if missing:
        raise ValueError(f"Missing or empty release artifacts: {', '.join(missing)}")
    destination.mkdir(exist_ok=True)
    for filename in sorted(required):
        shutil.copy2(files[filename], destination / filename)
    base = f"https://github.com/{repository}/releases/download/{tag}"
    platforms = {}
    for target, suffix in updater_suffixes.items():
        filename = name(suffix)
        signature = (destination / (filename + ".sig")).read_text().strip()
        if not signature:
            raise ValueError(f"Invalid empty updater signature for {target}")
        platforms[target] = {"url": f"{base}/{filename}", "signature": signature, "size": files[filename].stat().st_size}
    manifest = {
        "version": version,
        "release_tag": tag,
        "prerelease": prerelease,
        "build_timestamp": timestamp,
        "notes": "完整更新说明请查看本 GitHub Release。",
        "pub_date": datetime.now(timezone.utc).isoformat(),
        "platforms": platforms,
        "assets": [
            {"name": filename, "browser_download_url": f"{base}/{filename}", "size": files[filename].stat().st_size}
            for filename in sorted(required)
            if not filename.endswith(".sig")
        ],
    }
    (destination / "latest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")
    return manifest


if __name__ == "__main__":
    if sys.argv[1:] == ["plan"]:
        github_plan()
    elif sys.argv[1:] == ["assemble"]:
        config = os.environ
        verify_existing_tag(config["TAG"], config["TARGET_COMMIT"])
        assemble(Path("all-release-artifacts"), Path("release-files"), json.loads(config["PLATFORMS"]),
                 config["APP_VERSION"], config["TAG"], config["PRERELEASE"] == "true",
                 int(config["BJUT_BUILD_TIMESTAMP"]), config["GITHUB_REPOSITORY"])
    else:
        raise SystemExit("Usage: app-release.py {plan|assemble}")
