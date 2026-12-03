# Contributing

Use a fresh cloud checkout of this repository. Phase 0 needs Git and Python 3.12+ only; no package installation, local computer, account credentials or application environment variables are needed for local checks. GitHub writes require the cloud environment's configured GitHub connection. Do not copy tokens into Git configuration.

```sh
git clone https://github.com/giaminh05/PrepTrack.git
cd PrepTrack
git switch -c chore/descriptive-change
python3 -m unittest discover -s tests -v
python3 scripts/check_repository.py
git diff --check
```

The validator checks tracked and nonignored new files; ignored local secret files are not submitted. Read [agent instructions](AGENTS.md) and the [development workflow](docs/DEVELOPMENT_WORKFLOW.md) before changes. Use EditorConfig-compatible UTF-8, LF and a final newline; no trailing whitespace. No formatter ecosystem is selected.

Use meaningful commits such as `docs: clarify requirement approval` or `ci: validate repository links`. Push the feature branch, open a PR against main, attach actual testing evidence and wait for owner approval. For new checkouts, the workflow runs on a GitHub-hosted Ubuntu runner; the Python maintenance scripts do not select the future application language.

When the stack is approved, add pinned runtime/package-manager versions, a lockfile, reproducible install/check/build commands and cloud setup instructions in the same PR. Do not install candidate frameworks merely to keep CI green.
