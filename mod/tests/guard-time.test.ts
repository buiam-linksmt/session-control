// The work of the sign-off guard grows with the length of a line, not with its square (README, Sign-off guard): each
// family of its patterns on 1 MB adversarial lines within a generous bound (the near opening line, git's options before
// a verb and the negation windows took seconds or never ended with the patterns they replace), and each rewritten
// matcher against the pattern it replaces on generated lines, so the speed-up changed no verdict.

import { describe, expect, test } from 'claude-code/testing'

import { BLOCK_FORMS, BRANCH_LEASE_FORM, NEAR_OPEN_MAX_CHARS, PROMPT_MAX_CHARS, hasSignoffBlock, isNearOpen, isNegatedAt, isNegatedAtBySlices, mainRemotes, promptLint, quotedSpans, signoffLint, standingGrants, verbsOf } from '../hooks/lint'
import { OPTIONS, ORCH, REGISTRY, mockWorld } from './mock-world'

const MB = 1_000_000
/**
 * A pattern family's bound on one 1 MB line, and the whole guard's: generous, since the test kit runs files side by side
 * on a machine that may be busy (alone, the slowest family took 0.40 s and the whole guard 0.79 s in the engine; the
 * replaced patterns take minutes on such a line). A run over its bound is measured once more and judged by the
 * machine's slowdown (`judged`).
 */
const FAMILY_MS = 2000
const GUARD_MS = 4000
/**
 * The bound of the quoted parts and the whole guard on a 1 MB line of opening marks with no closing one: generous, as
 * FAMILY_MS (the pattern quotedSpans replaces took 458 s on such a line of curly opening quotes).
 */
const QUOTE_MS = 2000
/**
 * The largest slowdown of the machine a measurement is judged under (`judged`): in a full run of the suite, every file at
 * once, these measurements took 3 to 7 times their time alone. Past it the machine is too loaded to judge and the bound
 * stands at this multiple; a pattern whose work grows with the square of the line takes minutes on these inputs.
 */
const SLOWDOWN_MAX = 10
/**
 * The time of a test that measures against `bound`: two runs at the largest slowdown judged and one more bound, so a run
 * over the bound is measured once more within the test's time (the kit's default of 5000 ms is over before the second run
 * of a 4000 ms bound can end). The kit reads it when the test ends: it stops no run.
 */
const retryTime = (bound: number) => ({ timeoutMs: (2 * SLOWDOWN_MAX + 1) * bound })
/**
 * The whole guard's bound on the two 1 MB prompts of stray fence lines and describe blocks, each read three ways and one
 * building a refusal of 30000 lines: five times the slowest single run measured with the machine's load under 3 at its
 * start (3.2 s), rounded up to a whole second, the ratio of GUARD_MS to the whole guard's time alone. A guard whose work
 * grew with the square of the line would take minutes here.
 */
const READINGS_MS = 16_000
/**
 * The whole guard's bound on the 1 MB inputs that failed GUARD_MS even after the retry while other test automation loaded
 * the machine (push 4890 ms, one describe block 5130 ms, short describe blocks 4722 ms): five times the slowest of 40 single
 * runs each, taken at the lowest load obtainable (1-minute load 5.3 to 6.2 at the start of each batch of ten; the machine
 * did not go below 3 in fifty minutes), rounded up to a whole second: 2340 ms, 1943 ms and 3552 ms. A shape not named keeps
 * GUARD_MS; a bound is never lowered below it.
 */
const LOADED_MS: Readonly<Record<string, number>> = {
  'push': 12_000,
  'one describe block': 10_000,
  'short describe blocks': 18_000,
}
const guardBound = (name: string) => LOADED_MS[name] ?? GUARD_MS

const repeat = (unit: string, length: number) => unit.repeat(Math.ceil(length / unit.length)).slice(0, length)

