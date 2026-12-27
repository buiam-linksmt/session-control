// The sign-off guard on the orchestrator's own Bash and PowerShell commands: a git force-push, remote branch or tag
// deletion, mirror or pruning push, reset --hard, forced clean or branch -D is refused (signoffVerdict). Pure: no `$`,
// no I/O; register.tsx hooks `tool.call` for Bash and PowerShell in the orchestrator directory's own session and asks
// signoffVerdict.
//
// It reads the command text that runs, as Bash reads it: a heredoc body that only data sinks, an interpreter or xargs
// read and a quoted plain argument are text; substitutions, a heredoc a shell or an unknown command reads and a
// here-string a shell reads are code (segmentsOf, cutHeredocs, substitutionsOf, feedOf). It is a heuristic against
// slips, not a sandbox or a security boundary: an alias, a script file or a command built at run time is not seen.
// guard-before.ts holds the reading this one replaced; signoffVerdict refuses what either refuses.
import { verdictBefore } from './guard-before'

// ---------------------------------------------------------------- the work one reading may take

/**
 * What is left of the work one reading of a command may take, in units of about a microsecond: a character read again
 * inside another command line, a word of a command looked at. Past it, or past DEEPEST command lines inside one another,
 * the reading ends (Unread), so no command keeps the guard busy for seconds. 20 KB of plain commands take under a fifth of it.
 */
type Work = { left: number }
const WORK = 400_000
const DEEPEST = 20
class Unread extends Error {}

function spend(work: Work, units: number): void {
  work.left -= units
  if (work.left < 0) throw new Unread()
}

// ---------------------------------------------------------------- commands (Bash, PowerShell)

type Word = { text: string; isExpanded: boolean; isQuoted: boolean }
/**
 * A segment's words and output redirections; `isPiped` when a single `|` ends it (its output feeds the next segment),
 * `isSubstitution` when it sits inside a `$(...)`, `hereStrings` the words after a `<<<` (also among its words),
 * `groups` the numbers of the parentheses open around it, outermost first.
 */
type Segment = { words: Word[]; outputs: Word[]; isPiped: boolean; isSubstitution: boolean; hereStrings: string[]; groups: number[] }

/**
 * The words of a command line, split into segments at `;`, `&&`, `||`, `|`, `&`, line breaks and parentheses, with the
 * output redirections of each (`>`, `>>`, `>|`, `&>`, `<>`, a descriptor before them; a duplication such as `2>&1` is
 * none). Quotes go: single quotes keep everything, double quotes and a backslash escape (PowerShell: the backtick)
 * the next character, a line break goes with it. A word that holds `$` or a backtick substitution outside single quotes is marked expanded, one
 * that a quote contributed to is marked quoted.
 *
 * With `isWhole` an expansion stays in its word: a `${...}`, `$(...)`, backtick pair or `<(...)`, a brace or a
 * parenthesis inside a word (PowerShell: a parenthesis among the arguments) splits nothing, and `$'...'` reads as its
 * text. The code inside a `$(...)`, a `<(...)` or a PowerShell parenthesis goes to `inner`.
 */
function segmentsOf(command: string, isPowerShell: boolean, work: Work, isWhole = false, inner: string[] = []): Segment[] {
  const segments: Segment[] = []
  let words: Word[] = []
  let outputs: Word[] = []
  let hereStrings: string[] = []
  let word = ''
  let isWord = false
  let isExpanded = false
  let isQuoted = false
  let pendingOutput = false
  let pendingHere = false
  // Per open parenthesis: whether it opened a `$(...)`.
  const parens: boolean[] = []
  const groups: number[] = []
  let opened = 0
  const escape = isPowerShell ? '`' : '\\'
  const pairs = isWhole ? pairsOf(command, isPowerShell, work) : new Map<number, number>()
  const flush = () => {
    if (!isWord) return
    const one = { text: word, isExpanded, isQuoted }
    if (pendingOutput) {
      outputs.push(one)
      pendingOutput = false
    } else {
      words.push(one)
      if (pendingHere) hereStrings.push(word)
    }
    pendingHere = false
    word = ''
    isWord = false
    isExpanded = false
    isQuoted = false
  }
  const endSegment = (isPiped = false) => {
    flush()
    pendingOutput = false
    pendingHere = false
    spend(work, groups.length)
    if (words.length > 0 || outputs.length > 0) segments.push({ words, outputs, isPiped, isSubstitution: parens.includes(true), hereStrings, groups: [...groups] })
    words = []
    outputs = []
    hereStrings = []
  }
  for (let at = 0; at < command.length; at++) {
    const char = command[at] ?? ''
    const next = command[at + 1] ?? ''
    if (char === "'") {
      const end = command.indexOf("'", at + 1)
      const stop = end < 0 ? command.length : end
      word += command.slice(at + 1, stop)
      isWord = true
      isQuoted = true
      at = stop
      // PowerShell doubles a quote inside single quotes.
      if (isPowerShell && command[stop + 1] === "'") word += "'"
      continue
    }
    if (char === '"') {
      isWord = true
      isQuoted = true
      for (at++; at < command.length && command[at] !== '"'; at++) {
        const one = command[at] ?? ''
        if (one === escape && at + 1 < command.length) {
          at++
          if (command[at] !== '\n') word += command[at] ?? ''
          continue
        }
        if (one === '$' || one === '`') isExpanded = true
        const close = pairs.get(at)
        if (close !== undefined) {
          if (one === '(' && (isPowerShell || command[at + 1] !== '(')) inner.push(command.slice(at + 1, close))
          word += command.slice(at, close + 1)
          at = close
          continue
        }
        word += one
      }
      continue
    }
    if (char === escape && next !== '') {
      at++
      // An escaped line break joins its lines.
      if (next === '\n') continue
      word += next
      isWord = true
      continue
    }
    if (char === '#' && !isWord) {
      const end = command.indexOf('\n', at)
      at = end < 0 ? command.length : end - 1
      continue
    }
    if (isWhole && !isPowerShell && char === '$' && (next === "'" || next === '"')) {
      if (next === '"') continue
      const stop = ansiEnd(command, at + 2)
      word += ansiText(command.slice(at + 2, stop))
      isWord = true
      isQuoted = true
      at = stop
      continue
    }
    if (isWhole) {
      const close = pairs.get(at)
      // A parenthesis at the start of a word is a subshell, `$(` and `${` are met at their second character.
      const isInWord = char === '`' || isWord || (char === '(' && (pendingOutput || (isPowerShell && words.length > 0)))
      if (close !== undefined && isInWord) {
        if (char === '(' && (isPowerShell || pendingOutput || /[$<]$/.test(word)) && (isPowerShell || next !== '(')) inner.push(command.slice(at + 1, close))
        if (char !== '(' || command[at - 1] === '$') isExpanded = true
        word += command.slice(at, close + 1)
        isWord = true
        at = close
        continue
      }
      // Bash: a brace groups commands only as a word of its own, or after a function's `()`.
      const isGroup = char === '{' ? (!isWord || word.endsWith(')')) && /^\s?$/.test(next) : !isWord
      if ((char === '{' || char === '}') && !isPowerShell && !isGroup) {
        word += char
        isWord = true
        continue
      }
    }
    if (!isPowerShell && char === '<' && next === '<' && command[at + 2] === '<') {
      // A here-string: the next word is the command's standard input; it stays among the words, as before.
      flush()
      words.push({ text: '<<<', isExpanded: false, isQuoted: false })
      pendingHere = true
      at += 2
      continue
    }
    if (char === '\n' || char === ';' || char === '(' || char === ')' || char === '{' || char === '}' || char === '|' || (char === '&' && next !== '>')) {
      if (char === '&' && command[at - 1] === '>') {
        word += char
        isWord = true
        continue
      }
      const isSubstitutionOpen = char === '(' && word.endsWith('$')
      endSegment(char === '|' && next !== '|')
      if (char === '(') {
        parens.push(isSubstitutionOpen)
        groups.push(++opened)
      }
      if (char === ')') {
        parens.pop()
        groups.pop()
      }
      if ((char === '|' || char === '&') && next === char) at++
      continue
    }
    if (char === '>' || (char === '<' && next === '>') || (char === '&' && next === '>') || (char === '*' && next === '>' && !isWord)) {
      // A descriptor right before (2>, *>) belongs to the operator; a word before it ends.
      if (isWord && !/^\d+$/.test(word)) flush()
      word = ''
      isWord = false
      isExpanded = false
      isQuoted = false
      let op = char
      while (/[>&|*<]/.test(command[at + 1] ?? '') && op.length < 3) op += command[++at] ?? ''
      // A duplication (>&1, >&-, 2>&1) writes no file.
      if (/&$/.test(op) && /[\d-]/.test(command[at + 1] ?? '')) {
        while (/[\d-]/.test(command[at + 1] ?? '')) at++
        continue
      }
      pendingOutput = true
      continue
    }
    if (char === ' ' || char === '\t' || char === '\r') {
      flush()
      continue
    }
    if (char === '$' || char === '`') isExpanded = true
    word += char
    isWord = true
  }
  endSegment()
  return segments
}

