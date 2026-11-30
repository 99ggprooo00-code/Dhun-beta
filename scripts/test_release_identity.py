"""Version identity gate: the Android app, the release workflow and the docs must agree.

The release workflow hard-codes the fixed public version. This test keeps that
duplication honest without automating away the decision: changing the version
means changing every listed place in one reviewed commit. It does not choose a
next version and does not contact GitHub.
"""

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(relative):
    return (ROOT / relative).read_text(encoding="utf-8")


class ReleaseIdentityTest(unittest.TestCase):
    def setUp(self):
        self.gradle = read("app-android/build.gradle.kts")
        self.workflow = read(".github/workflows/beta-release.yml")

    def test_android_identity_is_declared_once_in_gradle(self):
        self.assertEqual(1, len(re.findall(r'applicationId = "dev\.dhun\.android"', self.gradle)))
        self.assertEqual(1, len(re.findall(r"\bversionCode = \d+\b", self.gradle)))
        self.assertEqual(1, len(re.findall(r'versionName = "\d+\.\d+\.\d+"', self.gradle)))

    def test_workflow_does_not_publish_the_fixed_public_identity(self):
        # 2026-11-30: this repository publishes its own beta (v1.00.001-beta.1)
        # and its own site. The fixed v1.00.002 / release-intent / purge path
        # belonged to another project's release lineage; it must not resurface
        # here, because a manual dispatch now resolves to the beta channel.
        self.assertNotIn("--version 'v1.00.002'", self.workflow)
        self.assertNotIn("--title \"DHUN v1.00.002", self.workflow)
        self.assertNotIn("v1.00.002.md", self.workflow)

    def test_gradle_still_declares_the_public_identity_unchanged(self):
        # The Gradle identity stays as-is: it is what the public channel would
        # use, and silently redefining it would mislabel any future build.
        self.assertIn('versionName = "1.00.002"', self.gradle)
        self.assertIn("versionCode = 7", self.gradle)

    def test_published_notes_file_exists(self):
        notes = ROOT / "docs/releases/v1.00.001-beta.1.md"
        self.assertTrue(notes.is_file())
        self.assertIn("--notes-file docs/releases/v1.00.001-beta.1.md", self.workflow)

    def test_installer_sequence_is_not_the_app_version(self):
        # The MSI counter is intentionally separate (see scripts/installer_version.py).
        gradle_desktop = read("app-desktop/build.gradle.kts")
        self.assertIn('providers.gradleProperty("dhunInstallerVersion")', gradle_desktop)
        self.assertNotIn('getOrElse("1.00.001")', gradle_desktop)


if __name__ == "__main__":
    unittest.main()
