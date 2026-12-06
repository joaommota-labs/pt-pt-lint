# @joaommotawork/pt-pt-lint

## 0.1.1

### Patch Changes

- b08b2af: The GitHub Action no longer evaluates its `args` input as shell script: it is split on spaces and new lines, with no shell expansion (patterns are Git pathspecs), and shell syntax such as quotes, `$`, `~` or braces makes the step fail. The CLI now exits with 2 when a given path or pattern matches no file (in a Git repository, no tracked file), instead of reporting success without checking anything. The mirror publication refuses to move the moving tag back to an older commit or onto content that differs from the existing fixed tag.
- 958ae03: The pre-commit script now fails when the commit would still take text with fixable forms: a file with other unstaged changes, or a `git commit <file>`, where it fixes the file and asks you to commit again. It leaves staged symlinks alone and also checks a symlink that became a file. `--fix` never writes through a symlink or a linked folder; it still checks those files and says so when they need a fix.

## 0.1.0

### Minor Changes

- fc78fec: New package: checks and fixes European Portuguese (AO90) text, flagging Brazilian Portuguese and pre-1990 spellings, with a CLI, a GitHub Action and Claude Code hooks.

### Patch Changes

- 6779fb0: The GitHub Action now sets up Node with `actions/setup-node` v7, without package manager caching. Each mirror publication also creates a fixed `v1-<short sha>` tag to pin to.
- 8688a33: README: the Lefthook recipe for the installed package now only checks the staged files. With `--fix` and `stage_fixed: true`, committing `a[bc].md` could stage the pending changes of `ab.md`; use the remote script to fix in the commit.
- 0b94cd4: Take staged file names literally in the Lefthook pre-commit script: a name such as `a[bc].md` no longer makes the fix touch or stage `ab.md`, and a name starting with `-` is no longer read as an option. The CLI accepts `--`, after which the paths are literal.
- 411b704: Fix the Lefthook pre-commit script and the CLI failing on Windows with `spawnSync git ENAMETOOLONG` when thousands of files are staged (a merge commit): the staged file list no longer reaches git as arguments, and `git ls-files` is asked in several calls when the paths would overflow one command line.
- 1e8c5e2: The GitHub Action pins `actions/setup-node` to a commit (v7.2.0), so a moved upstream tag cannot change what a pinned `pt-pt-lint` release runs.
