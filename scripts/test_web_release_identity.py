"""Release identity gate for the web client.

`package.json`, `scripts/build_release.py` and the release notes file must all
name the same version, and the release workflow must publish that exact tag,
title and asset names. Changing the version is therefore one reviewed change
in four places, exactly like the fixed native release gate in
`test_release_identity.py`.

This test does not choose a next version and does not contact GitHub.
"""

import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKFLOW = ROOT / ".github/workflows/web-release.yml"


def read(relative: str) -> str:
    return (ROOT / relative).read_text(encoding="utf-8")


class WebReleaseIdentityTest(unittest.TestCase):
    def setUp(self) -> None:
        self.package = json.loads(read("package.json"))
        self.builder = read("scripts/build_release.py")
        self.workflow = WORKFLOW.read_text(encoding="utf-8")

    def builder_value(self, name: str) -> str:
        match = re.search(rf'^{name} = "([^"]+)"', self.builder, re.MULTILINE)
        self.assertIsNotNone(match, f"{name} is not declared in build_release.py")
        return match.group(1)

    def test_versions_agree(self) -> None:
        self.assertEqual(self.package["version"], self.builder_value("RELEASE_VERSION"))

    def test_version_is_semver_beta(self) -> None:
        self.assertRegex(self.package["version"], r"^\d+\.\d+\.\d+-beta\.\d+$")

    def test_tag_matches_the_version(self) -> None:
        # 1.0.0-beta.1 -> v1.00.001-beta.1: the project pads minor to two
        # digits and patch to three, and numbers the patch by beta ordinal.
        core, telegram = self.package["version"].split("-")
        major, minor, _patch = core.split(".")
        ordinal = telegram.split(".")[1]
        expected = f"v{major}.{minor.zfill(2)}.{ordinal.zfill(3)}-beta.{ordinal}"
        self.assertEqual(expected, self.builder_value("RELEASE_TAG"))

    def test_notes_file_matches_the_tag(self) -> None:
        tag = self.builder_value("RELEASE_TAG")
        notes = ROOT / f"docs/releases/{tag}.md"
        self.assertTrue(notes.is_file(), f"missing release notes {notes.name}")
        self.assertIn(f"--notes-file docs/releases/{tag}.md", self.workflow)

    def test_workflow_publishes_that_tag_and_title(self) -> None:
        tag = self.builder_value("RELEASE_TAG")
        title = f"DHUN beta v{tag.split('-')[0].lstrip('v')}"
        self.assertIn(f"tag={tag}", self.workflow)
        self.assertIn(f'--title "DHUN beta v{tag[len("v"):].split("-")[0]}"', self.workflow)
        self.assertIn("--prerelease", self.workflow)
        # The release must never be republished over an existing immutable tag.
        self.assertIn('if gh release view "$tag"', self.workflow)

    def test_bundle_name_matches_the_tag(self) -> None:
        tag = self.builder_value("RELEASE_TAG")
        # BUNDLE_NAME is an f-string derived from RELEASE_TAG, so the two can
        # never disagree; assert that derivation instead of duplicating it.
        self.assertIn('BUNDLE_NAME = f"dhun-web-{RELEASE_TAG}.tar.gz"', self.builder)
        self.assertIn(f"dhun-web-{tag}.tar.gz", self.workflow)

    def test_bundle_decides_production_itself(self) -> None:
        # The bundle must not depend on an operator's NODE_ENV, and `npm start`
        # must not run a TypeScript loader the release install may not have.
        self.assertIn("process.env.NODE_ENV", self.builder)
        self.assertIn("tsImport(\"./server.ts\"", self.builder)
        self.assertIn('f"node {SERVER_ENTRY}"', self.builder)

    def test_bundle_does_not_ship_dev_only_tooling(self) -> None:
        # `npm ci --omit=dev` is the documented install; anything the server
        # imports at runtime must therefore be a dependency, not a dev one.
        self.assertIn('package.pop("devDependencies", None)', self.builder)
        self.assertIn("shutil.ignore_patterns", self.builder)
        for excluded in ("node_modules", "*.test.ts", "*.p12"):
            self.assertIn(excluded, self.builder)

    def test_manual_dispatch_can_publish(self) -> None:
        # Recreating the tag at a newer commit (or attaching native installers)
        # is driven by a dispatch, so publish must not be push-only.
        self.assertIn("github.event_name == 'push'", self.workflow)
        self.assertIn("github.event_name == 'workflow_dispatch' && inputs.build_only == false", self.workflow)

    def test_workflow_verifies_the_bundle_not_the_checkout(self) -> None:
        # A release check that boots the source tree proves nothing about the
        # artifact; it must extract the archive and install --omit=dev.
        self.assertIn("npm ci --omit=dev", self.workflow)
        self.assertIn("tar -xzf out/dhun-web-v1.00.001-beta.1.tar.gz", self.workflow)
        self.assertIn("npm start", self.workflow)

    def test_public_surfaces_do_not_point_at_another_repository(self) -> None:
        # This repository is independent. Its README, install guide, release
        # notes, legal pages and the shipped browser client must not send a
        # reader to another project for downloads, issues or source.
        surfaces = [
            "README.md",
            "docs/INSTALL.md",
            "docs/releases/v1.00.001-beta.1.md",
            "docs/releases/rolling-beta.md",
            "legal/about.md",
            "legal/support.md",
            "legal/security-reporting.md",
        ]
        for relative in surfaces:
            with self.subTest(surface=relative):
                self.assertNotIn("99ggprooo00-code/DHUN\b", read(relative))
                self.assertNotIn("github.io/DHUN", read(relative))
        # The package must describe its own repository.
        self.assertIn("Dhun-beta", self.package["repository"]["url"])

    def test_readme_links_the_published_release(self) -> None:
        tag = self.builder_value("RELEASE_TAG")
        self.assertIn(f"/releases/tag/{tag}", read("README.md"))


class PackageRuntimeTest(unittest.TestCase):
    """The published package must declare what the published server loads."""

    SERVER_RUNTIME = ("bgutils-js", "express", "jsdom", "tsx", "youtubei.js")

    def setUp(self) -> None:
        self.package = json.loads(read("package.json"))

    def test_server_runtime_dependencies_are_real_dependencies(self) -> None:
        for name in self.SERVER_RUNTIME:
            with self.subTest(dependency=name):
                self.assertIn(name, self.package["dependencies"])

    def test_node_engine_is_declared(self) -> None:
        self.assertIn("node", self.package.get("engines", {}))

    def test_start_script_runs_the_production_entry(self) -> None:
        self.assertEqual("node server.js", self.package["scripts"]["start"])


if __name__ == "__main__":
    unittest.main()
