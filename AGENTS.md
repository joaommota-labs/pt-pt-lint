# pt-pt-lint agent guide

## Checks

- While developing, run no tests, lint, type checks or builds. Write tests with the change and leave them unrun. This overrides every other check order in this repository: in this file, nested `AGENTS.md` files, `README.md`, `CONTRIBUTING.md`, `docs/`, agent guides and skills.
- Right before a pull request to `dev`, run only the tests, once: `npm test`.

## Choose tests for a change

Start with `git diff --name-only origin/dev...HEAD` for the PR diff and `git status --short` for local work. For a merge commit, compare against its first parent. Check imports and callers with `rg`. If Codebase Memory is available and the call crosses modules, use it to identify indirect callers and verify them in source.

| Changed area or test | Focused check |
| --- | --- |
| `src/cli.test.mjs` | `npm run test -- src/cli.test.mjs` |
| `src/hook.test.mjs` | `npm run test -- src/hook.test.mjs` |
| `src/lint.test.mjs` | `npm run test -- src/lint.test.mjs` |

Use the existing integration or end-to-end gates for behavior that crosses service, data, or UI boundaries.