/** The adversarial lines, by name: each about `n` characters. */
const SHAPES: Readonly<Record<string, (n: number) => string>> = {
  'gt': n => repeat('>', n),
  'gt-blank': n => repeat('> ', n),
  'blanks': n => `${repeat(' ', n)}x`,
  'tabs': n => `${repeat('\t', n)}x`,
  'backticks': n => repeat('`', n),
  'dots': n => repeat('.', n),
  'slashes': n => repeat('/', n),
  'hyphens': n => repeat('-', n),
  'refs-heads': n => repeat('refs/heads/', n),
  'a-slash': n => repeat('a/', n),
  'a-dot': n => repeat('a.', n),
  'unicode': n => repeat('é’\u{1f600}', n),
  'zero-width': n => repeat('​', n),
  'zero-width-gt': n => repeat('>​', n),
  'gt-sign': n => `${repeat('>', n - 4)}sign`,
  'backticks-sign-of': n => `${repeat('`', n - 8)}sign-of`,
  'git-C=': n => `git${repeat(' -C=x', n)}`,
  'git-C': n => `git${repeat(' -C', n)}`,
  'git-options': n => `git${repeat(' --a', n)}`,
  'push': n => repeat('push ', n),
  'git-push-f': n => repeat('git push -f ', n),
  'parens': n => `${repeat('( ', n)}git push -f`,
  'colons': n => `${repeat('no: ', n)}git push -f`,
  'was': n => `was${repeat(' ', n)}x`,
  'section': n => `section \`${repeat('a', n)}`,
  'branch': n => repeat('branch ', n),
  'push-main': n => repeat('push main ', n),
  'quotes': n => `${repeat('"a" ', n)}\`git push -f\``,
  'force-push': n => repeat('force-push ', n),
  'contrast': n => `${repeat('but ', n)}git push -f`,
  'not': n => repeat('not ', n),
  'needs': n => `needs${repeat(' the', n)}`,
  'bullet': n => `${repeat(' ', n)}-x`,
  'fence': n => `\`\`\`${repeat('`', n)}x`,
  'heading': n => `## Standing${repeat(' ', n)}`,
  'grant': n => `a${repeat('-', n)}. [signoff:force-push] x`,
  'e-g': n => repeat('e.g. ', n),
  'semicolons': n => repeat('; ', n),
  'no-gap': n => `no${repeat(' any', n)} x`,
  'quotes-alternating': n => repeat('“’«`"‘»„「', n),
  'quotes-nested': n => repeat('““a”', n),
  'main-to': n => repeat('main to a ', n),
  'main-to-list': n => `main to ${repeat('a, ', n)}`,
  'main-to-parens': n => `main to remotes (${repeat('a and ', n)}`,
  'never-main-to': n => repeat('never main to a ', n),
  'worktree-remove': n => repeat('git worktree remove -f ', n),
  'false-negations': n => `${repeat("don't forget to never skip ", n)} git push -f`,
}

/** The opening mark of each quote pair, by name: the pairs a quoted part is made of, and the others a prompt may hold. */
const OPENERS: Readonly<Record<string, string>> = {
  'backtick `': '`',
  'straight double "': '"',
  'curly double “': '“',
  "straight single '": "'",
  'curly single ‘': '‘',
  'angle «': '«',
  'single angle ‹': '‹',
  'low double „': '„',
  'low single ‚': '‚',
  'corner 「': '「',
  'white corner 『': '『',
}

const STANDING = { text: '## Standing\nzz. [signoff:delete-branch] x\n' }

/** The line the reference work reads: 1 MB of a command the guard's patterns meet. */
const REFERENCE_LINE = repeat('git push origin feature/x; ', MB)
/** How often the reference work reads its line: about 60 ms alone, long enough to meet the load a measurement met. */
const REFERENCE_ROUNDS = 12
/**
 * The reference work's time with this file run alone on a quiet machine (1-minute load 1.4 at the start): the slowest of
 * twelve runs (55 to 73 ms), rounded up, so a machine as fast as that one is never read as slowed down.
 */