/**
 * Where each `(`, each `{` of a `${` and each backtick (Bash) that is closed again closes, by their places in a command.
 * One pass, past quotes, comments and the heredocs inside a `$(...)`, so one left open costs no second look.
 */
function pairsOf(command: string, isPowerShell: boolean, work: Work): Map<number, number> {
  const pairs = new Map<number, number>()
  const open: { char: string; at: number; isArithmetic?: boolean }[] = []
  const pending: { delimiter: string; isTabbed: boolean }[] = []
  const escape = isPowerShell ? '`' : '\\'
  let ticks = 0
  const closeAt = (chars: string, at: number) => {
    // Up to the nearest double quote what is still open inside is left open.
    let index = open.length - 1
    while (index >= 0 && open[index]?.char !== chars && open[index]?.char !== '"') index--
    spend(work, open.length - 1 - index)
    if (open[index]?.char !== chars) return
    for (const one of open.splice(index)) {
      if (one.char === '`') ticks--
      if (one.char === chars) pairs.set(one.at, at)
    }
  }
  for (let at = 0; at < command.length; at++) {
    const char = command[at] ?? ''
    const next = command[at + 1] ?? ''
    const top = open.at(-1)
    const isDouble = top?.char === '"' || (top?.char === '{' && open.at(-2)?.char === '"')
    if (char === escape) at++
    else if (char === '"') {
      if (top?.char === '"') open.pop()
      else open.push({ char, at })
    } else if (char === "'" && !isDouble) {
      const end = !isPowerShell && command[at - 1] === '$' ? ansiEnd(command, at + 1) : command.indexOf("'", at + 1)
      at = end < 0 ? command.length : end
    } else if (char === '`') {
      if (ticks > 0) {
        while (open.at(-1)?.char !== '`') open.pop()
        pairs.set(open.pop()?.at ?? at, at)
        ticks--
      } else {
        open.push({ char, at })
        ticks++
      }
    } else if (char === '{' && command[at - 1] === '$') open.push({ char, at })
    else if (char === '(' && (!isDouble || command[at - 1] === '$')) open.push({ char, at, isArithmetic: top?.isArithmetic === true || next === '(' })
    else if (char === '}') closeAt('{', at)
    else if (char === ')') closeAt('(', at)
    else if (char === '\n') for (const one of pending.splice(0)) at = heredocBody(command, at + 1, one).next - 1
    else if (!isDouble && char === '#' && /^[\s;&|()<>]?$/.test(command[at - 1] ?? '')) {
      const end = command.indexOf('\n', at)
      at = end < 0 ? command.length : end - 1
    } else if (!isPowerShell && !isDouble && char === '<' && next === '<') {
      const found = command[at + 2] === '<' || top?.isArithmetic === true ? undefined : heredocAt(command, at + 2)
      if (found === undefined) at += command[at + 2] === '<' ? 2 : 1
      else {
        pending.push(found)
        at = found.end - 1
      }
    }
  }
  return pairs
}

/** Where a `$'...'` ends whose text begins at a place: a backslash keeps the next character. */
function ansiEnd(command: string, from: number): number {
  let end = from
  while (end < command.length && command[end] !== "'") end += command[end] === '\\' ? 2 : 1
  return Math.min(end, command.length)
}

const ANSI: Readonly<Record<string, string>> = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' }
/** The text a `$'...'` stands for. */
const ansiText = (text: string) =>
  text.replace(/\\(?:x([0-9a-f]{1,2})|u([0-9a-f]{1,4})|([0-7]{1,3})|([\s\S]))/gi, (_all, hex?: string, unicode?: string, octal?: string, one?: string) =>
    one !== undefined ? (ANSI[one] ?? one) : String.fromCharCode(octal !== undefined ? parseInt(octal, 8) : parseInt(hex ?? unicode ?? '0', 16))
  )

// ---------------------------------------------------------------- heredocs and substitutions (Bash)

/**
 * A heredoc cut out of a command: its body, whether its delimiter was quoted (`<<'X'`, `<<"X"`, `<<\X`: the body is
 * literal text, nothing in it runs) and the mark its operator left in the command's text, a word of its own.
 */
type Heredoc = { body: string; isQuoted: boolean; mark: string }

/** The delimiter after a heredoc's `<<`, and where it ends; undefined when none stands there. */
function heredocAt(command: string, from: number): { delimiter: string; isQuoted: boolean; isTabbed: boolean; end: number } | undefined {
  let end = from
  const isTabbed = command[end] === '-'
  if (isTabbed) end++
  while (command[end] === ' ' || command[end] === '\t') end++
  let delimiter = ''
  let isQuoted = false
  while (end < command.length && !/[\s;&|<>()]/.test(command[end] ?? '')) {
    const one = command[end] ?? ''
    if (one === "'" || one === '"') {
      isQuoted = true
      const close = command.indexOf(one, end + 1)
      const stop = close < 0 ? command.length : close
      delimiter += command.slice(end + 1, stop)
      end = stop + 1
      continue
    }
    if (one === '\\') {
      isQuoted = true
      delimiter += command[end + 1] ?? ''
      end += 2
      continue
    }
    delimiter += one
    end++
  }
  return delimiter === '' ? undefined : { delimiter, isQuoted, isTabbed, end }
}

/** The body of a heredoc whose first line begins at a place, and where the line after its delimiter begins. */
function heredocBody(command: string, from: number, { delimiter, isTabbed }: { delimiter: string; isTabbed: boolean }): { body: string; next: number } {
  const lines: string[] = []
  let next = from
  while (next < command.length) {
    const end = command.indexOf('\n', next)
    const stop = end < 0 ? command.length : end
    const line = command.slice(next, stop)
    next = stop + 1
    if ((isTabbed ? line.replace(/^\t+/, '') : line) === delimiter) break
    lines.push(line)
  }
  return { body: lines.join('\n'), next }
}

const heredocMark = (index: number) => `\u0002${index}\u0003`

/**
 * A Bash command with its heredoc bodies cut out: each `<<X`, `<<-X`, `<<'X'` or `<<"X"` outside quotes, a comment and
 * an arithmetic `((...))` (where `<<` is a shift) becomes a mark word, and its body (the lines after the line that holds
 * the operator, up to the line that is exactly the delimiter, after leading tabs with `<<-`; to the end when none is)
 * is taken out, as Bash reads it. A `<<<` here-string stays. A command that holds the mark's own characters is left
 * whole, its bodies read as command lines as before.
 */
