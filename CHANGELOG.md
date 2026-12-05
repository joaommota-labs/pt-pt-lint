# @joaommotawork/pt-pt-lint

## 0.1.0

### Minor Changes

- fc78fec: New package: checks and fixes European Portuguese (AO90) text, flagging Brazilian Portuguese and pre-1990 spellings, with a CLI, a GitHub Action and Claude Code hooks.

### Patch Changes

- 6779fb0: The GitHub Action now sets up Node with `actions/setup-node` v7, without package manager caching. Each mirror publication also creates a fixed `v1-<short sha>` tag to pin to.
- 8688a33: README: the Lefthook recipe for the installed package now only checks the staged files. With `--fix` and `stage_fixed: true`, committing `a[bc].md` could stage the pending changes of `ab.md`; use the remote script to fix in the commit.
- 0b94cd4: Take staged file names literally in the Lefthook pre-commit script: a name such as `a[bc].md` no longer makes the fix touch or stage `ab.md`, and a name starting with `-` is no longer read as an option. The CLI accepts `--`, after which the paths are literal.
- 411b704: Fix the Lefthook pre-commit script and the CLI failing on Windows with `spawnSync git ENAMETOOLONG` when thousands of files are staged (a merge commit): the staged file list no longer reaches git as arguments, and `git ls-files` is asked in several calls when the paths would overflow one command line.
- 1e8c5e2: The GitHub Action pins `actions/setup-node` to a commit (v7.2.0), so a moved upstream tag cannot change what a pinned `pt-pt-lint` release runs.
