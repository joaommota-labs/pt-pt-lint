import {execFileSync} from 'node:child_process'
import {run as runCli} from './cli.mjs'
import {loadConfig} from './config.mjs'
import {isCheckedPath, isCheckedText} from './files.mjs'
import {lintText} from './lint.mjs'

const names = output => output.split('\0').filter(Boolean)

// `git commit <paths>` runs the hook on a temporary index with this name.
const PARTIAL_COMMIT_INDEX = /(^|[\\/])next-index-\d+\.lock$/

/** Staged regular files. Symlinks (mode 120000) and submodules hold no text of their own. */
function stagedFiles(git) {
  // Raw records come in pairs: ":oldmode newmode oldsha newsha status", then the path.
  const fields = names(
    git(['diff', '--cached', '--raw', '--no-renames', '--diff-filter=AMT', '-z']),
  )
  const files = []
  for (let i = 0; i < fields.length; i += 2) {
    if (fields[i].split(' ')[1].startsWith('100')) files.push(fields[i + 1])
  }
  return files
}

/**
 * Pre-commit step: fixes the Portuguese of the staged files, stages what the fix changed and
 * returns the exit code of the check (1 when something fixable is left, in the working tree or
 * in what is about to be committed).
 *
 * The file list never reaches git as arguments: a merge commit stages thousands of files and
 * Windows refuses a command line over 32,767 characters (`spawnSync git ENAMETOOLONG`). Git
 * lists the changes itself and receives the paths to stage through stdin. Staged names are
 * always taken literally: they may look like an option (`-notes.md`) or a pattern (`a[bc].md`).
 *
 * @param {Parameters<typeof runCli>[1]} io
 * @param {{git?: (args: string[], input?: string) => string, run?: typeof runCli}} [options]
 * @returns {Promise<number>}
 */
export async function fixStaged(io, options = {}) {
  const git =
    options.git ??
    ((args, input) =>
      execFileSync('git', args, {
        cwd: io.cwd,
        encoding: 'utf8',
        input,
        maxBuffer: 256 * 1024 * 1024,
      }))
  const run = options.run ?? runCli

  const staged = stagedFiles(git)
  if (staged.length === 0) return 0
  const isStaged = new Set(staged)
  const unstaged = () =>
    names(git(['diff', '--name-only', '-z'])).filter(file => isStaged.has(file))

  const unstagedBefore = new Set(unstaged())
  const code = await run(['--fix', '--', ...staged], io)
  if (code === 2) return code
  // Stage only what the fix changed; changes that were already outside the index stay outside.
  const fixed = unstaged().filter(file => !unstagedBefore.has(file))
  if (fixed.length > 0 && PARTIAL_COMMIT_INDEX.test(io.env.GIT_INDEX_FILE ?? '')) {
    // Staging here would only reach the temporary index and leave the real one with the old text.
    io.writeErr(
      'pt-pt-lint: neste commit de ficheiros indicados, as correções ficaram por pôr em stage. Revê-as e repete o commit.\n',
    )
    return 1
  }
  if (fixed.length > 0) {
    git(
      ['--literal-pathspecs', 'add', '--pathspec-from-file=-', '--pathspec-file-nul'],
      fixed.map(file => `${file}\0`).join(''),
    )
  }
  const stale = staleInIndex(io.cwd, [...unstagedBefore], git)
  for (const file of stale) {
    io.writeErr(
      `pt-pt-lint: ${file}: o texto em stage ainda tem formas corrigíveis. Põe a correção em stage (git add -p) e repete o commit.\n`,
    )
  }
  return stale.length > 0 ? 1 : code
}

/** Files with changes outside the index are not staged by the fix: checks the text that is. */
function staleInIndex(cwd, files, git) {
  const config = loadConfig(cwd)
  // Only the name comes from the working tree: the file there may be gone or no longer text.
  return files.filter(file => {
    if (!isCheckedPath(cwd, file, config)) return false
    const text = git(['cat-file', 'blob', `:0:${file}`])
    return (
      isCheckedText(text) && lintText(text, {path: file, config}).some(finding => finding.fixable)
    )
  })
}