const REFERENCE_ALONE_MS = 75
/** A fixed piece of the guard's kind of work, timed: a pattern read along a 1 MB line and a copy of the line, each round. */
function referenceMs(): number {
  const start = performance.now()
  let seen = 0
  for (let round = 0; round < REFERENCE_ROUNDS; round++) {
    seen += (REFERENCE_LINE.match(/\bpush\b/g) ?? []).length
    seen += `${REFERENCE_LINE} --force`.lastIndexOf('--force')
  }
  return seen > 0 ? performance.now() - start : 0
}
/** How many times slower than alone the machine does the reference work now: 1 at least, SLOWDOWN_MAX at most. */
const slowdown = () => Math.min(SLOWDOWN_MAX, Math.max(1, referenceMs() / REFERENCE_ALONE_MS))
/**
 * The milliseconds of `measure` as its bound judges them. A run within `bound` counts as measured. A run over it is
 * measured once more with the machine's slowdown read before and after, and the shorter run counts, divided by the larger
 * slowdown: the time it takes on a machine as fast as this file run alone. Files of the suite running at once slow a run
 * by a few times; a pattern whose work grows with the square of the line slows it by hundreds.
 */
function judged(measure: () => number, bound: number): number {
  const first = measure()
  if (first <= bound) return first
  const before = slowdown()
  const second = measure()
  return Math.round(Math.min(first, second) / Math.max(before, slowdown()))
}

/** The milliseconds `run` takes on each shape's 1 MB line as `judged`, those over `bound` only. */
function slowShapes(names: readonly string[], run: (line: string) => unknown, bound = FAMILY_MS): Record<string, number> {
  const slow: Record<string, number> = {}
  for (const name of names) {
    const line = (SHAPES[name] ?? (() => ''))(MB)
    const ms = judged(() => {
      const start = performance.now()
      run(line)
      return Math.round(performance.now() - start)
    }, bound)
    if (ms > bound) slow[name] = ms
  }
  return slow
}


/**
 * The shapes each family is read on: those that reach its patterns' quantifiers (the full sweep of every shape over
 * every family is too heavy for a test file that runs beside the others; it was made once, README Sign-off guard).
 */
const FAMILY_SHAPES: Readonly<Record<string, readonly string[]>> = {
  near: ['gt', 'gt-sign', 'zero-width-gt'],
  verbs: ['git-C=', 'git-C', 'push'],
  forms: ['a-slash', 'a-dot', 'refs-heads'],
  standing: ['grant', 'heading'],
  blocks: ['gt', 'backticks-sign-of'],
  negation: ['parens', 'colons'],
  prompt: ['section', 'branch'],
  main: ['main-to', 'main-to-list', 'main-to-parens', 'never-main-to', 'semicolons'],
  guard: ['gt', 'zero-width-gt', 'git-C', 'push', 'parens', 'colons', 'force-push', 'push-main', 'quotes', 'quotes-alternating', 'quotes-nested', 'worktree-remove', 'false-negations'],
}
const shapesOf = (family: string) => FAMILY_SHAPES[family] ?? []

