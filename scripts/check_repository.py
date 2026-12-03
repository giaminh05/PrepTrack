"""Dependency-free Phase 0 checks. Never print matched credential values."""
from pathlib import Path
import re
import subprocess
import sys
from urllib.parse import unquote, urlsplit

REQUIRED_FILES = (
    'AGENTS.md', 'README.md', 'CONTRIBUTING.md', 'SECURITY.md', '.gitignore',
    '.editorconfig', 'docs/PRODUCT_REQUIREMENTS.md', 'docs/ARCHITECTURE.md',
    'docs/ROADMAP.md', 'docs/PROJECT_STATUS.md', 'docs/TESTING_STRATEGY.md',
    'docs/DEVELOPMENT_WORKFLOW.md', 'docs/DECISION_LOG.md',
    'docs/DEPLOYMENT_WORKFLOW.md', 'docs/KNOWN_ISSUES.md',
)
TEXT_SUFFIXES = {'.md', '.txt', '.py', '.yml', '.yaml', '.json', '.toml'}
SECRET = re.compile(
    r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----'
    r'|gh[pousr]_[A-Za-z0-9]{36,}'
    r'|github_pat_[A-Za-z0-9_]{40,}'
    r'|AKIA[0-9A-Z]{16}'
)
LOCAL_LINK = re.compile(r'\[[^\]\n]*\]\((<[^>\n]+>|[^\s)]+)(?:\s+"[^"]*")?\)')


def check_repository(root: Path, names: list[str]) -> list[str]:
    """Check selected repository files, returning redacted diagnostic strings."""
    root = root.resolve()
    errors = []
    for name in REQUIRED_FILES:
        path = root / name
        if not path.is_file():
            errors.append(f'{name}: required file missing')
        elif not path.read_bytes().strip():
            errors.append(f'{name}: empty required file')
    for name in sorted(set(names)):
        path = root / name
        if not path.resolve().is_relative_to(root) or path.is_symlink():
            errors.append(f'{name}: symlink or path outside repository')
            continue
        if not path.is_file():
            errors.append(f'{name}: selected file missing')
            continue
        if ((path.name == '.env' or path.name.startswith('.env.'))
                and path.name != '.env.example') or path.suffix in {'.pem', '.key', '.p12', '.pfx'}:
            errors.append(f'{name}: secret-bearing filename is prohibited')
        if path.suffix not in TEXT_SUFFIXES and path.name not in REQUIRED_FILES:
            continue
        try:
            data = path.read_bytes()
            content = data.decode('utf-8')
        except UnicodeDecodeError:
            errors.append(f'{name}: must be UTF-8')
            continue
        if b'\r' in data:
            errors.append(f'{name}: use LF line endings')
        if data and not data.endswith(b'\n'):
            errors.append(f'{name}: missing final newline')
        for number, line in enumerate(content.splitlines(), 1):
            if line.rstrip(' \t') != line:
                errors.append(f'{name}:{number}: trailing whitespace')
            if SECRET.search(line):
                errors.append(f'{name}:{number}: credential indicator (value redacted)')
        if name.startswith('.github/workflows/'):
            for action in re.finditer(r'\buses:\s*[\'"]?([^\s\'"]+)', content):
                value = action.group(1)
                if not value.startswith('./') and not re.fullmatch(r'[^@]+@[0-9a-f]{40}', value):
                    errors.append(f'{name}: external action requires immutable SHA')
        if path.suffix == '.md':
            for match in LOCAL_LINK.finditer(content):
                target = match.group(1).strip('<>')
                parsed = urlsplit(target)
                if parsed.scheme or parsed.netloc or not parsed.path:
                    continue
                linked = (path.parent / unquote(parsed.path)).resolve()
                if not linked.is_relative_to(root):
                    errors.append(f'{name}: local link outside repository')
                elif not linked.exists():
                    errors.append(f'{name}: missing local link: {parsed.path}')
    return [SECRET.sub('[REDACTED]', error) for error in errors]


def main() -> int:
    root = Path(__file__).resolve().parents[1]
    result = subprocess.run(
        ['git', 'ls-files', '-z', '--cached', '--others', '--exclude-standard'],
        cwd=root, capture_output=True, check=True,
    )
    names = result.stdout.decode('utf-8').strip('\0').split('\0')
    errors = check_repository(root, [name for name in names if name])
    for error in errors:
        print(error, file=sys.stderr)
    print(f'Repository checks: {len(errors)} error(s), {len(names)} selected files')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
