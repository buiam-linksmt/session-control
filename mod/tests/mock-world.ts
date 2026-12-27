// A Linux machine for tests that drive the whole plugin through the mock engine: files in a map (with symbolic links),
// a simulated process table (claude workers among them), Node 24 on the PATH with the helper's operations, probe
// included, run over the same map and table (fake-helper.ts), and the Linux adapter's own commands (test, mkdir, sleep).
// With `isHelper` false Node is not found. Every write is recorded with how it was made, so a test can see what the
// plugin wrote. probeUsage answers from `usage` per config directory.

import { mock } from 'claude-code/testing'
import type { FsStat, On } from 'claude-code'

import { helperAnswer, throughLinks, usageAnswerOf } from './fake-helper'
import type { ProcTable } from './fake-helper'
import { NOW_MS, worldPath } from './fixtures'

/** The usage probe's arguments after the executable, as a probe process shows them in the table. */
const USAGE_ARGS = ['-p', '/usage', '--no-session-persistence']

export const HOME = '/w/home'
export const ORCH = '/w/orch'
export const REGISTRY = `${HOME}/.claude/headless-sessions.json`
export const RUNS = `${HOME}/.claude/session-control/runs`
export const OPTIONS = { orchestratorDir: ORCH, registryPath: '~/.claude/headless-sessions.json', completionWrites: true }

/**
 * What `claude -p /usage` answers for a config directory: its text (and stderr, exit code; the helper's answer is that of
 * the case of usage-fixtures.ts that holds the text), or no claude, or no answer in time.
 */
export type UsageFake = { stdout: string; stderr?: string; exitCode?: number } | 'missing' | 'timeout'

/** One usage probe the plugin made: the directory (`inherited` when CLAUDE_CONFIG_DIR was left out) and the helper's argv. */
export type UsageRun = { configDir: string; isInherited: boolean; via: 'helper'; argv: string[] }

/** One write the plugin made: the path and how (`fs.write`, `mv`, `append`, `rm`, `helper:<op>`). */
export type Written = { path: string; via: string }