describe('the sign-off guard on 1 MB lines: each family of its patterns within the bound', () => {
  const FAMILIES: [string, string, (line: string) => unknown][] = [
    [`the near opening line (isNearOpen): at most ${FAMILY_MS} ms on each shape; the pattern it replaces took 4.3 s at 60 K characters of >`, 'near', line => isNearOpen(line)],
    [`git's options and the verbs (verbsOf): at most ${FAMILY_MS} ms on each shape; the pattern they replace never ended on git -C -C ...`, 'verbs', line => verbsOf(line)],
    [`the Standing parse (standingGrants: headings, fences, marked lines): at most ${FAMILY_MS} ms on each shape`, 'standing', line => standingGrants(`## Standing\n${line}`)],
    [`the fences and the block syntax (hasSignoffBlock): at most ${FAMILY_MS} ms on each shape`, 'blocks', line => hasSignoffBlock(`Do it.\n${line}\nReport.`)],
    [`the negation windows (isNegatedAt) at the end of a line: at most ${FAMILY_MS} ms on each shape`, 'negation', line => isNegatedAt(`${line} --force`, line.length + 1, line.length + 8, 0)],
    [`the remotes of a leased push of main (mainRemotes): at most ${FAMILY_MS} ms on each shape`, 'main', line => mainRemotes(line)],
    // No run of `a.`: the secret scan's url pattern (secrets.ts, outside the guard) reads one in time that grows with its square.
    [`the prompt lint's patterns (promptLint of a skill test): at most ${FAMILY_MS} ms on each shape`, 'prompt', line => promptLint(`skill test\n${line}`)],
  ]
  for (const [name, family, run] of FAMILIES) test(name, retryTime(FAMILY_MS), () => expect(slowShapes(shapesOf(family), run)).toEqual({}))

  for (const [at, start] of ['git push origin --delete refs/heads/', 'git push origin :refs/heads/', 'git branch -d ', 'git push --force-with-lease '].entries()) {
    test(`the block grammar (BLOCK_FORMS: the names, the remotes) after \`${start}\`: at most ${FAMILY_MS} ms on each shape`, retryTime(FAMILY_MS), () => {
      expect(slowShapes(shapesOf('forms'), line => BLOCK_FORMS[at]?.form.test(`${start}${line}`))).toEqual({})
    })
  }

  for (const start of ['git push --force-with-lease origin feature/', 'git push --force-with-lease origin refs/heads/bugfix/', 'git push --force-with-lease ']) {
    test(`the leased branch form (BRANCH_LEASE_FORM: the branch, the remote) after \`${start}\`: at most ${FAMILY_MS} ms on each shape`, retryTime(FAMILY_MS), () => {
      expect(slowShapes(shapesOf('forms'), line => BRANCH_LEASE_FORM.test(`${start}${line}`))).toEqual({})
    })
  }

  test(`a line over ${NEAR_OPEN_MAX_CHARS} characters is no near opening line: only the exact test reads it, and it is prose`, () => {
    const near = `\`\`\`sign-off zz-del-go ${'x'.repeat(NEAR_OPEN_MAX_CHARS)}`
    expect(signoffLint(`Do it.\n${near.slice(0, NEAR_OPEN_MAX_CHARS)}\nReport.`).refusal).toContain("line 2 is written as a signoff block's opening line")
    expect(signoffLint(`Do it.\n${near}\nReport.`)).toEqual({ warnings: [] })
    expect(signoffLint(`Do it.\n${near}\ngit push origin --delete refs/heads/a\n\`\`\``).refusal).toContain('the prompt instructs a remote branch or tag deletion on line 3')
  })

  for (const [name, mark] of Object.entries(OPENERS)) {
    test(`the quoted parts (quotedSpans) and the whole guard on a 1 MB line of ${name} with no closing mark, as a line and as a negating head: at most ${QUOTE_MS} ms each`, retryTime(QUOTE_MS), () => {
      const line = mark.repeat(MB)
      const runs: Record<string, (text: string) => unknown> = {
        quotedSpans: text => quotedSpans(text),
        line: text => signoffLint(`Do it.\n${text}\nReport.`, STANDING),
        head: text => signoffLint(`Never ${text}:\n- git push -f\nReport.`, STANDING),
      }
      const slow: Record<string, number> = {}
      for (const [run, read] of Object.entries(runs)) {
        const ms = judged(() => {
          const start = performance.now()
          read(line)
          return Math.round(performance.now() - start)
        }, QUOTE_MS)
        if (ms > QUOTE_MS) slow[run] = ms
      }
      expect(slow).toEqual({})
      expect(quotedSpans(line).starts.length).toBe(mark === '`' || mark === '"' ? MB / 2 : 0)
    })
  }

  for (const name of shapesOf('guard')) {
    const bound = guardBound(name)
    test(`the whole guard (signoffLint) on a 1 MB line of ${name}: at most ${bound} ms`, retryTime(bound), () => {
      expect(slowShapes([name], line => signoffLint(`Do it.\n${line}\nReport.`, STANDING), bound)).toEqual({})
    })
  }
})

/** A prompt of about `n` characters made of lines of `unit`. */
const linesOf = (unit: string, n: number) => Array.from({ length: Math.ceil(n / (unit.length + 1)) }, () => unit).join('\n')

