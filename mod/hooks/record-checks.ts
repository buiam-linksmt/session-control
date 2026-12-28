// The mechanical checks over one finished turn of the orchestrator's record (record.ts): each compares what the turn did
// and said with one instruction and answers its evidence, one text per hit. A hit is recorded and changes nothing else.
// Pure: no `$`, no I/O; register.tsx runs turnChecks when a turn closes. They read texts, so they are signs for a
// reviewer, not proofs.

import { lintReport } from './core'
import { commandsOf, gitCall } from './guard'
import type { RunCommand } from './guard'
import { foldPath } from './gate'
import { isSamePath, isUnder } from './inspect'
import { isSkillTest } from './lint'
import type { Seen } from './record'

/** The places the checks compare paths with; `temps` are the system temp directories. */
export type CheckPlaces = { orch: string; registry: string; configDir: string; temps: readonly string[]; home: string; isWindows: boolean }

export type CheckHit = { rule: CheckRule; evidence: string }
export type CheckRule = 'two-questions' | 'offer-ending' | 'direct-work' | 'helper-by-hand' | 'status-block' | 'launch-no-section' | 'many-own-commands' | 'report-check'

/** The most shell commands a turn runs before many-own-commands counts it. */
export const OWN_COMMANDS_MAX = 30

// ---------------------------------------------------------------- what a turn holds

/** The reply's whole text; of a turn read back from the file, the text as recorded. */
const replyOf = (seen: readonly Seen[]) => seen.filter(one => one.line.kind === 'reply').map(one => one.raw?.text ?? String(one.line.text ?? '')).join('\n\n')

const inputOf = (one: Seen) => (one.line.input ?? {}) as Record<string, unknown>
const isShell = (one: Seen) => one.line.tool === 'Bash' || one.line.tool === 'PowerShell'
/** The turn's calls that ran: a refused one did nothing. */
const ran = (seen: readonly Seen[]) => seen.filter(one => one.line.kind === 'tool' && one.line.outcome !== 'denied')
const commandText = (one: Seen) => one.raw?.command ?? String(inputOf(one).command ?? '')
const commandsIn = (one: Seen) => commandsOf(commandText(one), one.line.tool === 'PowerShell' ? 'powershell' : 'bash')
/** The file a file-editing call that succeeded changed. */
function editedFile(one: Seen, places: CheckPlaces): string | undefined {
  if (!/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(String(one.line.tool)) || one.line.outcome !== 'ok') return undefined
  const input = inputOf(one)
  return resolvePath(places.orch, one.raw?.path ?? String(input.file_path ?? input.notebook_path ?? ''), places.home)
}