export type World = {
  files: Map<string, string>
  links: Map<string, string>
  table: ProcTable
  written: Written[]
  runs: string[][]
  tools: { name: string; description: unknown; inputSchema: unknown }[]
  toasts: string[]
  /** The Bash and PowerShell calls that reached the bottom of the chain (the guard let them through), and the file tools'. */
  passed: { tool: string; input: Record<string, unknown> }[]
  /** What such a call does on the machine (the gate's tests: an Edit that writes its file); not set: nothing. */
  onPassed?: (tool: string, input: Record<string, unknown>) => void
  /**
   * Where the next launch's worker runs: its cwd and the session id its sessions file names. With `isFound` its command
   * line carries the model unquoted, as the shell hands it on, so the launch finds and registers the worker; without, the
   * quotes stay and the launch answers that no worker appeared (what the older tests rely on). `pid` is the worker's pid
   * (7001 when not set). With `isFileLate` its sessions file is not written at the launch: the test writes it when the
   * engine would have (a resumed session's engine writes it once it has loaded the transcript). `nsPid` is the pid a
   * worker launched inside a devcontainer has there (23 when not set).
   */
  launch: { cwd: string; sid: string; isFound?: boolean; pid?: number; isFileLate?: boolean; nsPid?: number }
  /**
   * The running devcontainers, by `devcontainerKey` of their workspace folder and configuration file: the container's id
   * as `docker ps -q` prints it, and the host config directory it mounts as its own (where the engine inside writes its
   * sessions files). A `devcontainer exec` launch into one starts its worker there, as the host sees it: under a host pid,
   * with no cwd and no environment to read, its pid inside on its NSpid line.
   */
  containers: Map<string, { id: string; configDir: string }>
  /**
   * Operations made to fail: `tree` (the helper's listing answers ok:false IO), `stop` (the helper's stop sends nothing
   * and answers ok:false IO), `helper` (node starts but the helper script is not there: exit 1, nothing on stdout),
   * `docker` (docker ps exits 1: the daemon cannot be reached).
   */
  breaks: Set<'tree' | 'stop' | 'helper' | 'docker'>
  /** Asked before each helper operation; a promise holds that operation until it settles (a slow write). */
  holdHelper?: (op: string, request: Record<string, unknown>) => Promise<void> | undefined
  /** Every path $.fs.stat was asked about, in order (with `resolve` marked `+resolve`). */
  statted: string[]
  /** Every folder $.fs.list was asked for, in order. */
  listed: string[]
  /** Files that are there but cannot be read (over the read cap, say). */
  unreadable: Set<string>
  /**
   * Named pipes: a stat answers `other`, as the engine answers for what is no file and no folder; a read is recorded in
   * `fifoReads` and never settles, as the open of a pipe that no process writes to waits.
   */
  fifos: Set<string>
  fifoReads: string[]
  /** A transcript's mtime the probe reports, epoch seconds, by session id (not listed: 5 s before the fixture's start). */
  mtimes: Map<string, number>
  /** How `git` answers (its arguments after the program); not set: exit 128, as where there is no repository. */
  git?: (args: readonly string[]) => { exitCode: number; stdout: string }
  /** The mocked clock, which moves only when a test advances it. */
  clock: ReturnType<typeof mock.clock>
  /** What `claude -p /usage` answers per CLAUDE_CONFIG_DIR (`inherited` when it is left out); a directory not here: no claude. */
  usage: Map<string, UsageFake>
  /** Every usage probe, in order. */
  usageRuns: UsageRun[]
  /** The most usage probes that were running at once. */
  usageMaxInFlight: number
  /**
   * Knobs of the usage probe: `linger` leaves each probe's claude process in the table (as the probe would show it
   * while it runs); `hold` keeps each probe running until the promise settles; `stepMs` moves the clock on that much
   * per probe; `onRun` is told when a probe starts.
   */
  usageKnobs: { linger?: boolean; hold?: Promise<void>; stepMs?: number; onRun?: () => void }
  /** Other commands by their executable (a licence picker, say): what each prints and exits with. */
  commands: Map<string, (argv: readonly string[]) => { stdout: string; exitCode: number }>
}

const ok = (stdout = '', exitCode = 0) => ({ exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false })

/** The key of a devcontainer in `World.containers`. */
export const devcontainerKey = (workspace: string, config: string) => `${workspace}\n${config}`

/** The words of a shell command line: single-quoted parts taken whole, a backslash keeping the character after it. */
export function shellWords(command: string): string[] {
  const words: string[] = []
  let word: string | undefined
  for (let at = 0; at < command.length; at++) {
    const char = command[at] ?? ''
    if (char === "'") {
      const end = command.indexOf("'", at + 1)
      word = (word ?? '') + command.slice(at + 1, end < 0 ? command.length : end)
      at = end < 0 ? command.length : end
    } else if (char === '\\') word = (word ?? '') + (command[++at] ?? '')
    else if (/\s/.test(char)) {
      if (word !== undefined) words.push(word)
      word = undefined
    } else word = (word ?? '') + char
  }
  if (word !== undefined) words.push(word)
  return words
}

