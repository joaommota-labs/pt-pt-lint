# pt-pt-lint agent guide

## Choose tests for a change

Start with `git diff --name-only origin/main...HEAD` for the PR diff and `git status --short` for local work. For a merge commit, compare against its first parent. Check imports and callers with `rg`. If Codebase Memory is available and the call crosses modules, use it to identify indirect callers and verify them in source.

| Changed area or test | Focused check |
| --- | --- |
| `src/cli.test.mjs` | `npm run test -- src/cli.test.mjs` |
| `src/hook.test.mjs` | `npm run test -- src/hook.test.mjs` |
| `src/lint.test.mjs` | `npm run test -- src/lint.test.mjs` |

Run the full `npm run test:coverage` check for changes that affect shared behavior, dependency versions, or test configuration.
Inspect the existing coverage output for changed files and branches. The full-suite report aggregates coverage across tests.
Use the existing integration or end-to-end gates for behavior that crosses service, data, or UI boundaries.
