"""Behavioral tests for repository safeguards; no application stack implied."""
from pathlib import Path
import tempfile
import unittest
from scripts.check_repository import check_repository, REQUIRED_FILES


class RepositoryChecksTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        for name in REQUIRED_FILES:
            self.write(name, '# Required document\n')

    def write(self, name, content):
        path = self.root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding='utf-8')

    def check(self):
        return check_repository(self.root, [p.relative_to(self.root).as_posix()
                               for p in self.root.rglob('*') if p.is_file()])

    def test_valid_repository(self):
        self.write('README.md', '# PrepTrack\n\n[Guide](docs/ARCHITECTURE.md)\n')
        self.assertEqual([], self.check())

    def test_missing_required_document(self):
        (self.root / 'AGENTS.md').unlink()
        self.assertTrue(any('AGENTS.md: required' in e for e in self.check()))

    def test_empty_required_document(self):
        self.write('AGENTS.md', '')
        self.assertTrue(any('AGENTS.md: empty' in e for e in self.check()))

    def test_broken_local_link(self):
        self.write('README.md', '# PrepTrack\n[Missing](docs/missing.md)\n')
        self.assertTrue(any('missing local link' in e for e in self.check()))

    def test_link_outside_repository(self):
        self.write('README.md', '# PrepTrack\n[Outside](../outside.md)\n')
        self.assertTrue(any('outside repository' in e for e in self.check()))

    def test_whitespace(self):
        self.write('README.md', '# PrepTrack  \n')
        self.assertTrue(any('trailing whitespace' in e for e in self.check()))

    def test_invalid_utf8(self):
        (self.root / 'README.md').write_bytes(b'\xff')
        self.assertTrue(any('UTF-8' in e for e in self.check()))

    def test_secret_is_rejected_without_echoing_value(self):
        secret = 'ghp_' + 'a' * 36
        self.write('notes.txt', secret + '\n')
        errors = self.check()
        self.assertTrue(any('credential indicator' in e for e in errors))
        self.assertNotIn(secret, '\n'.join(errors))

    def test_secret_file_rejected(self):
        self.write('.env', 'EXAMPLE=synthetic\n')
        self.assertTrue(any('secret-bearing filename' in e for e in self.check()))

    def test_unpinned_action_rejected(self):
        self.write('.github/workflows/check.yml', 'steps:\n  - uses: actions/checkout@v7\n')
        self.assertTrue(any('immutable SHA' in e for e in self.check()))

    def test_credential_in_link_diagnostic_is_redacted(self):
        secret = 'ghp_' + 'b' * 36
        self.write('README.md', '# PrepTrack\n[Missing](' + secret + ')\n')
        errors = self.check()
        self.assertTrue(any('credential indicator' in e for e in errors))
        self.assertNotIn(secret, '\n'.join(errors))

    def test_multiline_action_pin_required(self):
        self.write('.github/workflows/check.yml', 'steps:\n  - uses:\n      actions/checkout@v7\n')
        self.assertTrue(any('immutable SHA' in e for e in self.check()))

    def test_angle_link_with_spaces_is_checked(self):
        self.write('README.md', '# PrepTrack\n[Missing](<docs/missing file.md>)\n')
        self.assertTrue(any('missing local link' in e for e in self.check()))

    def test_angle_link_with_spaces_cannot_escape(self):
        self.write('README.md', '# PrepTrack\n[Escape](<../outside file.md>)\n')
        self.assertTrue(any('outside repository' in e for e in self.check()))

    def test_valid_angle_link_with_spaces(self):
        self.write('docs/existing file.md', '# Existing\n')
        self.write('README.md', '# PrepTrack\n[Existing](<docs/existing file.md>)\n')
        self.assertEqual([], self.check())

    def test_pinned_multiline_action_accepted(self):
        action = 'actions/checkout@' + 'a' * 40
        self.write('.github/workflows/check.yml', 'steps:\n  - uses:\n      ' + action + '\n')
        self.assertEqual([], self.check())

    def test_symlink_is_rejected(self):
        (self.root / 'linked.md').symlink_to(self.root / 'README.md')
        self.assertTrue(any('symlink' in e for e in self.check()))

    def test_external_and_fragment_links_ignored(self):
        self.write('README.md', '# PrepTrack\n[Remote](https://example.com) [Here](#preptrack)\n')
        self.assertEqual([], self.check())


if __name__ == '__main__':
    unittest.main()