export function cutHeredocs(command: string): { text: string; heredocs: Heredoc[] } {
  if (/[\u0002\u0003]/.test(command)) return { text: command, heredocs: [] }
  const heredocs: Heredoc[] = []
  const pending: { delimiter: string; isQuoted: boolean; isTabbed: boolean; mark: string }[] = []
  let out = ''
  let quote = ''
  let arithmetic = 0
  let isWordStart = true
  for (let at = 0; at < command.length; at++) {
    const char = command[at] ?? ''
    const next = command[at + 1] ?? ''
    if (quote === "'") {
      out += char
      if (char === "'") quote = ''
      continue
    }
    if (quote === '"') {
      out += char
      if (char === '\\' && next !== '') {
        out += next
        at++
      } else if (char === '"') quote = ''
      continue
    }
    if (char === '\\' && next !== '') {
      out += char + next
      at++
      isWordStart = false
      continue
    }
    if (char === "'" || char === '"') {
      quote = char
      out += char
      isWordStart = false
      continue
    }
    if (char === '#' && isWordStart) {
      const end = command.indexOf('\n', at)
      const stop = end < 0 ? command.length : end
      out += command.slice(at, stop)
      at = stop - 1
      continue
    }
    if (char === '(' && next === '(') {
      arithmetic++
      out += '(('
      at++
      isWordStart = true
      continue
    }
    if (char === ')' && next === ')' && arithmetic > 0) {
      arithmetic--
      out += '))'
      at++
      isWordStart = false
      continue
    }
    if (char === '<' && next === '<' && command[at + 2] === '<') {
      out += '<<<'
      at += 2
      isWordStart = true
      continue
    }
    if (char === '<' && next === '<' && arithmetic === 0) {
      const found = heredocAt(command, at + 2)
      if (found === undefined) {
        out += '<<'
        at++
        continue
      }
      const { delimiter, isQuoted, isTabbed, end } = found
      const mark = heredocMark(heredocs.length + pending.length)
      pending.push({ delimiter, isQuoted, isTabbed, mark })
      out += ` ${mark} `
      at = end - 1
      isWordStart = true
      continue
    }
    if (char === '\n' && pending.length > 0) {
      out += '\n'
      let from = at + 1
      for (const one of pending) {
        const { body, next } = heredocBody(command, from, one)
        from = next
        heredocs.push({ body, isQuoted: one.isQuoted, mark: one.mark })
      }
      pending.length = 0
      at = from - 1
      isWordStart = true
      continue
    }
    out += char
    isWordStart = /[\s;&|()<>]/.test(char)
  }
  // An operator on the last line has no body.
  for (const one of pending) heredocs.push({ body: '', isQuoted: one.isQuoted, mark: one.mark })
  return { text: out, heredocs }
}

/**
 * The command texts that run inside a text: each `$(...)` (not an arithmetic `$((...))`) and each backtick pair outside
 * single quotes, in double quotes too; with `isBody` (an unquoted heredoc's body) quotes are literal text, so every one
 * counts. Nested ones are found when the inner text is checked in turn.
 */
export function substitutionsOf(text: string, isBody = false): string[] {
  const found: string[] = []
  let isDouble = false
  for (let at = 0; at < text.length; at++) {
    const char = text[at] ?? ''
    if (char === '\\') {
      at++
      continue
    }
    if (!isBody && char === "'" && !isDouble) {
      const end = text.indexOf("'", at + 1)
      at = end < 0 ? text.length : end
      continue
    }
    if (!isBody && char === '"') {
      isDouble = !isDouble
      continue
    }
    if (char === '$' && text[at + 1] === '(' && text[at + 2] !== '(') {
      let depth = 0
      let end = at + 1
      for (; end < text.length; end++) {
        const one = text[end]
        if (one === '\\') end++
        else if (one === '(') depth++
        else if (one === ')' && --depth === 0) break
      }
      found.push(text.slice(at + 2, end))
      at = end
      continue
    }
    if (char === '`') {
      let end = at + 1
      while (end < text.length && text[end] !== '`') end += text[end] === '\\' ? 2 : 1
      found.push(text.slice(at + 1, end))
      at = end
    }
  }
  return found
}

/** The shell's own words before a command. */
const KEYWORDS = new Set(['&', '.', 'do', 'then', 'else', 'elif', 'if', 'while', 'until', '!'])

/**
 * A command that runs the command after it: its short options that take a value (joined or as the next word), its long
 * ones that do (`--x=v` or `--x v`; with `flags` every long option but those does), and how many operands stand before
 * the command. `operand`: what an operand looks like where it may be left out; `insteadOfOperand`: the option that
 * replaces the operands. `code`: what runs is a command line of its own, the text after that option (one word, or with
 * `isJoined` all that follow), or with `rest` all that is left. `split`: the text after that option is split into words
 * that stand before the ones left. `line`: with one of these options what is left is also read as a command line, and
 * for a `rest` wrapper as the command's own words; `true`: always. `program`: the option whose value is the program that gets what is
 * left as its arguments. `subs`: only these subcommands run a command.
 */
type Wrapper = {
  short?: string
  long?: readonly string[]
  flags?: readonly string[]
  operands?: number
  operand?: RegExp
  insteadOfOperand?: { short: string; long: string }
  code?: { short: string; long: readonly string[]; isJoined?: boolean } | 'rest'
  split?: { short: string; long: readonly string[] }
  line?: { short: string; long: readonly string[] } | true
  program?: string
  subs?: ReadonlyMap<string, Wrapper>
}

