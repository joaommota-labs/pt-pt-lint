// pt-pt-lint-disable-file: fixtures quote Brazilian forms on purpose.
import {spawnSync} from 'node:child_process'
import {chmodSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {afterEach, describe, expect, it} from 'vitest'
import {fixStaged} from './staged.mjs'
import {collector, tempTree} from './test-helpers.mjs'

// Windows refuses a command line over 32,767 characters (spawnSync git ENAMETOOLONG).
const WINDOWS_COMMAND_LINE_LIMIT = 32_767
const commandLineLength = args => ['git', ...args].join(' ').length

const roots = []
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, {recursive: true, force: true})
})

function repo(files) {
  const root = tempTree(files)
  roots.push(root)
  const git = (...args) => {
    const result = spawnSync('git', args, {cwd: root, encoding: 'utf8'})
    expect(result.stderr).toBe('')
    return result.stdout
  }
  git('init', '-q')
  git('config', 'core.autocrlf', 'false')
  return {root, git, read: file => readFileSync(path.join(root, file), 'utf8')}
}

function io(cwd) {
  const out = collector()
  return {
    out,
    cwd,
    env: {},
    stdin: async () => '',
    writeOut: out.write,
    writeErr: out.write,
  }
}

const identity = ['-c', 'user.name=Test', '-c', 'user.email=test@example.com']
const unsigned = ['-c', 'commit.gpgsign=false']
const noHooks = ['-c', 'core.hooksPath=no-hooks']
const hookScript = fileURLToPath(new URL('../.lefthook/pre-commit/pt-pt-lint.mjs', import.meta.url))