/** The probe's lines over the table and the map, as the helper's probe prints them for its arguments. */
function probeLines(world: World, args: readonly string[]): string {
  const lines: string[] = []
  const fileOf = (path: string): Record<string, unknown> => {
    try {
      return JSON.parse(world.files.get(path) ?? '{}') as Record<string, unknown>
    } catch {
      return {}
    }
  }
  // The candidate config dirs for a process /proc gives no cwd for, or one inside a container: the c: arguments, then the pid: ones'.
  const dirs = [...new Set([...args.filter(arg => arg.startsWith('c:')).map(arg => arg.slice(2)), ...args.filter(arg => arg.startsWith('pid:')).map(arg => arg.slice(4).split('|')[1] ?? '')])].filter(dir => dir !== '' && dir !== '~')
  for (const [pid, proc] of world.table.procs) {
    if (proc.claude === undefined) continue
    const inner = proc.nsPid ?? pid
    let { cwd } = proc.claude
    let configDir = inner === pid ? proc.claude.configDir : ''
    if (cwd === '' || inner !== pid) {
      const dir = dirs.find(one => {
        const file = fileOf(`${one}/sessions/${inner}.json`)
        return String(file.procStart ?? '') === proc.start && typeof file.cwd === 'string' && file.cwd !== ''
      })
      if (dir !== undefined) {
        if (cwd === '') cwd = String(fileOf(`${dir}/sessions/${inner}.json`).cwd)
        configDir = dir
      }
    }
    lines.push(['P', pid, 'claude', proc.claude.elapsedSec ?? 3, cwd, configDir, proc.claude.cmdline].join('\t'))
    if (inner !== pid) lines.push(['N', pid, inner].join('\t'))
  }
  for (const arg of args) {
    if (arg.startsWith('pid:')) {
      const [pid = '', cfg = ''] = arg.slice(4).split('|')
      const proc = world.table.procs.get(Number(pid))
      if (proc === undefined) continue
      // The sessions file of a process inside a container is the one of its pid there.
      const file = fileOf(`${cfg}/sessions/${proc.nsPid ?? pid}.json`)
      lines.push(['A', pid, proc.comm, proc.start, String(file.procStart ?? ''), String(file.sessionId ?? ''), proc.state].join('\t'))
    } else if (arg.startsWith('t:')) {
      const [sid = '', cfg = ''] = arg.slice(2).split('|')
      const found = [...world.files.keys()].some(key => key.startsWith(`${cfg}/projects/`) && key.endsWith(`/${sid}.jsonl`))
      if (found) lines.push(['T', sid, world.mtimes.get(sid) ?? Math.floor(NOW_MS / 1000) - 5].join('\t'))
    }
  }
  return lines.map(line => `${line}\n`).join('')
}