const DOCKER_EXEC: Wrapper = { short: 'euw', long: ['detach-keys', 'env', 'env-file', 'user', 'workdir'], operands: 1 }
// Every long option of docker run takes a value but these.
const DOCKER_RUN: Wrapper = { short: 'acehlmpuvw', flags: ['detach', 'disable-content-trust', 'help', 'init', 'interactive', 'no-healthcheck', 'oom-kill-disable', 'privileged', 'publish-all', 'quiet', 'read-only', 'rm', 'sig-proxy', 'tty', 'use-api-socket'], operands: 1, program: 'entrypoint' }
const COMPOSE: Wrapper = {
  short: 'fp',
  long: ['file', 'project-name', 'profile', 'env-file', 'project-directory', 'ansi', 'progress', 'parallel'],
  subs: new Map<string, Wrapper>([
    ['exec', { short: 'euw', long: ['env', 'index', 'user', 'workdir'], operands: 1 }],
    ['run', { short: 'elpuvw', long: ['cap-add', 'cap-drop', 'env', 'env-from-file', 'label', 'name', 'publish', 'pull', 'user', 'volume', 'workdir', 'entrypoint'], operands: 1, program: 'entrypoint' }],
  ]),
}
const DOCKER: Wrapper = {
  short: 'Hcl',
  long: ['host', 'context', 'config', 'log-level', 'tlscacert', 'tlscert', 'tlskey', 'connection', 'url', 'identity', 'root', 'runroot'],
  subs: new Map<string, Wrapper>([
    ['exec', DOCKER_EXEC],
    ['run', DOCKER_RUN],
    ['container', { subs: new Map([['exec', DOCKER_EXEC], ['run', DOCKER_RUN]]) }],
    ['compose', COMPOSE],
  ]),
}
const KUBECTL = ['namespace', 'context', 'cluster', 'kubeconfig', 'server', 'user', 'token', 'as', 'as-group', 'request-timeout']
// It hands what follows to a shell; with -e it runs the words.
const WSL: Wrapper = { short: 'du', long: ['distribution', 'distribution-id', 'user', 'cd', 'shell-type'], line: true }
const TIMEOUT: Wrapper = { short: 'ks', long: ['kill-after', 'signal'], operands: 1 }
const WRAPPERS: ReadonlyMap<string, Wrapper> = new Map<string, Wrapper>([
  ['timeout', TIMEOUT],
  ['gtimeout', TIMEOUT],
  ['nice', { short: 'n', long: ['adjustment'] }],
  ['ionice', { short: 'cnpPu', long: ['class', 'classdata', 'pid', 'pgid', 'uid'] }],
  ['chrt', { short: 'TPDp', long: ['sched-runtime', 'sched-period', 'sched-deadline', 'pid'], operands: 1, operand: /^[\d$]/ }],
  ['taskset', { operands: 1 }],
  ['numactl', { short: 'NmiCpPw', long: ['cpunodebind', 'cpubind', 'membind', 'interleave', 'weighted-interleave', 'physcpubind', 'preferred', 'preferred-many'] }],
  ['stdbuf', { short: 'ioe', long: ['input', 'output', 'error'] }],
  ['env', { short: 'uCa', long: ['unset', 'chdir', 'argv0'], split: { short: 'S', long: ['split-string'] } }],
  ['sudo', { short: 'CDRTUacghprtu', long: ['chdir', 'chroot', 'close-from', 'command-timeout', 'group', 'host', 'login-class', 'other-user', 'prompt', 'role', 'type', 'user'], line: { short: 'si', long: ['shell', 'login'] } }],
  ['doas', { short: 'uCa' }],
  ['su', { short: 'CgGsTw', long: ['group', 'supp-group', 'shell', 'whitelist-environment'], operands: 1, code: { short: 'c', long: ['command', 'session-command'] } }],
  ['runuser', { short: 'CugGsTw', long: ['user', 'group', 'supp-group', 'shell', 'whitelist-environment'], operands: 1, insteadOfOperand: { short: 'u', long: 'user' }, code: { short: 'c', long: ['command', 'session-command'] } }],
  ['setpriv', { long: ['ruid', 'euid', 'reuid', 'rgid', 'egid', 'regid', 'groups', 'inh-caps', 'ambient-caps', 'bounding-set', 'securebits', 'pdeathsig', 'ptracer', 'selinux-label', 'apparmor-profile', 'landlock-access', 'landlock-rule', 'seccomp-filter'] }],
  ['chroot', { long: ['userspec', 'groups'], operands: 1 }],
  ['unshare', { short: 'RwSGl', long: ['root', 'wd', 'setuid', 'setgid', 'map-user', 'map-group', 'map-users', 'map-groups', 'propagation', 'setgroups', 'load-interp', 'monotonic', 'boottime'] }],
  [
    'systemd-run',
    {
      short: 'HMpuE',
      long: ['host', 'machine', 'property', 'unit', 'setenv', 'description', 'slice', 'service-type', 'uid', 'gid', 'nice', 'working-directory', 'background', 'job-mode', 'on-active', 'on-boot', 'on-startup', 'on-unit-active', 'on-unit-inactive', 'on-calendar', 'path-property', 'socket-property', 'timer-property'],
    },
  ],
  ['strace', { short: 'abeEIoOpPsSuUX', long: ['output', 'attach', 'user', 'env', 'string-limit', 'columns', 'trace', 'trace-path', 'signal', 'status', 'inject', 'fault', 'interruptible', 'summary-sort-by', 'summary-columns', 'summary-syscall-overhead', 'const-print-style'] }],
  ['caffeinate', { short: 'tw' }],
  ['unbuffer', {}],
  // `t` takes a value on macOS and BSD only, where the command stands after the file.
  ['script', { short: 'BEIOTmot', long: ['log-io', 'log-out', 'log-in', 'log-timing', 'logging-format', 'echo', 'output-limit'], operands: 1, code: { short: 'c', long: ['command'] } }],
  ['time', { short: 'fo', long: ['format', 'output'] }],
  ['nohup', {}],
  ['setsid', {}],
  ['flock', { short: 'wE', long: ['wait', 'timeout', 'conflict-exit-code'], operands: 1, code: { short: 'c', long: ['command'], isJoined: true } }],
  ['xargs', { short: 'adEILnPs', long: ['arg-file', 'delimiter', 'max-args', 'max-procs', 'max-chars', 'process-slot-var'] }],
  [
    'parallel',
    {
      short: 'aCdEIJjLNnPsS',
      long: ['arg-file', 'colsep', 'col-sep', 'delimiter', 'delay', 'env', 'basefile', 'halt', 'halt-on-error', 'joblog', 'jobs', 'load', 'max-args', 'max-procs', 'max-replace-args', 'max-chars', 'memfree', 'nice', 'profile', 'results', 'retries', 'return', 'shebang-wrap', 'sshlogin', 'sshloginfile', 'tagstring', 'timeout', 'tmpdir', 'transferfile', 'workdir', 'wd'],
      code: 'rest',
    },
  ],
  ['watch', { short: 'nqs', long: ['interval', 'equexit', 'shotsdir'], code: 'rest', line: { short: 'x', long: ['exec'] } }],
  ['ssh', { short: 'BbcDEeFIiJLlmOoPpQRSWw', operands: 1, code: 'rest' }],
  ['docker', DOCKER],
  ['podman', DOCKER],
  ['docker-compose', COMPOSE],
  ['kubectl', { short: 'ns', long: KUBECTL, subs: new Map<string, Wrapper>([['exec', { short: 'cfns', long: ['container', 'filename', 'pod-running-timeout', ...KUBECTL], operands: 1 }]]) }],
  ['wsl', WSL],
  ['wsl.exe', WSL],
  ['sshpass', { short: 'pfdP' }],
  ['ssh-agent', { short: 'aEOPt' }],
  ['pkexec', { long: ['user'] }],
  ['nsenter', { short: 'tSG', long: ['target', 'setuid', 'setgid'] }],
  [
    'devcontainer',
    {
      subs: new Map<string, Wrapper>([
        ['exec', { long: ['user-data-folder', 'docker-path', 'docker-compose-path', 'container-data-folder', 'container-system-data-folder', 'workspace-folder', 'container-id', 'id-label', 'config', 'override-config', 'log-level', 'log-format', 'terminal-columns', 'terminal-rows', 'default-user-env-probe', 'remote-env'] }],
      ]),
    },
  ],
  ['exec', { short: 'a' }],
  ['command', {}],
  ['builtin', {}],
  ['busybox', {}],
])
/** The wrappers a heredoc's reader is looked for behind when they stand bare; behind any other its body is read (Command, isBodyRead). */
const PLAIN_WRAPPERS = new Set(['sudo', 'doas', 'env', 'command', 'builtin', 'exec', 'nohup', 'nice', 'time', 'timeout', 'stdbuf', 'xargs', 'busybox'])

const baseName = (word: string) => word.replace(/^.*[\\/]/, '').toLowerCase()
const isAssignment = (word: string) => /^[A-Za-z_][A-Za-z0-9_]*\+?=/.test(word)
/** Names read as commands where a command stands, but as values where a value does: in both readings of the wrappers. */
const LATER = /^(podman|docker-compose|kubectl|wsl|wsl\.exe|sshpass|ssh-agent|pkexec|nsenter|ash|(ba|da|z|k|fi|a)?sh\.exe)$/
/** A word that names a command the guard knows: the strict reading takes it for no option's value and no operand. */
const isKnownCommand = (word: string) => {
  const name = baseName(word)
  if (LATER.test(name)) return false
  return /^git(\.exe)?$/.test(name) || SHELLS.test(name) || POWERSHELLS.test(name) || INTERPRETERS.test(name) || WRAPPERS.has(name)
}
/** How many words an input redirection takes that stands at a word: `<f`, `< f`, `<<< x`, a cut heredoc's mark; 0 when none does. */
const redirectionAt = (word: string) => (/^(\d*<|<<<)$/.test(word) ? 2 : /^(\d*<[^<]|\u0002\d+\u0003$)/.test(word) ? 1 : 0)

/** What a wrapper leaves to run, as pastWrapper finds it. */
type Past = { at: number; words?: string[]; code?: string; lines: string[]; isBodyRead: boolean }

/**
 * What a wrapper takes before its command: `at` is the first word past its options, their values and its operands, of
 * `words` when it changes them (Wrapper's `split`, `program`); `code` the command line it is given to run instead;
 * `lines` command lines to read as well; `isBodyRead` when more than one word was passed over. Undefined for a
 * subcommand that runs no command. `isStrict`: a word isKnownCommand knows is never a value or an operand; it ends the
 * wrapper's part and is the command.
 */