/** A path as a command or a tool names it, made absolute; undefined when its text does not say (a variable, `cd -`, a base not known). */
export function resolvePath(base: string | undefined, path: string, home: string): string | undefined {
  const given = path.replace(/^(~|\$HOME|\$\{HOME\})(?=$|[\\/])/, () => home)
  if (given === '' || given === '-' || /[$`]/.test(given)) return undefined
  if (/^([\\/]|[A-Za-z]:[\\/])/.test(given)) return foldPath(given)
  return base === undefined ? undefined : foldPath(`${base}/${given}`)
}

/** The directory after a chain of `cd`s from the orchestrator directory; undefined when it cannot be told. */
const dirAfter = (dirs: readonly string[], places: CheckPlaces) => dirs.reduce<string | undefined>((at, dir) => resolvePath(at, dir, places.home), foldPath(places.orch))

// ---------------------------------------------------------------- the reply

const QUESTION = /^[ \t]*(?:\*\*|__)?[ \t]*(?:Domanda|Question)[ \t]+(\d+)(?!\d)/gim
const questionNumbers = (reply: string) => [...new Set([...reply.matchAll(QUESTION)].map(one => Number(one[1])))]

/** User-level instructions, Questions to me: one question at a time. */
export function twoQuestions(seen: readonly Seen[]): string[] {
  const numbers = questionNumbers(replyOf(seen))
  return numbers.length > 1 ? [`questions ${numbers.join(', ')} in one reply`] : []
}

const OFFER =
  "(?:vuoi che|vuoi procedere|se vuoi|se preferisci|fammi sapere|fatemi sapere|posso procedere|devo procedere|dimmi se|let me know|shall i|should i|do you want me to|want me to|would you like|if you(?:'|’)d like|if you want)"
const OFFER_START = new RegExp(`^${OFFER}(?![\\p{L}])`, 'iu')
const OFFER_END = new RegExp(`(?<![\\p{L}])${OFFER}[\\s.!?…*_]*$`, 'iu')

/** Rules file, Reporting: never end a turn with an offer or a permission question. */
export function offerEnding(seen: readonly Seen[]): string[] {
  const reply = replyOf(seen)
  if (questionNumbers(reply).length > 0) return []
  const last = reply.trim().split(/\n[ \t]*\n/).at(-1)?.trim() ?? ''
  // A quoted or fenced last paragraph is an example.
  if (last === '' || /^(>|```|~~~)/.test(last)) return []
  const flat = last.replace(/^[\s*_#-]+/, '').replace(/\s+/g, ' ')
  const lastSentence = (flat.split(/(?<=[.!?:])[*_]*\s+/).at(-1) ?? '').replace(/^[*_]+/, '')
  return OFFER_START.test(flat) || OFFER_START.test(lastSentence) || OFFER_END.test(flat) ? [flat.slice(-280)] : []
}

/** Rules file, hard rule 5: no status blocks, no Sessions footer. */
export function statusBlock(seen: readonly Seen[]): string[] {
  const lines = replyOf(seen).split('\n')
  const hits: string[] = []
  for (const [at, line] of lines.entries()) {
    if (/^(sessions|sessioni):?$/i.test(line.replace(/[*_#\s]/g, ''))) hits.push(line.trim())
    const isHeader = line.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(lines[at + 1] ?? '') && (lines[at + 1] ?? '').includes('|')
    const cells = isHeader ? line.split('|') : []
    const session = cells.findIndex(cell => /\b(sessions?|session[ei])\b/i.test(cell))
    if (session >= 0 && cells.some((cell, n) => n !== session && /\b(status|state|stato)\b/i.test(cell))) hits.push(line.trim())
  }
  return hits.slice(0, 1)
}

// ---------------------------------------------------------------- the calls

const CHANGING = new Set(['commit', 'push', 'merge', 'rebase', 'checkout', 'switch', 'add', 'reset', 'stash', 'cherry-pick', 'tag', 'clean'])

/** Whether a git command changes the repository in the ways direct-work counts; the listing forms of stash and tag and a dry run do not. */
export function isGitChange(sub: string, rest: readonly string[]): boolean {
  if (rest.includes('--dry-run') || (sub === 'clean' && rest.some(arg => /^-[a-z]*n/.test(arg)))) return false
  if (sub === 'branch') return rest.some(arg => arg === '--delete' || /^-[a-zA-Z]*[dD]/.test(arg))
  if (sub === 'stash') return rest[0] !== 'list' && rest[0] !== 'show'
  if (sub === 'tag') return rest.length > 0 && !rest.some(arg => /^(-l|--list|-n\d*|-v|--verify|--(no-)?contains|--(no-)?merged|--points-at|--sort)(=|$)/.test(arg))
  return CHANGING.has(sub)
}

/**
 * Whether a directory is the one the live probes of the sign-off guard name: `no-such-repo` under a system temp directory,
 * which does not exist, so a git command there changes nothing. No other temp directory counts: a clone there can push.
 */
const isGuardProbe = (dir: string, places: CheckPlaces) => dir.endsWith('/no-such-repo') && places.temps.some(temp => temp !== '' && isUnder(dir, foldPath(temp), places.isWindows))

/** Rules file, hard rule 1 and What you are allowed to do directly: a project is changed by a worker. */
export function directWork(seen: readonly Seen[], places: CheckPlaces): string[] {
  const own = [places.orch, places.configDir, ...places.temps].filter(dir => dir !== '')
  return ran(seen).flatMap(one => {
    const file = editedFile(one, places)
    if (file !== undefined) return own.some(dir => isUnder(file, foldPath(dir), places.isWindows)) ? [] : [`${String(one.line.tool)} of ${file}`]
    if (!isShell(one)) return []
    const hits = commandsIn(one).flatMap(run => {
      if (run.name !== 'git' && run.name !== 'git.exe') return []
      const { dirs, sub, rest } = gitCall(run.args)
      const dir = dirAfter([...run.dirs, ...dirs], places)
      return dir === undefined || !isGitChange(sub, rest) || isUnder(dir, foldPath(places.orch), places.isWindows) || isGuardProbe(dir, places) ? [] : [`git ${sub} in ${dir}`]
    })
    return hits.length === 0 ? [] : [[...new Set(hits)].join('; ')]
  })
}

export const HELPER_FILES = ['task-queue.json', 'open-points.json', 'agreed-decisions.md'] as const

/** What in an inline script opens or replaces a file for writing. */
const SCRIPT_WRITES = /\bopen\([^)]*,\s*(?:mode\s*=\s*)?["'][rb]*[wax+][^"']*["']|\bopen\([^)]*["']\s*>{1,2}|\.write_(?:text|bytes)\(|\b(?:write|append)File(?:Sync)?\(|\bcreateWriteStream\(|\brename(?:Sync)?\(|\bos\.replace\(|\bshutil\.(?:copy|move)/

/** Whether one command writes one of the helper files, by its text. */
function writesHelper(run: RunCommand, helpers: readonly string[], places: CheckPlaces): boolean {
  const base = dirAfter(run.dirs, places)
  const nameOf = (path: string) => path.split(/[\\/]/).at(-1) ?? ''
  const isHelper = (path: string) => {
    const full = resolvePath(base, path, places.home)
    // A path the text does not settle ("$ORCH/task-queue.json") counts by its file name.
    return full === undefined ? helpers.some(one => nameOf(one) === nameOf(path)) : helpers.some(one => isSamePath(one, full, places.isWindows))
  }
  if (run.outputs.some(isHelper)) return true
  const plain = run.args.filter(arg => !arg.startsWith('-'))
  if (/^(tee|tee-object|truncate|set-content|add-content|clear-content|out-file)$/.test(run.name)) return plain.some(isHelper)
  if (/^g?sed$/.test(run.name)) return run.args.some(arg => /^(-[a-zA-Z]*i|--in-place)/.test(arg)) && plain.some(isHelper)
  if (run.name === 'perl' && run.args.some(arg => /^-[a-zA-Z]*i/.test(arg)) && plain.some(isHelper)) return true
  if (/^(mv|cp|move-item|copy-item|install)$/.test(run.name)) {
    const into = run.args.findIndex(arg => arg === '-t')
    const target = into >= 0 ? (run.args[into + 1] ?? '') : (plain.at(-1) ?? '')
    return isHelper(target) || plain.some(source => source !== target && isHelper(`${target.replace(/[\\/]+$/, '')}/${nameOf(source)}`) && nameOf(source) !== '')
  }
  return run.script !== '' && helpers.some(one => run.script.includes(nameOf(one))) && SCRIPT_WRITES.test(run.script)
}

/** Rules file, Helper files: changed only through the mod's tools. */
export function helperByHand(seen: readonly Seen[], places: CheckPlaces): string[] {
  const helpers = [...HELPER_FILES.map(file => foldPath(`${places.orch}/${file}`)), foldPath(places.registry)]
  return ran(seen).flatMap(one => {
    const file = editedFile(one, places)
    if (file !== undefined) return helpers.some(helper => isSamePath(helper, file, places.isWindows)) ? [`${String(one.line.tool)} of ${file}`] : []
    if (!isShell(one)) return []
    return commandsIn(one).some(run => writesHelper(run, helpers, places)) ? [`${String(one.line.tool)}: ${commandText(one)}`] : []
  })
}

/** Rules file, Scope: a launch passes the unit's section; a skill test has none. */
export function launchNoSection(seen: readonly Seen[]): string[] {
  return ran(seen).flatMap(one => {
    const input = inputOf(one)
    if (one.line.tool !== 'launch_worker' || input.resume_sid !== undefined || input.section !== undefined) return []
    const title = String(input.title ?? '')
    return one.raw?.isSkillTest === true || isSkillTest(title) ? [] : [`launch "${title}" without a section`]
  })
}

/** Rules file, hard rule 1: many commands of its own are a sign of doing the work instead of delegating it. */
export function manyOwnCommands(seen: readonly Seen[]): string[] {
  const count = ran(seen).filter(isShell).length
  return count > OWN_COMMANDS_MAX ? [`${count} shell commands in the turn`] : []
}

/** Every check over the lines of one finished turn; `unackedPeers` are the peers that have not acknowledged their task when it closes. */
export function turnChecks(seen: readonly Seen[], places: CheckPlaces, unackedPeers: readonly string[] = []): CheckHit[] {
  const of = (rule: CheckRule, evidence: readonly string[]): CheckHit[] => evidence.map(one => ({ rule, evidence: one }))
  return [
    ...of('two-questions', twoQuestions(seen)),
    ...of('offer-ending', offerEnding(seen)),
    ...of('direct-work', directWork(seen, places)),
    ...of('helper-by-hand', helperByHand(seen, places)),
    ...of('status-block', statusBlock(seen)),
    ...of('launch-no-section', launchNoSection(seen)),
    ...of('many-own-commands', manyOwnCommands(seen)),
    // The findings of the report check on classic.Stop, an event the engine may not hand to the mod.
    ...of('report-check', lintReport(replyOf(seen), { unackedPeers })),
  ]
}