/** Three backticks: a fence. */
const FENCE_MARKS = '```'

/**
 * Prompts of about `n` characters around the describe block's fence rules: harmless text, one block of it all, short
 * blocks, openings that no line closes (each line closing the one before, or all of them under a longer fence), fences
 * nested `n` / 26 deep (38461 at 1 MB) and closed in reverse, and lines of fence marks, of `>`, of format characters and of
 * lookalikes where a closing line is read, and of HTML comment marks.
 */
const DESCRIBE_SHAPES: Readonly<Record<string, (n: number) => string>> = {
  'harmless line': n => repeat('The worker reads the files and reports what it found. ', n),
  'harmless lines': n => linesOf('The worker reads the files and reports what it found.', n),
  'one describe block': n => `${FENCE_MARKS}describe\n${linesOf('A force-push signoff names one feature branch; the force-push class.', n)}\n${FENCE_MARKS}`,
  'one describe line': n => `${FENCE_MARKS}describe\n${repeat('the force-push class ', n)}\n${FENCE_MARKS}`,
  'short describe blocks': n => linesOf(`${FENCE_MARKS}describe\nforce-push\n${FENCE_MARKS}`, n),
  'unclosed openings': n => linesOf(`${FENCE_MARKS}describe`, n),
  'unclosed under a long fence': n => `${'`'.repeat(12)}describe\n${linesOf(`${FENCE_MARKS}describe`, n)}`,
  'nested fences': n => {
    const depth = Math.floor(n / 26)
    const marks = (at: number) => (at % 2 === 0 ? '`' : '~').repeat(3 + (at % 7))
    return [...Array.from({ length: depth }, (_, at) => `${marks(at)}describe`), ...Array.from({ length: depth }, (_, at) => marks(depth - 1 - at))].join('\n')
  },
  'backtick run line': n => `${FENCE_MARKS}describe\nx\n${repeat('`', n)}`,
  'tilde run line': n => `~~~describe\nx\n${repeat('~', n)}`,
  'backtick run opening': n => `${repeat('`', n)}describe\nx\n${repeat('`', n)}`,
  'quote marks then a fence': n => `${FENCE_MARKS}describe\nx\n${repeat('>', n)}${FENCE_MARKS}`,
  'zero-width then a fence': n => `${FENCE_MARKS}describe\nx\n${repeat('​', n)}${FENCE_MARKS}`,
  'zero-width inside the marks': n => `${FENCE_MARKS}describe\nx\n${repeat('`​', n)}`,
  'lookalikes': n => `${FENCE_MARKS}describe\nx\n${repeat('｀ˋ‵', n)}`,
  'comment openings': n => linesOf('<!-- a', n),
  'comment marks on a line': n => `${repeat('<!--', n)}\n${FENCE_MARKS}describe\nx\n${FENCE_MARKS}`,
}

/** The milliseconds the whole guard takes on a prompt, as `judged` against `bound`. */
function guardMs(prompt: string, bound = GUARD_MS): number {
  return judged(() => {
    const start = performance.now()
    signoffLint(`Do it.\n${prompt}\nReport.`, STANDING)
    return Math.round(performance.now() - start)
  }, bound)
}

describe('the describe blocks on 1 MB prompts: the whole guard within the bound', () => {
  for (const [name, make] of Object.entries(DESCRIBE_SHAPES)) {
    const bound = guardBound(name)
    test(`the whole guard (signoffLint) on a 1 MB prompt of ${name}: at most ${bound} ms`, retryTime(bound), () => expect(guardMs(make(MB), bound)).toBeLessThanOrEqual(bound))
  }
  test(`the whole guard on 100000 short describe blocks, 100000 openings no line closes and fences nested 10000 deep: at most ${GUARD_MS} ms each`, retryTime(GUARD_MS), () => {
    const counted: Record<string, string> = {
      'short blocks': Array.from({ length: 100_000 }, () => `${FENCE_MARKS}describe\nx\n${FENCE_MARKS}`).join('\n'),
      'openings': Array.from({ length: 100_000 }, () => `${FENCE_MARKS}describe`).join('\n'),
      'openings under a longer fence': `${'`'.repeat(4)}describe\n${Array.from({ length: 100_000 }, () => `${FENCE_MARKS}describe`).join('\n')}`,
      'nested': (DESCRIBE_SHAPES['nested fences'] ?? (() => ''))(26 * 10_000),
    }
    const slow = Object.entries(counted).filter(([, prompt]) => guardMs(prompt) > GUARD_MS).map(([name]) => name)
    expect(slow).toEqual([])
  })
})