function pastWrapper(words: readonly string[], from: number, wrapper: Wrapper, isStrict: boolean, work: Work): Past | undefined {
  const { short = '', long = [], flags, code, split, insteadOfOperand: instead, line } = wrapper
  const own = split ?? (typeof code === 'object' ? code : undefined)
  const isCommand = (word: string) => isStrict && isKnownCommand(word)
  // Command lines behind an abbreviated option (`su --session-comm '...'`), read beside what the words say without it.
  const abbreviated: string[] = []
  const codeFrom = (joined: string | undefined, at: number): Past => {
    const given = [...(joined === undefined ? [] : [joined]), ...words.slice(at + 1)]
    if (split === undefined) return { at, code: given.slice(0, typeof code === 'object' && code.isJoined === true ? undefined : 1).join(' '), lines: abbreviated, isBodyRead: true }
    // `env -S`: the text is split as quotes say, the words after it stay as they are; what comes out is env's again. Read as a line too, the stricter way.
    const parts = segmentsOf(given[0] ?? '', false, work).flatMap(textsOf)
    return { at: from - 1, words: [...words.slice(0, from), ...parts, ...given.slice(1)], lines: [...abbreviated, given.join(' ')], isBodyRead: true }
  }
  let at = from
  let left = wrapper.operands ?? 0
  let isBodyRead = false
  let isOptions = true
  let isLine = line === true
  let program = ''
  for (; at < words.length; at++) {
    const word = words[at] ?? ''
    const redirected = redirectionAt(word)
    if (redirected > 0) {
      at += redirected - 1
      isBodyRead = true
      continue
    }
    if (isOptions && word === '--') {
      isOptions = false
      continue
    }
    if (!isOptions || !word.startsWith('-')) {
      if (left === 0 || isCommand(word) || wrapper.operand?.test(word) === false) break
      left--
      isBodyRead = true
      // What follows the image goes to its program.
      if (program !== '') isOptions = false
      continue
    }
    if (word.startsWith('--')) {
      const [name = '', ...value] = word.slice(2).split('=')
      if (own?.long.includes(name)) return codeFrom(value.length > 0 ? value.join('=') : undefined, at)
      if (name !== '' && own?.long.some(one => one.startsWith(name))) {
        spend(work, words.length - at)
        abbreviated.push([...(value.length > 0 ? [value.join('=')] : []), ...words.slice(at + 1)].join(' '))
      }
      if (name === instead?.long) left = 0
      if (line !== true && line?.long.includes(name)) isLine = true
      if (name === wrapper.program) program = value.length > 0 ? value.join('=') : (words[at + 1] ?? '')
      if (value.length > 0 || (flags === undefined ? !long.includes(name) : flags.includes(name))) continue
    } else {
      // The first letter of a cluster that takes a value takes the rest of the word, or the next word when it ends it.
      const letters = word.slice(1)
      const found = [...letters].findIndex(letter => short.includes(letter) || letter === own?.short)
      if (line !== true && [...letters.slice(0, found < 0 ? undefined : found)].some(letter => line?.short.includes(letter))) isLine = true
      if (found < 0) continue
      const joined = letters.slice(found + 1)
      if (letters[found] === own?.short) return codeFrom(joined === '' ? undefined : joined, at)
      if (letters[found] === instead?.short) left = 0
      if (joined !== '') continue
    }
    if (isCommand(words[at + 1] ?? '')) {
      at++
      break
    }
    at++
  }
  at = Math.min(at, words.length)
  if (wrapper.subs !== undefined) {
    const sub = wrapper.subs.get(words[at] ?? '')
    return sub === undefined ? undefined : pastWrapper(words, at + 1, sub, isStrict, work)
  }
  const past: Past = { at, lines: abbreviated, isBodyRead: isBodyRead || at - from > 1 }
  if (program === '' && !isLine && (code !== 'rest' || at === words.length)) return past
  spend(work, words.length - at)
  const rest = words.slice(at)
  if (program !== '') return { ...past, at: 0, words: [program, ...rest] }
  return isLine ? { ...past, lines: [...abbreviated, rest.join(' ')] } : { ...past, code: rest.join(' ') }
}

/** Interpreters: a heredoc or here-string one of them reads is its code, not a command line. */
const INTERPRETERS = /^(python[0-9.]*|node|nodejs|deno|bun|perl|ruby|php|lua|awk|gawk|mawk|nawk)$/

/** Shells whose -c (PowerShell -Command) text is a command line of its own. */
const SHELLS = /^((bash|sh|ash|dash|zsh|ksh|fish)(\.exe)?|cmd|cmd\.exe)$/
const POWERSHELLS = /^(powershell|powershell\.exe|pwsh|pwsh\.exe)$/
/** The option before a shell's code: a cluster that holds `c` (`-c`, `-lc`, `-ce`). */
const SHELL_CODE = /^(-[a-z]*c[a-z]*|\/c|\/k)$/i
const POWERSHELL_CODE = /^-c(o(m(m(a(nd?)?)?)?)?)?$/i
/** PowerShell's own options that take a value; with -File what follows is a script file. */
const POWERSHELL_VALUE = /^-(ex\w*|ep|w\w*|v\w*|inp\w*|if|o\w*|cu\w*|config\w*|settings\w*|psc\w*)$/i

/** The words from a shell's code on, past the option at `at` and those after it, with the value each `o` takes (`bash -ceo pipefail '...'`, `bash -c -- '...'`). */
function shellCode(args: readonly string[], at: number): string[] {
  let next = at
  while (next < args.length && (next === at || /^[-+][a-z]+$/i.test(args[next] ?? ''))) next += 1 + ((args[next] ?? '').match(/o/gi)?.length ?? 0)
  return args.slice(args[next] === '--' ? next + 1 : next)
}

/**
 * Commands that take a heredoc or a here-string as data: they print, count, filter or store it, never run it. A heredoc
 * whose whole pipeline is made of these is text; `git commit`, `git tag` and `git notes` take one as a message.
 */
const DATA_SINKS = new Set([
  'cat', 'tee', 'head', 'tail', 'wc', 'grep', 'egrep', 'fgrep', 'rg', 'sort', 'uniq', 'cut', 'tr', 'fold', 'fmt', 'nl', 'rev', 'column',
  'base64', 'md5sum', 'sha1sum', 'sha256sum', 'sha512sum', 'cksum', 'od', 'xxd', 'hexdump', 'strings', 'less', 'more', 'jq', 'diff', 'cmp',
  'echo', 'printf', 'true', ':', 'gh',
])
const GIT_MESSAGES = new Set(['commit', 'tag', 'notes'])

/**
 * A command: its name as compared, its arguments, and whether xargs feeds it. `isBodyRead`: a wrapper took a value, an
 * operand or several options before it (`timeout 60 cat`), or is none of PLAIN_WRAPPERS, so a heredoc it reads is judged
 * as command lines even when it is a data sink or an interpreter: the stricter reading. A wrapper that is given a
 * command line (`flock f -c '...'`, `watch '...'`) reads as `sh -c` of it, which `code` holds. `lines`: command lines to
 * read as well. `isFed`: xargs runs a wrapper with nothing after it (`xargs env`), so what it reads is the command.
 */
type Command = { raw: string; name: string; args: string[]; isXargs: boolean; isFed: boolean; isBodyRead: boolean; code?: string; lines: string[] }

/** The command some words run: the word after the assignments, the shell's keywords and the wrappers with what each takes. */
function commandOf(given: readonly string[], isStrict: boolean, work: Work): Command {
  let words = given
  let at = 0
  let isXargs = false
  let isFed = false
  let isBodyRead = false
  const lines: string[] = []
  spend(work, 6 + words.length)
  while (at < words.length) {
    const word = words[at] ?? ''
    const wrapper = WRAPPERS.get(baseName(word))
    if (wrapper !== undefined) {
      const past = pastWrapper(words, at + 1, wrapper, isStrict, work)
      if (past === undefined) break
      isFed = isXargs && baseName(word) !== 'xargs'
      // What xargs reads turns into arguments, whatever options it takes.
      if (baseName(word) === 'xargs') isXargs = true
      else isBodyRead ||= past.isBodyRead || !PLAIN_WRAPPERS.has(word.toLowerCase())
      lines.push(...past.lines)
      if (past.code !== undefined) return { raw: word, name: 'sh', args: ['-c', past.code], isXargs, isFed: false, isBodyRead: true, code: past.code, lines }
      if (past.words !== undefined) {
        words = past.words
        spend(work, words.length)
      }
      at = past.at
    } else if (redirectionAt(word) > 0) {
      at += redirectionAt(word)
      isBodyRead = true
    } else if (isAssignment(word)) {
      at++
      isBodyRead ||= /^\w+\+=/.test(word)
    } else if (KEYWORDS.has(word.toLowerCase())) {
      at++
      while ((words[at] ?? '').startsWith('-')) at++
    } else break
  }
  const raw = words[at] ?? ''
  const name = raw.replace(/^.*[\\/]/, '').replace(/^microsoft\.powershell\.\w+\\/i, '').toLowerCase()
  return { raw, name, args: words.slice(at + 1), isXargs, isFed: isFed && raw === '', isBodyRead, lines }
}