export function mockWorld(on: On, opts: { isHelper?: boolean; env?: Record<string, string> } = {}): World {
  const world: World = {
    files: new Map(),
    links: new Map(),
    table: { procs: new Map(), own: [3000, 1], signals: [], nowMs: NOW_MS },
    written: [],
    runs: [],
    tools: [],
    toasts: [],
    passed: [],
    launch: { cwd: '/w/work', sid: 'abcdabcd-0000-4000-8000-000000000001' },
    containers: new Map(),
    breaks: new Set(),
    statted: [],
    listed: [],
    unreadable: new Set(),
    fifos: new Set(),
    fifoReads: [],
    mtimes: new Map(),
    clock: mock.clock(on, { now: NOW_MS }),
    usage: new Map(),
    usageRuns: [],
    usageMaxInFlight: 0,
    usageKnobs: {},
    commands: new Map(),
  }
  const { files, links } = world
  const real = (path: string) => throughLinks(links, worldPath(path).replace(/\/+$/, ''))
  const isDir = (path: string) => [...files.keys()].some(key => key.startsWith(`${real(path)}/`))
  const record = (path: string, via: string) => world.written.push({ path, via })
  const write = (path: string, text: string, via: string) => {
    files.set(real(path), text)
    record(path, via)
  }
  let usageInFlight = 0
  /** One usage probe over `world.usage`: the fake's answer after the knobs (a process left in the table, a hold, the clock moved on). */
  const usageProbe = async <T,>(run: UsageRun, answer: (fake: UsageFake) => T): Promise<T> => {
    world.usageRuns.push(run)
    usageInFlight++
    world.usageMaxInFlight = Math.max(world.usageMaxInFlight, usageInFlight)
    try {
      world.usageKnobs.onRun?.()
      if (world.usageKnobs.linger === true) {
        const pid = 8100 + world.usageRuns.length
        world.table.procs.set(pid, { ppid: 1, start: String(pid), state: 'S', comm: 'claude', claude: { cwd: '/', configDir: run.isInherited ? '' : run.configDir, cmdline: `claude ${USAGE_ARGS.join(' ')}`, elapsedSec: 1 } })
      }
      if (world.usageKnobs.hold !== undefined) await world.usageKnobs.hold
      if (world.usageKnobs.stepMs !== undefined) await world.clock.advance(world.usageKnobs.stepMs)
      return answer(world.usage.get(run.isInherited ? 'inherited' : run.configDir) ?? 'missing')
    } finally {
      usageInFlight--
    }
  }
  mock.env(on, { HOME, ...opts.env })
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('tool.register', ($, e) => {
    world.tools.push({ name: e.name, description: e.description, inputSchema: e.inputSchema })
    return { value: { tool: `mcp__session-control__${e.name}` } }
  })
  on('fs.read', ($, e) => {
    if (world.fifos.has(real(worldPath(e.path)))) {
      world.fifoReads.push(worldPath(e.path))
      return new Promise<never>(() => undefined)
    }
    if (world.unreadable.has(real(worldPath(e.path)))) throw new Error(`EFBIG ${worldPath(e.path)}`)
    const text = files.get(real(worldPath(e.path)))
    if (text === undefined) throw new Error(`ENOENT ${worldPath(e.path)}`)
    // A range of bytes, as the engine reads one (the record's end, a file over the read cap).
    const { offset, length } = e as { offset?: number; length?: number }
    if (offset === undefined && length === undefined) return { value: text }
    return { value: new TextDecoder().decode(new TextEncoder().encode(text).slice(offset ?? 0, (offset ?? 0) + (length ?? Infinity))) }
  })
  on('fs.write', ($, e) => {
    write(worldPath(e.path), e.text, 'fs.write')
    return { value: undefined }
  })
  on('fs.exists', ($, e) => ({ value: files.has(real(worldPath(e.path))) || isDir(worldPath(e.path)) || world.fifos.has(real(worldPath(e.path))) }))
  on('fs.stat', ($, e) => {
    world.statted.push((e as { resolve?: boolean }).resolve === true ? `${worldPath(e.path)}+resolve` : worldPath(e.path))
    const path = worldPath(e.path).replace(/\/+$/, '')
    const target = real(path)
    const base = { mtimeMs: NOW_MS, isLink: links.has(path) }
    const realPath = (e as { resolve?: boolean }).resolve === true ? { realPath: target } : {}
    if (world.fifos.has(target)) return { value: { ...base, kind: 'other', size: 0, ...realPath } as FsStat }
    if (files.has(target)) return { value: { ...base, kind: 'file', size: new TextEncoder().encode(files.get(target) ?? '').length, ...realPath } as FsStat }
    if (isDir(path) || target === '/' || [HOME, ORCH, '/w', '/w/work'].includes(target)) return { value: { ...base, kind: 'dir', size: 0, ...realPath } as FsStat }
    // A link that leads nowhere is `other`, as the engine says it, with no realPath.
    if (links.has(path)) return { value: { ...base, kind: 'other', size: 0 } as FsStat }
    throw new Error(`ENOENT ${worldPath(e.path)}`)
  })
  on('fs.list', ($, e) => {
    world.listed.push(worldPath(e.path))
    const dir = real(worldPath(e.path))
    const names = new Set([...files.keys()].filter(key => key.startsWith(`${dir}/`)).map(key => key.slice(dir.length + 1).split('/')[0] ?? ''))
    // A link (in links) is listed as one, as the engine lists it: `other`, isLink, not followed.
    for (const link of links.keys()) if (link.startsWith(`${dir}/`) && !link.slice(dir.length + 1).includes('/')) names.add(link.slice(dir.length + 1))
    return {
      value: [...names].map(name =>
        links.has(`${dir}/${name}`)
          ? { name, kind: 'other', size: 0, mtimeMs: 0, isLink: true }
          : { name, kind: files.has(`${dir}/${name}`) ? 'file' : 'dir', size: (files.get(`${dir}/${name}`) ?? '').length, mtimeMs: NOW_MS },
      ) as never,
    }
  })
  on('process.run', ($, e) => {
    const argv = e.argv.map(String)
    world.runs.push(argv)
    const [cmd] = argv
    if (cmd === 'node' && argv[1] === '--version') {
      if (opts.isHelper === false) throw new Error('spawn node ENOENT')
      return { value: ok('v24.14.0\n') }
    }
    if (cmd === 'node' && argv[1]?.endsWith('/helper/host.mjs')) {
      if (world.breaks.has('helper')) return { value: { ...ok('', 1), stderr: 'Error: Cannot find module' } }
      const op = argv[2] ?? ''
      const request = JSON.parse(String(e.init?.stdin ?? '{}')) as Record<string, unknown>
      if (op === 'probeUsage') {
        const isInherited = request.isInherited === true
        return usageProbe({ configDir: String(request.configDir), isInherited, via: 'helper', argv }, fake => {
          const parsed = fake === 'missing' ? { ok: false, code: 'NO_CLAUDE' } : fake === 'timeout' ? { ok: false, code: 'TIMEOUT' } : usageAnswerOf(fake.stdout, fake.stderr, fake.exitCode)
          return { value: ok(JSON.stringify(parsed), parsed.ok ? 0 : 1) }
        })
      }
      if (op === 'processTree' && world.breaks.has('tree')) return { value: ok(JSON.stringify({ ok: false, code: 'IO' }), 1) }
      if (op === 'stopProcesses' && world.breaks.has('stop')) return { value: ok(JSON.stringify({ ok: false, code: 'IO' }), 1) }
      const steps = op === 'batch' ? (request.ops as Record<string, unknown>[]) : [{ op, ...request }]
      const run = () => {
        for (const step of steps) {
          if (['writeAtomic', 'append', 'rotate'].includes(String(step.op))) record(String(step.path), `helper:${String(step.op)}`)
          if (step.op === 'renameOver') record(String(step.to), 'helper:renameOver')
          if (step.op === 'removeFile') record(String(step.path), 'helper:removeFile')
        }
        const answer = helperAnswer(files, op, request, probeLines(world, (request.args as string[] | undefined) ?? []), real, new Map(), links, world.table)
        return { value: ok(JSON.stringify(answer), answer.ok === true ? 0 : 1) }
      }
      return world.holdHelper?.(op, request)?.then(run) ?? run()
    }
    // The bound of a task notification's prompt on its harvest (sleep 3): it ends when the test's clock gets there, as a
    // real pause takes its time.
    if (cmd === 'sleep' && argv[1] === '3') return world.clock.sleep(3000).then(() => ({ value: ok() }))
    if (cmd === 'mkdir' || cmd === 'sleep') return { value: ok() }
    if (cmd === 'test') {
      const path = argv[2] ?? ''
      const isThere = argv[1] === '-d' ? isDir(path) || ['/w/work', ORCH].includes(path) : argv[1] === '-s' ? (files.get(real(path)) ?? '') !== '' : files.has(real(path)) || isDir(path)
      return { value: ok('', isThere ? 0 : 1) }
    }
    // docker ps -q with the two label filters of a devcontainer: the id of the running container, or nothing.
    if (cmd === 'docker' && argv[1] === 'ps') {
      if (world.breaks.has('docker')) return { value: { ...ok('', 1), stderr: 'Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?\n' } }
      const label = (name: string) => argv.find(one => one.startsWith(`label=${name}=`))?.slice(`label=${name}=`.length) ?? ''
      const found = world.containers.get(devcontainerKey(label('devcontainer.local_folder'), label('devcontainer.config_file')))
      return { value: ok(found === undefined ? '' : `${found.id}\n`) }
    }
    if (cmd === 'git') {
      const answer = world.git?.(argv.slice(1))
      return { value: answer === undefined ? ok('', 128) : ok(answer.stdout, answer.exitCode) }
    }
    const command = world.commands.get(cmd ?? '')
    if (command !== undefined) {
      const answer = command(argv)
      return { value: ok(answer.stdout, answer.exitCode) }
    }
    throw new Error(`unexpected command ${argv.join(' ')}`)
  })
  // The launch's background task: the worker appears in the table, its sessions file written as the engine writes it.
  on('tool.call', { tool: 'Bash' }, ($, e) => {
    const command = String((e as { command?: unknown }).command ?? '')
    world.passed.push({ tool: 'Bash', input: { ...(e as object) } as Record<string, unknown> })
    world.onPassed?.('Bash', { ...(e as object) } as Record<string, unknown>)
    // A launch inside a devcontainer: `devcontainer exec ... sh -c '<inner>'`. The worker is a process of the container:
    // the host sees it under a host pid with its pid inside on its NSpid line, and reads neither its cwd nor its
    // environment; the engine inside writes its sessions file, named by the pid inside, with its cwd, into the config
    // directory the container mounts. Nothing starts when no such container runs.
    const words = shellWords(command)
    const exec = words.indexOf('exec', words.indexOf('devcontainer'))
    if (words.includes('devcontainer') && exec > 0 && (e as { run_in_background?: unknown }).run_in_background === true) {
      const option = (name: string) => words[words.indexOf(name, exec) + 1] ?? ''
      const container = world.containers.get(devcontainerKey(option('--workspace-folder'), option('--config')))
      const inner = shellWords(words[words.indexOf('-c', exec) + 1] ?? '')
      const flag = (name: string) => (inner.includes(name) ? inner[inner.indexOf(name) + 1] : undefined)
      if (container !== undefined && inner.includes('claude') && inner.includes('-p')) {
        const pid = world.launch.pid ?? 7001
        const nsPid = world.launch.nsPid ?? 23
        const resume = flag('--resume')
        world.table.procs.set(pid, { ppid: 6999, start: '777', state: 'S', comm: 'claude', nsPid, claude: { cwd: '', configDir: '', cmdline: `claude -p --model ${flag('--model') ?? ''}${resume === undefined ? '' : ` --resume ${resume}`} -n ${flag('-n') ?? ''} --dangerously-skip-permissions --output-format json` } })
        if (world.launch.isFileLate !== true) files.set(`${container.configDir}/sessions/${nsPid}.json`, JSON.stringify({ pid: nsPid, sessionId: world.launch.sid, cwd: world.launch.cwd, procStart: '777' }))
      }
      return { result: 'Command running in background with ID: mock' }
    }
    const model = (world.launch.isFound === true ? /--model '?([^'\s]+)'?/ : /--model (\S+)/).exec(command)?.[1]
    if ((e as { run_in_background?: unknown }).run_in_background === true && model !== undefined && command.includes(' -p ')) {
      const pid = world.launch.pid ?? 7001
      // The worker's CLAUDE_CONFIG_DIR: the one on the line, else the orchestrator's own it inherits (none: the default).
      const configDir = /CLAUDE_CONFIG_DIR='([^']*)'/.exec(command)?.[1] ?? opts.env?.CLAUDE_CONFIG_DIR ?? ''
      // The session name the launch passed with -n, as the process's command line shows it; a resume's session id too.
      const name = /\s-n '([^']*)'/.exec(command)?.[1] ?? 'w-x'
      const resume = /\s--resume '([^']*)'/.exec(command)?.[1]
      world.table.procs.set(pid, { ppid: 6999, start: '777', state: 'S', comm: 'claude', claude: { cwd: world.launch.cwd, configDir, cmdline: `claude -p --model ${model}${resume === undefined ? '' : ` --resume ${resume}`} -n ${name} --dangerously-skip-permissions --output-format json` } })
      if (world.launch.isFileLate !== true) files.set(`${configDir === '' ? `${HOME}/.claude` : configDir}/sessions/${pid}.json`, JSON.stringify({ sessionId: world.launch.sid, procStart: '777' }))
    }
    return { result: 'Command running in background with ID: mock' }
  })
  for (const tool of ['Edit', 'Write', 'NotebookEdit', 'MultiEdit']) {
    on('tool.call', { tool } as never, (($: unknown, e: Record<string, unknown>) => {
      world.passed.push({ tool, input: { ...e } })
      world.onPassed?.(tool, { ...e })
      return { result: 'done' }
    }) as never)
  }
  on('tool.call', { tool: 'PowerShell' } as never, (($: unknown, e: Record<string, unknown>) => {
    world.passed.push({ tool: 'PowerShell', input: { ...e } })
    return { result: 'done' }
  }) as never)
  on('ui.toast', ($, e) => {
    world.toasts.push(e.text)
    return { value: undefined }
  })
  on('ui.close', () => ({ value: undefined }) as never)
  on('ui.status', () => ({ value: undefined }) as never)
  on('ui.open', () => ({ value: { isPlaced: true } }) as never)
  on('ui.panes', () => ({ value: [] }) as never)
  return world
}