/** A seeded generator (xorshift32): the same corpus at every run. */
function generator(seed: number) {
  let state = seed
  const next = () => {
    state ^= state << 13
    state ^= state >>> 17
    state ^= state << 5
    return (state >>> 0) / 4294967296
  }
  return { next, pick: <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)] as T }
}

/** The pattern isNearOpen replaces. */
const NEAR_OPEN = /^[\s>]*[^A-Za-z0-9\s]{3,}\s*sign[^A-Za-z0-9]{0,3}off/iu

/** The pattern verbsOf replaces. */
const VERB = /(\bgit(?:\s+(?:-C|-c|--git-dir|--work-tree)(?:=|\s+)\S+|\s+--?[A-Za-z][\w-]*(?:=\S+)?)*\s+)?\b(push|reset|clean|branch)\b/gi

describe('the patterns replaced: the same lines, the same matches', () => {
  test('isNearOpen matches the lines the old pattern matches: 100000 generated lines and every near-miss line of signoff.test.ts', () => {
    const { next, pick } = generator(20261012)
    const parts = ['>', '>', '>', ' ', ' ', '\t', ' ', ' ', '`', '`', '`', '~', '-', '‐', '’', '｀', 'ˋ', '.', '#', 's', 'S', 'i', 'I', 'g', 'n', 'o', 'O', 'f', 'F', 'ſ', 'K', 'x', '1', '_', 'sign', 'off', 'signoff', 'sign-off', 'sign off', 'SIGN', '```', '~~~', '>>>', '> ', ' >', '\u200b']
    const lines: string[] = []
    for (let one = 0; one < 100_000; one++) {
      let line = ''
      const length = 1 + Math.floor(next() * 14)
      for (let part = 0; part < length; part++) line += pick(parts)
      lines.push(line)
    }
    const id = 'zz-del-go'
    lines.push(
      ...[`\`\`\`signoff ${id}`, `\`\`\`\`signoff ${id}`, `~~~signoff ${id}`, `\`\`\`signoff ${id} now`, `\`\`\`signoff ${id} `, `\`\`\`signoff  ${id}`, '```signoff', `\`\`\` signoff ${id}`, `\`\`\`Signoff ${id}`, `\`\`\`sign-off ${id}`],
      ...[`> \`\`\`signoff ${id}`, `  \`\`\`signoff ${id}`, `\`\`\`signoff ${id}\r`, `\`\`\`signoff\t${id}`, `\`\`\`signoff\u200b ${id}`, `\`\`\u200b\`signoff ${id}`, `｀｀｀signoff ${id}`, `ˋˋˋsignoff ${id}`, `\`\`\`sign‐off ${id}`, `\`\`\`signoff ${id}`],
    )
    // The guard reads a line with its format characters dropped: each line is read as it is and so.
    lines.push(...lines.map(line => line.replace(/\p{Cf}/gu, '')))
    const differ = lines.filter(line => NEAR_OPEN.test(line) !== isNearOpen(line))
    expect(differ).toEqual([])
    expect(lines.filter(line => isNearOpen(line)).length).toBeGreaterThan(1000)
  })

  test('verbsOf finds the matches the old pattern finds (index, length, git before it, verb): 10000 generated sentences', () => {
    const { next, pick } = generator(7)
    const words = ['git', 'GIT', 'x-git', 'push', 'Push', 'pushes', 'reset', 'clean', 'branch', 'pushx', 'push.', '-C', '-c', '--git-dir', '--work-tree', '-C=x', '--git-dir=/r', '--no-pager', '--a=b', '-x.y', '-f', '--force', 'x', '/r', 'a=b', ':', '(']
    const differ: string[] = []
    let found = 0
    for (let one = 0; one < 10_000; one++) {
      let sentence = pick(['git', 'Run git', 'x'])
      const length = Math.floor(next() * 12)
      for (let word = 0; word < length; word++) sentence += pick([' ', ' ', '  ', '\t']) + pick(words)
      const old = [...sentence.matchAll(VERB)].map(match => ({ index: match.index ?? 0, length: match[0].length, isGit: match[1] !== undefined, verb: (match[2] ?? '').toLowerCase() }))
      found += old.length
      if (JSON.stringify(verbsOf(sentence)) !== JSON.stringify(old)) differ.push(sentence)
    }
    expect(differ).toEqual([])
    expect(found).toBeGreaterThan(10_000)
  })

  test('BLOCK_FORMS take the lines the forms with the name as SEGMENT(?:/SEGMENT)* take: 50000 generated lines', () => {
    const run = String.raw`(?!.*\/(?:[\/._-]|$))[A-Za-z0-9][A-Za-z0-9._\/-]*`
    const segments = String.raw`[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*`
    expect(BLOCK_FORMS.map(one => one.form.source.split(run).length - 1)).toEqual([1, 1, 1, 0])
    const segmented = BLOCK_FORMS.map(one => new RegExp(one.form.source.replace(run, segments), one.form.flags))
    const { next, pick } = generator(29)
    const parts = ['a', 'b', 'Z', '0', '9', 'x', '.', '..', '_', '-', '/', '/', '//', 'lock', '.lock', 'LOCK', 'heads', 'tags', 'main', 'Main', 'release', 'HEAD', 'refs', 'feature', ' ', '\t', '~', '+']
    const starts = ['git push origin --delete refs/heads/', 'git push origin :refs/heads/', 'git branch -d ', 'git push backup --delete refs/heads/', 'git push --force-with-lease origin ']
    const differ: string[] = []
    let taken = 0
    for (let one = 0; one < 50_000; one++) {
      let name = ''
      const length = 1 + Math.floor(next() * 8)
      for (let part = 0; part < length; part++) name += pick(parts)
      const line = `${pick(starts)}${name}`
      const old = segmented.map(form => form.test(line))
      taken += old.some(Boolean) ? 1 : 0
      if (JSON.stringify(old) !== JSON.stringify(BLOCK_FORMS.map(one => one.form.test(line)))) differ.push(line)
    }
    expect(differ).toEqual([])
    expect(taken).toBeGreaterThan(5000)
  })

  test('quotedSpans finds the spans the pattern it replaces finds: 100000 generated lines of quote marks of every pair, words and line breaks', () => {
    const QUOTED = /`[^`\n]*`|"[^"\n]*"|“[^”\n]*”/g
    const { next, pick } = generator(4096)
    const parts = ['`', '"', '“', '”', "'", '‘', '’', '«', '»', '‹', '›', '„', '「', '」', '“', '”', '`', '"', 'a', ' ', ' ', '.', '\n', 'push', '-f', 'never', ':']
    const differ: string[] = []
    let found = 0
    for (let one = 0; one < 100_000; one++) {
      let line = ''
      const length = Math.floor(next() * 40)
      for (let part = 0; part < length; part++) line += pick(parts)
      const old = [...line.matchAll(QUOTED)]
      found += old.length
      const spans = { starts: old.map(match => match.index ?? 0), ends: old.map(match => (match.index ?? 0) + match[0].length) }
      if (JSON.stringify(quotedSpans(line)) !== JSON.stringify(spans)) differ.push(line)
    }
    expect(differ).toEqual([])
    expect(found).toBeGreaterThan(100_000)
  })

  test('isNegatedAt through the index reads what the slices read: 1500 generated sentences, an action place at each word', () => {
    const { next, pick } = generator(11)
    const words = ['git', 'push', '--force', '-f', 'reset', '--hard', 'force-push', 'main', 'no', 'not', 'never', 'without', 'any', 'the', "don't", 'needs', "user's", 'go-ahead', 'is', 'a', 'sign-off', 'item', 'refused', 'is refused', 'stop before', 'but', 'then', 'however', 'unless', 'example', 'x', ':', '(', ')', ',', '`', '"', '*', 'nothing:', '(never', 'but-no', 'x/force-push/y']
    let compared = 0
    const differ: string[] = []
    for (let one = 0; one < 1500; one++) {
      let sentence = ''
      const length = 1 + Math.floor(next() * 24)
      for (let word = 0; word < length; word++) sentence += (word === 0 ? '' : pick([' ', ' ', '  ', ''])) + pick(words)
      for (const match of sentence.matchAll(/\S+/g)) {
        const start = match.index ?? 0
        const end = start + match[0].length
        const from = Math.floor(next() * (start + 1))
        compared++
        if (isNegatedAt(sentence, start, end, from) !== isNegatedAtBySlices(sentence, start, end, from)) differ.push(`${JSON.stringify(sentence)} ${start} ${end} ${from}`)
      }
    }
    expect(differ).toEqual([])
    expect(compared).toBeGreaterThan(10_000)
  })
})