/** The commands some words run: commandOf's, and those a `find` runs (`-exec`, `-execdir`, `-ok`, `-okdir`, up to `;` or `+`). */
function commandsAt(words: readonly string[], isStrict: boolean, work: Work): Command[] {
  const own = commandOf(words, isStrict, work)
  if (own.name !== 'find') return [own]
  const found: Command[] = [{ ...own, isBodyRead: true }]
  for (let at = 0; at < own.args.length; at++) {
    if (!/^-(exec|ok)(dir)?$/.test(own.args[at] ?? '')) continue
    const end = own.args.findIndex((arg, index) => index > at && (arg === ';' || arg === '+'))
    const run = own.args.slice(at + 1, end < 0 ? undefined : end)
    found.push(...commandsAt(run, isStrict, work))
    at += run.length
  }
  return found
}

const textsOf = (segment: Segment) => segment.words.map(one => one.text)

/** A segment's commands, a wrapper's command line opened up: what reads the segment's input. An empty one (`ssh h ''`) is a shell. */
function readersOf(segment: Segment, isStrict: boolean, work: Work): Command[] {
  return commandsAt(textsOf(segment), isStrict, work).flatMap(one => {
    if (one.code === undefined) return [one]
    spend(work, one.code.length)
    const inner = segmentsOf(one.code, false, work).flatMap(part => readersOf(part, isStrict, work))
    return inner.length === 0 ? [one] : inner.map(part => ({ ...part, isBodyRead: true }))
  })
}

/**
 * What a heredoc or here-string's text is to the pipeline that reads it, from the segment that holds it to the end of
 * its pipeline: `code` when a shell reads it or xargs runs it (checked as a command line), `script` when an interpreter does, `data` when
 * every command is a data sink (DATA_SINKS; git commit, tag, notes), `operands` when xargs turns it into arguments, else
 * `lines`: read as command lines. `isBodyRead`: as Command says, of one of the commands.
 */
function feedOf(segments: readonly Segment[], at: number, isStrict: boolean, work: Work): { kind: 'code' | 'script' | 'data' | 'operands' | 'lines'; name: string; isBodyRead: boolean } {
  const chain: Segment[] = []
  for (let index = at; index < segments.length; index++) {
    chain.push(segments[index] as Segment)
    if (!(segments[index] as Segment).isPiped) break
  }
  const commands = chain.flatMap(one => readersOf(one, isStrict, work))
  const isBodyRead = commands.some(one => one.isBodyRead)
  const shell = commands.find(one => one.isFed || SHELLS.test(one.name) || POWERSHELLS.test(one.name) || one.name === 'source' || one.name === 'eval')
  if (shell !== undefined) return { kind: 'code', name: shell.raw, isBodyRead }
  const interpreter = commands.find(one => INTERPRETERS.test(one.name))
  if (interpreter !== undefined) return { kind: 'script', name: interpreter.raw, isBodyRead }
  const xargs = commands.find(one => one.isXargs)
  if (xargs !== undefined) return { kind: 'operands', name: `xargs ${xargs.raw}`, isBodyRead }
  const isData = commands.every(one => !one.isXargs && (DATA_SINKS.has(one.name) || (one.name === 'git' && one.args.some(arg => GIT_MESSAGES.has(arg)))))
  return { kind: isData ? 'data' : 'lines', name: commands[0]?.raw ?? '', isBodyRead }
}

// ---------------------------------------------------------------- the sign-off guard on the orchestrator's commands

/**
 * What the sign-off guard refused in a command: the git action as written short, and its place on the sign-off list;
 * `isUnread` when the command was too deep or too long to read.
 */
export type SignoffHit = { how: string; what: string; isUnread?: true }

/** git's own options before the subcommand that take a value as the next word. */
const GIT_OPTION_WITH_VALUE = /^(-C|-c|--git-dir|--work-tree|--namespace|--exec-path|--super-prefix|--config-env)$/

/** A short option cluster (`-fu`, `-df`) that holds a letter. */
const hasShort = (arg: string, letter: string) => /^-[a-zA-Z0-9]+$/.test(arg) && arg.slice(1).includes(letter)

/** Whether an argument is one of these long options, or a shortened one, as git takes it (`--forc`; `--dry-run` begins none). */
const isLong = (arg: string, ...names: string[]) => {
  const given = arg.replace(/=[^]*$/, '')
  return given.length > 2 && names.some(name => name.startsWith(given))
}

/**
 * The sign-off action a git command runs, or undefined: a push with --force, -f, --force-with-lease or a `+` refspec
 * (a force-push), with --delete, -d or a `:ref` refspec (a remote branch or tag deletion), with --mirror (overwrites and
 * deletes remote refs) or --prune (deletes remote branches); reset --hard; clean with -f or --force; branch -D, or
 * -d/--delete with -f/--force.
 */
export function gitSignoffAction(args: readonly string[]): SignoffHit | undefined {
  let at = 0
  while (at < args.length && (args[at] ?? '').startsWith('-')) at += GIT_OPTION_WITH_VALUE.test(args[at] ?? '') ? 2 : 1
  const sub = args[at] ?? ''
  const rest = args.slice(at + 1)
  if (sub === 'push') {
    if (rest.some(arg => isLong(arg, '--force', '--force-with-lease') || arg.startsWith('--force-with-lease') || hasShort(arg, 'f') || /^\+./.test(arg))) return { how: 'git push --force', what: 'a force-push or history rewrite' }
    if (rest.some(arg => isLong(arg, '--delete') || hasShort(arg, 'd') || /^:./.test(arg))) return { how: 'git push --delete', what: 'deleting a remote branch or tag' }
    if (rest.some(arg => isLong(arg, '--mirror'))) return { how: 'git push --mirror', what: 'a mirror push, which overwrites and deletes remote refs' }
    if (rest.some(arg => isLong(arg, '--prune'))) return { how: 'git push --prune', what: 'deleting the remote branches that have no local counterpart' }
  }
  if (sub === 'reset' && rest.some(arg => isLong(arg, '--hard'))) return { how: 'git reset --hard', what: 'reset --hard over uncommitted work' }
  if (sub === 'clean' && rest.some(arg => isLong(arg, '--force') || hasShort(arg, 'f'))) return { how: 'git clean -f', what: 'clean over uncommitted work' }
  if (sub === 'branch') {
    const isDelete = rest.some(arg => isLong(arg, '--delete') || hasShort(arg, 'd'))
    const isForce = rest.some(arg => isLong(arg, '--force') || hasShort(arg, 'f'))
    if (rest.some(arg => hasShort(arg, 'D')) || (isDelete && isForce)) return { how: 'git branch -D', what: 'branch -D over unpushed work' }
  }
  return undefined
}

/** What a git command runs itself: the words after `submodule foreach` and `bisect run`, the command lines of `rebase --exec`. */
function gitRuns(args: readonly string[]): { words: string[]; codes: string[] } {
  const { sub, rest } = gitCall(args)
  if (sub === 'submodule' && rest.includes('foreach')) {
    const after = rest.slice(rest.indexOf('foreach') + 1)
    const at = after.findIndex(arg => !arg.startsWith('-'))
    const words = at < 0 ? [] : after.slice(at)
    return { words, codes: [words.join(' ')] }
  }
  if (sub === 'bisect' && rest[0] === 'run') return { words: rest.slice(1), codes: [rest.slice(1).join(' ')] }
  if (sub !== 'rebase') return { words: [], codes: [] }
  return {
    words: [],
    codes: rest.flatMap((arg, at) => {
      const [, joined] = /^(?:-[a-zA-Z]*?x|--ex(?:ec?)?(?:=|$))([^]*)$/.exec(arg) ?? []
      return joined === undefined ? [] : [joined === '' ? (rest[at + 1] ?? '') : joined]
    }),
  }
}

