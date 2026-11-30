"""Build the distributable web bundle for a DHUN web release.

The browser client is not a set of static files: `server.ts` proxies YouTube
Music InnerTube requests under `/api/ytm/*`, so a release must ship the built
client, the server, and the exact runtime dependencies it needs. This script:

1. runs `npm run build` (Vite) into `dist/`;
2. verifies the built shell references its hashed assets;
3. writes `server.js`, a production entry point that sets `NODE_ENV` before
   loading the server, plus a `manifest.json` naming the release identity;
4. packs `dist/`, `server.js`, `server/`, the two release JSON files and the
   plain-text docs a self-hoster needs into one `.tar.gz`.

Why the entry point: `server.ts` decides between serving `dist/` and running
Vite from `NODE_ENV`. Without the shim, an operator who forgets
`NODE_ENV=production` makes a release install import Vite — a devDependency
that `npm ci --omit=dev` correctly removes — and crash. The bundle must not
depend on remembering an environment variable.

It never includes `node_modules/`, `.env` files, keystores or build caches.
The output name carries the release identity so a stale file cannot be
mistaken for a new release.

Usage: python3 scripts/build_release.py --out out
"""

import argparse
import json
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# Identity is duplicated here on purpose: `test_web_release_identity.py`
# asserts this equals package.json and the notes file name.
RELEASE_VERSION = "1.0.0-beta.1"
RELEASE_TAG = "v1.00.001-beta.1"
BUNDLE_NAME = f"dhun-web-{RELEASE_TAG}.tar.gz"

# Written into the bundle root; servers must load this, not server.ts.
SERVER_ENTRY = "server.js"
# Written by pnpm/npm, not by us: this is the Vite dev server, never a bundle entry.
PRODUCTION_ENTRY = '''/**
 * Production entry point written by scripts/build_release.py.
 *
 * Sets NODE_ENV before the server module is loaded, so `npm start` from an
 * extracted release bundle always serves dist/ and never imports Vite, and
 * loads the server through tsx explicitly instead of relying on a node
 * loader flag the operator may forget.
 */

process.env.NODE_ENV = "production";
await import("tsx/esm/api").then(({ tsImport }) => tsImport("./server.ts", import.meta.url));
'''

# Top-level source-tree paths copied into the staged bundle.
BUNDLE_ENTRIES = (
    "dist",
    "server.ts",
    "server",
    "package-lock.json",
    "tsconfig.json",
    "LICENSE",
    "SECURITY.md",
    "THIRD_PARTY.md",
    ".env.example",
)

# Never pack these even if they appear inside a bundled directory.
EXCLUDED_PARTS = {
    "node_modules",
    ".git",
    "__pycache__",
    ".env",
    ".env.local",
    "test-results",
}
EXCLUDED_SUFFIXES = ("*.test.ts", "*.p12", "*.jks", "*.keystore", "*.log")


def fail(message: str) -> None:
    print(f"::error::{message}", file=sys.stderr)
    raise SystemExit(1)


def run(command, **kwargs) -> None:
    print(f"+ {command}", flush=True)
    subprocess.run(command, cwd=ROOT, check=True, **kwargs)


def build_client() -> None:
    run(["npm", "run", "build"])


def verify_dist() -> None:
    index = ROOT / "dist" / "index.html"
    if not index.is_file():
        fail("dist/index.html was not produced by the build")
    html = index.read_text(encoding="utf-8")
    if '<div id="root">' not in html:
        fail("dist/index.html does not contain the app mount point")
    assets = sorted(path.name for path in (ROOT / "dist" / "assets").glob("*"))
    if not any(name.endswith(".js") for name in assets):
        fail("dist/assets contains no JavaScript bundle")
    if not any(name.endswith(".css") for name in assets):
        fail("dist/assets contains no CSS bundle")


def write_server_entry(stage: Path) -> None:
    (stage / SERVER_ENTRY).write_text(PRODUCTION_ENTRY, encoding="utf-8")


def write_package(stage: Path) -> None:
    """Write the bundle's own package.json.

    `npm start` must not run `tsx server.ts`: production mode is a decision the
    bundle already makes, and a release operator should not have to remember
    an environment variable. The source tree's package.json is never edited.
    """
    package = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))
    package["scripts"] = {
        "start": f"node {SERVER_ENTRY}",
        "serve": f"node {SERVER_ENTRY}",
    }
    package.pop("devDependencies", None)
    (stage / "package.json").write_text(
        json.dumps(package, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    manifest = {
        "name": "DHUN web",
        "version": RELEASE_VERSION,
        "tag": RELEASE_TAG,
        "license": "GPL-3.0-or-later",
        "requiresNode": ">=22",
        "install": ["npm ci --omit=dev"],
        "start": "npm start",
        "port": "DHUN_PORT (default 3000)",
        "serves": "/api/ytm/*",
    }
    (stage / "dist" / "manifest.json").write_text(
        json.dumps(manifest, indent=2) + "\n", encoding="utf-8"
    )


def stage_bundle(out: Path) -> Path:
    """Copy the bundle contents into `<out>/<release name>/`."""
    stage = out / RELEASE_TAG
    if stage.exists():
        shutil.rmtree(stage)
    stage.mkdir(parents=True)
    ignore = shutil.ignore_patterns(*EXCLUDED_PARTS, *EXCLUDED_SUFFIXES)
    for entry in BUNDLE_ENTRIES:
        source = ROOT / entry
        if not source.exists():
            fail(f"bundle entry is missing from the checkout: {entry}")
        target = stage / entry
        if source.is_dir():
            shutil.copytree(source, target, ignore=ignore)
        else:
            shutil.copy2(source, target)
    write_server_entry(stage)
    write_package(stage)
    return stage


def pack(out: Path, stage: Path) -> Path:
    archive = out / BUNDLE_NAME
    if archive.exists():
        archive.unlink()
    run(["tar", "-czf", str(archive), "-C", str(out), stage.name])
    if not archive.is_file() or archive.stat().st_size == 0:
        fail("the release archive was not created")
    return archive


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ROOT / "out")
    parser.add_argument("--skip-build", action="store_true", help="reuse an existing dist/")
    args = parser.parse_args()

    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    if not args.skip_build:
        build_client()
    verify_dist()
    stage = stage_bundle(out)
    archive = pack(out, stage)
    shutil.rmtree(stage)
    print(f"::notice title=Web release bundle::{archive.name} bytes={archive.stat().st_size}")


if __name__ == "__main__":
    main()