/** A live worker in the table and the registry: pid 4101 with its sessions file, a child bash and a grandchild sleep. */
export function seedLiveWorker(world: World, sid: string, entry: Record<string, unknown> = {}): Record<string, unknown> {
  const cfg = `${HOME}/.claude`
  world.table.procs.set(4101, { ppid: 4000, start: '5000', state: 'S', comm: 'claude', claude: { cwd: '/w/work', configDir: cfg, cmdline: 'claude -p --model haiku --output-format json' } })
  world.table.procs.set(4102, { ppid: 4101, start: '5001', state: 'S', comm: 'bash' })
  world.table.procs.set(4103, { ppid: 4102, start: '5002', state: 'S', comm: 'sleep' })
  world.files.set(`${cfg}/sessions/4101.json`, JSON.stringify({ sessionId: sid, procStart: '5000' }))
  return { title: 'live worker', pid: 4101, session_id: sid, config_dir: cfg, cwd: '/w/work', model: 'haiku', effort: 'low', result_file: `${RUNS}/live.json`, err_file: `${RUNS}/live.err`, ...entry }
}

// ---------------------------------------------------------------- what every test machine answers alike

/** The environment `env`, the session's cwd and the registrations of the plugin's commands and tools. */
export function machineBase(on: On, env: Record<string, string>): void {
  mock.env(on, env)
  on('session.start', ($, e) => ({ cwd: e.cwd }))
  on('command.register', ($, e) => ({ value: { command: e.name } }))
  on('tool.register', ($, e) => ({ value: { tool: `mcp__session-control__${e.name}` } }))
}