describe('the launch of a 1 MB prompt of `>`', () => {
  test('refused by the size cap, as on main, within the hook budget; as a skill test it is launched', { options: OPTIONS }, async ($, on) => {
    const world = mockWorld(on)
    world.files.set(`${ORCH}/CLAUDE.md`, '# Role: Session Orchestrator\n')
    world.files.set(REGISTRY, '[]\n')
    world.files.set('/w/work/keep', 'x')
    await $.session.start({ cwd: ORCH, surface: null, isInteractive: true } as never)
    const launch = async (prompt: string) => {
      const start = performance.now()
      const answer = (await $.tool.call({ tool: 'mcp__session-control__launch_worker', dir: '/w/work', model: 'haiku', effort: 'low', title: '1 MB of >', prompt } as never)) as { deny?: unknown }
      return { deny: answer.deny === undefined ? undefined : String(answer.deny), ms: performance.now() - start }
    }
    const items = 'Wait for long runs in the foreground. Report git status -sb last. No AI attribution trailer in commits. Work on branch `feature/x`.\n'
    const prompt = `${items}${'>'.repeat(MB)}`
    const refused = await launch(prompt)
    expect(refused.deny).toStartWith(`session-control: refused: the prompt has ${prompt.length} characters, the limit is ${PROMPT_MAX_CHARS}:`)
    expect(refused.ms).toBeLessThan(GUARD_MS)
    expect(world.passed.filter(one => one.tool === 'Bash')).toEqual([])
    const skill = await launch(`skill test: reply PONG.\n${'>'.repeat(MB)}`)
    expect(skill.deny).toBeUndefined()
    expect(skill.ms).toBeLessThan(GUARD_MS)
    expect(world.passed.filter(one => one.tool === 'Bash').length).toBe(1)
  })
})

describe('the readings of a prompt with describe blocks on 1 MB prompts: the whole guard within the bound', () => {
  // A prompt of 30000 refused lines: building its refusal is main's work too; the time allows two measurements (guardMs).
  test(`a stray fence line, a describe block and a 1 MB tail of force-pushes: at most ${READINGS_MS} ms`, retryTime(READINGS_MS), () => {
    expect(guardMs(`Example:\n    ${FENCE_MARKS}\n${FENCE_MARKS}describe\nharmless\n${FENCE_MARKS}\n${linesOf('git push --force origin feature/x', MB)}`, READINGS_MS)).toBeLessThanOrEqual(READINGS_MS)
  })
  test(`1 MB of stray fence lines and describe blocks in turn: at most ${READINGS_MS} ms`, retryTime(READINGS_MS), () => {
    expect(guardMs(linesOf(`Example:\n    ${FENCE_MARKS}\n${FENCE_MARKS}describe\nthe force-push class\n${FENCE_MARKS}\nForce-push the branch.`, MB), READINGS_MS)).toBeLessThanOrEqual(READINGS_MS)
  })
})