describe('fixStaged', () => {
  it('does nothing without staged files', async () => {
    const {root} = repo({'a.md': 'O usuário não abriu.\n'})
    const streams = io(root)
    expect(await fixStaged(streams)).toBe(0)
    expect(streams.out.text()).toBe('')
  })

  it('fixes the staged files and stages only what the fix changed', async () => {
    const {root, git, read} = repo({
      'fixed.md': 'O usuário não abriu.\n',
      'partly staged.md': 'O usuário não abriu.\n',
      'clean.md': 'Não há nada.\n',
      'unstaged.md': 'O usuário não abriu.\n',
    })
    git('add', 'fixed.md', 'partly staged.md', 'clean.md')
    writeFileSync(path.join(root, 'partly staged.md'), 'O usuário não abriu.\n\nPor acabar.\n')
    const streams = io(root)

    // The commit would still take the old text of the partly staged file.
    expect(await fixStaged(streams)).toBe(1)
    expect(streams.out.text()).toContain('partly staged.md: o texto em stage')

    expect(read('fixed.md')).toBe('O utilizador não abriu.\n')
    expect(git('show', ':fixed.md')).toBe('O utilizador não abriu.\n')
    // It already had changes outside the index: the fix stays in the working tree.
    expect(read('partly staged.md')).toBe('O utilizador não abriu.\n\nPor acabar.\n')
    expect(git('show', ':partly staged.md')).toBe('O usuário não abriu.\n')
    expect(read('unstaged.md')).toBe('O usuário não abriu.\n')
    expect(git('diff', '--cached', '--name-only').trim().split('\n').sort()).toEqual([
      'clean.md',
      'fixed.md',
      'partly staged.md',
    ])
  })

  it('takes staged file names literally, not as git patterns', async () => {
    // As a pattern, a[bc].md also matches ab.md.
    const {root, git, read} = repo({
      'ab.md': 'O usuário não abriu.\n',
      'a[bc].md': 'O usuário não abriu.\n',
    })
    git('add', 'ab.md')
    git(...identity, ...unsigned, ...noHooks, 'commit', '-qm', 'base')
    git('--literal-pathspecs', 'add', 'a[bc].md')
    writeFileSync(path.join(root, 'ab.md'), 'O usuário não abriu.\n\nPor acabar.\n')

    expect(await fixStaged(io(root))).toBe(0)

    expect(git('show', ':a[bc].md')).toBe('O utilizador não abriu.\n')
    expect(read('ab.md')).toBe('O usuário não abriu.\n\nPor acabar.\n')
    expect(git('show', ':ab.md')).toBe('O usuário não abriu.\n')
  })

  it('takes a staged file whose name starts with a dash as a file, not an option', async () => {
    const {root, git} = repo({'-notas.md': 'O usuário não abriu.\n'})
    git('add', '--', '-notas.md')

    expect(await fixStaged(io(root))).toBe(0)

    expect(git('show', ':-notas.md')).toBe('O utilizador não abriu.\n')
  })

  it('accepts a partly staged file whose staged text is clean', async () => {
    const {root, git} = repo({'a.md': 'Não há nada.\n', 'b.md': 'O usuário não abriu.\n'})
    writeFileSync(path.join(root, '.pt-pt-lint.json'), '{"ignore": ["b.md"]}')
    git('add', 'a.md', 'b.md')
    writeFileSync(path.join(root, 'a.md'), 'Não há nada.\n\nO usuário não abriu.\n')
    writeFileSync(path.join(root, 'b.md'), 'O usuário não abriu.\n\nPor acabar.\n')

    expect(await fixStaged(io(root))).toBe(0)

    expect(git('show', ':a.md')).toBe('Não há nada.\n')
  })

  it('checks the staged text whatever happened to the file since', async () => {
    const text = 'O usuário não abriu.\n'
    const {root, git} = repo({'gone.md': text, 'big.md': text})
    git('add', 'gone.md', 'big.md')
    rmSync(path.join(root, 'gone.md'))
    writeFileSync(path.join(root, 'big.md'), 'Não há nada.\n'.repeat(100_000))
    const streams = io(root)

    expect(await fixStaged(streams)).toBe(1)

    expect(streams.out.text()).toContain('gone.md: o texto em stage')
    expect(streams.out.text()).toContain('big.md: o texto em stage')
  })

  it('leaves staged symlinks alone and fixes a symlink that became a file', async () => {
    const {root, git, read} = repo({'link.md': 'O usuário não abriu.', 'was-link.md': 'x'})
    git('config', 'core.symlinks', 'false')
    const asLink = file => {
      const blob = git('hash-object', '-w', file).trim()
      git('update-index', '--add', '--cacheinfo', `120000,${blob},${file}`)
    }
    asLink('was-link.md')
    git(...identity, ...unsigned, ...noHooks, 'commit', '-qm', 'base')
    asLink('link.md')
    writeFileSync(path.join(root, 'was-link.md'), 'O usuário não abriu.\n')
    const blob = git('hash-object', '-w', 'was-link.md').trim()
    git('update-index', '--cacheinfo', `100644,${blob},was-link.md`)

    expect(await fixStaged(io(root))).toBe(0)

    expect(read('link.md')).toBe('O usuário não abriu.')
    expect(git('show', ':was-link.md')).toBe('O utilizador não abriu.\n')
  })

  // `git commit <file>` runs the hook on a temporary index, so staging there would leave the
  // real index with the old text. Real Git, Node and hook processes: slow on a busy machine.
  it('stops a commit of named files after fixing it', {timeout: 60_000}, () => {
    const {root, git, read} = repo({'a.md': 'Não há nada.\n'})
    git('add', 'a.md')
    git(...identity, ...unsigned, ...noHooks, 'commit', '-qm', 'base')
    git('config', 'core.hooksPath', '.git/hooks')
    const hook = path.join(root, '.git/hooks/pre-commit')
    writeFileSync(hook, `#!/bin/sh\nexec node "${hookScript.replaceAll('\\', '/')}"\n`)
    chmodSync(hook, 0o755)
    writeFileSync(path.join(root, 'a.md'), 'O usuário não abriu.\n')
    const commit = () =>
      spawnSync('git', [...identity, ...unsigned, 'commit', '-qm', 'next', '--', 'a.md'], {
        cwd: root,
        encoding: 'utf8',
      })

    const first = commit()
    expect(first.status).toBe(1)
    expect(first.stdout + first.stderr).toContain('repete o commit')
    expect(read('a.md')).toBe('O utilizador não abriu.\n')
    expect(git('show', 'HEAD:a.md')).toBe('Não há nada.\n')

    expect(commit().status).toBe(0)
    expect(git('show', 'HEAD:a.md')).toBe('O utilizador não abriu.\n')
    expect(git('status', '--porcelain', '--untracked-files=no')).toBe('')
  })

  it('returns the exit code of the check', async () => {
    const {root, git} = repo({'a.md': 'Não abriu a tela.\n', 'b.md': 'Abra o arquivo.\n'})
    git('add', 'a.md')
    expect(await fixStaged(io(root))).toBe(0)
    git('add', 'b.md')
    const run = async argv => (argv.includes('b.md') ? 1 : 0)
    expect(await fixStaged(io(root), {run})).toBe(1)
  })

  it('stages nothing after a usage or config error, or on a temporary index', async () => {
    const calls = []
    let ran = false
    const git = args => {
      calls.push(args)
      if (args.includes('--cached')) return ':100644 100644 a b M\0a.md\0'
      return ran ? 'a.md\0' : ''
    }
    const run = code => async () => {
      ran = true
      return code
    }
    expect(await fixStaged(io('.'), {git, run: run(2)})).toBe(2)

    ran = false
    const streams = {...io('.'), env: {GIT_INDEX_FILE: 'C:\\repo\\.git\\next-index-42.lock'}}
    expect(await fixStaged(streams, {git, run: run(0)})).toBe(1)

    expect(streams.out.text()).toContain('repete o commit')
    expect(calls.filter(args => args.includes('add'))).toEqual([])
  })

  it('never passes the file list to git as arguments, however many files are staged', async () => {
    const staged = Array.from(
      {length: 5000},
      (_, i) => `apps/web/app/[locale]/portal/section-${i}/components/a file-${i}.md`,
    )
    expect(commandLineLength(['add', '--', ...staged])).toBeGreaterThan(WINDOWS_COMMAND_LINE_LIMIT)
    const alreadyUnstaged = staged[1]
    const fixedByRun = [staged[0], staged[4999]]
    const calls = []
    let ran = null
    const git = (args, input) => {
      calls.push({args, input})
      if (args.includes('add')) return ''
      if (args.includes('cat-file')) return 'Não há nada.\n'
      if (args.includes('--cached')) {
        return staged.map(name => `:100644 100644 a b M\0${name}\0`).join('')
      }
      // Unstaged changes: one from before, one outside the commit and, after the fix, the fixed ones.
      const names = [alreadyUnstaged, 'not-staged.md', ...(ran ? fixedByRun : [])]
      return names.map(name => `${name}\0`).join('')
    }
    const run = async argv => {
      ran = argv
      return 1
    }

    expect(await fixStaged(io('.'), {git, run})).toBe(1)

    expect(ran).toEqual(['--fix', '--', ...staged])
    for (const call of calls) expect(commandLineLength(call.args)).toBeLessThan(200)
    expect(calls.map(call => call.args[0])).toEqual([
      'diff',
      'diff',
      'diff',
      '--literal-pathspecs',
      'cat-file',
    ])
    expect(calls[3]).toEqual({
      args: ['--literal-pathspecs', 'add', '--pathspec-from-file=-', '--pathspec-file-nul'],
      input: `${fixedByRun[0]}\0${fixedByRun[1]}\0`,
    })
  })
})