/** A text that names git: at the start of a word, or after an escaped character of a `$'...'` or a `printf`. */
const NAMES_GIT = /(?:\b|\\[a-z]|\\x?[0-9a-f]{2,3})git/i
const UNREAD: SignoffHit = { how: 'unread command', what: 'too deep or too long to read', isUnread: true }

/**
 * The sign-off guard's verdict on a Bash or PowerShell command of the orchestrator: signoffReading's, and what the
 * reading before it refused (guard-before.ts) stays refused. That one is asked whenever signoffReading refuses nothing
 * and has no bound on its work: a few contrived lines of 20 KB keep it busy for a second or two. When signoffReading
 * fails, a command that names git and that the old one passes is refused as unread. `reading`: signoffReading, for the tests.
 */
export function signoffVerdict(command: string, dialect: 'bash' | 'powershell', reading = signoffReading): SignoffHit | undefined {
  let hit: SignoffHit | undefined
  let isFailed = false
  try {
    hit = reading(command, dialect)
  } catch {
    isFailed = true
  }
  return hit ?? verdictBefore(command, dialect) ?? (isFailed && NAMES_GIT.test(command) ? UNREAD : undefined)
}

/**
 * Whether a Bash or PowerShell command runs one of the git actions of the sign-off list (gitSignoffAction), by its text:
 * heredoc bodies that data sinks, an interpreter or xargs read and quoted arguments are text; `sh -c`, `bash -c`,
 * `eval`, `powershell -Command`, substitutions and a heredoc or here-string a shell reads are code; git's options before
 * the subcommand and the wrappers before the command (WRAPPERS) are passed over. The wrappers are read twice, strictly
 * (isKnownCommand) and as they are, and a hit of either refuses: `sudo -u git reset --hard` and `sudo -u node git reset
 * --hard` both do. The line is read twice as well (segmentsOf): with every brace and parenthesis splitting it, and with
 * expansions as part of their words (`git -C ${R} reset --hard`); in Bash a third time with `{}` as a plain word. A command past the work a reading may take (WORK) is refused as unread.
 */
export function signoffReading(command: string, dialect: 'bash' | 'powershell'): SignoffHit | undefined {
  try {
    return verdictOf(command, dialect, 0, new Set(), { left: WORK })
  } catch (error) {
    if (error instanceof Unread) return UNREAD
    throw error
  }
}

/** signoffReading of a command line `depth` lines deep; `seen` has each line inside read once per depth. */
function verdictOf(command: string, dialect: 'bash' | 'powershell', depth: number, seen: Set<string>, work: Work): SignoffHit | undefined {
  if (!NAMES_GIT.test(command)) return undefined
  if (depth > DEEPEST) throw new Unread()
  const isPowerShell = dialect === 'powershell'
  const { text, heredocs } = isPowerShell ? { text: command, heredocs: [] } : cutHeredocs(command)
  const segments = segmentsOf(text, isPowerShell, work)
  const inside = (code: string, kind: 'bash' | 'powershell' = 'bash') => {
    const key = `${depth} ${kind} ${code}`
    spend(work, code.length)
    if (code === '' || seen.has(key)) return undefined
    spend(work, 50)
    seen.add(key)
    return verdictOf(code, kind, depth + 1, seen, work)
  }
  const first = (codes: readonly string[], kind: 'bash' | 'powershell' = 'bash') => {
    for (const code of codes) {
      const hit = inside(code, kind)
      if (hit !== undefined) return hit
    }
    return undefined
  }
  const inner: string[] = []
  const whole = /[({}`]|\$['"]/.test(text) ? segmentsOf(text, isPowerShell, work, true, inner) : undefined
  const innerHit = first(inner, dialect)
  if (innerHit !== undefined) return innerHit
  if (!isPowerShell) {
    const hit = first(substitutionsOf(text))
    if (hit !== undefined) return hit
    for (const heredoc of heredocs) {
      const holds = (segment: Segment) => segment.words.some(one => one.text === heredoc.mark)
      const at = Math.max(0, segments.findIndex(holds))
      const wholeAt = whole?.findIndex(holds) ?? -1
      // The segments looked through, here and in guard-before.ts.
      spend(work, at / 4)
      const isRead = READINGS.some(isStrict => {
        const isRun = (feed: ReturnType<typeof feedOf>) => feed.kind === 'code' || feed.kind === 'lines' || feed.isBodyRead
        return isRun(feedOf(segments, at, isStrict, work)) || (whole !== undefined && wholeAt >= 0 && isRun(feedOf(whole, wholeAt, isStrict, work)))
      })
      const found = first([...(heredoc.isQuoted ? [] : substitutionsOf(heredoc.body, true)), ...(isRead ? [heredoc.body] : [])])
      if (found !== undefined) return found
    }
  }
  const judge = (words: readonly string[], isStrict: boolean): SignoffHit | undefined => {
    for (const one of commandsAt(words, isStrict, work)) {
      const git = /^git(?:-([a-z-]+))?(\.exe)?$/.exec(one.name)
      const args = git?.[1] === undefined ? one.args : [git[1], ...one.args]
      let hit = git === null ? inShell(one, dialect, inside, work) : gitSignoffAction(args)
      if (git !== null && hit === undefined) {
        const runs = gitRuns(args)
        hit = (runs.words.length > 0 ? judge(runs.words, isStrict) : undefined) ?? first(runs.codes)
      }
      hit ??= first(one.lines) ?? first(printedBy(one, heredocs, work))
      if (hit !== undefined) return hit
    }
    return undefined
  }
  const lines = [segments, ...(whole === undefined ? [] : [whole]), ...(!isPowerShell && text.includes('{}') ? [segmentsOf(text.replaceAll('{}', '%'), false, work)] : [])]
  const known = new Set<string>()
  for (const line of lines) {
    for (const [index, segment] of line.entries()) {
      // A segment another reading of the line gave as well has its verdict.
      const key = textsOf(segment).join('\0')
      if (segment.hereStrings.length === 0 && known.has(key)) continue
      if (whole !== undefined) known.add(key)
      for (const isStrict of READINGS) {
        const hit = judge(textsOf(segment), isStrict)
        if (hit !== undefined) return hit
        if (segment.hereStrings.length === 0 || feedOf(line, index, isStrict, work).kind !== 'code') continue
        const fed = first(segment.hereStrings)
        if (fed !== undefined) return fed
      }
    }
  }
  return undefined
}

/** How a wrapper's words are read: strictly, then as they are. */
const READINGS = [true, false] as const

/**
 * What a substitution prints whose output is run, as far as its text says: one that stands as the command itself
 * (`$(cat <<'EOF' ...)`, which is also what `bash -c "$(...)"` runs) or a `<(...)` a shell or `source` reads. The bodies of
 * its heredocs, and what `echo` and `printf` are given.
 */
function printedBy({ raw, name, args }: Command, heredocs: readonly Heredoc[], work: Work): string[] {
  const sources = [...(/^(\$\(|`)/.test(raw) ? [raw] : []), ...(name === 'source' || SHELLS.test(name) ? args.filter(arg => arg.startsWith('<(')) : [])]
  return sources.flatMap(source => {
    spend(work, source.length)
    const cut = cutHeredocs(source.slice(source.startsWith('`') ? 1 : 2, -1))
    const said = segmentsOf(cut.text, false, work, true)
      .flatMap(segment => commandsAt(textsOf(segment), false, work))
      .filter(one => one.name === 'echo' || one.name === 'printf')
      .flatMap(one => [one.args.join(' '), ...one.args])
      .map(text => text.replaceAll('\\n', '\n'))
    return [...cut.heredocs, ...heredocs.filter(one => source.includes(one.mark))].map(one => one.body).concat(said)
  })
}

/** The command line `Start-Process` runs: the file, then its arguments, whose list is parted by commas. */
function startedBy(args: readonly string[]): string {
  let file = ''
  const rest: string[] = []
  for (let at = 0; at < args.length; at++) {
    const arg = args[at] ?? ''
    const isValue = !/^-[a-z]/i.test(arg) || (args[at - 1] ?? '').endsWith(',')
    if (isValue) rest.push(arg)
    else if (/^-f/i.test(arg)) file = args[++at] ?? ''
    // -ArgumentList is followed by the arguments, a switch by nothing of its own, any other option by its value.
    else if (/^-a/i.test(arg)) rest.push(args[++at] ?? '')
    else if (!/^-(n|wa|p|l|u)/i.test(arg)) at++
  }
  return [baseName(file === '' ? (rest.shift() ?? '') : file), ...rest].join(' ').replaceAll(',', ' ')
}