// ---------------------------------------------------------------- a Windows machine over a map of files

export const WIN_ENV = { OS: 'Windows_NT', USERPROFILE: 'C:\\w\\home' }
export const WIN_ORCH = 'C:/w/orch'
export const WIN_REGISTRY = 'C:/w/home/.claude/headless-sessions.json'
export const POWERSHELL = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'

/** A path as the plugin gave it: on a Linux host the kit takes C:/x for a relative path after the session's directory. */
export const winGiven = (path: string) => path.replace(/\\/g, '/').replace(/^.*?(?=[A-Za-z]:\/)/, '')

/** The session started in the Windows orchestrator's directory, as the engine gives it. */
export const startWinOrch = ($: { session: { start: (e: never) => Promise<unknown> } }) => $.session.start({ cwd: 'C:\\w\\orch', surface: null, isInteractive: true } as never)

/** What every Windows test machine answers alike: its environment, the session's cwd, the registrations, the toasts (kept in `toasts` when given) and no panes. */
export function winBase(on: On, env: Record<string, string>, toasts?: string[]): void {
  machineBase(on, env)
  on('ui.toast', ($, e) => {
    toasts?.push(e.text)
    return { value: undefined }
  })
  on('ui.panes', () => ({ value: [] }) as never)
}

/** fs.read and fs.write over `files`, keyed by `key` of the path the hook sees. */
export function winFiles(on: On, files: Map<string, string>, key: (path: string) => string): void {
  on('fs.read', ($, e) => {
    const text = files.get(key(e.path))
    if (text === undefined) throw new Error(`ENOENT ${e.path}`)
    return { value: text }
  })
  on('fs.write', ($, e) => {
    files.set(key(e.path), e.text)
    return { value: undefined }
  })
}