/** The verdict on the code a shell, `eval`, `trap` or PowerShell is given as arguments; every word that may be the option before it is tried. */
function inShell({ name, args }: Command, dialect: 'bash' | 'powershell', inside: (code: string, kind?: 'bash' | 'powershell') => SignoffHit | undefined, work: Work): SignoffHit | undefined {
  const given = args[0] === '--' ? args.slice(1) : args
  if (name === 'eval') return inside(given.join(' '))
  if (name === 'trap') return inside(given[0] ?? '')
  if (dialect === 'powershell' && /^(iex|invoke-expression)$/.test(name)) return inside(args.filter(arg => !POWERSHELL_CODE.test(arg)).join(' '), 'powershell')
  if (dialect === 'powershell' && /^(start-process|saps|start)$/.test(name)) return inside(startedBy(args), 'powershell')
  const isPowerShell = POWERSHELLS.test(name)
  if (!isPowerShell && !SHELLS.test(name)) return undefined
  for (const [at, arg] of args.entries()) {
    if (!(isPowerShell ? POWERSHELL_CODE : SHELL_CODE).test(arg)) continue
    spend(work, args.length - at)
    const hit = isPowerShell ? inside(args.slice(at + 1).join(' '), 'powershell') : inside(shellCode(args, at).join(' '))
    if (hit !== undefined) return hit
  }
  if (!isPowerShell) return undefined
  // Without an option before it the first operand is the code.
  let at = 0
  while (at < args.length && (args[at] ?? '').startsWith('-')) at += POWERSHELL_VALUE.test(args[at] ?? '') ? 2 : 1
  return args.slice(0, at).some(arg => /^-f(i(le?)?)?$/i.test(arg)) ? undefined : inside(args.slice(at).join(' '), 'powershell')
}

/** The sign-off guard's refusal of an orchestrator command. */
export function signoffDenyText(tool: string, hit: SignoffHit): string {
  if (hit.isUnread) {
    return (
      `session-control: refused by the sign-off guard: this command names git and is too deep or too long for the guard to read (${tool}). ` +
      'Write it more simply: fewer commands inside one another, or several calls with fewer commands each.'
    )
  }
  return (
    `session-control: refused by the sign-off guard: ${hit.how} is ${hit.what}, an action on the sign-off list (${tool}). The orchestrator never runs it ` +
    "itself: this repository's rules give pushes and resets to workers, and this one needs the user's go-ahead in this conversation, which the mod cannot see. " +
    'Raise an open point for the go-ahead; with it the user runs the step or says how.'
  )
}

// ---------------------------------------------------------------- the commands a line runs (the record's checks)

/**
 * One command a command line runs: its name as compared, its arguments, the files its output is redirected to, the
 * directories of the `cd`s in force before it (as written, outermost first) and the inline code an interpreter gets.
 */
export type RunCommand = { name: string; args: string[]; outputs: string[]; dirs: string[]; script: string }

const CHANGE_DIR = /^(cd|chdir|pushd|set-location|sl|push-location)$/
const BACK_DIR = /^(popd|pop-location)$/

/**
 * The commands a Bash or PowerShell command line runs, by its text, read as signoffVerdict reads it: substitutions,
 * `sh -c`, `eval`, `powershell -Command` and a heredoc or here-string a shell reads are code; quoted arguments and
 * other heredocs are text. A `cd` counts for the commands after it, inside its own parentheses only.
 * Past the work a reading may take (WORK) the commands found so far are returned.
 */
export function commandsOf(command: string, dialect: 'bash' | 'powershell'): RunCommand[] {
  const found: RunCommand[] = []
  try {
    findCommands(command, dialect, [], 0, found, { left: WORK })
  } catch (error) {
    if (!(error instanceof Unread)) throw error
  }
  return found
}

/** commandsOf a command line `depth` lines deep, under the `cd`s of `dirs`, added to `found`. */
function findCommands(command: string, dialect: 'bash' | 'powershell', dirs: readonly string[], depth: number, found: RunCommand[], work: Work): void {
  if (depth > 3) return
  const isPowerShell = dialect === 'powershell'
  const { text, heredocs } = isPowerShell ? { text: command, heredocs: [] } : cutHeredocs(command)
  const segments = segmentsOf(text, isPowerShell, work)
  const nested = (code: string, kind: 'bash' | 'powershell', from: readonly string[]) => {
    spend(work, 50 + code.length)
    findCommands(code, kind, from, depth + 1, found, work)
  }
  if (!isPowerShell) for (const inner of substitutionsOf(text)) nested(inner, 'bash', dirs)
  const scopes: { group: number; dirs: string[] }[] = [{ group: 0, dirs: [...dirs] }]
  for (const [index, segment] of segments.entries()) {
    // A Bash substitution was read above.
    if (!isPowerShell && segment.isSubstitution) continue
    let kept = 0
    while (kept < segment.groups.length && scopes[kept + 1]?.group === segment.groups[kept]) kept++
    scopes.length = kept + 1
    for (const group of segment.groups.slice(kept)) scopes.push({ group, dirs: [...(scopes.at(-1)?.dirs ?? [])] })
    const scope = scopes.at(-1) as { dirs: string[] }
    const fed: string[] = []
    for (const heredoc of heredocs.filter(one => segment.words.some(word => word.text === one.mark))) {
      if (!heredoc.isQuoted) for (const inner of substitutionsOf(heredoc.body, true)) nested(inner, 'bash', scope.dirs)
      const feed = feedOf(segments, index, false, work).kind
      if (feed === 'code') nested(heredoc.body, 'bash', scope.dirs)
      if (feed === 'script') fed.push(heredoc.body)
    }
    for (const one of segment.hereStrings) {
      const feed = feedOf(segments, index, false, work).kind
      if (feed === 'code') nested(one, 'bash', scope.dirs)
      if (feed === 'script') fed.push(one)
    }
    const commands = commandsAt(textsOf(segment), false, work)
    for (const [n, { name, args }] of commands.entries()) {
      const isInterpreter = INTERPRETERS.test(name)
      const codeAt = args.findIndex(arg => (isInterpreter ? /^(-c|-e|-p|--eval|--print|-r)$/ : POWERSHELLS.test(name) ? POWERSHELL_CODE : SHELL_CODE).test(arg))
      const after = codeAt < 0 ? [] : SHELLS.test(name) ? shellCode(args, codeAt) : args.slice(codeAt + 1)
      const code = after[0] ?? ''
      const scripts = [...(isInterpreter && code !== '' ? [code] : []), ...(n === commands.length - 1 ? fed : [])]
      found.push({ name, args, outputs: segment.outputs.map(one => one.text), dirs: [...scope.dirs], script: scripts.join('\n') })
      if (name === 'eval') nested(args.join(' '), 'bash', scope.dirs)
      else if (SHELLS.test(name) && code !== '') nested(code, 'bash', scope.dirs)
      else if (POWERSHELLS.test(name) && code !== '') nested(after.join(' '), 'powershell', scope.dirs)
      if (CHANGE_DIR.test(name)) scope.dirs.push(args.find(arg => arg === '-' || !arg.startsWith('-')) ?? '~')
      if (BACK_DIR.test(name)) scope.dirs.push('-')
    }
  }
}

/** A git command's `-C` directories, its subcommand and that one's arguments. */
export function gitCall(args: readonly string[]): { dirs: string[]; sub: string; rest: string[] } {
  const dirs: string[] = []
  let at = 0
  while (at < args.length && (args[at] ?? '').startsWith('-')) {
    if (args[at] === '-C') dirs.push(args[at + 1] ?? '')
    at += GIT_OPTION_WITH_VALUE.test(args[at] ?? '') ? 2 : 1
  }
  return { dirs, sub: args[at] ?? '', rest: args.slice(at + 1) }
}
