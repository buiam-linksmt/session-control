import { atom, read, update } from 'claude-code'
import type { EngineInterface, ProcessRunInit, ProcessRunResult, Register, ToolCallResult } from 'claude-code'

import type { SectionAnimation, SessionEntry, SessionOutcome, SessionRow } from '../types'
import { ARCHIVE_SCHEMA, ARCHIVED_HEADING, DECISIONS_ARCHIVE, DECISION_SCHEMA, POINT_SCHEMA, QUEUE_SCHEMA, appendDecision, archiveDecisions, editOpenPoints, editQueue, findDecisionSection, listOpenPoints, listQueue } from './bookkeeping'
import type { Edit, Listing } from './bookkeeping'
import { backupName, dirOf, freshText, localDate } from './store'
import {
  TRACE_FILE,
  TRACE_KEEP,
  TRACE_MAX_BYTES,
  TRACE_MAX_STRING,
  chunkLines,
  failureText,
  isTraceSwitch,
  messageFields,
  needsRotation,
  rotationMoves,
  shownPicker,
  traceLine,
  traceMessage,
  utf8Bytes,
} from './trace'
import { selectHost } from './host'
import { findContainer, noContainerText } from './host-shared'
import type { Host, HostEnvName, HostPort, RemoveOutcome, TailShape, WorkerWant } from './host'
import { HELPER_SCRIPT, NODE_REFUSAL, NODE_WARNING, isNodeMissing, withHelper } from './host-helper'
import type { HelperNote } from './host-helper'
import { withPowerShellLaunch } from './host-powershell'
import { AUDIT_SCHEMA, ORCHESTRATOR_HEADING, auditText, retiredIds } from './audit'
import {
  ORPHANS_SHOWN,
  TOASTS_PER_PASS,
  driftStep,
  finishedOpenNotices,
  harvestNotices,
  promptNotices,
  isRegistrySound,
  isRepoDue,
  isRetireDue,
  lockStep,
  markOrphan,
  moreToastText,
  noticeKeyDir,
  noticeLine,
  noticeStoreKey,
  openPointCount,
  orphanGroupNotice,
  orphanNotice,
  orphanStep,
  parseNoticeState,
  pendingWith,
  pointStep,
  pruneFreeWaits,
  pruneHarvested,
  queueTasks,
  registryStep,
  repoStep,
  retireStep,
  secretNotice,
  stallStep,
  unitStep,
} from './notices'
import type { LockSeen, Notice, NoticeState, RegistryWatch } from './notices'
import { DRIFT_EVERY_SEC, DRIFT_SPEC, changedFiles, driftBandText, driftEverySec, driftNoticeMessage, sourceModDir } from './drift'
import { HOLDER_FILES, LOCK_EVERY_SEC, holderState, lockCandidates, lockDirsOf, lockFingerprint, lockHolder } from './locks'
import { DIGEST_SCHEMA, digestKeyDir, digestStoreKey, digestText, lastCallOf, withEvent } from './digest'
import type { DigestEvent } from './digest'
import { STOP_SCHEMA, abortCheck, stopProofText } from './stop'
import { signoffDenyText, signoffVerdict } from './guard'
import {
  GATE_ANSWER_SCHEMA,
  GATE_LOG,
  GATE_MAX_TOKENS,
  GATE_MODEL_DEFAULT,
  GATE_OVERRIDE_SCHEMA,
  GATE_PARALLEL,
  GATE_RETRY_MS,
  GATE_SYSTEM,
  GATE_TIMEOUT_MS,
  addedText,
  addedUnits,
  corpusFile,
  corpusView,
  editedText,
  gateDenyText,
  gateKeyDir,
  gateLogLine,
  gateNoticeText,
  gatePlaces,
  gateQuestion,
  gateReportText,
  gateStoreKey,
  gateUncheckedText,
  hash,
  isNoteName,
  keepVerdict,
  overrideNoticeText,
  overrideOf,
  parseAnswer,
  parseGateState,
  recordOverride,
  tieFindings,
  without,
} from './gate'
import type { Finding, GatePlaces, GateState, GateTrigger, RawFinding } from './gate'
import {
  RECORD_FILE,
  RECORD_MAX_BYTES,
  RECORD_TAIL_BYTES,
  REVIEW_PROMPT_SCHEMA,
  REVIEW_TEMPLATE,
  UNIT_RECORD_CHARS,
  UNIT_RECORD_SCHEMA,
  callOutcome,
  checkFields,
  fillTemplate,
  isCounted,
  lastTurn,
  namedSessions,
  namedUnits,
  noteUnits,
  noticeFields,
  parseRecord,
  promptFields,
  promptSource,
  readTarget,
  recordTool,
  replyFields,
  rotatedFiles,
  rotatedName,
  sessionUnits,
  toolFields,
  turnFields,
  unitRecordText,
  unitHits,
  unitTurns,
} from './record'
import type { CallOutcome, LineKind, LiveTurn, RecordLine, Seen } from './record'
import { turnChecks } from './record-checks'
import { agentAnswered, agentNotified, agentResumed, agentRowText, agentStarted, agentsAfterTurn, shownAgents } from './agents'
import type { CheckPlaces } from './record-checks'
import { findSecrets, secretScanLine, tallyFromAnswer, tallyOf } from './secrets'
import { hasSignoffBlock, isSkillTest, promptLint, signoffLint } from './lint'
import type { StandingRead } from './lint'
import type { SecretTally } from './secrets'
import type { StopReport } from './host'
import type { GitState, ListedFile } from './audit'
import {
  LIST_SESSIONS_SCHEMA,
  PANEL_SNAPSHOT_SCHEMA,
  READ_RESULT_CHARS,
  READ_RESULT_SCHEMA,
  SESSION_WRITES_SCHEMA,
  TAIL_LINES,
  WORKER_TAIL_SCHEMA,
  clean,
  firstTimestamp,
  isUnder,
  listSessionsText,
  matchSession,
  panelSnapshotText,
  plainText,
  readResultText,
  sessionWritesText,
  snapshotDetail,
  workerTailText,
} from './inspect'
import {
  LAUNCH_SCHEMA,
  ACK_SCHEMA,
  CLOSE_SCHEMA,
  RETIRE_SCHEMA,
  composePrompt,
  containerProbeDirs,
  devcontainerRefusal,
  entryDevcontainer,
  entrySessionsPid,
  fillFromEntry,
  filledFields,
  launchArgsOf,
  launchDevcontainer,
  sessionsPid,
  planRunFiles,
  promptSourceRefusal,
  rulesWanted,
  runFigures,
  withRunFigures,
  ackEntries,
  registerEntry,
  registerFinished,
  runCostText,
  withCostBefore,
  removeEntries,
  closeNextCalls,
  retireVerdict,
  sessionIdsProblem,
  annotateCleared,
  ackPeerNote,
  addPeerNote,
  buildRows,
  compactionDigest,
  checkLaunch,
  classifyResult,
  expandHome,
  findBySid,
  lintReport,
  formatHeader,
  elapsedText,
  desktopRowLines,
  desktopLineChars,
  desktopLines,
  indented,
  DESKTOP_HEADER,
  boxAt,
  buttonStep,
  desktopPaneScroll,
  buttonLook,
  desktopButtons,
  desktopFont,
  desktopGap,
  desktopIcons,
  desktopPreview,
  desktopAnimation,
  animationSchedule,
  animationNext,
  animationReversed,
  animatedBoxes,
  collapseStart,
  expandStart,
  previewLoopAt,
  PREVIEW_HOLD_MS,
  DESKTOP_ANIMATION_DEFAULT,
  desktopRowGap,
  desktopStyle,
  PANEL_ICON_GLYPH,
  PANEL_ICON_PRESS_LABEL,
  PANEL_ICON_PX,
  PANEL_MARK_PX,
  DESKTOP_BUTTONS_DEFAULT,
  DESKTOP_FONT_DEFAULT,
  DESKTOP_STYLE_DEFAULT,
  fontLook,
  PANEL_ICON_TEXT,
  PANEL_LOOKS,
  panelIconSvg,
  previewState,
  desktopSpareRows,
  DESKTOP_GAP_PX,
  isAnyOverflowing,
  pageCap,
  PAGE_LIST_CAP,
  PAGE_LOG_CAP,
  SECTION_ORDER,
  SECTIONS_LOG_CAP,
  sectionFit,
  SECTION_BOX_CHROME,
  sectionsScrollTo,
  sectionsSplitter,
  sliderMove,
  MIN_BOX,
  MIN_SESSIONS_BOX,
  clampOffset,
  holdOffset,
  nextBack,
  scrollbar,
  sectionBoxes,
  wheelTarget,
  TOAST_TITLES,
  toastText,
  wrapText,
  wrapLogLine,
  formatRow,
  paneWidths,
  cellWidth,
  launchTimeoutMs,
  mergeCompletion,
  missingPromptItems,
  parseOpenPoints,
  parseQueuedWork,
  parentDir,
  needsWorkspace,
  queuedFolders,
  worktreeBase,
  queueGroups,
  groupLabel,
  groupKey,
  newRegistryEntry,
  parseRegistry,
  parseTaskNotification,
  backgroundTaskId,
  isFinishedRun,
  pickArgv,
  pickWatched,
  summarizeTranscript,
  unackedPeers,
  rowStatus,
  slugify,
  launchName,
  SESSION_NAME,
  registerMode,
  sessionHolderPid,
  sessionFileFacts,
  setInbox,
  resumeGone,
  pidFromFile,
  reportCheck,
  resultReport,
  isWinAbsolute,
} from './core'
import {
  LIST_LICENCES_SCHEMA,
  PROBE_USAGE_SCHEMA,
  SCAN_CACHE_MS,
  findLicence,
  hasProbeRoom,
  isUsageFresh,
  licenceCandidates,
  licenceDirsOf,
  licenceOf,
  listLicencesText,
  notDiscoveredText,
  probeUsageText,
  usageWarning,
} from './licences'
import type { Licence, LicenceScan, UsageRow, UsageSeen } from './licences'
import type { AnimationSchedule, BoxWindow, ChipLook, ComposedPrompt, DesktopAnimation, DesktopButtons, DesktopFont, DesktopIcons, FontLook, DesktopPaneScroll, DesktopPreview, DesktopStyle, ExpandableId, PanelIcon, RetireVerdict, LaunchArgs, LaunchInput, PresentedPoint, ProcFact, ProcFacts, RegistryEdit, RunFigures, SectionBox, SectionId, TakeOverFacts, TempPlaces, Workspace } from './core'

const PLUGIN = 'session-control'
const PANE = 'session-control'
const TOOL = 'mcp__session-control__launch_worker'
const RETIRE_TOOL = 'mcp__session-control__retire_workers'
const ACK_TOOL = 'mcp__session-control__acknowledge_workers'
const POINT_TOOL = 'mcp__session-control__open_point'
const QUEUE_TOOL = 'mcp__session-control__queue_task'
const DECISION_TOOL = 'mcp__session-control__record_decision'
const LIST_TOOL = 'mcp__session-control__list_sessions'
const RESULT_TOOL = 'mcp__session-control__read_result'
const TAIL_TOOL = 'mcp__session-control__worker_tail'
const WRITES_TOOL = 'mcp__session-control__session_writes'
const SNAPSHOT_TOOL = 'mcp__session-control__panel_snapshot'
const AUDIT_TOOL = 'mcp__session-control__audit_state'
const CLOSE_TOOL = 'mcp__session-control__close_worker'
const ARCHIVE_TOOL = 'mcp__session-control__archive_decisions'
const STOP_TOOL = 'mcp__session-control__stop_worker'
const DIGEST_TOOL = 'mcp__session-control__turn_digest'
const LICENCES_TOOL = 'mcp__session-control__list_licences'
const USAGE_TOOL = 'mcp__session-control__probe_licence_usage'
/** As a pattern, like GATE_TOOL: the tool is there only where the unitRecord option is on. */
const RECORD_TOOL = /^mcp__session-control__unit_record$/
const REVIEW_TOOL = /^mcp__session-control__review_prompt$/
/** As a pattern: the engine's generated tool types name this tool only where the instructionGate option is on. */
const GATE_TOOL = /^mcp__session-control__gate_override$/
/** The engine's file-editing tools that can write a corpus file (NotebookEdit writes notebooks only). */
const EDIT_TOOLS = /^(Edit|Write|MultiEdit)$/
/** The engine tools the sign-off guard looks at (guard.ts): Bash and PowerShell, by their command. */
const SIGNOFF_TOOLS = /^(Bash|PowerShell)$/

/** How much of a transcript read_result reads when the whole is over the read cap: a final report can be one long row. */
const REPORT_TAIL: TailShape = { lines: 400, width: 400_000 }

const snapshot = atom({ plugin: 'session-control', key: 'snapshot' } as const, null)
const pendingNotes = atom({ plugin: 'session-control', key: 'pendingNotes' } as const, [])
/** The in-session agents (agents.ts). */
const agents = atom({ plugin: 'session-control', key: 'agents' } as const, [])
const pendingNotices = atom({ plugin: 'session-control', key: 'pendingNotices' } as const, [])
const driftBand = atom({ plugin: 'session-control', key: 'drift' } as const, null)
const ledger = atom({ plugin: 'session-control', key: 'ledger' } as const, [])
const watch = atom({ plugin: 'session-control', key: 'watch' } as const, null)
const queued = atom({ plugin: 'session-control', key: 'queued' } as const, null)
const boxBack = atom({ plugin: 'session-control', key: 'boxBack' } as const, 0)
const selectedPoint = atom({ plugin: 'session-control', key: 'selectedPoint' } as const, null)
const expandedGroup = atom({ plugin: 'session-control', key: 'expandedGroup' } as const, null)
const offsets = atom({ plugin: 'session-control', key: 'offsets' } as const, { sessions: 0, queue: 0, points: 0 })
const tab = atom({ plugin: 'session-control', key: 'tab' } as const, 'sessions')
const selected = atom({ plugin: 'session-control', key: 'selected' } as const, null)
const points = atom({ plugin: 'session-control', key: 'points' } as const, null)
const expanded = atom({ plugin: 'session-control', key: 'expanded' } as const, null)
const logPage = atom({ plugin: 'session-control', key: 'logPage' } as const, false)
const animation = atom({ plugin: 'session-control', key: 'animation' } as const, null)
const previewLoop = atom({ plugin: 'session-control', key: 'previewLoop' } as const, { expanded: null, animation: null })
const now = atom({ plugin: 'session-control', key: 'now' } as const, 0)
const boardDir = atom({ plugin: 'session-control', key: 'boardDir' } as const, '')

type Config = {
  orchestratorDir: string
  registrySetting: string
  completionWrites: boolean
  pollMs: number
  runsDir: string
  licencePickCommand: string
  debug: boolean
  /** The node executable the helper runs with; empty: `node` from the PATH. */
  nodePath: string
  /** `bash`: workers start through the Bash tool; `powershell`: on native Windows through the PowerShell tool (host-powershell.ts). */
  launchRoute: 'bash' | 'powershell'
  /** `on`: the poll-based notices (notices.ts); `off`: none of them (the completion notes stay). */
  notices: 'on' | 'off'
  /** The source mod folder the loaded mod is compared with (drift.ts); empty: `<orchestrator directory>/mod`; `off`: no band. */
  modSource: string
  /** The lock folders of the lock-holder notice (locks.ts), comma separated; empty: off. */
  lockDirs: string
  /** More licence directories for the licence tools (licences.ts), comma separated absolute paths; empty: none. */
  licenceDirs: string
  /** The instruction gate (gate.ts), and the model it asks. */
  instructionGate: boolean
  instructionGateModel: string
  /** The orchestrator's record (record.ts). */
  unitRecord: boolean
  /** How the desktop panel lets its sections scroll (core.ts desktopPaneScroll); an unknown value counts as `spare`. */
  desktopPaneScroll: DesktopPaneScroll
  /** The look of the desktop panel's `sections` view (core.ts desktopStyle); an unknown value counts as `tint-soft`. */
  desktopStyle: DesktopStyle
  /** How the `sections` view draws its `[+]`, `[-]` and `[x]` (core.ts desktopIcons); an unknown value counts as `text`. */
  desktopIcons: DesktopIcons
  /** A fixed sample state the desktop panel draws instead of the live one (core.ts desktopPreview); `off`: the live state. */
  desktopPreview: DesktopPreview
  /** The pixels between the boxes of the `sections` view's even view, and between a page's strip, box and wrapped titles (core.ts desktopGap). */
  desktopGap: number
  /** How the `sections` view draws its titles and icons (core.ts desktopButtons); an unknown value counts as `outline`. */
  desktopButtons: DesktopButtons
  /** The font colour and style of the `sections` view (core.ts desktopFont); an unknown value counts as `accent`. */
  desktopFont: DesktopFont
  /** How the `sections` view expands a section to its page and collapses it back (core.ts desktopAnimation); an unknown value counts as `smooth`. */
  desktopAnimation: DesktopAnimation
}

// Per load: a hot reload evaluates the module afresh and session.start re-arms.
let config: Config = {
  orchestratorDir: '',
  registrySetting: '~/.claude/headless-sessions.json',
  completionWrites: false,
  pollMs: 5000,
  runsDir: '~/.claude/session-control/runs',
  licencePickCommand: '',
  debug: false,
  nodePath: '',
  launchRoute: 'bash',
  notices: 'on',
  modSource: '',
  lockDirs: '',
  licenceDirs: '',
  instructionGate: false,
  instructionGateModel: GATE_MODEL_DEFAULT,
  unitRecord: false,
  desktopPaneScroll: 'spare',
  desktopStyle: DESKTOP_STYLE_DEFAULT,
  desktopIcons: 'text',
  desktopPreview: 'off',
  desktopGap: DESKTOP_GAP_PX,
  desktopButtons: DESKTOP_BUTTONS_DEFAULT,
  desktopFont: DESKTOP_FONT_DEFAULT,
  desktopAnimation: DESKTOP_ANIMATION_DEFAULT,
}
let isActive = false
/** Whether the orchestratorDir option is set: the mod then turns on without the CLAUDE.md heading. */
let isDirOptionSet = false
/**
 * What the finished-open lines (notices.ts) are worked out from at each prompt: the registry as the last refresh left it
 * (after its harvests), that refresh's probe and the queue it read. Kept from the last refresh that could read the
 * registry; undefined until one has.
 */
let finishedInput: { entries: readonly SessionEntry[]; facts: ProcFacts; queueText?: string | null } | undefined
// What the pane drew last, so the scroll hook knows which box a wheel tick is over: the boxes, their windows and, on the
// desktop, the spare rows drawn above and below the panel (0 elsewhere), or that it drew the page (desktopPaneScroll page).
let layout: { boxes: SectionBox[]; totals: Partial<Record<SectionId, BoxWindow>>; spare: number; isPage?: true } = { boxes: [], totals: {}, spare: 0 }
/**
 * The view the `sections` value drew last (desktopPaneScroll sections): `even`, a section's id, `log:<sid>` or
 * `log-page:<sid>`; undefined after any other drawing. A change asks the body to its start, or to its end for a log page.
 */
let sectionsView: string | undefined
/** The section the last desktop wheel move without a pointer scrolled (wheelTarget). */
let wheelLast: SectionId | undefined
/** Set while the desktop pane's window is being asked back to the middle of the spare rows (parkWindow). */
let isParking = false
/** Set once the drag strategy's slider (slider.ts) failed on the surface: the panel then draws its plain scroll bars. */
let isSliderFailed = false
let isAfterCompact = false
let isBusy = false
let isArmed = false
let isPolling = false
/** The display tick of the elapsed column, while the panel is shown; undefined when none runs. */
let displayTick: { cancel: () => void } | undefined
/**
 * The session rows the pane drew last (the sessions box's rows in view) and the second of the probe they come from;
 * undefined when its last drawing showed no session row (another section expanded, another tab, no entry). The display
 * tick redraws only when the elapsed text of one of these changes.
 */
let drawnSessions: { rows: SessionRow[]; probedSec: number } | undefined
/** The display tick's period: it only moves the `now` atom on, so the pane redraws its elapsed column. */
const DISPLAY_TICK_MS = 1000
/**
 * The step of the expand or collapse animation the `sections` view draws now (desktopAnimation), and the timer that moves
 * it on; null and undefined while none runs. The `animation` atom mirrors it so the pane redraws at each step; the pane
 * draws from this one, so a step left in the atom by an earlier load draws nothing.
 */
let liveAnimation: SectionAnimation | null = null
let animationTimer: { cancel: () => void } | undefined
/**
 * The desktopPreview `animate` loop's timer and the clock time its loop started at, while the panel is shown; undefined
 * when none runs. `isPreviewLoopWanted`: the pane's last drawing drew the loop, so the poll starts it again once the
 * panel is shown again.
 */
let previewLoopTimer: { cancel: () => void } | undefined
let previewLoopStartMs = 0
let isPreviewLoopWanted = false
/** A start of the loop under way (ensurePreviewLoop), and the count of starts and stops, so a start overtaken while it waited for the panes and the clock drops itself. */
let previewLoopPending: Promise<void> | undefined
let previewLoopGeneration = 0
/** The loop's frame drawn now (previewLoopAt); the `previewLoop` atom mirrors it, written only when it changes. */
let previewLoopFrame: { expanded: ExpandableId | null; animation: SectionAnimation | null } = { expanded: null, animation: null }
let lastError: string | undefined
/**
 * When the board last gathered (epoch ms): every poll sets it, while the snapshot atom's `at` moves only with the rows,
 * so an unchanged panel does not redraw; panel_snapshot tells the age of this one.
 */
let polledAt: number | undefined
/** The operations whose untraced helper call failed and was traced this load: once each, as each later line would be written by the write that failed. */
const quietFailuresTraced = new Set<string>()
/** Whether the toast that no usable Node is found was shown since Node was last found (or since the load). */
let isNodeWarned = false
/** The most trace lines held in memory while no usable Node is found to write them. */
const TRACE_HELD_MAX = 2000
/** The host adapter of this load (hostOf); a hot reload, or a test's fresh register, chooses again. */
let host: Promise<Host> | undefined
/** The system temporary directory of the orphan rule (tempPlaces), read at the first probe of a load. */
let temp: Promise<TempPlaces> | undefined
const harvested = new Set<string>()
/** Session names this session gave to launches: two launches in the same second still get different names. */
const issuedNames = new Set<string>()
/**
 * Whether the sign-off guard checks this load's commands: set only when the session runs in the orchestrator directory
 * and the board is on there (startSession); else the guard passes every call.
 */
let isGuarded = false
/**
 * The instruction gate of this load (gate.ts): its state, read from $.store at the session's start (a first run records
 * the corpus as it stands); whether its tool is registered; the corpus files a call is editing or being checked for now,
 * which the backstop leaves to that call; and when a backstop check last failed (epoch ms).
 */
let gateLoading: Promise<GateState> | undefined
let isGateArmed = false
let gateBusy: string[] = []
let gateFailedAt: number | undefined
/**
 * The orchestrator's record of this load (record.ts): its writes, one after the other; whether the file's end was read
 * and its tool registered; the file's size as last known; the running turn, and the units of the turn before it.
 */
let recordChain: Promise<void> = Promise.resolve()
let isRecordLoaded = false
let isRecordArmed = false
let recordSize = 0
type OpenTurn = { id: string; seen: Seen[]; written: number; named: string[]; reads: Record<string, number>; targets: string[] }
let recordTurn: OpenTurn | undefined
let recordUnits: string[] = []
/**
 * The notices' debounce state of this load (notices.ts), read from $.store at its first use under the orchestrator
 * directory's key and written back when it changes; `noticeSaved` is the text last written. A store that cannot be read
 * or written leaves the state in memory for the load.
 */
let noticeState: NoticeState | undefined
let noticeKey: string | undefined
let noticeSaved = ''
/** The notice passes run one after the other: each reads and changes the one state. */
let noticeChain: Promise<void> = Promise.resolve()
/** A $.store failure is traced once per load: a store that keeps failing would add a line at every change. */
let isStoreFailTraced = false
/** The registry-unreadable episode of this load (notices.ts, registryStep): in memory only. */
let registryWatch: RegistryWatch = {}
/** The drift check's interval (drift.ts, driftEverySec), when it last ran (epoch ms) and whether one runs now. */
let driftEvery = DRIFT_EVERY_SEC
let driftAt: number | undefined
let isDriftChecking = false
/** When the lock check last ran (epoch ms). */
let lockAt: number | undefined
/** turn_digest's ledger of this load (digest.ts): the events since the last call, how many were dropped, and the load's start. */
let digestEvents: DigestEvent[] = []
let digestDropped = 0
let loadedAt = 0
/** The licence tools' directory scan (licences.ts), kept SCAN_CACHE_MS in memory; `key` the home, default and option it was made for. */
let licenceScan: { key: string; scan: LicenceScan } | undefined
/** The folders the Windows probe also looks in for sessions files (probeConfigDirs), kept SCAN_CACHE_MS apart from licenceScan; `key` as its. */
let probeDirs: { key: string; dirs: string[]; at: number } | undefined
/** How many claude processes the last Windows probe read without a command line (noteUnreadable); a trace line when it changes. */
let unreadableSeen = 0
/** probe_licence_usage's answers per licence directory (licences.ts, isUsageFresh), in memory for the load. */
const usageSeen = new Map<string, UsageSeen>()
/** How long a launch looks for its new worker, by the clock, and how many probes it makes at most meanwhile. */
const LAUNCH_FIND_SEC = 30
const LAUNCH_FIND_TRIES = 15
/** How long after its launch a worker that did not appear within LAUNCH_FIND_SEC is still looked for by the poll. */
const LATE_LAUNCH_SEC = 600
/**
 * A launch whose worker did not appear within LAUNCH_FIND_SEC: what its registry entry needs, and until when (epoch ms)
 * the poll looks for it (registerLate). In memory for the load: a reload forgets it, and the worker is then an orphan row.
 */
type LateLaunch = {
  args: LaunchArgs
  verdict: { configDir: string; resumeSid?: string; isConfigInherited?: boolean; isTakeOver?: boolean }
  want: WorkerWant
  known: ReadonlySet<number>
  launchedAt: number
  files: { result: string; err: string }
  name: string
  prompt: { promptFile?: string; section?: string }
  until: number
}
let lateLaunches: LateLaunch[] = []
/**
 * A worker registered with its pid before its sessions file named its session (a resume whose engine writes the file
 * once it has loaded the transcript): the poll reads that file until it names the session and its socket, then writes
 * the socket (and name) into the entry (fillInboxes). In memory for the load, until LATE_LAUNCH_SEC after the launch.
 */
type InboxWait = { sessionId: string; pid: number; configDir: string; until: number }
let inboxWaits: InboxWait[] = []
/**
 * A task notification: its status and, when its task id names a launch of this load (launchTasks), that launch's result
 * file, which names the worker the status belongs to.
 */
type TaskNotice = { status?: string; resultFile?: string }
/** The background task id of each launch of this load (the launch tool's answer), with the launch's result file. */
const launchTasks = new Map<string, string>()
/**
 * The statuses of task notifications that name a launch, by its result file, for the refresh running when they came,
 * which may harvest that worker before the notification's own: taken by the next harvest, dropped when that refresh ends.
 */
const keptStatuses = new Map<string, string>()
/**
 * How long a prompt that carries a task notification (a worker's exit) waits for the harvest it starts, so the finished
 * worker's completion note rides on that prompt. The wait is a pause in a process (host.pause: Linux `sleep`, the
 * helper's `pause` on Windows), which the hook's 10 s budget does not count; past it the prompt goes on without the note,
 * the harvest runs to its end and its note rides on the next prompt.
 */
const PROMPT_HARVEST_SEC = 3
/** The refresh running now, ended when it ends: a prompt's harvest waits for it before it runs its own. */
let refreshing: Promise<void> | undefined
/**
 * One process probe at a time (on Windows each is a PowerShell start of seconds): whether one runs now, whether a launch
 * is looking for its worker, and until when (epoch ms) the poll rests after a probe that took longer than its interval
 * (as long again as that probe took, from its end). The poll's tick skips its refresh while any of them holds; any other
 * caller waits for a running probe to end (probe).
 */
let isProbing = false
let isLaunchSearching = false
let pollRestUntil = 0
/** How long a caller waits for a running probe to end before it probes anyway, and the pause between its checks. */
const PROBE_WAIT_MS = 60_000
const PROBE_WAIT_STEP_SEC = 0.25
/**
 * The last tracking problem toasted and when it was last seen (epoch ms): the same problem is toasted again only once
 * TRACKING_QUIET_MS have passed without it, so a probe that fails now and then is one episode and one toast.
 */
let trackingToasted: { text: string; seenAt: number } | undefined
const TRACKING_QUIET_MS = 600_000
/**
 * On a surface other than the terminal (the desktop app's Code tab, a phone, an editor) a plugin's newer toast takes the
 * place of its toast on show, so of toasts raised together only the last was seen ("Session finished" replaced by a
 * notice toast of the same pass). There each completion, notice and summary toast shows for TOAST_SHOW_MS (the 8 s of a
 * completion toast) before the next goes out: while one shows (toastHold, its timer) the toasts raised after it wait in
 * heldToasts, in order, at most TOAST_QUEUE_MAX. Past that the newest waiting notice toast (a completion toast only when
 * nothing else waits) is folded into one summary toast, `N more notices: see the next prompt`, which goes out after the
 * waiting ones (queueMore, its count); the summary of the notices past their per-source cap joins that count. The
 * terminal's stack draws a plugin's toasts together: there nothing waits. The tracking, trace and Node helper toasts
 * never wait. `isToastHeldHere` says whether such a surface is drawn on: read at the board's start and at each poll
 * ($.session.surfaces()).
 */
type HeldToast = { text: string; timeoutMs: number; isCompletion: boolean; more: number }
let toastHold: { cancel: () => void } | undefined
let heldToasts: HeldToast[] = []
let queueMore = 0
let isToastHeldHere = false
const TOAST_SHOW_MS = 8000
const TOAST_QUEUE_MAX = 5
/**
 * While no surface is attached (`$.session.surfaces()` answers none: a desktop session its app does not show yet, a `-p`
 * run) a toast would never be seen: the completion, notice and summary toasts wait in unattachedToasts, each with the
 * time it was raised, and go out through the queue above once a surface attaches (read at each poll, and at once when a
 * client attaches: session.attach), those raised within UNATTACHED_TOAST_MS; older ones are dropped. Their notes and
 * notice lines reach the model as ever. A surfaces read that fails holds nothing.
 */
let isUnattached = false
let unattachedToasts: { toast: HeldToast; at: Promise<number> }[] = []
const UNATTACHED_TOAST_MS = 60_000
const UNATTACHED_TOASTS_MAX = 50
/**
 * Whether a call is probing now: at most one `claude -p /usage` runs at a time, across calls too. A call that finds one
 * running does not wait for it (a wait on another call's work would count against the hook's own 10 s budget): it
 * answers from memory and names the rest for the next call.
 */
let isUsageProbing = false

// The debug trace (the debug option or SESSION_CONTROL_DEBUG), written only once the board is on in this session: lines
// wait here until the hook that made them ends or the next poll tick, whichever comes first. Off, every trace call
// returns at its first check.
type TraceEntry = { seq: number; at?: number; stamp: Promise<void>; event: string; fields: Record<string, unknown> }
let isTraceWanted = false
let isTracing = false
let traceStart: Record<string, unknown> = {}
let traceSeq = 0
let traceRenders = 0
let traceFile: string | undefined
let isTraceFlushing = false
let isTraceFailNoted = false
const traceBuffer: TraceEntry[] = []

// The validator requires `$` to be handed only to functions declared at the
// top of the file, so every helper that touches `$` lives here.

/** A helper file of the orchestrator directory. */
function orchPath(file: string): string {
  return `${config.orchestratorDir.replace(/\/+$/, '')}/${file}`
}

/** True when two values serialise alike, ignoring one key: the poll skips a redraw for an unchanged value. */
function isSame(a: unknown, b: unknown, ignore?: string): boolean {
  const key = (value: unknown) => JSON.stringify(value, (name, part) => (name === ignore ? undefined : part))
  return key(a) === key(b)
}

/** A tool call's input as a plain record. */
const plain = (e: unknown) => e as Record<string, unknown>

/** An error's message, for a trace line. */
const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 300)

/** Records one trace line; off, it returns at its first check. The time is asked now and waited for at the flush. */
function trace($: EngineInterface, event: string, fields: Record<string, unknown> = {}): void {
  if (!isTracing) return
  const entry: TraceEntry = { seq: ++traceSeq, event, fields, stamp: Promise.resolve() }
  try {
    entry.stamp = $.clock.now().then(
      ms => {
        entry.at = ms
      },
      () => undefined,
    )
  } catch {
    // the line keeps no time
  }
  traceBuffer.push(entry)
}

/** A caught error, traced with where it was caught: its kind when known and its message as traceMessage keeps it. */
function traceError($: EngineInterface, where: string, err: unknown): void {
  if (!isTracing) return
  trace($, 'error', { where, ...messageFields(errorText(err)) })
}

/** The trace starts when the board goes on, with the session's start line, once per load. */
function startTrace($: EngineInterface): void {
  if (!isTraceWanted || isTracing) return
  isTracing = true
  trace($, 'session.start', traceStart)
}

/**
 * `$.process.run`; with the trace on also a line: the command as `shown` gives it (else its argv), the exit code, the
 * time taken and the size of stderr, never its text.
 */
async function run($: EngineInterface, argv: readonly string[], init?: ProcessRunInit, isQuiet = false, shown?: Record<string, unknown>): Promise<ProcessRunResult> {
  if (!isTracing || isQuiet) return $.process.run(argv, init)
  const command = shown ?? { argv: [...argv] }
  const now = () => $.clock.now().catch(() => 0)
  const startedAt = await now()
  try {
    const ran = await $.process.run(argv, init)
    const stderr = ran.stderr === '' ? {} : { stderrBytes: utf8Bytes(ran.stderr) }
    trace($, 'process.run', { ...command, exitCode: ran.exitCode, ms: (await now()) - startedAt, ...stderr })
    return ran
  } catch (err) {
    trace($, 'process.run', { ...command, ms: (await now()) - startedAt, error: traceMessage(errorText(err)) })
    throw err
  }
}

/** `$.fs.write`; with the trace on also a line with the path and the byte count. */
async function write($: EngineInterface, path: string, text: string, isQuiet = false): Promise<void> {
  if (!isTracing || isQuiet) return $.fs.write(path, text)
  try {
    await $.fs.write(path, text)
    trace($, 'fs.write', { path, bytes: utf8Bytes(text) })
  } catch (err) {
    trace($, 'fs.write', { path, bytes: utf8Bytes(text), error: traceMessage(errorText(err)) })
    throw err
  }
}

/**
 * Writes the buffered trace lines; a flush already running takes the lines that arrive meanwhile, until none is left
 * with `isDrain` (the poll's tick), else for one more pass at most, so a hook that waits for it waits for at most two
 * writes. A failure is swallowed and toasted once: the trace never stops the mod.
 */
async function flushTrace($: EngineInterface, isDrain = false): Promise<void> {
  if (!isTracing || isTraceFlushing || traceBuffer.length === 0) return
  isTraceFlushing = true
  try {
    // Without a usable Node the trace cannot be written: its newest lines wait here until Node is found.
    if (!(await nodeReady($))) {
      traceBuffer.splice(0, Math.max(0, traceBuffer.length - TRACE_HELD_MAX))
      return
    }
    for (let pass = 0; traceBuffer.length > 0 && (isDrain || pass < 2); pass++) {
      const entries = traceBuffer.splice(0)
      await Promise.all(entries.map(entry => entry.stamp))
      const lines = entries.map(entry => traceLine(entry.seq, entry.at ?? 0, entry.event, entry.fields))
      const problem = await writeTrace($, lines).catch((err: unknown) => errorText(err))
      if (problem !== undefined && !isTraceFailNoted) {
        isTraceFailNoted = true
        $.ui.toast(toastText(TOAST_TITLES.trace, `the debug trace cannot be written (${problem.slice(0, 200)}); the mod goes on without it`), { timeoutMs: 10000 })
      }
    }
  } catch {
    // never let the trace break a hook
  } finally {
    isTraceFlushing = false
  }
}

/**
 * Appends lines to trace.log in the runs directory, rotating it first when it would grow past its limit. The size is
 * read before each append: other sessions may write the same trace.
 */
async function writeTrace($: EngineInterface, lines: readonly string[]): Promise<string | undefined> {
  const path = traceFile ?? (traceFile = `${await runsPath($)}/${TRACE_FILE}`)
  for (const chunk of chunkLines(lines)) {
    const adding = utf8Bytes(chunk.join('\n')) + 1
    const isRotationDue = needsRotation((await $.fs.stat(path).catch(() => undefined))?.size ?? 0, adding)
    const rotation = isRotationDue ? { path, adding, keep: TRACE_KEEP, maxBytes: TRACE_MAX_BYTES, moves: rotationMoves(path) } : undefined
    // The helper's append makes the runs directory when nothing has made it yet (outside the orchestrator directory).
    const problem = await (await hostOf($)).rotateAndAppend(portOf($), path, chunk, rotation)
    if (problem !== undefined) return problem
  }
  return undefined
}

/** Runs a hook's work and then writes the trace lines it made. */
async function traced<T>($: EngineInterface, work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } finally {
    await flushTrace($)
  }
}

// Every machine call goes through the host adapter (host.ts): host-posix.ts on Linux and WSL, host-windows.ts on
// native Windows. hostOf is the one place the platform is chosen; nothing else here branches on it.

/**
 * The adapter of this load, chosen once by selectHost from OS and USERPROFILE at the first hook that needs it
 * (session.start); on native Windows with the launchRoute option `powershell` workers start through the PowerShell
 * tool (host-powershell.ts). withHelper (host-helper.ts) makes the Host of it: its file operations, the usage probe and
 * on Linux the process probe and the stop go through the Node helper, which is looked for at the first operation.
 */
async function hostOf($: EngineInterface): Promise<Host> {
  // A choice that failed (the environment unreadable) is made again by the next hook.
  host ??= chooseHost($).catch((err: unknown) => {
    host = undefined
    throw err
  })
  return host
}

async function chooseHost($: EngineInterface): Promise<Host> {
  const selected = selectHost({ OS: await $.env.get('OS'), USERPROFILE: await $.env.get('USERPROFILE') })
  // The PowerShell route is Windows' own: on Linux and WSL the option changes nothing.
  const base = config.launchRoute === 'powershell' && selected.platform === 'windows' ? withPowerShellLaunch(selected) : selected
  const node = config.nodePath.trim() === '' ? 'node' : expandHome(config.nodePath.trim(), await base.homeDir(portOf($)))
  return withHelper(base, { node, script: `${$.plugin.root.replace(/[\\/]+$/, '')}/${HELPER_SCRIPT}` })
}

/** The engine facilities the adapter may use, over this hook's `$`: the adapter never holds `$` itself. */
function portOf($: EngineInterface): HostPort {
  return {
    run: (argv, init, isQuiet, shown) => run($, argv, init, isQuiet, shown),
    read: path => $.fs.read(path),
    write: (path, text, isQuiet) => write($, path, text, isQuiet),
    exists: path => $.fs.exists(path),
    stat: path => $.fs.stat(path),
    now: () => $.clock.now(),
    env: name => hostEnv($, name),
    runsDir: () => runsPath($),
    noteHelper: note => noteHelper($, note),
  }
}

/** An environment variable the adapter reads, each by its literal name. */
async function hostEnv($: EngineInterface, name: HostEnvName): Promise<string | undefined> {
  if (name === 'HOME') return $.env.get('HOME')
  if (name === 'USERPROFILE') return $.env.get('USERPROFILE')
  return $.env.get('SystemRoot')
}

/**
 * The Node helper's word: its detection is one trace line per change; a helper call that failed is a trace line with the
 * operation and the code. The failure of an untraced operation (the trace's own write) is traced once per operation: a
 * line for each would be written by the write that failed, and the flush would never end.
 */
function noteHelper($: EngineInterface, note: HelperNote): void {
  if (note.kind === 'node') {
    const { kind, ...fields } = note
    trace($, 'helper', fields)
    return
  }
  if (note.isQuiet && quietFailuresTraced.has(note.op)) return
  if (note.isQuiet) quietFailuresTraced.add(note.op)
  trace($, 'helper.failed', { op: note.op, code: note.code })
}

/** Whether a usable Node is found (host.nodeReady): without it the host's machine operations refuse. */
async function nodeReady($: EngineInterface): Promise<boolean> {
  return (await hostOf($)).nodeReady(portOf($))
}

async function homeDir($: EngineInterface): Promise<string> {
  return (await hostOf($)).homeDir(portOf($))
}

/** A path from the settings with `~` expanded, in the form the host stores. */
async function settingPath($: EngineInterface, setting: string): Promise<string> {
  const machine = await hostOf($)
  return machine.nativePath(expandHome(setting, await machine.homeDir(portOf($))))
}

async function registryPath($: EngineInterface): Promise<string> {
  return settingPath($, config.registrySetting)
}

/** The registry's text; a missing or unreadable file reads as empty (readRegistryFile tells them apart). */
async function readRegistryText($: EngineInterface): Promise<string> {
  return (await readRegistryFile($)) ?? ''
}

/** The registry's text, or undefined when the file is missing or cannot be read. */
async function readRegistryFile($: EngineInterface): Promise<string | undefined> {
  const path = await registryPath($)
  return $.fs.read(path).catch(() => undefined)
}

/** Writes a file through a temporary sibling and a rename (host.writeAtomic); false when `expected` no longer holds. */
async function writeAtomic($: EngineInterface, path: string, text: string, expected?: string): Promise<boolean> {
  return (await hostOf($)).writeAtomic(portOf($), path, text, expected)
}

/**
 * One registry edit: read the text, edit it, write it through writeAtomic against the text read; when another
 * writer changed the file meanwhile, read and edit once more. A missing file is `missing` when given, else there is
 * nothing to edit; a file that is there but cannot be read is never written. Answers what went wrong, if anything.
 */
async function editRegistry($: EngineInterface, edit: (text: string) => Promise<RegistryEdit>, missing?: string): Promise<string | undefined> {
  const path = await registryPath($)
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await $.fs.read(path).catch(() => undefined)
    if (text === undefined && (await $.fs.exists(path).catch(() => true))) return 'the registry cannot be read'
    const base = text ?? missing
    if (base === undefined) return undefined
    const edited = await edit(base)
    if (!edited.ok) return edited.error
    if (edited.text === text) return undefined
    try {
      if (await writeAtomic($, path, edited.text, text)) return undefined
    } catch (err) {
      traceError($, 'registry write', err)
      return String(err)
    }
  }
  return 'the registry changed while it was being edited; nothing written'
}

/** Appends lines to a log file without reading it, so a log of any size takes them (host.append). Answers what went wrong. */
async function appendLog($: EngineInterface, path: string, lines: readonly string[], isQuiet = false): Promise<string | undefined> {
  const traceAppend = (exitCode: number) => {
    if (isTracing && !isQuiet) trace($, 'fs.append', { path, bytes: utf8Bytes(lines.join('\n')) + 1, lines: lines.length, exitCode })
  }
  return (await hostOf($)).append(portOf($), path, lines, isQuiet, traceAppend)
}

/** Backups are written once per file, tool and day, before the first change of that day. */
async function backupOnce($: EngineInterface, file: string, tool: string, today: string, text: string): Promise<void> {
  const backup = orchPath(`backups/${backupName(file, tool, today)}`)
  if ((await $.fs.read(backup).catch(() => undefined)) === undefined) await write($, backup, text)
}

/** A missing helper file is created from scratch, with its directory; an existing file is never touched. */
async function ensureFile($: EngineInterface, path: string, file: string): Promise<void> {
  const initial = freshText(file)
  if (initial === undefined) return
  if ((await $.fs.read(path).catch(() => undefined)) !== undefined) return
  await (await hostOf($)).createFile(portOf($), path, initial)
}

/** Fresh environment: the helper files, the backup directory and the runs directory exist before anything reads them. */
async function ensureHelperFiles($: EngineInterface): Promise<void> {
  for (const file of ['open-points.json', 'task-queue.json', 'agreed-decisions.md', 'open-points-archive.md']) {
    await ensureFile($, orchPath(file), file)
  }
  await ensureFile($, await registryPath($), 'headless-sessions.json')
  await (await hostOf($)).prepareHelperDirs(portOf($), orchPath('backups'))
}

/**
 * The process facts (host.probe); `configDirs` are where the probe may look for sessions files too. On Windows the probe
 * finds a claude process's cwd and config dir only through its sessions file, so it also looks under the orchestrator's
 * own config dir and the discovered licences (probeConfigDirs); on Linux it reads both from /proc for every process and
 * takes none of them. A claude process inside a container is the exception there: /proc gives neither for it, so the
 * Linux probe looks under the config dirs of the devcontainer launches in flight (`containerDirs`) and of the registry
 * entries that record a devcontainer (containerProbeDirs); with none of those it is asked exactly what it was.
 */
async function probe($: EngineInterface, entries: readonly SessionEntry[], configDirs: readonly string[] = [], containerDirs: readonly string[] = []): Promise<ProcFacts> {
  const machine = await hostOf($)
  // One probe at a time: a running one is waited for in short pauses, each a process (host.pause), never on the hook's
  // own clock; past PROBE_WAIT_MS (by the clock, or by the count of pauses) this one runs anyway.
  const waitFrom = await $.clock.now()
  for (let step = 0; isProbing && step < PROBE_WAIT_MS / (PROBE_WAIT_STEP_SEC * 1000) && (await $.clock.now()) - waitFrom < PROBE_WAIT_MS; step++) {
    await machine.pause(portOf($), PROBE_WAIT_STEP_SEC)
  }
  isProbing = true
  const startedAt = await $.clock.now()
  try {
    const isWindows = machine.platform === 'windows'
    const extra = isWindows ? (await probeConfigDirs($).catch(() => [])).filter(dir => !configDirs.some(one => machine.isDefaultConfigDir(one, dir))) : []
    const facts = await machine.probe(portOf($), entries, isWindows ? [...configDirs, ...extra] : containerProbeDirs(entries, containerDirs))
    if (isWindows) noteUnreadable($, facts)
    temp ??= tempPlaces($, isWindows)
    return { ...facts, temp: await temp }
  } finally {
    isProbing = false
    // A probe longer than the poll's interval rests the poll for as long again (on Windows under load).
    const endedAt = await $.clock.now().catch(() => startedAt)
    if (endedAt - startedAt > config.pollMs) pollRestUntil = endedAt + (endedAt - startedAt)
  }
}

/**
 * A claude process whose command line the probe could not read (on Windows: an elevated one, seen by an orchestrator
 * that is not elevated) never counts as a `-p` session, so it is no orphan row; the debug trace counts them in a
 * `probe` line each time that count changes.
 */
function noteUnreadable($: EngineInterface, facts: ProcFacts): void {
  const count = facts.claude.filter(one => one.cmdline === '').length
  if (count === unreadableSeen) return
  unreadableSeen = count
  trace($, 'probe', { unreadableCommandLines: count })
}

/** The system temporary directory for the orphan rule's e2e exemption: on Linux `/tmp` and `$TMPDIR` when it is set. */
async function tempPlaces($: EngineInterface, isWindows: boolean): Promise<TempPlaces> {
  const tmpdir = isWindows ? undefined : await $.env.get('TMPDIR').catch(() => undefined)
  return { isWindows, dirs: tmpdir === undefined || tmpdir === '' ? ['/tmp'] : ['/tmp', tmpdir] }
}

/** The registry entries with the live process facts, or the refusal when the registry cannot be read. */
async function registryAndFacts($: EngineInterface): Promise<{ entries: SessionEntry[]; facts: ProcFacts } | { deny: string }> {
  const parsed = parseRegistry(await readRegistryText($))
  if (!parsed.ok) return { deny: `${PLUGIN}: ${parsed.error}` }
  return { entries: parsed.entries, facts: await probe($, parsed.entries) }
}

/** The runs directory (worker results, errors and the cleared log). */
async function runsPath($: EngineInterface): Promise<string> {
  return settingPath($, config.runsDir)
}

const shortIds = (ids: readonly string[]) => (ids.length === 0 ? 'none' : ids.map(id => id.slice(0, 8)).join(', '))

const writeFailed = (why: string) => `registry write FAILED: ${why.slice(0, 120)}`

/**
 * A completion, notice or summary toast (`more`: the notices a summary tells): shown now, or queued while another shows
 * (toastHold), which on a surface other than the terminal each one does for TOAST_SHOW_MS.
 */
function raiseToast($: EngineInterface, text: string, timeoutMs: number, isCompletion = false, more = 0): void {
  if (isUnattached) {
    unattachedToasts.push({ toast: { text, timeoutMs, isCompletion, more }, at: $.clock.now().catch(() => 0) })
    if (unattachedToasts.length > UNATTACHED_TOASTS_MAX) unattachedToasts.shift()
    return
  }
  if (toastHold === undefined) {
    showToast($, { text, timeoutMs, isCompletion, more })
    return
  }
  // A summary joins the queue's own: one summary toast after the waiting ones.
  if (more > 0) {
    queueMore += more
    return
  }
  heldToasts.push({ text, timeoutMs, isCompletion, more })
  while (heldToasts.length > TOAST_QUEUE_MAX) {
    const notice = heldToasts.findLastIndex(one => !one.isCompletion)
    heldToasts.splice(notice === -1 ? heldToasts.length - 1 : notice, 1)
    queueMore += 1
  }
}

/** Shows one toast; on a surface other than the terminal the next waits for its TOAST_SHOW_MS. */
function showToast($: EngineInterface, one: HeldToast): void {
  $.ui.toast(one.text, { timeoutMs: one.timeoutMs })
  if (isToastHeldHere) holdToasts($)
}

/**
 * Where the session draws: on a surface other than the terminal each toast holds the next ones; on none at all toasts
 * wait for one (unattachedToasts), and go out once one is there.
 */
async function readToastSurfaces($: EngineInterface): Promise<void> {
  const surfaces = await $.session.surfaces().then(
    list => list,
    () => undefined,
  )
  isToastHeldHere = (surfaces ?? []).some(one => one !== 'terminal')
  isUnattached = surfaces !== undefined && surfaces.length === 0
  await settleUnattached($)
}

/**
 * The toasts kept while no surface was attached: those raised within UNATTACHED_TOAST_MS go out through the queue once a
 * surface is attached (still kept while none is), older ones are dropped (a toast.dropped trace line counts them).
 */
async function settleUnattached($: EngineInterface): Promise<void> {
  if (unattachedToasts.length === 0) return
  const waiting = unattachedToasts
  unattachedToasts = []
  const now = await $.clock.now()
  const ats = await Promise.all(waiting.map(one => one.at))
  const fresh = waiting.filter((_, at) => now - (ats[at] ?? 0) <= UNATTACHED_TOAST_MS)
  if (fresh.length < waiting.length) trace($, 'toast.dropped', { count: waiting.length - fresh.length, isUnattached })
  if (isUnattached) {
    unattachedToasts = [...fresh, ...unattachedToasts]
    return
  }
  for (const one of fresh) raiseToast($, one.toast.text, one.toast.timeoutMs, one.toast.isCompletion, one.toast.more)
}

/**
 * Holds the toasts after the one shown for TOAST_SHOW_MS, then lets out the next waiting one, then the summary of those
 * folded; all that wait at once when the session no longer draws on such a surface.
 */
function holdToasts($: EngineInterface): void {
  toastHold = $.clock.after(TOAST_SHOW_MS, () => {
    toastHold = undefined
    while (toastHold === undefined) {
      const one = heldToasts.shift() ?? foldedSummary()
      if (one === undefined) return
      showToast($, one)
    }
  })
}

/** The summary toast of the toasts folded past the queue's cap, once; undefined when none was. */
function foldedSummary(): HeldToast | undefined {
  if (queueMore === 0) return undefined
  const more = queueMore
  queueMore = 0
  return { text: toastText(TOAST_TITLES.moreNotices, moreToastText(more)), timeoutMs: 10000, isCompletion: false, more }
}

/**
 * What a harvest of this load is remembered by: the session, the pid and the run's result file. A resumed session
 * finishes again under a new pid, or under its earlier run's pid when the system gave that number out again, and each
 * run writes its own result file.
 */
const harvestKey = (entry: SessionEntry) => `${String(entry.session_id)}:${entry.pid ?? ''}:${typeof entry.result_file === 'string' ? entry.result_file : ''}`

/** A worker whose recorded pid is gone: classify, maybe merge into the registry, toast. Answers whether it harvested now. */
async function complete($: EngineInterface, entry: SessionEntry, taskStatus: string | undefined, toasts: ToastBudget): Promise<boolean> {
  const sid = entry.session_id
  if (typeof sid !== 'string') return false
  const key = harvestKey(entry)
  if (harvested.has(key)) return false
  if (typeof entry.result_file !== 'string') return false
  const resultText = await $.fs.read(entry.result_file).catch(() => '')
  const errText = typeof entry.err_file === 'string' ? await $.fs.read(entry.err_file).catch(() => '') : ''
  // A task notification's `killed` does not override a run its result file shows finished, a success or an error.
  const status = taskStatus === 'killed' && isFinishedRun(resultText) ? undefined : taskStatus
  const outcome: SessionOutcome = classifyResult(resultText, status, errText)
  harvested.add(key)
  const told = completionTold($, entry, sid, outcome, resultText)
  if (config.completionWrites) {
    // Read again right before writing, so the window against the licence
    // daemon's own writes is as short as this API allows (no lock, no rename).
    const path = await registryPath($)
    for (let attempt = 0; attempt < 2; attempt++) {
      const fresh = await readRegistryText($)
      const merged = mergeCompletion(fresh, sid, outcome, Math.floor((await $.clock.now()) / 1000))
      if (!merged.changed) break
      await backupOnce($, 'headless-sessions.json', 'completion', localDate(await $.clock.now()), fresh)
      if (await writeAtomic($, path, merged.text, fresh)) break
    }
  }
  await announceCompletion($, entry, outcome, told, toasts)
  return true
}

/**
 * What a harvest tells of a finished worker, worked out from its result file's text: the completion's trace line goes
 * out here; the label (redacted), the report check's note and the secret scan's tally are for announceCompletion.
 */
function completionTold($: EngineInterface, entry: SessionEntry, sid: string, outcome: SessionOutcome, resultText: string): { who: string; label: string; reportNote?: string; secrets: SecretTally } {
  // The report check reads a clean report only: the other outcomes have no report to check.
  const reportNote = outcome.kind === 'clean' ? reportCheck(resultReport(resultText)) : undefined
  trace($, 'completion', { session_id: sid, pid: entry.pid, outcome: outcome.kind, isWritten: config.completionWrites, isReportNoted: reportNote !== undefined })
  // The note's free text (the entry's title, the outcome's summary from the result file) goes through the redaction the
  // tools and the notices use, before the toast and the note; the session id the engine made stays readable.
  const title: unknown = entry.title
  const who = title === undefined || title === null ? sid.slice(0, 8) : clean(String(title))
  const label = `${who}: ${clean(outcome.summary)}`
  // The secret scan of the worker's report (secrets.ts): the notes' last line and one secret-in-result notice per entry.
  const secrets = tallyOf(findSecrets(resultReport(resultText)))
  return { who, label, ...(reportNote === undefined ? {} : { reportNote }), secrets }
}

/** A harvest's toast, digest event, completion note and notices, for a finished worker's outcome. */
async function announceCompletion($: EngineInterface, entry: SessionEntry, outcome: SessionOutcome, told: { who: string; label: string; reportNote?: string; secrets: SecretTally }, toasts: ToastBudget): Promise<void> {
  const { who, label, reportNote, secrets } = told
  raiseToast($, toastText(TOAST_TITLES[outcome.kind], `${label}`), 8000, true)
  recordDigest({ at: await $.clock.now(), kind: 'completion', text: label, ...(secrets.count === 0 ? {} : { secrets }) })
  const cost = runCostText(entry, outcome.costUsd)
  const notes = [cost === undefined ? label : `${label} (${cost})`, ...(reportNote === undefined ? [] : [`${who}: report check: ${reportNote}`]), ...(secrets.count === 0 ? [] : [`${who}: ${secretScanLine(secrets)}`])]
  await update($, pendingNotes, list => [...list, ...notes].slice(-20))
  // The harvest's notices: queued tasks that waited for it, its compliance check, the queue maybe left empty, and the
  // secrets its report holds.
  const queueText = await $.fs.read(orchPath('task-queue.json')).catch(() => undefined)
  await withNotices($, state => [...harvestNotices(state, entry, outcome, queueText), ...unitStep(state, queueText, true), ...secretNotice(state, entry, secrets, 'result')], toasts, 'harvest')
}

// ---------------------------------------------------------------- the poll-based notices (notices.ts)
// Each is one line for the model (the next prompt carries it, whatever started that prompt), a toast titled by its kind
// and a trace line with its ids and counts. The debounce state lives in $.store, so a reload tells nothing again.

/** The notice state of the orchestrator directory: $.store's value at the first use of a load, then this load's copy. */
async function noticeStateOf($: EngineInterface): Promise<NoticeState> {
  const key = noticeStoreKey(config.orchestratorDir)
  if (noticeState !== undefined && noticeKey === key) return noticeState
  const stored = await $.store.get(key).catch((err: unknown) => {
    storeFailed($, err)
    return undefined
  })
  noticeKey = key
  noticeState = parseNoticeState(stored)
  noticeSaved = JSON.stringify(noticeState)
  await pruneNoticeKeys($, key)
  return noticeState
}

/**
 * Drops the notice state and the turn_digest time of an orchestrator directory that is no longer there (a scratch
 * directory removed), once per load.
 */
async function pruneNoticeKeys($: EngineInterface, own: string): Promise<void> {
  const keys = await $.store.keys().catch(() => [] as string[])
  for (const key of keys) {
    const dir = noticeKeyDir(key) ?? digestKeyDir(key) ?? gateKeyDir(key)
    if (dir === undefined || key === own) continue
    if (!(await $.fs.exists(dir).catch(() => true))) await $.store.delete(key).catch(() => undefined)
  }
}

/** Writes the notice state back when it changed. */
async function saveNoticeState($: EngineInterface): Promise<void> {
  if (noticeState === undefined || noticeKey === undefined) return
  const text = JSON.stringify(noticeState)
  if (text === noticeSaved) return
  try {
    await $.store.set(noticeKey, noticeState)
    noticeSaved = text
  } catch (err) {
    storeFailed($, err)
  }
}

function storeFailed($: EngineInterface, err: unknown): void {
  if (isStoreFailTraced) return
  isStoreFailTraced = true
  traceError($, 'notices.store', err)
}

/**
 * One notice pass, after the passes before it: the work reads and changes the state and answers its notices; the state
 * is written back, then the notices go out. Nothing with the notices option off, or before the board is on.
 */
async function withNotices($: EngineInterface, work: (state: NoticeState) => Notice[] | Promise<Notice[]>, toasts: ToastBudget, source: ToastSource): Promise<void> {
  if (config.notices === 'off' || !isActive) return
  const pass = noticeChain.then(async () => {
    const state = await noticeStateOf($)
    const notices = await work(state)
    await saveNoticeState($)
    await deliver($, notices, toasts, source)
  })
  noticeChain = pass.catch((err: unknown) => traceError($, 'notices', err))
  await noticeChain
}

/** Where a notice pass comes from: the poll, the harvests of a refresh (all of them together), a queue change, a tool's answer. */
type ToastSource = 'poll' | 'harvest' | 'queue' | 'tool'

/**
 * The notice toasts of one refresh (decision mod-20): how many each source may still show (TOASTS_PER_PASS each) and
 * how many went past that; those are told by one summary toast at the end of the refresh (toastMore).
 */
type ToastBudget = { left: Record<ToastSource, number>; more: number }

const toastBudget = (): ToastBudget => ({ left: { poll: TOASTS_PER_PASS, harvest: TOASTS_PER_PASS, queue: TOASTS_PER_PASS, tool: TOASTS_PER_PASS }, more: 0 })

/** An inspection tool's answer that ends on the secret scan's line: one secret-in-result notice for its entry, once. */
async function secretsAnswered($: EngineInterface, entry: SessionEntry, answer: string, where: 'result' | 'transcript tail'): Promise<void> {
  const tally: SecretTally | undefined = tallyFromAnswer(answer)
  if (tally === undefined) return
  const toasts = toastBudget()
  await withNotices($, state => secretNotice(state, entry, tally, where), toasts, 'tool')
  toastMore($, toasts)
}

/** The one summary toast of the notices past their toast cap, when there were any. */
function toastMore($: EngineInterface, toasts: ToastBudget): void {
  if (toasts.more === 0) return
  raiseToast($, toastText(TOAST_TITLES.moreNotices, moreToastText(toasts.more)), 10000, false, toasts.more)
  toasts.more = 0
}

/**
 * A notice goes out three ways: a trace line (ids and counts), a toast titled by its kind while its source's toast cap
 * allows (else it counts for the summary toast), a line the next prompt carries (pendingWith: past the cap of the
 * waiting lines, the last says how many were not shown).
 */
async function deliver($: EngineInterface, notices: readonly Notice[], toasts: ToastBudget, source: ToastSource): Promise<void> {
  if (notices.length === 0) return
  const at = await $.clock.now().catch(() => 0)
  for (const notice of notices) {
    trace($, 'notice', { kind: notice.kind, ...notice.fields })
    recordDigest({ at, kind: notice.kind, text: notice.message })
    if (toasts.left[source] > 0) {
      toasts.left[source] -= 1
      raiseToast($, toastText(TOAST_TITLES[notice.kind], notice.message), 10000)
    } else {
      toasts.more += 1
    }
  }
  await update($, pendingNotices, list => pendingWith(list, notices.map(noticeLine)))
}

/**
 * The pid of a live claude process that holds a session (sessionHolderPid): each one's sessions file is read under the
 * licence given and under its own config dir (the default one when it has none). A process inside a container
 * (ProcFact.nsPid) has its file under its pid inside, a number another container's or the host's process may have had
 * before it: that file is read only under the config dir the probe proved for it by the file's own procStart
 * (sessionsFileDirs). When the probe proved none for such a process, one more probe looks under the licence given.
 */
async function sessionHolder($: EngineInterface, entries: readonly SessionEntry[], given: readonly ProcFact[], configDir: string, sessionId: string): Promise<number | undefined> {
  const machine = await hostOf($)
  const defaultDir = machine.defaultConfigDir(await homeDir($), undefined)
  const bare = (dir: string) => dir.replace(/[\\/]+$/, '')
  const isUnproved = given.some(one => one.nsPid !== undefined && one.configDir === '')
  const claude = isUnproved ? ((await probe($, entries, [], [configDir]).catch(() => undefined))?.claude ?? given) : given
  const sidOfPid = new Map<number, string>()
  for (const proc of claude) {
    for (const dir of sessionsFileDirs(proc, [bare(configDir), bare(proc.configDir !== '' ? proc.configDir : defaultDir)])) {
      const file = sessionFileFacts(await $.fs.read(`${dir}/sessions/${sessionsPid(proc)}.json`).catch(() => ''))
      if (file.sessionId === sessionId) sidOfPid.set(proc.pid, sessionId)
    }
  }
  return sessionHolderPid(claude, sidOfPid, sessionId)
}

/**
 * The config dirs a process's sessions file is read under, of `dirs`: all of them for a process of this machine; for one
 * inside a container (ProcFact.nsPid) only the dir the probe proved by the file's procStart (its `configDir`), none
 * when it proved none: `sessions/<pid inside>.json` of any other dir may be another process's.
 */
function sessionsFileDirs(proc: ProcFact, dirs: readonly string[]): string[] {
  if (proc.nsPid === undefined) return [...new Set(dirs)]
  return proc.configDir === '' ? [] : [proc.configDir.replace(/[\\/]+$/, '')]
}

/**
 * An orphan's sessions file (under its config dir, or the default one when it has none; by its pid inside for a
 * process in a container, sessionsFileDirs): whether it names this session's own id (the orchestrator's own process,
 * when it runs headless, is never told), and the session id it names.
 */
async function orphanSession($: EngineInterface, proc: ProcFact): Promise<{ isOwn: boolean; sessionId?: string }> {
  const machine = await hostOf($)
  const [dir] = sessionsFileDirs(proc, [(proc.configDir !== '' ? proc.configDir : machine.defaultConfigDir(await homeDir($), undefined)).replace(/[\\/]+$/, '')])
  // A process inside a container whose config dir the probe did not prove has no sessions file that is surely its own.
  const file = dir === undefined ? {} : sessionFileFacts(await $.fs.read(`${dir}/sessions/${sessionsPid(proc)}.json`).catch(() => ''))
  const own = await $.session.id().catch(() => undefined)
  return { isOwn: own !== undefined && own !== '' && file.sessionId === own, ...(file.sessionId === undefined ? {} : { sessionId: file.sessionId }) }
}

/**
 * The notices of one poll, over what the poll read: orphans, stalls, the queue (re-arming unit-complete), the open
 * points; from the poll's timer only (`isTick`), retire-due (with the cleared log) and repo-state (git, with no worker
 * alive), each at most once per hour. A registry that was not sound at this poll (isRegistrySound: missing, unreadable,
 * empty or not an array) skips every step that reads it, pruning included: only the queue and the points are looked at.
 */
async function pollNotices(
  $: EngineInterface,
  entries: readonly SessionEntry[],
  facts: ProcFacts,
  nowMs: number,
  files: { queueText?: string; isQueueUnreadable?: boolean; pointsText?: string },
  isTick: boolean,
  isRegistryOk: boolean,
  toasts: ToastBudget,
): Promise<void> {
  await withNotices($, async state => {
    const notices: Notice[] = []
    if (!isRegistryOk) return [...unitStep(state, files.queueText, false), ...pointStep(state, files.pointsText, nowMs)]
    // The first ORPHANS_SHOWN orphans of a poll are told one by one, the rest in one notice; every one is marked told.
    const grouped: number[] = []
    for (const proc of orphanStep(state, entries, facts, nowMs)) {
      const found = await orphanSession($, proc)
      markOrphan(state, proc.pid, found.isOwn ? 'own' : 'told')
      if (found.isOwn) continue
      if (notices.length < ORPHANS_SHOWN) notices.push(orphanNotice(proc, state, nowMs, found.sessionId))
      else grouped.push(proc.pid)
    }
    if (grouped.length > 0) notices.push(orphanGroupNotice(grouped))
    notices.push(...stallStep(state, entries, facts, nowMs))
    pruneHarvested(state, entries, files.queueText)
    pruneFreeWaits(state, files.queueText)
    notices.push(...unitStep(state, files.queueText, false))
    notices.push(...pointStep(state, files.pointsText, nowMs))
    if (isTick && isRetireDue(state, nowMs)) {
      const cleared = await $.fs.read(`${await runsPath($)}/cleared.jsonl`).catch(() => undefined)
      const retired = retiredIds(cleared)
      const queueText = files.isQueueUnreadable === true ? null : files.queueText
      notices.push(...retireStep(state, { entries, facts, nowMs, ...(queueText === undefined ? {} : { queueText }), ...(retired === undefined ? {} : { retired }) }))
    }
    const aliveCount = entries.filter(entry => rowStatus(entry, facts) === 'alive').length
    if (isTick && isRepoDue(state, nowMs, aliveCount)) notices.push(...repoStep(state, await gitState($, config.orchestratorDir), nowMs))
    return notices
  }, toasts, 'poll')
}

/** After a queue_task change: unit-complete when no task is queued or running. */
async function queueChanged($: EngineInterface): Promise<void> {
  const queueText = await $.fs.read(orchPath('task-queue.json')).catch(() => undefined)
  const toasts = toastBudget()
  await withNotices($, state => unitStep(state, queueText, true), toasts, 'queue')
  toastMore($, toasts)
}

/**
 * The notices that do not read the registry, after the poll's own: registry-unreadable (every refresh) and, from the
 * poll's timer at most once per LOCK_EVERY_SEC with lockDirs set, lock-holder. Nothing with the notices option off: no
 * lock folder is read then.
 */
async function sideNotices($: EngineInterface, nowMs: number, isRegistryOk: boolean, isTick: boolean, toasts: ToastBudget, isRegistryMissing = false): Promise<void> {
  const isLockDue = isTick && config.lockDirs.trim() !== '' && (lockAt === undefined || nowMs - lockAt >= LOCK_EVERY_SEC * 1000)
  if (!isRegistryMissing) registryWatch.isSeen = true
  // Nothing to do (a sound registry with no episode open, no lock check due): no pass at all, the poll stays as cheap.
  if (isRegistryOk && registryWatch.since === undefined && !isLockDue) return
  await withNotices($, async state => {
    const notices = registryStep(registryWatch, isRegistryOk, nowMs, isRegistryMissing)
    const machine = await hostOf($)
    const dirs = lockDirsOf(config.lockDirs).map(dir => machine.nativePath(dir))
    if (isLockDue && dirs.length > 0) {
      lockAt = nowMs
      const read = await readLocks($, dirs)
      notices.push(...lockStep(state, read.seen, read.dirsRead))
    }
    return notices
  }, toasts, 'poll')
}

/**
 * The locks of the lock folders (locks.ts): each folder listed, each lock's holder file read, the holders' pids probed
 * at once. Read-only: nothing under a lock folder is written, moved or removed. A folder that cannot be listed is left
 * out of `dirsRead` (its locks are not forgotten); a probe that fails tells nothing.
 */
async function readLocks($: EngineInterface, dirs: readonly string[]): Promise<{ seen: LockSeen[]; dirsRead: string[] }> {
  const dirsRead: string[] = []
  const found: { lock: string; text: string; holder: NonNullable<ReturnType<typeof lockHolder>> }[] = []
  for (const dir of dirs) {
    const entries = await $.fs.list(dir).catch(() => undefined)
    if (entries === undefined) continue
    dirsRead.push(dir)
    for (const one of lockCandidates(dir, entries)) {
      let text: string | undefined
      if (one.isFolder) {
        for (const name of HOLDER_FILES) {
          text = await $.fs.read(`${one.lock}/${name}`).catch(() => undefined)
          if (text !== undefined) break
        }
      } else {
        text = await $.fs.read(one.lock).catch(() => undefined)
      }
      const holder = text === undefined ? undefined : lockHolder(text)
      if (text !== undefined && holder !== undefined) found.push({ lock: one.lock, text, holder })
    }
  }
  if (found.length === 0) return { seen: [], dirsRead }
  const facts = await probe($, found.map(one => ({ pid: one.holder.pid, config_dir: '' }))).catch((err: unknown) => {
    traceError($, 'locks.probe', err)
    return undefined
  })
  if (facts === undefined) return { seen: [], dirsRead: [] }
  const isLinux = (await hostOf($)).platform === 'linux'
  const seen = found.map(one => {
    const proof = facts.pidProof.get(one.holder.pid)
    const isAlive = facts.pidComm.has(one.holder.pid) || proof !== undefined
    const state = holderState(one.holder, { isAlive, ...(proof === undefined ? {} : { startTicks: proof.startTicks, ...(proof.state === undefined ? {} : { state: proof.state }) }) }, isLinux)
    return { lock: one.lock, fingerprint: lockFingerprint(one.text), pid: one.holder.pid, isJson: one.holder.isJson, isDead: state !== 'alive', ...(state === 'alive' ? {} : { why: state }) }
  })
  trace($, 'locks', { dirs: dirs.length, dirsRead: dirsRead.length, locks: seen.length, dead: seen.filter(one => one.isDead).length })
  return { seen, dirsRead }
}

/**
 * The loaded-mod drift check (drift.ts): at most once per driftEvery seconds (the start, then from the poll), the loaded
 * plugin's folder ($.plugin.root) and the source mod folder hashed by one host.hashTrees call; the band shows the
 * difference, and its first sight of a set of changed files is one mod-drift notice (with the notices option on). A
 * source that is off or not there, or a folder that cannot be read, shows nothing.
 */
async function driftCheck($: EngineInterface, nowMs: number): Promise<void> {
  if (!isActive || isDriftChecking) return
  if (driftAt !== undefined && nowMs - driftAt < driftEvery * 1000) return
  isDriftChecking = true
  driftAt = nowMs
  try {
    const found = await driftChanged($)
    const changed = found?.changed
    // The line per surface: the render hook draws the desktop's on the desktop, the terminal's everywhere else.
    const band = found === undefined || changed === undefined || changed.length === 0 ? null : { text: driftBandText(found.dir, changed), desktopText: driftBandText(found.dir, changed, 'desktop') }
    if (!isSame(await read($, driftBand), band)) await update($, driftBand, () => band)
    trace($, 'drift', { isSourceThere: found !== undefined, isCompared: changed !== undefined, changed: changed?.length ?? 0 })
    if (found !== undefined) {
      const toasts = toastBudget()
      await withNotices($, state => driftStep(state, changed, driftNoticeMessage(found.dir, changed ?? [])), toasts, 'poll')
      toastMore($, toasts)
    }
  } catch (err) {
    traceError($, 'drift', err)
  } finally {
    isDriftChecking = false
  }
}

/**
 * The source mod folder and the files that differ from the loaded mod's (changedFiles), or `changed` undefined when a
 * folder cannot be read; undefined when there is no source (modSource off, or the folder not there).
 */
async function driftChanged($: EngineInterface): Promise<{ dir: string; changed?: string[] } | undefined> {
  const source = sourceModDir(config.modSource, config.orchestratorDir)
  if (source === undefined) return undefined
  const machine = await hostOf($)
  const dir = machine.nativePath(expandHome(source, await homeDir($))).replace(/[\\/]+$/, '')
  if (!(await $.fs.exists(dir).catch(() => false))) return undefined
  const loaded = machine.nativePath($.plugin.root).replace(/[\\/]+$/, '')
  // The same folder (a session started with --plugin-dir on the source itself): nothing can differ.
  const [own, other] = await Promise.all([loaded, dir].map(path => $.fs.stat(path, { resolve: true }).then(one => one.realPath, () => undefined)))
  if (own !== undefined && own === other) return { dir, changed: [] }
  const trees = await machine.hashTrees(portOf($), [loaded, dir], DRIFT_SPEC)
  const [mine, theirs] = trees ?? []
  return mine === undefined || theirs === undefined ? { dir } : { dir, changed: changedFiles(mine, theirs) }
}

/** One event of turn_digest's ledger (digest.ts). */
function recordDigest(event: DigestEvent): void {
  const next = withEvent(digestEvents, digestDropped, event)
  digestEvents = next.events
  digestDropped = next.dropped
}

/**
 * turn_digest: the ledger since the last call, the peer ledger and the state line from a fresh read of the registry
 * (with the probe), the queue and the points; then the call's time goes to $.store and the ledger starts again. It
 * writes no file.
 */
async function turnDigest($: EngineInterface) {
  const nowMs = await $.clock.now()
  const key = digestStoreKey(config.orchestratorDir)
  const lastCallAt = lastCallOf(await $.store.get(key).catch(() => undefined))
  const registryText = await readRegistryFile($)
  const parsed = parseRegistry(registryText ?? '')
  const isRegistryRead = isRegistrySound(registryText) && parsed.ok
  const entries = isRegistryRead && parsed.ok ? parsed.entries : []
  const facts = isRegistryRead ? await probe($, entries) : undefined
  const statuses = facts === undefined ? [] : entries.map(entry => rowStatus(entry, facts))
  const [queueText, pointsText] = await Promise.all([$.fs.read(orchPath('task-queue.json')).catch(() => undefined), $.fs.read(orchPath('open-points.json')).catch(() => undefined)])
  const tasks = queueTasks(queueText) ?? []
  const text = digestText({
    events: digestEvents,
    dropped: digestDropped,
    nowMs,
    ...(lastCallAt === undefined ? {} : { lastCallAt }),
    loadedAt,
    isNoticesOff: config.notices === 'off',
    peers: await read($, ledger),
    counts: {
      alive: statuses.filter(one => one === 'alive').length,
      finished: statuses.filter(one => one === 'dead' || one === 'unreported' || one === 'done').length,
      queued: tasks.filter(task => task.status === 'queued').length,
      running: tasks.filter(task => task.status === 'running').length,
      openPoints: openPointCount(pointsText) ?? 0,
      isRegistryRead,
    },
  })
  trace($, 'digest', { events: digestEvents.length, dropped: digestDropped, isFirst: lastCallAt === undefined })
  digestEvents = []
  digestDropped = 0
  await $.store.set(key, { lastCallAt: nowMs }).catch((err: unknown) => storeFailed($, err))
  return { result: text }
}

/**
 * The task queue's text as the task checks read it (taskNamer): undefined when the file is not there, null when it is
 * there and cannot be read.
 */
async function readQueue($: EngineInterface): Promise<string | null | undefined> {
  const path = orchPath('task-queue.json')
  const text = await $.fs.read(path).catch(() => undefined)
  if (text !== undefined) return text
  return (await $.fs.exists(path).catch(() => true)) ? null : undefined
}

/** How long a listing of the workspaces directory is kept before it is read again. */
const WORKSPACE_LIST_MS = 60_000

/**
 * The workspaces directory (the parent of the orchestrator directory) and its folders, which a queued task's project is
 * derived from (projectFromDir). The folders are listed only when a queued task needs them (a dir and no project of its
 * own, needsWorkspace) and kept WORKSPACE_LIST_MS; a folder that cannot be listed has none, so a dir's first folder is
 * its project as it is. Within that listing's life the `.git` of each listed folder a queued task names (queuedFolders)
 * is read once, so a worktree counts as the folder its gitdir points into (worktreeBase); a `.git` that is a directory,
 * missing or unreadable leaves the folder its own project. Kept for panel_snapshot's detail full.
 */
let lastWorkspace: (Workspace & { at: number; read: ReadonlySet<string> }) | undefined
async function readWorkspace($: EngineInterface, queueText: string): Promise<Workspace | undefined> {
  const root = parentDir(config.orchestratorDir)
  if (root === '' || !needsWorkspace(queueText)) return undefined
  const nowMs = await $.clock.now()
  const kept = lastWorkspace !== undefined && lastWorkspace.root === root && nowMs - lastWorkspace.at < WORKSPACE_LIST_MS ? lastWorkspace : undefined
  const listed = kept ?? (await listWorkspace($, root, nowMs))
  const unread = queuedFolders(queueText, listed).filter(name => !listed.read.has(name))
  lastWorkspace = listed
  if (unread.length === 0) return listed
  const sep = root.includes('/') || !root.includes('\\') ? '/' : '\\'
  const base = root.replace(/[\\/]+$/, '')
  const found = await Promise.all(unread.map(async name => [name, await $.fs.read(`${base}${sep}${name}${sep}.git`).catch(() => undefined)] as const))
  const worktrees: Record<string, string> = { ...listed.worktrees }
  for (const [name, text] of found) {
    const linked = text === undefined ? undefined : worktreeBase(text, listed, name)
    if (linked !== undefined) worktrees[name] = linked
  }
  lastWorkspace = { ...listed, worktrees, read: new Set([...listed.read, ...unread]) }
  return lastWorkspace
}

/** A fresh listing of the workspaces directory (readWorkspace), no folder's `.git` read yet. */
async function listWorkspace($: EngineInterface, root: string, nowMs: number): Promise<Workspace & { at: number; read: ReadonlySet<string> }> {
  const entries = await $.fs.list(root).catch(() => undefined)
  const folders = (entries ?? []).filter(one => one.kind === 'dir' || one.isLink === true).map(one => one.name)
  const home = await homeDir($).catch(() => undefined)
  return { root, folders, at: nowMs, read: new Set<string>(), worktrees: {}, ...(home === undefined || home === '' ? {} : { home }) }
}

/** Reads the points and the queue into the panel's atoms; answers the first problem with those files, and their text for the notices. */
async function loadPoints($: EngineInterface): Promise<{ problem?: string; queueText?: string; isQueueUnreadable?: boolean; pointsText?: string }> {
  const text = await $.fs.read(orchPath('open-points.json')).catch(() => undefined)
  const parsed = text === undefined ? ({ ok: true, points: [] } as const) : parseOpenPoints(text)
  const list: PresentedPoint[] | null = parsed.ok ? parsed.points : null
  if (!isSame(await read($, points), list)) await update($, points, () => list)
  const queueRead = await readQueue($)
  const queue = parseQueuedWork(queueRead ?? '', await readWorkspace($, queueRead ?? ''))
  if (!isSame(await read($, queued), queue)) await update($, queued, () => queue)
  // The expanded group closes once no queued task is in it any more.
  const open = await read($, expandedGroup)
  if (open !== null && !(queue ?? []).some(task => task.project === open)) await update($, expandedGroup, () => null)
  return {
    ...(parsed.ok ? {} : { problem: parsed.error }),
    ...(typeof queueRead === 'string' ? { queueText: queueRead } : {}),
    ...(queueRead === null ? { isQueueUnreadable: true } : {}),
    ...(text === undefined ? {} : { pointsText: text }),
  }
}

async function gather($: EngineInterface, notice: TaskNotice | undefined, isTick = false): Promise<void> {
  await readToastSurfaces($)
  const files = await loadPoints($)
  // Without a usable Node nothing is tracked: no probe, completion, notice or drift check runs.
  if (!(await nodeReady($))) {
    polledAt = await $.clock.now()
    await showNodeMissing($, polledAt)
    return
  }
  isNodeWarned = false
  const problem = files.problem
  const registryText = await readRegistryFile($)
  const parsed = parseRegistry(registryText ?? '')
  const toasts = toastBudget()
  const now = await $.clock.now()
  polledAt = now
  // A registry that cannot be read may be one that is not there (yet): registry-unreadable tells only one that is.
  const isRegistryMissing = registryText === undefined && !(await $.fs.exists(await registryPath($)).catch(() => true))
  if (!parsed.ok) {
    // The last good rows stay on screen under the warning.
    await showError($, problem === undefined ? parsed.error : `${parsed.error}; ${problem}`, now)
    await sideNotices($, now, false, isTick, toasts, isRegistryMissing)
    toastMore($, toasts)
    if (isTick) void driftCheck($, now)
    return
  }
  // A launch's worker that did not appear in time is looked for under its config dir too (Windows; Linux for a launch
  // inside a devcontainer), and registered here.
  const lateContainerDirs = lateLaunches.filter(one => launchDevcontainer(one.args) !== undefined).map(one => one.verdict.configDir)
  const facts = await probe($, parsed.entries, [...new Set(lateLaunches.map(one => one.verdict.configDir))], lateContainerDirs)
  const late = await registerLate($, parsed.entries, facts, now, toasts)
  const reread = late.isWritten ? parseRegistry(await readRegistryText($)) : undefined
  const entries = reread?.ok === true ? reread.entries : parsed.entries
  // An entry this poll registered with a pid has no proof of life in this poll's probe, which ran before the entry
  // existed: it is judged from the next poll on, by that poll's probe, and drawn until then as the orphan row it was.
  const isNew = (entry: SessionEntry) => typeof entry.pid === 'number' && late.pids.has(entry.pid)
  // A task notification's status goes to the worker its task names: by this harvest (the notification's own), or by the
  // refresh that ran when it came (keptStatuses, taken here). A task this load did not launch names no worker: its
  // status goes to the finished workers of the notification's own harvest.
  const kept = new Map(keptStatuses)
  keptStatuses.clear()
  const statusOf = (entry: SessionEntry): string | undefined => {
    const file = typeof entry.result_file === 'string' ? entry.result_file : undefined
    if (notice !== undefined && (notice.resultFile === undefined || notice.resultFile === file)) return notice.status
    return file === undefined ? undefined : kept.get(file)
  }
  let isHarvesting = false
  for (const entry of entries) {
    if (!isNew(entry) && rowStatus(entry, facts) === 'dead' && (await complete($, entry, statusOf(entry), toasts))) isHarvesting = true
  }
  await fillInboxes($, entries, now)
  // The finished-open lines read the registry after this refresh's harvests, so a session just harvested is named by its outcome.
  const settled = isHarvesting && config.completionWrites ? parseRegistry(await readRegistryText($)) : undefined
  const queueText = files.isQueueUnreadable === true ? null : files.queueText
  finishedInput = { entries: (settled?.ok === true ? settled.entries : entries).filter(entry => !isNew(entry)), facts, ...(queueText === undefined ? {} : { queueText }) }
  const rows = buildRows(entries.filter(entry => !isNew(entry)), facts, Math.floor(now / 1000))
  const next = problem === undefined ? { at: now, rows } : { at: now, rows, error: problem }
  noteError($, next.error, now)
  // Written only when what the panel draws changed: not for the time alone (a transcript's age, a process's age).
  if (!isSame(drawnKey(await read($, snapshot)), drawnKey(next))) await update($, snapshot, () => next)
  await pollNotices($, entries, facts, now, files, isTick, isRegistrySound(registryText), toasts)
  await sideNotices($, now, isRegistrySound(registryText), isTick, toasts, isRegistryMissing)
  toastMore($, toasts)
  // The drift check, at most once per its interval, from the poll's timer and on its own: a hash of the two folders
  // never holds the poll.
  if (isTick) void driftCheck($, now)
}

/**
 * What of a snapshot the panel draws, for the poll's comparison: its rows and warning, with the values only the time moves
 * left out or made constant: a row's transcript age (never drawn) and the process age the probe read, which the elapsed
 * column counts on from only where it has no run times (elapsedSeconds: an orphan, a running entry without
 * `started_at`), kept there as the second the process started (the age back from the snapshot's time).
 */
function drawnKey(snap: { at: number; rows: readonly SessionRow[]; error?: string } | null): unknown {
  if (snap === null) return null
  const rows = snap.rows.map(({ transcriptAgeSec, elapsedSec, ...row }) => {
    const isFinished = row.status === 'dead' || row.status === 'unreported' || row.status === 'done'
    const hasRunTimes = row.startedAt !== undefined && (row.status === 'alive' || (isFinished && row.endedAt !== undefined))
    return { ...row, startSec: hasRunTimes || elapsedSec === undefined ? undefined : Math.round(snap.at / 1000 - elapsedSec) }
  })
  return { rows, error: snap.error }
}

/**
 * A problem is toasted once per episode: when it first appears or changes, and the same problem again only after
 * TRACKING_QUIET_MS without it (a probe that fails now and then is one episode). Each sighting keeps its episode open.
 */
function noteError($: EngineInterface, error: string | undefined, nowMs: number): void {
  if (error !== undefined && trackingToasted?.text === error && error === lastError) trackingToasted.seenAt = nowMs
  if (error === lastError) return
  lastError = error
  if (error === undefined) return
  trace($, 'error', { where: 'panel', ...messageFields(error) })
  const isSameEpisode = trackingToasted !== undefined && trackingToasted.text === error && nowMs - trackingToasted.seenAt < TRACKING_QUIET_MS
  if (!isSameEpisode) $.ui.toast(toastText(TOAST_TITLES.tracking, `${error}`), { timeoutMs: 10000 })
  trackingToasted = { text: error, seenAt: nowMs }
}

async function showError($: EngineInterface, error: string, now: number): Promise<void> {
  noteError($, error, now)
  await update($, snapshot, prev => ({ at: now, rows: prev?.rows ?? [], error }))
}

/**
 * No usable Node: the panel's warning above the last rows it had (the queued work and the open points are read as
 * ever), and a Node helper toast once, until Node is found again.
 */
async function showNodeMissing($: EngineInterface, now: number): Promise<void> {
  const prev = await read($, snapshot)
  const next = { at: now, rows: prev?.rows ?? [], error: NODE_WARNING }
  if (!isSame(prev, next, 'at')) await update($, snapshot, () => next)
  if (isNodeWarned) return
  isNodeWarned = true
  $.ui.toast(toastText(TOAST_TITLES.helper, `session-control ${NODE_WARNING}`), { timeoutMs: 10000 })
}

async function refresh($: EngineInterface, notice?: TaskNotice, isTick = false): Promise<void> {
  if (!isActive || isBusy) return
  // The poll's tick never starts a second probe, nor one while a launch looks for its worker or the poll rests.
  if (isTick && (isProbing || isLaunchSearching || (await $.clock.now()) < pollRestUntil)) {
    trace($, 'poll.skip', { isProbing, isLaunchSearching, restMs: Math.max(0, pollRestUntil - (await $.clock.now())) })
    return
  }
  isBusy = true
  let ended = () => {}
  refreshing = new Promise<void>(resolve => {
    ended = resolve
  })
  try {
    await gather($, notice, isTick)
  } catch (err) {
    traceError($, 'refresh', err)
    await showError($, String(err).slice(0, 200), await $.clock.now())
  } finally {
    // A kept status lives through one refresh at most: one that failed or ended early drops it.
    keptStatuses.clear()
    isBusy = false
    refreshing = undefined
    ended()
  }
}

/**
 * The harvest of a prompt that carries a task notification: a refresh with the notification's status, after the refresh
 * running now if one runs, raced against a pause of PROMPT_HARVEST_SEC in a process. Answers whether the harvest ended
 * first; when the pause ends first the harvest goes on behind the prompt.
 */
async function promptHarvest($: EngineInterface, notice: TaskNotice): Promise<boolean> {
  const harvest = (async () => {
    while (refreshing !== undefined) await refreshing
    try {
      await refresh($, notice)
    } finally {
      if (notice.resultFile !== undefined) keptStatuses.delete(notice.resultFile)
    }
    return true
  })().catch((err: unknown) => {
    traceError($, 'prompt.harvest', err)
    return true
  })
  const bound = hostOf($)
    .then(machine => machine.pause(portOf($), PROMPT_HARVEST_SEC))
    .then(
      () => false,
      () => false,
    )
  return Promise.race([harvest, bound])
}

/**
 * The launches whose worker did not appear within LAUNCH_FIND_SEC, or whose session id the launch could not read
 * (lateLaunches): each one's new worker among the probe's facts (the launch's own match, its session name included, a pid
 * no registry entry holds), registered as the launch would have registered it, its session id, name and socket read
 * from its sessions file once.
 * When the worker is not among the facts or its sessions file holds no session id, the run's result file is read: one
 * that holds a session id registers the worker as a finished one (registerFromResult); else the next poll looks again.
 * A launch LATE_LAUNCH_SEC old is no longer looked for. Answers whether an entry was written, and the pids of the
 * entries written for a running worker (the poll does not judge those against the probe it made before them).
 */
async function registerLate($: EngineInterface, entries: readonly SessionEntry[], facts: ProcFacts, nowMs: number, toasts: ToastBudget): Promise<{ isWritten: boolean; pids: ReadonlySet<number> }> {
  const pids = new Set<number>()
  if (lateLaunches.length === 0) return { isWritten: false, pids }
  const machine = await hostOf($)
  const port = portOf($)
  const claimed = new Set(entries.map(entry => entry.pid).filter((pid): pid is number => typeof pid === 'number'))
  const done = new Set<LateLaunch>()
  let isWritten = false
  for (const launch of [...lateLaunches]) {
    if (nowMs > launch.until) {
      done.add(launch)
      trace($, 'worker.missing', { seconds: LATE_LAUNCH_SEC, isLookedFor: false })
      continue
    }
    const worker = await machine.findNewWorker(port, facts, launch.want, new Set([...launch.known, ...claimed]), launch.launchedAt)
    const resumeSid = launch.verdict.resumeSid
    const read = worker === undefined ? {} : sessionFileFacts(await $.fs.read(`${launch.verdict.configDir}/sessions/${sessionsPid(worker)}.json`).catch(() => ''))
    // A resume's session is the one it resumed: its sessions file counts only once it names that session.
    const fromFile = resumeSid === undefined || read.sessionId === resumeSid ? read : {}
    const sessionId = worker === undefined ? undefined : (resumeSid ?? fromFile.sessionId)
    if (worker === undefined || sessionId === undefined) {
      const ended = await registerFromResult($, launch, toasts)
      if (ended === undefined || ended.failed !== undefined) continue
      done.add(launch)
      isWritten = true
      continue
    }
    const inbox = { name: fromFile.name ?? launch.name, ...(fromFile.socketPath === undefined ? {} : { socketPath: fromFile.socketPath }) }
    const entry = newRegistryEntry(launch.args, launch.verdict, worker.pid, sessionId, launch.files, inbox, Math.floor(launch.launchedAt / 1000), launch.prompt, worker.nsPid)
    const mode = registerMode(launch.verdict)
    const failed = await editRegistry($, async text => resumeGone(text, sessionId, mode) ?? registerEntry(text, withCostBefore(text, entry, mode), mode), freshText('headless-sessions.json'))
    trace($, 'worker.registered', { pid: worker.pid, sessionId, isRegistered: failed === undefined, isLate: true, ...(failed === undefined ? {} : messageFields(failed, 'reason')) })
    if (failed !== undefined) continue
    done.add(launch)
    claimed.add(worker.pid)
    pids.add(worker.pid)
    isWritten = true
    if (fromFile.sessionId === undefined) inboxWaits.push({ sessionId, pid: worker.pid, configDir: launch.verdict.configDir, until: launch.until })
  }
  lateLaunches = lateLaunches.filter(one => !done.has(one))
  return { isWritten, pids }
}

/**
 * A launch's worker that ended before its session id was read from its sessions file: the run's result file
 * (`--output-format json`, written when the run ends) holds the session id. The worker is registered as a finished entry
 * (registerFinished: no `pid`, no `socket_path`, `reported` false, with completionWrites on its outcome and `ended_at`)
 * and its completion is harvested at once as complete() harvests a dead worker's: classified from the same files, told
 * by a toast, a completion note for the next prompt and the harvest's notices. Undefined when the result file holds no
 * session id (missing, still empty, not JSON); else the session id, the outcome and why the registry write failed.
 */
async function registerFromResult(
  $: EngineInterface,
  launch: Pick<LateLaunch, 'args' | 'verdict' | 'files' | 'name' | 'prompt' | 'launchedAt'>,
  toasts: ToastBudget,
): Promise<{ sessionId: string; outcome: SessionOutcome; entry: SessionEntry; failed?: string } | undefined> {
  const resultText = await $.fs.read(launch.files.result).catch(() => '')
  const errText = await $.fs.read(launch.files.err).catch(() => '')
  const outcome = classifyResult(resultText, undefined, errText)
  if (outcome.sessionId === undefined || outcome.sessionId === '') return undefined
  const sessionId = launch.verdict.resumeSid ?? outcome.sessionId
  let entry = newRegistryEntry(launch.args, launch.verdict, undefined, sessionId, launch.files, { name: launch.name }, Math.floor(launch.launchedAt / 1000), launch.prompt)
  const finished = config.completionWrites ? { outcome, endedSec: Math.floor((await $.clock.now()) / 1000) } : undefined
  const mode = registerMode(launch.verdict)
  const register = async (text: string) => {
    entry = withCostBefore(text, entry, mode)
    return resumeGone(text, sessionId, mode) ?? registerFinished(text, entry, mode, finished)
  }
  const failed = await editRegistry($, register, freshText('headless-sessions.json'))
  trace($, 'worker.registered', { sessionId, isRegistered: failed === undefined, isFinished: true, ...(failed === undefined ? {} : messageFields(failed, 'reason')) })
  if (failed !== undefined) return { sessionId, outcome, entry, failed }
  const key = harvestKey(entry)
  if (!harvested.has(key)) {
    harvested.add(key)
    await announceCompletion($, entry, outcome, completionTold($, entry, sessionId, outcome, resultText), toasts)
  }
  return { sessionId, outcome, entry }
}

/**
 * The inboxes the poll still waits for (inboxWaits): each worker's sessions file is read (by its pid inside for a
 * worker in a container); once it names the session and a socket, the socket (and the name it gives) goes into the
 * entry that still records that pid (setInbox). A wait ends when it is written, when no entry records that pid for the
 * session any more, or LATE_LAUNCH_SEC after its launch.
 */
async function fillInboxes($: EngineInterface, entries: readonly SessionEntry[], nowMs: number): Promise<void> {
  if (inboxWaits.length === 0) return
  const done = new Set<InboxWait>()
  for (const wait of [...inboxWaits]) {
    const entry = entries.find(one => one.session_id === wait.sessionId && one.pid === wait.pid)
    if (nowMs > wait.until || entry === undefined) {
      done.add(wait)
      continue
    }
    // The file of the pid inside for a worker in a container (the entry's ns_pid).
    const read = sessionFileFacts(await $.fs.read(`${wait.configDir}/sessions/${entrySessionsPid(entry) ?? wait.pid}.json`).catch(() => ''))
    if (read.sessionId !== wait.sessionId || read.socketPath === undefined) continue
    const inbox = { socketPath: read.socketPath, ...(read.name === undefined ? {} : { name: read.name }) }
    const failed = await editRegistry($, async text => setInbox(text, wait.sessionId, wait.pid, inbox))
    trace($, 'worker.inbox', { pid: wait.pid, sessionId: wait.sessionId, isWritten: failed === undefined, ...(failed === undefined ? {} : messageFields(failed, 'reason')) })
    if (failed === undefined) done.add(wait)
  }
  inboxWaits = inboxWaits.filter(one => !done.has(one))
}

/**
 * Closes the log of `sid` if it is still the open one. The selection clears by compare-and-set, and the watched view
 * and the expanded state go with it only when the selection was still `sid`: a row pressed meanwhile keeps its selection.
 */
async function closeLog($: EngineInterface, sid: string): Promise<void> {
  let wasOpen = false
  await update($, selected, current => {
    wasOpen = current === sid
    return wasOpen ? null : current
  })
  if (!wasOpen) return
  await update($, watch, current => (current?.sid === sid ? null : current))
  await update($, expanded, () => null)
  await update($, logPage, () => false)
}

/**
 * Shows the log read for `sid`, unless the selection has left it: a result for a session no longer selected is dropped.
 * The selection and the view are two atoms, so a press can still land between the check and the write; the check after
 * the write takes such a stale view back (the poll writes the new selection's view).
 */
async function showWatch($: EngineInterface, sid: string, view: { title: string; lines: string[] }): Promise<void> {
  const next = { sid, ...view }
  if ((await read($, selected)) !== sid || isSame(await read($, watch), next)) return
  await update($, watch, () => next)
  if ((await read($, selected)) !== sid) await update($, watch, current => (current?.sid === sid ? null : current))
}

/** Re-read the tail of the watched worker's transcript into the pane's atom. */
async function refreshWatch($: EngineInterface): Promise<void> {
  const sid = await read($, selected)
  if (!isActive || sid === null) return
  // Without a usable Node the log stays as it is: its tail is the helper's.
  if (!(await nodeReady($))) return
  // A registry that cannot be read or parsed leaves the view as it is: a read error must not close the user's log.
  // Empty or whitespace-only text counts as unreadable (parseRegistry takes it for an empty registry): it is what a
  // read of a file being rewritten can return. The mod writes the registry as a JSON array, so a registry that
  // lost its last entry reads `[]`, never empty text: that one is a registry holding no entries and closes the log.
  const text = await $.fs.read(await registryPath($)).catch(() => undefined)
  if (text === undefined || text.trim() === '') return
  const parsed = parseRegistry(text)
  if (!parsed.ok) return
  const entry = parsed.entries.find(one => one.session_id === sid)
  if (entry === undefined) {
    // The session left the registry (retired): its log closes and the default three sections return, unless the
    // selection moved on while the registry was read.
    await closeLog($, sid)
    return
  }
  const path = (await hostOf($)).transcriptPath(entry)
  const title = entry.title ?? sid.slice(0, 8)
  if (path === undefined) {
    await showWatch($, sid, { title, lines: ['no transcript path for this entry'] })
    return
  }
  const tail = await transcriptTail($, path)
  await showWatch($, sid, { title, lines: tail === undefined ? [`cannot read ${path}`] : summarizeTranscript(tail, 300) })
}

/** The last 600 lines of a transcript, each cut to 20000 characters, so one huge tool result cannot push the newest rows out (host.tail). */
async function transcriptTail($: EngineInterface, path: string): Promise<string | undefined> {
  return (await hostOf($)).tail(portOf($), path)
}

function tick($: EngineInterface): void {
  // A panel shown again (after another pane in front of it, or a reload), or one whose session rows are in view again,
  // gets its display tick back here.
  if (displayTick === undefined) void armDisplayTick($)
  void ensurePreviewLoop($)
  if (!isTracing) {
    void refresh($, undefined, true)
    void refreshWatch($)
    return
  }
  void tracedTick($)
}

/**
 * Starts the display tick when the panel is shown and none runs, and the pane's last drawing showed a session row
 * (`isOpening`: the panel is being opened, its first drawing still to come).
 */
async function armDisplayTick($: EngineInterface, isOpening = false): Promise<void> {
  if (displayTick !== undefined || (!isOpening && (drawnSessions?.rows.length ?? 0) === 0) || !(await isPanelShown($))) return
  // Checked again after the wait: the poll and the command may both have asked.
  if (displayTick !== undefined) return
  displayTick = $.clock.every(DISPLAY_TICK_MS, () => void displayStep($))
}

function stopDisplayTick(): void {
  displayTick?.cancel()
  displayTick = undefined
}

/**
 * Sets the animation step the `sections` view draws (desktopAnimation) and, for a step, the timer that moves it on one
 * step every `schedule.ms` until its end state; null: none, the plain state. Synchronous, so a state write that follows
 * in the same press already finds it; the caller writes the `animation` atom (mirrorAnimation) after its state writes.
 */
function setAnimation($: EngineInterface, anim: SectionAnimation | null, schedule: AnimationSchedule | undefined): void {
  animationTimer?.cancel()
  animationTimer = undefined
  liveAnimation = anim
  if (anim !== null && schedule !== undefined) animationTimer = $.clock.every(schedule.ms, () => void stepAnimation($))
}

/** Writes the running step to the `animation` atom, so the pane draws it. */
async function mirrorAnimation($: EngineInterface): Promise<void> {
  await update($, animation, () => liveAnimation)
}

/** The timer's step: the animation one step on, or ended (its end state drawn plain) once it gets there. */
async function stepAnimation($: EngineInterface): Promise<void> {
  const next = liveAnimation === null ? null : animationNext(liveAnimation)
  if (next === null) setAnimation($, null, undefined)
  else liveAnimation = next
  await mirrorAnimation($)
}

/** Ends the running animation at once, its end state drawn plain; nothing when none runs. */
async function finishAnimation($: EngineInterface): Promise<void> {
  if (liveAnimation === null && animationTimer === undefined) return
  setAnimation($, null, undefined)
  await mirrorAnimation($)
}

/**
 * Starts the desktopPreview `animate` loop (previewLoopAt) from its start, while the panel is shown: a timer at the
 * animation's step (at the hold under desktopAnimation `off`) that writes the `previewLoop` atom when the frame changes.
 * The frame comes from the clock's time since the start, not from the count of periods, so a loop lasts its
 * previewLoopMs whatever each period's dispatch adds. The timer ends itself once the panel is hidden or closed (the
 * pane's next drawing or the poll starts it again: ensurePreviewLoop). Only the `sections` value draws it.
 */
async function armPreviewLoop($: EngineInterface): Promise<void> {
  stopPreviewLoop()
  if (config.desktopPreview !== 'animate' || config.desktopPaneScroll !== 'sections') return
  const generation = previewLoopGeneration
  const isShown = await isPanelShown($)
  const startMs = await $.clock.now()
  // A later start, or a stop, while this one waited: that one decides.
  if (generation !== previewLoopGeneration || !isShown) return
  const schedule = animationSchedule(config.desktopAnimation)
  const tick = schedule?.ms ?? PREVIEW_HOLD_MS
  previewLoopStartMs = startMs
  const timer = $.clock.every(tick, () => void previewLoopStep($, timer, schedule))
  previewLoopTimer = timer
  await update($, previewLoop, () => previewLoopFrame)
}

/** One period of the preview loop: ended once the panel is not shown, else the frame of the time since its start. */
async function previewLoopStep($: EngineInterface, timer: { cancel: () => void }, schedule: AnimationSchedule | undefined): Promise<void> {
  if (!(await isPanelShown($))) {
    if (previewLoopTimer === timer) stopPreviewLoop()
    else timer.cancel()
    return
  }
  if (previewLoopTimer !== timer) return
  const frame = previewLoopAt((await $.clock.now()) - previewLoopStartMs, schedule)
  if (previewLoopTimer !== timer || isSame(frame, previewLoopFrame)) return
  previewLoopFrame = frame
  await update($, previewLoop, () => frame)
}

/** Starts the preview loop when the pane drew it and none runs or is being started, however the pane came to be shown. */
async function ensurePreviewLoop($: EngineInterface): Promise<void> {
  if (!isPreviewLoopWanted || previewLoopTimer !== undefined || previewLoopPending !== undefined) return
  const pending = armPreviewLoop($).finally(() => {
    if (previewLoopPending === pending) previewLoopPending = undefined
  })
  previewLoopPending = pending
  await pending
}

function stopPreviewLoop(): void {
  previewLoopGeneration++
  previewLoopTimer?.cancel()
  previewLoopTimer = undefined
  previewLoopStartMs = 0
  previewLoopFrame = { expanded: null, animation: null }
}

async function isPanelShown($: EngineInterface): Promise<boolean> {
  const pane = (await $.ui.panes().catch(() => [])).find(one => one.id === PANE)
  return pane !== undefined && pane.isShown !== false
}

/**
 * Asks the desktop pane's window back to the middle of the spare rows, so the wheel has room both ways: a move of the
 * plugin's own, which the scroll hook lands there. One ask at a time; one refused is asked again at a later drawing.
 */
function parkWindow($: EngineInterface): void {
  if (isParking) return
  isParking = true
  void $.ui
    .scroll({ in: PANE, to: 'start' })
    .catch(() => undefined)
    .finally(() => {
      isParking = false
    })
}

/**
 * Moves a section's window as last drawn (layout.totals) by `by` rows, or to show `from` as its first row; the log counts
 * from its end (boxBack). A section that shows all its rows, or was not drawn, stays.
 */
async function scrollSection($: EngineInterface, id: SectionId, move: { by: number } | { from: number }): Promise<void> {
  const t = layout.totals[id]
  if (t === undefined || t.total <= t.visible) return
  const by = 'by' in move ? move.by : clampOffset(move.from, t.total, t.visible) - t.from
  if (id === 'log') await update($, boxBack, current => nextBack(current, by, t.total, t.visible))
  else await update($, offsets, current => ({ ...current, [id]: clampOffset('by' in move ? (current[id] ?? 0) + by : move.from, t.total, t.visible) }))
}

/**
 * One display tick: no process and no file read, only the clock into the `now` atom the pane reads, so the elapsed
 * column redraws with the seconds; and only when the elapsed text of a session row in view changes at this second (a
 * running row under an hour each second, one of an hour or more each minute, a finished row never), so an unchanged
 * pane is not drawn again. The tick ends itself once the panel is hidden or closed, or no session row is in view (the
 * poll brings it back: tick).
 */
async function displayStep($: EngineInterface): Promise<void> {
  const drawn = drawnSessions
  if (drawn === undefined || drawn.rows.length === 0 || !(await isPanelShown($))) {
    stopDisplayTick()
    return
  }
  const sec = Math.floor((await $.clock.now()) / 1000)
  const textsAt = (nowSec: number) => drawn.rows.map(row => elapsedText(row, { nowSec: Math.max(nowSec, drawn.probedSec), probedSec: drawn.probedSec })).join('\n')
  if (textsAt(sec) === textsAt(await read($, now))) return
  await update($, now, () => sec)
}

/** A poll tick with the trace on: its line, the renders counted since the last one, then the lines the tick made. */
async function tracedTick($: EngineInterface): Promise<void> {
  if (traceRenders > 0) trace($, 'ui.render', { count: traceRenders })
  traceRenders = 0
  trace($, 'poll.tick')
  await Promise.allSettled([refresh($, undefined, true), refreshWatch($)])
  await flushTrace($, true)
}

/** One edit of a helper file: read, back up once per day, write; open points also rotate into the archive. */
async function editHelper(
  $: EngineInterface,
  file: string,
  tool: string,
  edit: (text: string, today: string) => Edit,
): Promise<{ result: string } | { deny: string }> {
  const path = orchPath(file)
  await ensureFile($, path, file)
  const today = localDate(await $.clock.now())
  // One retry when another writer changed the file between the read and the rename.
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await $.fs.read(path).catch(() => undefined)
    if (text === undefined) return { deny: `${PLUGIN}: ${file} cannot be read` }
    const edited = edit(text, today)
    if (!edited.ok) return { deny: `${PLUGIN}: ${edited.error}` }
    await backupOnce($, file, tool, today, text)
    // The archive first: a failure after it duplicates an entry, a failure before it loses none.
    if (edited.archive !== undefined) {
      const archive = orchPath('open-points-archive.md')
      await ensureFile($, archive, 'open-points-archive.md')
      const old = await $.fs.read(archive).catch(() => undefined)
      if (old === undefined) return { deny: `${PLUGIN}: open-points-archive.md cannot be read; nothing written` }
      await write($, archive, old + edited.archive)
    }
    if (await writeAtomic($, path, edited.text, text)) {
      await refresh($)
      return { result: `${file}: ${edited.note}.` }
    }
  }
  return { deny: `${PLUGIN}: ${file} changed while it was being edited; nothing written, try again` }
}

/** One read of a helper file for a list action: nothing is created, backed up, written or refreshed; a file that is not there reads as a fresh one. */
async function listHelper($: EngineInterface, file: string, list: (text: string) => Listing): Promise<{ result: string } | { deny: string }> {
  const path = orchPath(file)
  const text = await $.fs.read(path).catch(() => undefined)
  if (text === undefined && (await $.fs.exists(path).catch(() => true))) return { deny: `${PLUGIN}: ${file} cannot be read` }
  const listed = list(text ?? freshText(file) ?? '')
  return listed.ok ? { result: listed.text } : { deny: `${PLUGIN}: ${listed.error}` }
}

/**
 * record_decision: one line appended to agreed-decisions.md, its id checked against the file and against the
 * decisions archive (archive_decisions moved those sections there; their ids stay taken). An archive that is there but
 * cannot be read refuses the write: the id cannot be checked.
 */
async function recordDecision($: EngineInterface, input: Record<string, unknown>): Promise<{ result: string } | { deny: string }> {
  const archivePath = orchPath(DECISIONS_ARCHIVE)
  const archive = await $.fs.read(archivePath).catch(() => undefined)
  if (archive === undefined && (await $.fs.exists(archivePath).catch(() => true))) {
    return { deny: `${PLUGIN}: ${DECISIONS_ARCHIVE} is there but cannot be read, so the id cannot be checked against the archived decisions; nothing written` }
  }
  const edit = () => editHelper($, 'agreed-decisions.md', 'record-decision', text => appendDecision(text, input, archive))
  if (!isGateOn()) return edit()
  // The instruction gate: a line that lands in a Standing section is checked first; in any other it adds nothing to the corpus.
  const path = (await gatePlacesOf($)).decisions
  const before = (await $.fs.read(path).catch(() => undefined)) ?? freshText('agreed-decisions.md') ?? ''
  const edited = appendDecision(before, input, archive)
  if (!edited.ok) return edit()
  return gated($, 'decision', path, before, edited.text, edit, (answer, line) => ('result' in answer ? { result: `${answer.result}\n${line}` } : answer))
}

// ---------------------------------------------------------------- the instruction gate (gate.ts)
// What an edit adds to the orchestrator's instruction corpus is compared with the rest of it by one model call: before a
// file-editing call and a Standing decision (refused on a finding), after a shell command, and at the next prompt for a
// change none of those saw. The state holds each file's text as last checked; whatever differs from it is unchecked.

const isGateOn = () => isGuarded && config.instructionGate

async function gatePlacesOf($: EngineInterface): Promise<GatePlaces> {
  const machine = await hostOf($)
  return gatePlaces(config.orchestratorDir, machine.nativePath(machine.defaultConfigDir(await homeDir($), await ownConfigDir($))))
}

/** Registers gate_override and reads the state, so a first run records the corpus before anything changes it. */
async function armGate($: EngineInterface): Promise<void> {
  if (!isGateArmed) {
    isGateArmed = true
    await $.tool.register({
      name: 'gate_override',
      description:
        'Record that findings of the instruction gate are wrong, by their ids, with the reason. The refused edit, repeated unchanged, then passes once for those findings (any other finding still refuses it). ' +
        'An unknown id is refused. The override is logged in gate-log.jsonl and must be stated with its reason in the summary of the turn.',
      inputSchema: GATE_OVERRIDE_SCHEMA as unknown as Record<string, unknown>,
    })
  }
  await gateStateOf($)
}

async function gateStateOf($: EngineInterface): Promise<GateState> {
  gateLoading ??= loadGate($).catch((err: unknown) => {
    gateLoading = undefined
    throw err
  })
  return gateLoading
}

async function loadGate($: EngineInterface): Promise<GateState> {
  const stored = await $.store.get(gateStoreKey(config.orchestratorDir)).catch((err: unknown) => {
    storeFailed($, err)
    return undefined
  })
  const known = parseGateState(stored)
  if (known !== undefined) return known
  const state: GateState = { files: {}, verdicts: [], overrides: [], untold: [] }
  const places = await gatePlacesOf($)
  const stamps = await gateStamps($, places)
  for (const [path, text] of await gateCorpus($, places, state, stamps)) state.files[path] = { stamp: stamps.get(path) ?? '', text }
  await saveGate($, state)
  return state
}

async function saveGate($: EngineInterface, state: GateState): Promise<void> {
  await $.store.set(gateStoreKey(config.orchestratorDir), state).catch((err: unknown) => storeFailed($, err))
}

const stampOf = (stat: { size: number; mtimeMs: number }) => `${stat.size}:${stat.mtimeMs}`

/** Size and mtime of every corpus file that is there: four stats and one folder listing, no content read. */
async function gateStamps($: EngineInterface, places: GatePlaces): Promise<Map<string, string>> {
  const fixed = [places.rules, places.matrix, places.decisions, places.user]
  const [stats, notes] = await Promise.all([Promise.all(fixed.map(path => $.fs.stat(path).catch(() => undefined))), $.fs.list(places.memoryDir).catch(() => [])])
  const stamps = new Map<string, string>()
  for (const [n, path] of fixed.entries()) {
    const stat = stats[n]
    if (stat?.kind === 'file') stamps.set(path, stampOf(stat))
  }
  for (const note of notes) if (note.kind === 'file' && isNoteName(note.name)) stamps.set(`${places.memoryDir}/${note.name}`, stampOf(note))
  return stamps
}

/** The corpus as it stands: a file unchanged since its last check from the state, any other read. */
async function gateCorpus($: EngineInterface, places: GatePlaces, state: GateState, stamps: ReadonlyMap<string, string>): Promise<Map<string, string>> {
  const texts = await Promise.all(
    [...stamps].map(async ([path, stamp]) => {
      const known = state.files[path]
      if (known !== undefined && known.stamp === stamp) return known.text
      const text = await $.fs.read(path).catch(() => undefined)
      return text === undefined ? undefined : corpusView(places, path, text)
    }),
  )
  const corpus = new Map<string, string>()
  for (const [n, path] of [...stamps.keys()].entries()) {
    const text = texts[n]
    if (text !== undefined) corpus.set(path, text)
  }
  return corpus
}

async function gateLog($: EngineInterface, event: Parameters<typeof gateLogLine>[1]): Promise<void> {
  trace($, 'gate', { trigger: event.trigger, decision: event.decision, findings: event.findings?.length ?? 0 })
  const problem = await appendLog($, orchPath(GATE_LOG), [gateLogLine(await $.clock.now(), event)]).catch((err: unknown) => errorText(err))
  if (problem !== undefined) traceError($, 'gate.log', problem)
}

/** The model's findings for one question, or why there are none to go by. */
async function askGate($: EngineInterface, question: { shared: string; own: string }): Promise<RawFinding[] | string> {
  try {
    const reply = await $.model.complete({
      model: config.instructionGateModel,
      system: GATE_SYSTEM,
      prompt: [{ text: question.shared, cache: true }, { text: question.own }],
      schema: GATE_ANSWER_SCHEMA,
      effort: 'medium',
      maxTokens: GATE_MAX_TOKENS,
      timeoutMs: GATE_TIMEOUT_MS,
    })
    if (!reply.isAnswered) return reply.reason === 'aborted' ? `the model did not answer within ${GATE_TIMEOUT_MS / 1000} s` : `the model call failed: ${reply.reason}`
    return parseAnswer(reply.text) ?? 'the model answered no readable JSON'
  } catch (err) {
    return `the model call failed: ${errorText(err)}`
  }
}

/** What a check came to: nothing added, no usable answer, or the findings not overridden and the overrides that covered the rest. */
type Judged = { kind: 'none' } | { kind: 'unchecked'; problem: string } | { kind: 'checked'; findings: Finding[]; used: { id: string; reason: string }[] }

/** One file's change checked and logged; `isAhead`: before it is written, so a finding refuses it. The state's snapshot is the caller's to move. */
async function judge($: EngineInterface, trigger: GateTrigger, path: string, before: string, after: string, isAhead: boolean): Promise<Judged> {
  const places = await gatePlacesOf($)
  const isDecisions = (one: string) => one === places.decisions
  const added = addedUnits(before, after, isDecisions(path))
  if (added.length === 0) return { kind: 'none' }
  const state = await gateStateOf($)
  const disk = await gateCorpus($, places, state, await gateStamps($, places))
  const corpus = new Map(disk).set(path, without(after, added))
  disk.set(path, isAhead ? before : after)
  const question = gateQuestion(corpus, path, after, added)
  // The same change against the same corpus has its verdict already: a repeat, with an override or without, asks nothing.
  const key = hash(`${question.shared}${question.own}`)
  let all = state.verdicts.find(one => one.key === key)?.findings
  if (all === undefined) {
    const raw = await askGate($, question)
    if (typeof raw === 'string') {
      await gateLog($, { trigger, file: path, decision: 'unchecked', problem: raw })
      return { kind: 'unchecked', problem: raw }
    }
    all = tieFindings(raw, corpus, disk, addedText(after, added), isDecisions)
  }
  if (all.length > 0) {
    keepVerdict(state, { key, trigger, file: path, findings: all })
    await saveGate($, state)
  }
  const used = state.overrides.filter(one => all.some(finding => finding.id === one.id))
  const findings = all.filter(one => !used.some(override => override.id === one.id))
  await gateLog($, {
    trigger,
    file: path,
    decision: findings.length === 0 ? 'passed' : isAhead ? 'refused' : 'reported',
    findings: findings.length === 0 ? all : findings,
    ...(findings.length === 0 && used.length > 0 ? { reason: used.map(one => one.reason).join('; ') } : {}),
  })
  return { kind: 'checked', findings, used }
}

/**
 * A change that can still be refused: checked, then made by `run`. Once it is made its text is the file's checked text
 * and the overrides it used are spent; a change that failed leaves both. An unchecked one is made too, `tell` adds the
 * line that says so to its answer, and the snapshot stays, so the backstop finds the change.
 */
async function gated<T extends object>($: EngineInterface, trigger: GateTrigger, path: string, beforeText: string, afterText: string, run: () => Promise<T>, tell: (answer: T, line: string) => T): Promise<T | { deny: string }> {
  gateBusy.push(path)
  try {
    const places = await gatePlacesOf($)
    const before = corpusView(places, path, beforeText)
    const after = corpusView(places, path, afterText)
    const judged = await judge($, trigger, path, before, after, true)
    if (judged.kind === 'checked' && judged.findings.length > 0) return { deny: gateDenyText(path, judged.findings) }
    const answer = await run()
    if (('deny' in answer && answer.deny !== undefined) || ('isError' in answer && answer.isError === true)) return answer
    if (judged.kind === 'unchecked') return tell(answer, gateUncheckedText(path, judged.problem))
    const state = await gateStateOf($)
    // Text that was there unchecked before this change stays for the backstop.
    if ((state.files[path]?.text ?? '') === before) await keepChecked($, places, state, path, after)
    if (judged.kind === 'checked') state.overrides = state.overrides.filter(one => !judged.used.includes(one))
    await saveGate($, state)
    return answer
  } finally {
    gateBusy.splice(gateBusy.indexOf(path), 1)
  }
}

/** Moves a file's snapshot to the text checked; its stamp only when the file holds exactly that, else the backstop looks again. */
async function keepChecked($: EngineInterface, places: GatePlaces, state: GateState, path: string, checked: string): Promise<void> {
  const stat = await $.fs.stat(path).catch(() => undefined)
  const text = await $.fs.read(path).catch(() => undefined)
  const isSettled = stat !== undefined && text !== undefined && corpusView(places, path, text) === checked
  state.files[path] = { stamp: isSettled ? stampOf(stat) : '', text: checked }
}

/** The corpus file a file-editing call names, with its text before and after; undefined for any other file and a call that cannot succeed. */
async function corpusEdit($: EngineInterface, input: Record<string, unknown>): Promise<{ path: string; before: string; after: string } | undefined> {
  const given = String(input.file_path ?? '')
  if (!/\.md$/i.test(given)) return undefined
  const machine = await hostOf($)
  const expanded = expandHome(given, await homeDir($))
  const full = /^[\\/]/.test(expanded) || isWinAbsolute(expanded) ? expanded : `${await $.session.cwd()}/${expanded}`
  const path = corpusFile(await gatePlacesOf($), machine.nativePath(full), machine.isSameDir)
  if (path === undefined) return undefined
  const before = await $.fs.read(path).catch(() => undefined)
  const after = editedText(String(input.tool), input, before)
  return after === undefined ? undefined : { path, before: before ?? '', after }
}

/** A file-editing call: one on a corpus file goes through the gate, any other straight on. */
async function gateEdit($: EngineInterface, input: Record<string, unknown>, run: () => Promise<ToolCallResult>): Promise<ToolCallResult> {
  const edit = await corpusEdit($, input)
  if (edit === undefined) return run()
  return gated($, input.tool === 'Write' ? 'write' : 'edit', edit.path, edit.before, edit.after, run, withContext)
}

/** A tool's result with a line more for the model to read after it. */
function withContext(result: ToolCallResult, line: string): ToolCallResult {
  return result.deny !== undefined ? result : ({ ...result, context: [...(result.context ?? []), line] } as ToolCallResult)
}

/** Files that changed since their last check, checked a few at a time and their snapshots moved; answers what each came to. */
async function checkChanged($: EngineInterface, trigger: GateTrigger, paths: readonly string[], stamps: ReadonlyMap<string, string>): Promise<{ path: string; judged: Judged }[]> {
  const places = await gatePlacesOf($)
  const state = await gateStateOf($)
  gateBusy.push(...paths)
  try {
    const done: { path: string; judged: Judged }[] = []
    for (let at = 0; at < paths.length; at += GATE_PARALLEL) {
      const part = paths.slice(at, at + GATE_PARALLEL).map(async path => {
        const text = await $.fs.read(path).catch(() => undefined)
        if (text === undefined) return
        const after = corpusView(places, path, text)
        const judged = await judge($, trigger, path, state.files[path]?.text ?? '', after, false)
        if (judged.kind !== 'unchecked') state.files[path] = { stamp: stamps.get(path) ?? '', text: after }
        done.push({ path, judged })
      })
      await Promise.all(part)
    }
    if (paths.length > 0) await saveGate($, state)
    return done
  } finally {
    for (const path of paths) gateBusy.splice(gateBusy.indexOf(path), 1)
  }
}

/** A shell command: when a corpus file changed while it ran, what it added is checked and the findings end its result. */
async function gateCommand($: EngineInterface, run: () => Promise<ToolCallResult>): Promise<ToolCallResult> {
  const places = await gatePlacesOf($)
  const before = await gateStamps($, places)
  const result = await run()
  if (result.deny !== undefined || result.isReadOnly === true) return result
  const stamps = await gateStamps($, places)
  const changed = [...stamps].filter(([path, stamp]) => before.get(path) !== stamp && !gateBusy.includes(path)).map(([path]) => path)
  let told: ToolCallResult = result
  for (const { path, judged } of changed.length === 0 ? [] : await checkChanged($, 'command', changed, stamps)) {
    if (judged.kind === 'unchecked') told = withContext(told, gateUncheckedText(path, judged.problem))
    else if (judged.kind === 'checked' && judged.findings.length > 0) told = withContext(told, gateReportText(path, judged.findings))
  }
  return told
}

/**
 * At a prompt: the corpus files that differ from their last checked text (a subagent, another tool, an editor, a check
 * that failed) are checked now, and the findings and the overrides since the last prompt become notices of this prompt.
 * With nothing changed it is five calls of the file system. After a failed check the next ones wait GATE_RETRY_MS.
 */
async function gateBackstop($: EngineInterface): Promise<void> {
  const state = await gateStateOf($)
  const notices: Notice[] = state.untold.map(one => ({ kind: 'gate-override', message: overrideNoticeText(one), fields: { ids: one.ids.join(','), count: one.ids.length } }))
  if (notices.length > 0) {
    state.untold = []
    await saveGate($, state)
  }
  const nowMs = await $.clock.now()
  if (gateFailedAt === undefined || nowMs - gateFailedAt >= GATE_RETRY_MS) {
    gateFailedAt = undefined
    const stamps = await gateStamps($, await gatePlacesOf($))
    for (const path of Object.keys(state.files)) {
      if (!stamps.has(path) && !(await $.fs.exists(path).catch(() => true))) delete state.files[path]
    }
    const changed = [...stamps].filter(([path, stamp]) => state.files[path]?.stamp !== stamp && !gateBusy.includes(path)).map(([path]) => path)
    for (const { path, judged } of await checkChanged($, 'backstop', changed, stamps)) {
      if (judged.kind === 'unchecked') {
        gateFailedAt = nowMs
        notices.push({ kind: 'instruction-gate', message: gateUncheckedText(path, judged.problem).replace('session-control instruction gate: ', ''), fields: { isChecked: false } })
      } else if (judged.kind === 'checked') {
        notices.push(...judged.findings.map((one): Notice => ({ kind: 'instruction-gate', message: gateNoticeText(path, one), fields: { id: one.id, finding: one.kind } })))
      }
    }
  }
  const toasts = toastBudget()
  await deliver($, notices, toasts, 'tool')
  toastMore($, toasts)
}

/** gate_override: records the override, logs one line per file concerned and says what the caller owes the user. */
async function gateOverride($: EngineInterface, input: Record<string, unknown>): Promise<{ result: string } | { deny: string }> {
  if (!isGateOn()) return { deny: `${PLUGIN}: the instruction gate is not on in this session` }
  const state = await gateStateOf($)
  const given = overrideOf(state, input)
  if ('error' in given) return { deny: `${PLUGIN}: ${given.error}` }
  recordOverride(state, given)
  await saveGate($, state)
  const last = given.verdicts.at(-1)
  const findings = given.ids.flatMap(id => given.verdicts.flatMap(one => one.findings).filter(one => one.id === id).slice(-1))
  if (last !== undefined) await gateLog($, { trigger: last.trigger, file: last.file, decision: 'overridden', findings, reason: given.reason })
  return { result: `Override recorded for ${given.ids.join(', ')}. A refused edit, repeated unchanged, passes once for ${given.ids.length === 1 ? 'this finding' : 'these findings'}. State the override and its reason in this turn's summary.` }
}

// ---------------------------------------------------------------- the orchestrator's record (record.ts)
// What the main agent is asked, does and answers in the orchestrator directory's own session, one line per event in
// unit-record.jsonl. The lines are written one after the other (recordJob); a tool call and a turn's end wait for theirs,
// a prompt does not. Nothing here fails the event it records.

const isRecordOn = () => isGuarded && config.unitRecord

/** Registers unit_record and review_prompt. */
async function armRecord($: EngineInterface): Promise<void> {
  if (isRecordArmed) return
  isRecordArmed = true
  await $.tool.register({
    name: 'unit_record',
    description:
      "Read-only. The orchestrator's record (unit-record.jsonl and its rotated files) as text, oldest first: the prompts, the notices, the main agent's tool calls, its replies and the hits of the mechanical checks, turn by turn with the units of work each turn is tagged with. " +
      'unit answers the turns of one section of agreed-decisions.md, since those from a date on; past max_chars the oldest text is cut and the cut said. Texts are redacted and shortened; the file holds them longer.',
    inputSchema: UNIT_RECORD_SCHEMA as unknown as Record<string, unknown>,
  })
  await $.tool.register({
    name: 'review_prompt',
    description:
      "Prepares the independent review of a unit of work at its close: writes every line of the record's turns tagged with the unit to scratch/<unit>/unit-record.jsonl and the reviewer's prompt, filled in, to the runs directory, each replacing or beside an older one, and answers the two paths and the launch the prompt is for. " +
      'It launches nothing. Refused when no recorded turn is tagged with the unit.',
    inputSchema: REVIEW_PROMPT_SCHEMA as unknown as Record<string, unknown>,
  })
}

/** One piece of work on the record, after those before it and once the file's end was read; a failure is traced. */
function recordJob($: EngineInterface, where: string, work: (nowMs: number) => Promise<void>): Promise<void> {
  recordChain = recordChain
    .then(async () => {
      if (!isRecordLoaded) await loadRecord($)
      await work(await $.clock.now())
    })
    .catch((err: unknown) => traceError($, `record.${where}`, err))
  return recordChain
}

/** Where the record stood before this load: its size, the last closed turn's units and a turn whose end was missed. */
async function loadRecord($: EngineInterface): Promise<void> {
  isRecordLoaded = true
  const path = orchPath(RECORD_FILE)
  recordSize = (await $.fs.stat(path).catch(() => undefined))?.size ?? 0
  if (recordSize === 0) return
  const offset = Math.max(0, recordSize - RECORD_TAIL_BYTES)
  const text = await $.fs.read(path, { offset, length: RECORD_TAIL_BYTES }).catch(() => '')
  // A line torn by a crash has no line end: the next line starts on its own.
  if (text !== '' && !text.endsWith('\n')) await appendLog($, path, [''], true)
  const last = lastTurn(parseRecord(text))
  recordUnits = last.units
  if (last.open !== undefined) recordTurn = { id: last.open.id, seen: last.open.lines.map(line => ({ line })), written: last.open.lines.length, named: last.open.named, reads: {}, targets: [] }
}

/** The running turn; an event outside one (a turn the engine continued without a prompt) opens it. */
function openTurn(nowMs: number): OpenTurn {
  recordTurn ??= newTurn(nowMs)
  return recordTurn
}

/** The clock time the last turn id was made of: two prompts in one millisecond still get two ids. */
let lastTurnMs = 0
function newTurn(nowMs: number): OpenTurn {
  lastTurnMs = Math.max(nowMs, lastTurnMs + 1)
  return { id: lastTurnMs.toString(36), seen: [], written: 0, named: [], reads: {}, targets: [] }
}

/** Appends lines of a turn, the file rotated first when it has passed its size. */
async function putRecord($: EngineInterface, turn: OpenTurn, nowMs: number, lines: readonly { kind: LineKind; fields: Record<string, unknown>; raw?: Seen['raw'] }[]): Promise<void> {
  const made = lines.map((one): Seen => ({ line: { time: new Date(nowMs).toISOString(), turn: turn.id, kind: one.kind, ...one.fields }, ...(one.raw === undefined ? {} : { raw: one.raw }) }))
  turn.seen.push(...made)
  const path = orchPath(RECORD_FILE)
  if (recordSize > RECORD_MAX_BYTES) await rotateRecord($, path, nowMs).catch((err: unknown) => traceError($, 'record.rotate', err))
  const texts = made.map(one => JSON.stringify(one.line))
  const problem = await appendLog($, path, texts, true)
  if (problem !== undefined) return traceError($, 'record.append', problem)
  turn.written += texts.length
  recordSize += utf8Bytes(texts.join('\n')) + 1
}

async function rotateRecord($: EngineInterface, path: string, nowMs: number): Promise<void> {
  // The file may have been moved or cleared meanwhile.
  recordSize = (await $.fs.stat(path).catch(() => undefined))?.size ?? 0
  if (recordSize <= RECORD_MAX_BYTES) return
  let count = 1
  while (await $.fs.exists(orchPath(rotatedName(nowMs, count)))) count++
  await (await hostOf($)).renameOver(portOf($), path, orchPath(rotatedName(nowMs, count)))
  recordSize = 0
}

/** A prompt: the turn before it is closed when its end was missed, and a new one starts with the prompt's line. */
function recordPrompt($: EngineInterface, kind: string, isMeta: boolean, text: string): Promise<void> {
  return recordJob($, 'prompt', async nowMs => {
    if (recordTurn !== undefined) await closeTurn($, recordTurn, nowMs)
    recordTurn = newTurn(nowMs)
    await putRecord($, recordTurn, nowMs, [{ kind: 'prompt', fields: promptFields(promptSource(kind, isMeta), text) }])
  })
}

/** The notes and notices the prompt carried, and the units of the sessions the notes tell of. */
function recordNotices($: EngineInterface, notes: readonly string[], notices: readonly string[]): Promise<void> {
  return recordJob($, 'notice', async nowMs => {
    const turn = openTurn(nowMs)
    if (notes.length > 0) turn.named.push(...noteUnits(registryEntries(await readRegistryText($)) ?? [], notes))
    await putRecord($, turn, nowMs, [{ kind: 'notice', fields: noticeFields(notes, notices) }])
  })
}

/**
 * What must be read before a call runs: the units of the sessions it names (a retire removes their entries), whether a
 * launch is a skill test, and the text an edit adds to an instruction file, as the gate takes it, with the gate off too.
 */
async function beforeCall($: EngineInterface, tool: string, input: Record<string, unknown>): Promise<{ units: string[]; isSkillTest: boolean; added?: string }> {
  if (EDIT_TOOLS.test(tool)) {
    const edit = await corpusEdit($, input)
    if (edit === undefined) return { units: [], isSkillTest: false }
    const places = await gatePlacesOf($)
    const after = corpusView(places, edit.path, edit.after)
    return { units: [], isSkillTest: false, added: addedText(after, addedUnits(corpusView(places, edit.path, edit.before), after, edit.path === places.decisions)) }
  }
  const ids = namedSessions(tool, input)
  const units = [...namedUnits(tool, input), ...(ids.length === 0 ? [] : sessionUnits(registryEntries(await readRegistryText($)) ?? [], ids))]
  if (tool !== 'launch_worker' || input.section !== undefined || input.resume_sid !== undefined) return { units, isSkillTest: false }
  const text = typeof input.prompt === 'string' ? input.prompt : typeof input.prompt_file === 'string' ? await $.fs.read(await settingPath($, input.prompt_file)).catch(() => '') : ''
  return { units, isSkillTest: isSkillTest(text) }
}

/** The main agent's tool call: a call that only reads is counted, any other gets its line once it answered. */
async function recordedCall($: EngineInterface, input: Record<string, unknown>, run: () => Promise<ToolCallResult>): Promise<ToolCallResult> {
  const tool = recordTool(String(input.tool))
  const about: Awaited<ReturnType<typeof beforeCall>> = await beforeCall($, tool, input).catch((err: unknown) => {
    traceError($, 'record.before', err)
    return { units: namedUnits(tool, input), isSkillTest: false }
  })
  const note = (done: CallOutcome, isReadOnly: boolean) =>
    recordJob($, 'tool', async nowMs => {
      const turn = openTurn(nowMs)
      turn.named.push(...about.units)
      if (isCounted(tool, input, isReadOnly)) {
        turn.reads[tool] = (turn.reads[tool] ?? 0) + 1
        const target = readTarget(tool, input)
        if (target !== undefined) turn.targets.push(target)
        return
      }
      const { fields, raw } = toolFields(tool, input, done, { isOwn: tool !== input.tool, ...(about.added === undefined ? {} : { added: about.added }) })
      await putRecord($, turn, nowMs, [{ kind: 'tool', fields, raw: { ...raw, ...(about.isSkillTest ? { isSkillTest: true } : {}) } }])
    })
  try {
    const result = await run()
    await note(callOutcome(result), result.isReadOnly === true)
    return result
  } catch (err) {
    await note({ outcome: 'error', text: errorText(err) }, false)
    throw err
  }
}

/** The turn's end: the reply, then the checks' hits and the closing line. */
function recordEnd($: EngineInterface, answer: string): Promise<void> {
  return recordJob($, 'end', async nowMs => {
    if (answer.trim() !== '') await putRecord($, openTurn(nowMs), nowMs, [{ kind: 'reply', fields: replyFields(answer), raw: { text: answer } }])
    if (recordTurn !== undefined) await closeTurn($, recordTurn, nowMs)
  })
}

async function closeTurn($: EngineInterface, turn: OpenTurn, nowMs: number): Promise<void> {
  recordTurn = undefined
  const places = await checkPlaces($).catch((err: unknown) => {
    traceError($, 'record.places', err)
    return undefined
  })
  const hits = places === undefined ? [] : turnChecks(turn.seen, places, unackedPeers(await read($, ledger)))
  if (hits.length > 0) await putRecord($, turn, nowMs, hits.map(hit => ({ kind: 'check', fields: checkFields(hit) })))
  const fields = turnFields(turn, recordUnits)
  recordUnits = fields.units
  await putRecord($, turn, nowMs, [{ kind: 'turn', fields }])
}

async function checkPlaces($: EngineInterface): Promise<CheckPlaces> {
  const machine = await hostOf($)
  const isWindows = machine.platform === 'windows'
  const home = machine.nativePath(await homeDir($))
  const { dirs } = await tempPlaces($, isWindows)
  return {
    orch: config.orchestratorDir,
    registry: await registryPath($),
    configDir: machine.nativePath(machine.defaultConfigDir(home, await ownConfigDir($))),
    temps: isWindows ? [`${home}/AppData/Local/Temp`] : [...dirs, '/var/tmp'],
    home,
    isWindows,
  }
}

/** A record file whole: over the engine's 4 MiB a read, in ranges that end on a line's end. */
async function readRecordFile($: EngineInterface, path: string): Promise<string> {
  const size = (await $.fs.stat(path).catch(() => undefined))?.size ?? 0
  const step = 4 * 1024 * 1024
  if (size <= step) return $.fs.read(path).catch(() => '')
  let text = ''
  for (let offset = 0; offset < size; ) {
    const part = await $.fs.read(path, { offset, length: step })
    const whole = offset + step >= size ? part : part.slice(0, part.lastIndexOf('\n') + 1)
    if (whole === '') break
    text += whole
    offset += offset + step >= size ? step : utf8Bytes(whole)
  }
  return text
}

/** What unit_record and review_prompt read: the lines of the rotated files since a date and of the record, after the writes under way, and the running turn. */
async function readRecord($: EngineInterface, input: Record<string, unknown>): Promise<{ lines: RecordLine[]; asked: { sinceMs?: number; live?: LiveTurn } } | { deny: string }> {
  if (!isRecordOn()) return { deny: `${PLUGIN}: the orchestrator's record is not on in this session` }
  const sinceMs = input.since === undefined ? undefined : Date.parse(String(input.since))
  if (sinceMs !== undefined && Number.isNaN(sinceMs)) return { deny: `${PLUGIN}: since is no ISO 8601 date` }
  await recordJob($, 'read', async () => undefined)
  const names = rotatedFiles((await $.fs.list(orchPath('').replace(/\/+$/, '')).catch(() => [])).map(one => one.name))
  // A rotated file's date is that of its last line.
  const wanted = names.filter(name => sinceMs === undefined || Date.parse(`${name.slice(12, 22)}T23:59:59.999Z`) >= sinceMs)
  const lines: RecordLine[] = []
  for (const name of [...wanted, RECORD_FILE]) for (const line of parseRecord(await readRecordFile($, orchPath(name)))) lines.push(line)
  const live = recordTurn === undefined ? undefined : { id: recordTurn.id, ...turnFields(recordTurn, recordUnits) }
  return { lines, asked: { ...(sinceMs === undefined ? {} : { sinceMs }), ...(live === undefined ? {} : { live: { id: live.id, units: live.units, isInherited: live.inherited } }) } }
}

/** unit_record. */
async function unitRecord($: EngineInterface, input: Record<string, unknown>): Promise<{ result: string } | { deny: string }> {
  const read = await readRecord($, input)
  if ('deny' in read) return read
  const chars = typeof input.max_chars === 'number' && Number.isFinite(input.max_chars) ? Math.min(UNIT_RECORD_CHARS.max, Math.max(UNIT_RECORD_CHARS.min, Math.floor(input.max_chars))) : UNIT_RECORD_CHARS.default
  return { result: unitRecordText(read.lines, { ...read.asked, ...(typeof input.unit === 'string' ? { unit: input.unit } : {}), maxChars: chars }) }
}

/**
 * review_prompt: the unit's turns go to a file of their own in the unit's scratch folder, and the reviewer's prompt, made
 * of the template in the mod's folder, to the runs directory. Nothing is written unless both are complete.
 */
async function reviewPrompt($: EngineInterface, input: Record<string, unknown>): Promise<{ result: string } | { deny: string }> {
  const unit = typeof input.unit === 'string' ? input.unit.trim() : ''
  if (unit === '') return { deny: `${PLUGIN}: review_prompt needs unit, a section heading of agreed-decisions.md` }
  const read = await readRecord($, input)
  if ('deny' in read) return read
  const found = unitTurns(read.lines, { ...read.asked, unit })
  if ('none' in found) return { deny: `${PLUGIN}: ${found.none.replace(/\.$/, '')}; nothing was written` }
  const templatePath = `${$.plugin.root.replace(/[\\/]+$/, '')}/${REVIEW_TEMPLATE}`
  const template = await $.fs.read(templatePath).catch(() => undefined)
  if (template === undefined || template.trim() === '') return { deny: `${PLUGIN}: the template ${templatePath} is missing, empty or cannot be read; nothing was written` }
  const places = await gatePlacesOf($)
  const slug = slugify(unit)
  const scratch = orchPath(`scratch/${slug}`)
  const recordFile = `${scratch}/unit-record.jsonl`
  const filled = fillTemplate(template, {
    unit,
    record_file: recordFile,
    orchestrator_dir: config.orchestratorDir.replace(/[\\/]+$/, ''),
    rules_file: places.rules,
    user_file: places.user,
    matrix_file: places.matrix,
    decisions_file: places.decisions,
    memory_dir: places.memoryDir,
    registry: await registryPath($),
    scratch_dir: `${scratch}/review`,
    check_hits: unitHits(read.lines, { ...read.asked, unit }),
  })
  if ('unfilled' in filled) return { deny: `${PLUGIN}: ${templatePath} holds placeholders without a value (${filled.unfilled.join(', ')}); nothing was written` }
  const stamp = new Date(await $.clock.now()).toISOString().replace(/[-:T]/g, '').slice(0, 14)
  const promptFile = `${await runsPath($)}/review-${slug}-${stamp}.prompt.md`
  await writeAtomic($, recordFile, found.text)
  await writeAtomic($, promptFile, filled.text)
  const count = (n: number, what: string) => `${n} ${what}${n === 1 ? '' : 's'}`
  return {
    result:
      `Record of unit "${unit}": ${recordFile} (${count(found.turns, 'turn')}, ${count(found.lines, 'line')}).\nPrompt: ${promptFile}\n` +
      `Launch the reviewer with a fresh launch_worker: prompt_file ${promptFile}, rules true, dir ${dirOf(config.orchestratorDir.replace(/[\\/]+$/, ''))} (the workspaces directory, never the orchestrator directory), section the unit's heading.`,
  }
}

/** The orchestrator has acknowledged finished workers' results: they show as finished; with keep they also stay for a resume. */
async function acknowledge($: EngineInterface, ids: readonly string[], keep: boolean) {
  const reg = await registryAndFacts($)
  if ('deny' in reg) return reg
  const done: string[] = []
  const refused: string[] = []
  for (const id of ids) {
    const entry = findBySid(reg.entries, id)
    if (entry === undefined) refused.push(`${id.slice(0, 8)} (no registry entry)`)
    else if (rowStatus(entry, reg.facts) === 'alive') refused.push(`${id.slice(0, 8)} (its process is alive)`)
    else done.push(entry.session_id)
  }
  trace($, 'guard', { tool: 'acknowledge_workers', done, refused, keep })
  if (done.length > 0) {
    const failed = await editRegistry($, async text => ackEntries(text, done, keep))
    if (failed !== undefined) return { deny: `${PLUGIN}: ${writeFailed(failed)}` }
    await refresh($)
  }
  return { result: `Acknowledged${keep ? ' and kept' : ''}: ${shortIds(done)}.${refused.length === 0 ? '' : ` Refused: ${refused.join('; ')}.`}` }
}

/** The orchestrator retires finished workers it no longer needs; the guards keep any that could still be resumed. */
async function retire($: EngineInterface, ids: readonly string[], reviewed: Readonly<Record<string, unknown>>): Promise<{ result: string } | { deny: string }> {
  const run = await retireRun($, ids, reviewed)
  return 'deny' in run ? run : { result: run.result }
}

/** retire_workers' work: its answer, and the sessions it refused with their reasons (close_worker's next calls). */
async function retireRun($: EngineInterface, ids: readonly string[], reviewed: Readonly<Record<string, unknown>>): Promise<{ deny: string } | { result: string; refused: RetireVerdict['refused'] }> {
  const reg = await registryAndFacts($)
  if ('deny' in reg) return reg
  const queueText = await readQueue($)
  const verdict = retireVerdict(reg.entries, reg.facts, queueText === undefined ? '' : queueText, ids, reviewed)
  const reviews = verdict.reviewed ?? []
  trace($, 'guard', {
    tool: 'retire_workers',
    removable: verdict.removable,
    refused: verdict.refused,
    ...(reviews.length === 0 ? {} : { reviewed: reviews.map(one => ({ ...one, reason: traceMessage(one.reason, TRACE_MAX_STRING) })) }),
  })
  const runs = await runsPath($)
  // The figures of each removed run, from its result file before any file goes: the cleared log keeps them.
  const removedEntries = verdict.removable.map(sid => reg.entries.find(one => one.session_id === sid)).filter((one): one is SessionEntry => one !== undefined)
  const figures = new Map<string, RunFigures>()
  for (const entry of removedEntries) {
    const resultText = typeof entry.result_file === 'string' && entry.result_file !== '' ? await $.fs.read(entry.result_file).catch(() => undefined) : undefined
    const found = resultText === undefined ? {} : runFigures(resultText)
    if (Object.keys(found).length > 0) figures.set(String(entry.session_id), found)
  }
  if (verdict.removable.length > 0) {
    const log = `${runs}/cleared.jsonl`
    // The removed entries are logged before the registry is written; a second attempt logs only what is new.
    const logged = new Set<string>()
    const failed = await editRegistry($, async text => {
      const edited = removeEntries(text, verdict.removable)
      if (!edited.ok) return edited
      const lines = withRunFigures(annotateCleared(edited.removed, reviews), figures).split('\n').filter(line => line !== '' && !logged.has(line))
      if (lines.length > 0) {
        const problem = await appendLog($, log, lines)
        if (problem !== undefined) return { ok: false, error: `${problem}; nothing removed` }
        for (const line of lines) logged.add(line)
      }
      return edited
    })
    if (failed !== undefined) return { deny: `${PLUGIN}: ${writeFailed(failed)}` }
    await refresh($)
  }
  const removed = shortIds(verdict.removable)
  const refused = verdict.refused.length === 0 ? '' : ` Refused: ${verdict.refused.map(one => `${one.id.slice(0, 8)} (${one.reason})`).join('; ')}.`
  const review = reviews.length === 0 ? '' : ` Retired with review: ${reviews.map(one => `${one.session_id.slice(0, 8)} (was ${one.was}: ${one.reason})`).join('; ')}.`
  const cleanup = removedEntries.length === 0 ? '' : await cleanRunFiles($, removedEntries, reviews.map(one => one.session_id), runs)
  return { result: `Retired: ${removed}.${review}${refused}${cleanup}`, refused: verdict.refused }
}

/**
 * Deletes the run files of retired sessions whose outcome was clean or whose retire was reviewed: result, error and
 * pid files and the prompt file the mod wrote, only files that sit directly in the runs directory (planRunFiles) and
 * named by no other registry entry, and only regular files that are no symbolic link (the host's removeRegularFile,
 * which looks at the path without following a link); never a transcript. Answers the sentence the retire's answer ends
 * with ('' when nothing was there to delete). Nothing here refuses the retire: a path that is refused is named
 * (`not deleted: <name>: <reason>`), a file that will not go is named.
 */
async function cleanRunFiles($: EngineInterface, removed: readonly SessionEntry[], reviewedSids: readonly string[], runs: string): Promise<string> {
  const eligible = removed.filter(entry => (entry.outcome as { kind?: unknown } | undefined)?.kind === 'clean' || reviewedSids.includes(String(entry.session_id)))
  if (eligible.length === 0) return ''
  const machine = await hostOf($)
  const isWindows = machine.platform === 'windows'
  const remaining = parseRegistry(await readRegistryText($))
  const left = remaining.ok ? remaining.entries : []
  const deleted: string[] = []
  const kept: string[] = []
  const refusals: string[] = []
  const shown = (name: string) => plainText(name).slice(0, 120)
  for (const entry of eligible) {
    const others = [...left, ...removed.filter(one => one !== entry)]
    const names: string[] = []
    const stuck: string[] = []
    const plan = planRunFiles(entry, others, runs, (path, dir) => isUnder(path, dir, isWindows), isWindows)
    for (const one of plan.refused) refusals.push(`not deleted: ${shown(one.name)}: ${one.reason}`)
    for (const file of plan.files) {
      const outcome = await machine.removeRegularFile(portOf($), file.path).catch((): RemoveOutcome => 'failed')
      const name = file.path.slice(Math.max(file.path.lastIndexOf('/'), file.path.lastIndexOf('\\')) + 1)
      if (outcome === 'removed') names.push(name)
      else if (outcome === 'symlink') refusals.push(`not deleted: ${shown(name)}: is a symbolic link`)
      else if (outcome === 'not-file') refusals.push(`not deleted: ${shown(name)}: is not a regular file`)
      else if (outcome === 'failed') stuck.push(name)
    }
    const sid = String(entry.session_id).slice(0, 8)
    if (names.length > 0) deleted.push(`${sid} (${names.join(', ')})`)
    if (stuck.length > 0) kept.push(`${sid} (${stuck.join(', ')})`)
  }
  if (deleted.length + kept.length + refusals.length > 0) trace($, 'retire.cleanup', { deleted: deleted.length, failed: kept.length, refused: refusals.length })
  const gone = deleted.length === 0 ? '' : ` Run files deleted from ${runs}: ${deleted.join('; ')}.`
  const notGone = kept.length === 0 ? '' : ` Run files that could not be deleted: ${kept.join('; ')}.`
  const notDeleted = refusals.length === 0 ? '' : ` (${refusals.join('; ')})`
  return `${gone}${notGone}${notDeleted}`
}

/** close_worker: acknowledge_workers, then (keep false) retire_workers, each as it answers on its own. */
async function close($: EngineInterface, ids: readonly string[], keep: boolean, reviewed: Readonly<Record<string, unknown>>, isReviewedGiven: boolean) {
  const acked = await acknowledge($, ids, keep)
  if ('deny' in acked) return acked
  if (keep) return { result: `${acked.result}${isReviewedGiven ? ' reviewed was not used: keep true retires nothing.' : ''}` }
  const retired = await retireRun($, ids, reviewed)
  if ('deny' in retired) return { deny: `${acked.result} ${String(retired.deny)}` }
  // Each session not retired gets its next call (decision mod-51), so no answer ends on a bare refusal.
  return { result: `${acked.result} ${retired.result}${closeNextCalls(retired.refused)}` }
}

/**
 * archive_decisions: whole sections of agreed-decisions.md go to agreed-decisions-archive.md (appended, under a dated
 * header line), one summary line each stays (archiveDecisions). The decisions file is backed up first; the archive is
 * written before the decisions file, each through writeAtomic against the text read.
 */
async function archiveSections($: EngineInterface, sections: unknown) {
  const headings = Array.isArray(sections) ? sections.filter((one): one is string => typeof one === 'string') : []
  if (headings.length === 0) return { deny: `${PLUGIN}: sections must name at least one section` }
  const file = 'agreed-decisions.md'
  const path = orchPath(file)
  const archivePath = orchPath(DECISIONS_ARCHIVE)
  const parsed = parseRegistry(await readRegistryText($))
  if (!parsed.ok) return { deny: `${PLUGIN}: ${parsed.error}: the running sessions cannot be told; nothing archived` }
  const facts = await probe($, parsed.entries)
  const running = parsed.entries.filter(entry => rowStatus(entry, facts) === 'alive')
  const [queueText, pointsText] = await Promise.all([$.fs.read(orchPath('task-queue.json')).catch(() => undefined), $.fs.read(orchPath('open-points.json')).catch(() => undefined)])
  const today = localDate(await $.clock.now())
  let appended: string | undefined
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await $.fs.read(path).catch(() => undefined)
    if (text === undefined) return { deny: `${PLUGIN}: ${file} cannot be read` }
    const edited = archiveDecisions(text, headings, { queueText, pointsText, running }, today)
    if (!edited.ok) {
      trace($, 'guard', { tool: 'archive_decisions', isOk: false, ...messageFields(edited.error, 'reason') })
      return { deny: `${PLUGIN}: ${edited.error}` }
    }
    await backupOnce($, file, 'archive-decisions', today, text)
    // The archive first: a failure after it leaves the sections in both files, a failure before it loses none. A
    // second attempt does not append the same block again.
    if (appended !== edited.archive) {
      const old = await $.fs.read(archivePath).catch(() => undefined)
      if (old === undefined && (await $.fs.exists(archivePath).catch(() => true))) return { deny: `${PLUGIN}: ${DECISIONS_ARCHIVE} cannot be read; nothing written` }
      const head = old ?? freshText(DECISIONS_ARCHIVE) ?? ''
      const next = `${head}${head === '' || head.endsWith('\n') ? '' : '\n'}${edited.archive}`
      if (!(await writeAtomic($, archivePath, next, old))) return { deny: `${PLUGIN}: ${DECISIONS_ARCHIVE} changed while it was being written; nothing written, try again` }
      appended = edited.archive
    }
    if (await writeAtomic($, path, edited.text, text)) {
      trace($, 'guard', { tool: 'archive_decisions', isOk: true, sections: edited.archived.length })
      const lines = edited.archived.map(one => edited.text.split('\n').find(line => line.startsWith(`- ${one.heading} (`)) ?? one.heading)
      return { result: `${file}: ${edited.note}; the summary lines under "## ${ARCHIVED_HEADING}": ${lines.join(' | ')}. Backup: backups/${backupName(file, 'archive-decisions', today)} (once per day).` }
    }
  }
  return { deny: `${PLUGIN}: ${file} changed while it was being edited; ${DECISIONS_ARCHIVE} holds the sections, ${file} still does too: try again` }
}

/** The engine's read cap: a file over it is never read whole (`$.fs.read` rejects). */
const READ_CAP_BYTES = 4 * 1024 * 1024

/**
 * The decisions file a signoff block is checked against (signoffLint), or why it could not be read: it is not there,
 * it is no regular file, or the engine's read refused it (with its size, and whether that is over the read cap). Its
 * kind comes first, from a stat, which opens nothing: a path that is no regular file (a folder, a named pipe, whose
 * open waits for a writer) is never read.
 */
async function standingRead($: EngineInterface): Promise<StandingRead> {
  const path = orchPath('agreed-decisions.md')
  const stat = await $.fs.stat(path).catch(() => undefined)
  if (stat !== undefined && stat.kind !== 'file') return { unreadable: `${path} is no regular file (${stat.kind})` }
  const text = await $.fs.read(path).catch(() => undefined)
  if (text !== undefined) return { text }
  if (!(await $.fs.exists(path).catch(() => true))) return { unreadable: `${path} is not there` }
  if (stat === undefined) return { unreadable: `${path} is there but its read and its stat both failed` }
  return { unreadable: stat.size > READ_CAP_BYTES ? `${path} holds ${stat.size} bytes, over the engine's read cap of ${READ_CAP_BYTES} bytes` : `${path} holds ${stat.size} bytes and the engine's read of it failed` }
}

/**
 * The prompt a launch built itself, and where it goes: an inline prompt, a prompt_file the launch extended, or a copy of
 * a prompt_file given alone as it was read (`copyOf` names the file given).
 */
type OwnPrompt = { path: string; composed: ComposedPrompt; section?: string; copyOf?: string }

async function launch($: EngineInterface, given: LaunchInput) {
  const machine = await hostOf($)
  // The launch's paths in the form the host stores, from here on and in the registry (on Windows C:/..., never /c/...).
  const input = machine.launchArgs(given)
  const home = await homeDir($)
  // A path the launch route cannot pass on is refused before anything runs (the PowerShell route's wildcard paths).
  const routeRefusal = machine.launchRefusal(input as LaunchArgs, machine.nativePath(expandHome(config.runsDir, home)))
  const sourceRefusal = routeRefusal ?? promptSourceRefusal(input)
  if (sourceRefusal !== undefined) {
    trace($, 'guard', { tool: 'launch_worker', isOk: false, ...messageFields(sourceRefusal, 'reason') })
    return { deny: `${PLUGIN}: ${sourceRefusal}` }
  }
  const reg = await registryAndFacts($)
  if ('deny' in reg) return reg
  // A resume takes what it is not given from its entry; a value given wins.
  const filled = fillFromEntry(input, reg.entries)
  const fromEntry = filledFields(input, filled)
  // A launch inside a devcontainer: its two paths, its dir and its licence are checked before anything else runs.
  const containerRefusal = devcontainerRefusal(filled, filled.resume_sid === undefined ? undefined : reg.entries.find(one => one.session_id === filled.resume_sid), machine.platform === 'windows')
  if (containerRefusal !== undefined) {
    trace($, 'guard', { tool: 'launch_worker', isOk: false, check: 'devcontainer', ...messageFields(containerRefusal, 'reason') })
    return { deny: `${PLUGIN}: ${containerRefusal}` }
  }
  // The prompt: the file given, or the text given; a section's block and the rules block appended when asked.
  let section: { heading: string; body: string } | undefined
  if (filled.section !== undefined) {
    const decisions = await $.fs.read(orchPath('agreed-decisions.md')).catch(() => undefined)
    const found = decisions === undefined ? { error: 'agreed-decisions.md cannot be read' } : findDecisionSection(decisions, filled.section)
    if ('error' in found) {
      trace($, 'guard', { tool: 'launch_worker', isOk: false, ...messageFields(found.error, 'reason') })
      return { deny: `${PLUGIN}: refused: ${found.error}; nothing was launched` }
    }
    section = { heading: found.section.heading, body: found.section.body }
  }
  const sourceText = filled.prompt ?? (filled.prompt_file === undefined ? undefined : await $.fs.read(filled.prompt_file).catch(() => undefined))
  const composed = sourceText === undefined ? undefined : composePrompt(sourceText, section, rulesWanted(filled))
  // A file that cannot be read cannot be extended: launching it as it is would drop the section or the rules asked for.
  if (sourceText === undefined && (section !== undefined || filled.rules === true)) {
    const reason = `refused: the prompt file ${filled.prompt_file} cannot be read, so ${section !== undefined ? 'the section' : 'the rules block'} cannot be appended; nothing was launched`
    trace($, 'guard', { tool: 'launch_worker', isOk: false, ...messageFields(reason, 'reason') })
    return { deny: `${PLUGIN}: ${reason}` }
  }
  // The prompt lint (lint.ts): a likely secret or a prompt over the size cap is refused before anything runs, the
  // licence picker included; a missing branch or decision section is a warning in the answer.
  // The sign-off guard (lint.ts, README Sign-off guard) refuses a prompt that instructs a force-push, a remote deletion,
  // reset --hard, a forced clean, branch -D or a forced worktree remove as a step, a skill test's too; it warns on a push
  // to main or develop. The words of a describe block are not read for a force-push; its command shapes are.
  // The sign-off guard reads the prompt as given (the text, or the prompt_file as read) and nothing the mod appends
  // after it: the section's block and the rules block are never read for it (decision gab-1). It takes the given text
  // itself, never the composed text cut at a heading, so a body that imitates the section's title line is read whole.
  // A signoff block in it is checked against the Standing go-ahead lines of agreed-decisions.md, read only then: its
  // lines pass, named in a warning. The secret scan and the size cap still read the prompt as composed; whether it is a
  // skill test (exempt from the size cap, the branch warning and the three items) is judged on the text given alone, so
  // the words in an appended section's lines lift nothing.
  const isSkill = sourceText !== undefined && isSkillTest(sourceText)
  const lint = composed === undefined ? { warnings: [] as string[] } : promptLint(composed.text, isSkill)
  const guarded = sourceText
  const standing = guarded !== undefined && lint.refusal === undefined && hasSignoffBlock(guarded) ? await standingRead($) : undefined
  // A prompt the lint refused is refused for that: the sign-off guard does not read it.
  const signoff = guarded === undefined || lint.refusal !== undefined ? { warnings: [] as string[] } : signoffLint(guarded, standing)
  const lintRefusal = lint.refusal ?? signoff.refusal
  if (lintRefusal !== undefined) {
    trace($, 'guard', { tool: 'launch_worker', isOk: false, check: lint.refusal === undefined ? 'sign-off' : 'prompt-lint', ...messageFields(lintRefusal, 'reason') })
    // The detail of a refusal of steps (what made it, the way out of each) goes after the refusal itself.
    const detail = lint.refusal === undefined && signoff.detail !== undefined ? `. ${signoff.detail}` : ''
    return { deny: `${PLUGIN}: ${lintRefusal}${detail}; nothing was launched` }
  }
  // What a signoff block allowed: the go-ahead's id, its class and how many commands, never a branch or a command.
  for (const one of signoff.allowed ?? []) trace($, 'guard', { tool: 'launch_worker', isOk: true, check: 'sign-off', allowedBy: one.id, actionClass: one.actionClass, commands: one.commands.length })
  const runsDir = await runsPath($)
  const nowMs = await $.clock.now()
  const base = `${runsDir}/${new Date(nowMs).toISOString().replace(/[-:T]/g, '').slice(0, 14)}-${slugify(filled.title ?? '')}`
  // The session name of this launch, reserved now: it is unique per launch, and the prompt file the mod writes is named by it
  // (a title and a second are not unique). A resume keeps its entry's name, so its prompt file adds the launch time.
  // A session_name given is the name (checkLaunch refuses one that is no SESSION_NAME, or that a session running in the launch's folder has).
  const givenName = typeof filled.session_name === 'string' && SESSION_NAME.test(filled.session_name) ? filled.session_name : undefined
  const name = givenName ?? launchName(filled.title ?? '', nowMs, reg.entries, filled.resume_sid, issuedNames)
  issuedNames.add(name)
  const promptStem = filled.resume_sid === undefined ? name : `${name}-${new Date(nowMs).toISOString().replace(/[-:T]/g, '').slice(2, 14)}`
  // Every prompt the guards read goes to a prompt file of the mod's own, a prompt_file given alone too (a copy of exactly
  // the text read): the worker reads that file when it starts, so a change to the given file after the guards read it
  // reaches no worker. The given file is never written. A prompt_file that could not be read is launched as given, and
  // the check below refuses it as missing or empty.
  const copyOf = composed !== undefined && filled.prompt === undefined && composed.text === sourceText ? filled.prompt_file : undefined
  const own: OwnPrompt | undefined =
    composed === undefined ? undefined : { path: `${runsDir}/${promptStem}.prompt.md`, composed, ...(section === undefined ? {} : { section: section.heading }), ...(copyOf === undefined ? {} : { copyOf }) }
  const args = launchArgsOf(filled, own?.path ?? filled.prompt_file ?? '')
  const checks = await machine.launchChecks(portOf($), args)
  // The prompt file the mod writes is checked as text: it is written once the guards have passed.
  const promptFileOk = own === undefined ? checks.promptFileOk : own.composed.text.trim() !== ''
  const promptText = composed?.text
  const resumeSid = typeof args.resume_sid === 'string' ? args.resume_sid : undefined
  // Without a picker command a fresh launch inherits the machine's default configuration: the orchestrator's own
  // CLAUDE_CONFIG_DIR when it has one, else <home>/.claude, which is what the registry records.
  const picker = config.licencePickCommand.trim()
  const ownDir = await ownConfigDir($)
  const defaultDir = machine.defaultConfigDir(home, ownDir)
  // An explicit config_dir (licences.ts): a discovered licence only, which wins over the picker for a fresh launch; a
  // resume keeps its entry's own directory. No probe runs here: only a probe already made warns.
  let explicit: Licence | undefined
  if (filled.config_dir !== undefined) {
    const { scan } = await scanLicences($)
    const isSame = await sameDirOf($)
    explicit = typeof filled.config_dir === 'string' ? findLicence(scan.licences, filled.config_dir, isSame) : undefined
    const entryDir = resumeSid === undefined ? undefined : reg.entries.find(one => one.session_id === resumeSid)?.config_dir
    const refusal =
      explicit === undefined
        ? notDiscoveredText(scan.licences)
        : typeof entryDir === 'string' && entryDir !== '' && !isSame(entryDir, explicit.configDir)
          ? `refused: a resume runs under its entry's own config_dir (${entryDir}), not ${explicit.configDir}; nothing was launched`
          : undefined
    if (refusal !== undefined) {
      trace($, 'guard', { tool: 'launch_worker', isOk: false, check: 'config_dir', ...messageFields(refusal, 'reason') })
      return { deny: `${PLUGIN}: ${refusal}` }
    }
  }
  const explicitDir = explicit?.configDir
  // A take-over: a resume of a session no entry has, under the discovered licence given. Its transcript is looked for
  // where --resume reads it (that licence, the launch's dir) and a live claude process that holds the session refuses it.
  let takeOver: TakeOverFacts | undefined
  if (resumeSid !== undefined && explicitDir !== undefined && !reg.entries.some(one => one.session_id === resumeSid)) {
    const transcript = machine.transcriptPath({ session_id: resumeSid, config_dir: explicitDir, cwd: args.dir })
    const transcriptExists = transcript !== undefined && (await $.fs.exists(transcript).catch(() => false))
    const holderPid = transcriptExists ? await sessionHolder($, reg.entries, reg.facts.claude, explicitDir, resumeSid) : undefined
    takeOver = { configDir: explicitDir, transcriptExists, ...(holderPid === undefined ? {} : { holderPid }) }
  }
  let pick: { exitCode: number; stdout: string; stderr?: string } | undefined
  if (resumeSid === undefined && explicitDir !== undefined) pick = { exitCode: 0, stdout: explicitDir }
  else if (resumeSid === undefined && picker === '') pick = { exitCode: 0, stdout: defaultDir }
  else if (resumeSid === undefined) {
    const picked = machine.pickerArgv(pickArgv(picker, args.need ?? 40, home))
    if ('refusal' in picked) {
      trace($, 'guard', { tool: 'launch_worker', isOk: false, ...messageFields(picked.refusal, 'reason') })
      return { deny: `${PLUGIN}: ${picked.refusal}` }
    }
    pick = await run($, picked.argv, { timeoutMs: 20_000 }, false, shownPicker(picked.argv))
  }
  // A copy is checked under the name of the file given, so a refusal (a path not absolute, a file empty) names that file.
  const verdict = checkLaunch(copyOf === undefined ? args : { ...args, prompt_file: copyOf }, {
    home,
    orchestratorDir: config.orchestratorDir,
    entries: reg.entries,
    facts: reg.facts,
    pick,
    transcriptExists: resumeSid === undefined ? undefined : reg.facts.transcriptMtime.has(resumeSid),
    ...(takeOver === undefined ? {} : { takeOver }),
    ...(filled.session_name === undefined ? {} : { sessionName: String(filled.session_name) }),
    promptFileOk,
    dirOk: checks.dirOk,
    missingItems: promptText === undefined ? undefined : missingPromptItems(promptText, isSkill),
    ...machine.launchFacts(promptText),
  })
  trace($, 'guard', verdict.ok ? { tool: 'launch_worker', isOk: true, configDir: verdict.configDir, resumeSid: verdict.resumeSid, ...(verdict.isTakeOver === true ? { isTakeOver: true } : {}) } : { tool: 'launch_worker', isOk: false, ...messageFields(verdict.reason, 'reason') })
  if (!verdict.ok) return { deny: `${PLUGIN}: ${verdict.reason}` }
  // A launch inside a devcontainer needs its container running: looked for now, before anything is written or started.
  const container = launchDevcontainer(args)
  if (container !== undefined) {
    const found = await findContainer(portOf($), container)
    trace($, 'guard', { tool: 'launch_worker', isOk: found.id !== undefined, check: 'devcontainer', isContainerFound: found.id !== undefined })
    if (found.id === undefined) return { deny: `${PLUGIN}: refused: ${noContainerText(container, found.why)}; nothing was launched` }
  }
  if (own !== undefined) {
    trace($, 'launch.prompt', { promptFile: own.path, chars: own.composed.text.length, isInline: filled.prompt !== undefined, isSectionAdded: own.composed.isSectionAdded, isRulesAdded: own.composed.isRulesAdded, ...(own.copyOf === undefined ? {} : { isCopy: true }) })
    try {
      await machine.prepareRunsDir(portOf($), runsDir)
      await write($, own.path, own.composed.text)
    } catch (err) {
      traceError($, 'launch.prompt', err)
      return { deny: `${PLUGIN}: the prompt file ${own.path} could not be written (${errorText(err).slice(0, 160)}); nothing was launched.` }
    }
  }
  // No CLAUDE_CONFIG_DIR on the line: a fresh launch without a picker, or a resume under the default directory; with an
  // explicit config_dir, a fresh launch under the default directory (as a launch without a picker runs there).
  const isExplicitFresh = explicit !== undefined && verdict.resumeSid === undefined
  const isConfigInherited = isExplicitFresh ? machine.isDefaultConfigDir(verdict.configDir, defaultDir) : picker === '' && (verdict.resumeSid === undefined || machine.isDefaultConfigDir(verdict.configDir, defaultDir))
  const usageWarned = explicit === undefined ? undefined : usageWarning(explicit, usageSeen.get(explicit.configDir), await $.clock.now())
  const warnings = [...lint.warnings, ...signoff.warnings, ...(usageWarned === undefined ? [] : [usageWarned])]
  const licenceNote = isExplicitFresh && explicit !== undefined ? ` Licence: ${explicit.name} (config_dir given; the licence picker was not run).` : undefined
  return spawnWorker($, args, { ...verdict, isConfigInherited }, reg.entries, reg.facts, ownDir, { base, name, own, fromEntry, warnings, ...(licenceNote === undefined ? {} : { licenceNote }) })
}

/**
 * What the launch tool answered when it refused the call or failed: its refusal (`deny`: the permission mode, a settings
 * hook or another plugin refused the call) or its error; undefined for an answer of a command that ran. The text, for a
 * launch whose worker spawnWorker's one probe does not find, says which tool refused, the reason as the engine gave it
 * (cut to LAUNCH_REASON_MAX characters), that nothing was launched or registered, and how a person allows the launch.
 */
function launchRefused(tool: string, answer: { deny?: string; isError?: true; text?: string; result?: unknown }): { text: string; reason: string; isError: boolean } | undefined {
  const isError = answer.isError === true
  if (typeof answer.deny !== 'string' && !isError) return undefined
  const given = typeof answer.deny === 'string' ? answer.deny : typeof answer.text === 'string' ? answer.text : typeof answer.result === 'string' ? answer.result : ''
  const reason = given.trim() === '' ? 'no reason given' : given.trim().slice(0, LAUNCH_REASON_MAX)
  const what = isError ? `answered the launch with an error: ${reason}` : `refused the launch: ${reason}`
  return {
    reason,
    isError,
    text:
      `the ${tool} tool ${what}; the worker was not started and nothing was registered. ` +
      `The launch runs claude -p with --dangerously-skip-permissions through the shell, which a permission mode can refuse ` +
      `(the Auto mode of Claude Desktop's Code tab among them): allow that ${tool} command when you are asked, or with a permission rule, then launch again.`,
  }
}

/** The most characters of the launch tool's refusal a launch answer quotes. */
const LAUNCH_REASON_MAX = 500

/**
 * What a launch answer says of a worker inside a devcontainer: the devcontainer, that the pid named is the host's (with
 * the pid inside, when the probe read one) and where its messaging socket lives. '' for a launch on the host.
 */
function containerNote(container: { workspace: string; config: string } | undefined, worker?: ProcFact): string {
  if (container === undefined) return ''
  const pids = worker === undefined ? '' : ` Pid ${worker.pid} is its pid on this host${worker.nsPid === undefined ? '' : `, ${worker.nsPid} inside the container`}.`
  return ` It runs in a devcontainer (workspace ${container.workspace}, config ${container.config}).${pids} Its messaging socket is inside the container: a message sent to it while it runs may not arrive.`
}

/** Start the worker as a background task of the host's launch tool, find its real pid and session, register it. */
async function spawnWorker(
  $: EngineInterface,
  args: LaunchArgs,
  verdict: { configDir: string; resumeSid?: string; isConfigInherited?: boolean; isTakeOver?: boolean },
  entries: readonly SessionEntry[],
  before: ProcFacts,
  own: string | undefined,
  launchRun: { base: string; name: string; own?: OwnPrompt; fromEntry: readonly string[]; warnings?: readonly string[]; licenceNote?: string },
) {
  const machine = await hostOf($)
  const port = portOf($)
  // The prompt lint's warnings, one line each after the answer; a launch with none answers as before.
  const warningLines = (launchRun.warnings ?? []).map(one => `\nWARNING: ${one}`).join('')
  // The launch's redirections need the runs directory.
  await machine.prepareRunsDir(port, await runsPath($))
  const files = { result: `${launchRun.base}.json`, err: `${launchRun.base}.err` }
  const { name } = launchRun
  const command = machine.launchCommand(args, { ...verdict, name }, files.result, files.err)
  const known = new Set(before.claude.map(one => one.pid))
  const launchedAt = await $.clock.now()
  // A worker inside a devcontainer: the probe finds its cwd and config dir through its sessions file, under the launch's
  // config dir (the host directory the container mounts), which is then the config dir the probe shows for it. Its line
  // sets no CLAUDE_CONFIG_DIR: the container has its own.
  const container = launchDevcontainer(args)
  const containerDirs = container === undefined ? [] : [verdict.configDir]
  trace($, 'worker.start', {
    configDir: verdict.configDir,
    isConfigDirSet: container === undefined && verdict.isConfigInherited !== true,
    resultFile: files.result,
    errFile: files.err,
    timeoutMs: launchTimeoutMs(args),
    ...(container === undefined ? {} : { isDevcontainer: true }),
  })
  // The engine's own background task: its exit notification reaches the session.
  let started: Awaited<ReturnType<typeof $.tool.call>>
  try {
    started = await $.tool.call({
      // The PowerShell tool takes the Bash tool's input; a build's tool table lists only the tools it registers on its
      // own machine (no PowerShell on Linux), so the name is typed as Bash's.
      tool: machine.launchTool as 'Bash',
      command,
      description: `session-control worker: ${args.title}`.slice(0, 100),
      run_in_background: true,
      timeout: launchTimeoutMs(args),
    })
  } catch (err) {
    const hint = machine.launchToolHint
    trace($, 'error', { where: 'worker.start', ...messageFields(errorText(err)) })
    return { deny: `${PLUGIN}: the worker could not be started through the ${machine.launchTool} tool (${errorText(err).slice(0, 160)}); nothing was launched.${hint}` }
  }
  let worker: ProcFact | undefined
  // The launch's session name tells its worker from another launch's of the same dir, config dir and model.
  const want = { dir: args.dir, configDir: container === undefined ? machine.workerConfigDir(verdict, own) : verdict.configDir, model: args.model, name }
  // The tool's answer: a refusal (the permission mode, a settings hook, another plugin) or an error. Most come before the
  // command runs, but one can come after it ran (another plugin withholding the result, an interruption): one probe,
  // never repeated, looks for a worker with this launch's name. Found, the launch goes on as one that ran, and its answer
  // says what the tool answered; not found, the refusal is the answer and nothing is looked for or registered.
  const refused = launchRefused(machine.launchTool, started)
  let refusalNote = ''
  if (refused !== undefined) {
    const facts = await probe($, entries, [verdict.configDir], containerDirs).catch((err: unknown) => {
      traceError($, 'worker.refused', err)
      return undefined
    })
    worker = facts === undefined ? undefined : await machine.findNewWorker(port, facts, want, known, launchedAt)
    trace($, 'worker.refused', { tool: machine.launchTool, isError: refused.isError, isStarted: worker !== undefined, ...messageFields(refused.reason, 'reason') })
    if (worker === undefined) return { deny: `${PLUGIN}: ${refused.text}` }
    refusalNote = ` The ${machine.launchTool} tool ${refused.isError ? 'answered the launch with an error' : 'refused the launch'} (${refused.reason}), although the worker started.`
  }
  // The background task's id names this launch in the task notification its end brings (prompt.submit).
  const taskId = backgroundTaskId(typeof started.result === 'string' ? started.result : (started.text ?? ''))
  if (taskId !== undefined) launchTasks.set(taskId, files.result)
  // Looked for during LAUNCH_FIND_SEC by the clock from the tool's answer (a probe on Windows takes seconds), at most
  // LAUNCH_FIND_TRIES probes; each wait between them runs in a process (host.pause), never on the hook's budget.
  const searchFrom = await $.clock.now()
  isLaunchSearching = true
  try {
    for (let attempt = 0; attempt < LAUNCH_FIND_TRIES && worker === undefined && (await $.clock.now()) - searchFrom < LAUNCH_FIND_SEC * 1000; attempt++) {
      await machine.pause(port, 2)
      const facts = await probe($, entries, [verdict.configDir], containerDirs)
      worker = await machine.findNewWorker(port, facts, want, known, launchedAt)
    }
  } finally {
    isLaunchSearching = false
  }
  if (worker === undefined) {
    // Started and not found yet: the poll goes on looking for it and registers it when it appears (registerLate).
    const prompt = launchRun.own === undefined ? {} : { promptFile: launchRun.own.path, ...(launchRun.own.section === undefined ? {} : { section: launchRun.own.section }) }
    lateLaunches.push({ args, verdict, want, known, launchedAt, files, name, prompt, until: launchedAt + LATE_LAUNCH_SEC * 1000 })
    trace($, 'worker.missing', { seconds: LAUNCH_FIND_SEC, isLookedFor: true })
    return {
      result:
        `Started in the background, but no claude process for it appeared within ${LAUNCH_FIND_SEC} s: it is not registered yet. ` +
        `Check it with list_sessions: while it runs unregistered it is an orphan row (cwd ${args.dir}); the mod's poll registers it as soon as it finds it ` +
        `(up to ${LATE_LAUNCH_SEC / 60} min after the launch), and its entry then takes the orphan row's place. ` +
        `If neither row appears, it did not start: read ${files.err}. Result: ${files.result}.${containerNote(container)}${warningLines}`,
    }
  }
  // The engine writes the session file shortly after the process starts: read it again until it is there. Its name
  // and messaging socket are taken from the same file; an older claude writes no socket, and the entry then has none.
  // A resume knows its session id and waits as long for the file to name that session: a resumed session's engine
  // writes the file once it has loaded the transcript, seconds later on a long one. When it is still not there, the
  // entry is written without the socket and the poll adds it once the file names it (fillInboxes).
  // A worker inside a container has the file under its pid inside (the probe's nsPid).
  const sessionPath = `${verdict.configDir}/sessions/${sessionsPid(worker)}.json`
  const resumeSid = verdict.resumeSid
  let sessionId = resumeSid ?? ''
  let fromFile: ReturnType<typeof sessionFileFacts> = {}
  for (let attempt = 0; attempt < 10; attempt++) {
    const read = sessionFileFacts(await $.fs.read(sessionPath).catch(() => ''))
    if (read.sessionId !== undefined && (resumeSid === undefined || read.sessionId === resumeSid)) {
      fromFile = read
      sessionId = read.sessionId
      break
    }
    await machine.pause(port, 1)
  }
  // The socket can follow the session id by a moment: a few more reads, then the entry goes without it.
  for (let attempt = 0; attempt < 3 && fromFile.sessionId !== undefined && fromFile.socketPath === undefined; attempt++) {
    await machine.pause(port, 1)
    const again = sessionFileFacts(await $.fs.read(sessionPath).catch(() => ''))
    if (again.sessionId === fromFile.sessionId) fromFile = again
  }
  // The pid file the PowerShell route writes is one more fact beside the probe, never the source of the pid.
  const pidFile = machine.launchPidFile(files.result)
  const filePid = pidFile === undefined ? undefined : pidFromFile(await $.fs.read(pidFile).catch(() => ''))
  const pidFileFact = pidFile === undefined ? {} : { pidFile: filePid === undefined ? 'unread' : filePid === worker.pid ? 'same' : 'differs' }
  trace($, 'worker.found', { pid: worker.pid, sessionId, isNamed: fromFile.name !== undefined, isSocketSeen: fromFile.socketPath !== undefined, ...pidFileFact })
  const prompt = launchRun.own === undefined ? {} : { promptFile: launchRun.own.path, ...(launchRun.own.section === undefined ? {} : { section: launchRun.own.section }) }
  if (sessionId === '') {
    // Its sessions file is gone or holds no session id: a worker that has ended has written its session id to its result file.
    const toasts = toastBudget()
    const ended = await registerFromResult($, { args, verdict, files, name, prompt, launchedAt }, toasts)
    toastMore($, toasts)
    if (ended === undefined) {
      // Neither file holds a session id yet: the poll reads both again, as for a worker not found in time (registerLate).
      lateLaunches.push({ args, verdict, want, known, launchedAt, files, name, prompt, until: launchedAt + LATE_LAUNCH_SEC * 1000 })
      return {
        result:
          `Worker pid ${worker.pid} started but its session id could not be read; registry NOT written. ` +
          `Neither its sessions file (${sessionPath}) nor its result file (${files.result}) holds a session id yet. ` +
          `The mod's poll reads them again and registers the worker as soon as one of them holds it (up to ${LATE_LAUNCH_SEC / 60} min after the launch): ` +
          `from the sessions file while it runs, from the result file once it has ended. Until then it is not registered: while it runs it is an orphan row in list_sessions (cwd ${args.dir}). ` +
          `Errors: ${files.err}.${containerNote(container, worker)}${refusalNote}${warningLines}`,
      }
    }
    await refresh($)
    const endedNote = ended.failed === undefined ? 'registered as finished' : writeFailed(ended.failed)
    return {
      result:
        `Worker pid ${worker.pid} started and ended before its sessions file could be read: session ${ended.sessionId} (from its result file), config_dir ${verdict.configDir}, ${endedNote}, outcome ${ended.outcome.kind}. ` +
        `Name: ${name}; socket: none. Result: ${files.result}; errors: ${files.err}.${containerNote(container, worker)}${refusalNote}${warningLines}`,
    }
  }
  const inbox = { name: fromFile.name ?? name, ...(fromFile.socketPath === undefined ? {} : { socketPath: fromFile.socketPath }) }
  const entry = newRegistryEntry(args, verdict, worker.pid, sessionId, files, inbox, Math.floor(launchedAt / 1000), prompt, worker.nsPid)
  // A missing registry starts as an empty one, as REGISTER_SCRIPT starts it.
  const mode = registerMode(verdict)
  const failed = await editRegistry($, async text => resumeGone(text, sessionId, mode) ?? registerEntry(text, withCostBefore(text, entry, mode), mode), freshText('headless-sessions.json'))
  if (failed === undefined && fromFile.sessionId === undefined) inboxWaits.push({ sessionId, pid: worker.pid, configDir: verdict.configDir, until: launchedAt + LATE_LAUNCH_SEC * 1000 })
  const note = failed === undefined ? 'registered' : writeFailed(failed)
  trace($, 'worker.registered', { pid: worker.pid, sessionId, isRegistered: failed === undefined, ...(failed === undefined ? {} : messageFields(failed, 'reason')) })
  await refresh($)
  const pidNote = filePid !== undefined && filePid !== worker.pid ? ` The launch's pid file names pid ${filePid}, not the one the probe found.` : ''
  // Said only when the launch's new parameters were used: an old launch's answer is as it was.
  const { own: ownPrompt, fromEntry } = launchRun
  const added = ownPrompt === undefined ? [] : [...(ownPrompt.composed.isSectionAdded ? [`section "${ownPrompt.section}" appended`] : []), ...(ownPrompt.composed.isRulesAdded ? ['rules block appended'] : [])]
  const copied = ownPrompt?.copyOf === undefined ? [] : [`a copy of ${ownPrompt.copyOf} as read`]
  const promptNote = ownPrompt === undefined ? '' : ` Prompt: ${ownPrompt.path} (written by the mod${[...copied, ...added].length === 0 ? '' : `; ${[...copied, ...added].join('; ')}`}).`
  const entryNote = fromEntry.length === 0 ? '' : ` From the entry: ${fromEntry.join(', ')}.`
  const takeOverNote = verdict.isTakeOver === true ? ' Taken over: the session had no registry entry.' : ''
  return {
    result: `Launched pid ${worker.pid}, session ${sessionId}, config_dir ${verdict.configDir}, ${note}. Name: ${inbox.name}; socket: ${inbox.socketPath ?? 'none'}. Result: ${files.result}; errors: ${files.err}.${containerNote(container, worker)}${pidNote}${promptNote}${entryNote}${takeOverNote}${launchRun.licenceNote ?? ''}${refusalNote}${warningLines}`,
  }
}

/**
 * stop_worker: CLAUDE.md step 6 by tool, for a registered worker only. The entry is the registry's (an orphan or a pid
 * no entry records is never reached); its pid must pass the Abort check (refused otherwise: a dead or reused pid is
 * never signalled); the host's stopProcessTree lists the tree, then stops the root and every descendant left, never
 * this session's own process or an ancestor of it; then the Abort check again, which decides the result whatever the
 * stop answered or if it failed. No registry field is written here: the exit notification and the probe record it.
 */
async function stopWorker($: EngineInterface, id: unknown, reason: unknown) {
  const asked = await sessionAsked($, id)
  if ('deny' in asked) return asked
  const { entry, facts } = asked
  const machine = await hostOf($)
  const isWindows = machine.platform === 'windows'
  const sid = entry.session_id
  if (typeof entry.pid !== 'number' || !Number.isSafeInteger(entry.pid) || entry.pid <= 1) {
    trace($, 'guard', { tool: 'stop_worker', isOk: false, reason: 'no-pid' })
    return { deny: `${PLUGIN}: refused: session ${sid} is not alive: its entry records no pid (a finished session, or one whose pid was dropped); nothing was signalled.` }
  }
  const pid = entry.pid
  const before = abortCheck(entry, facts, isWindows)
  if (!before.isAlive) {
    trace($, 'guard', { tool: 'stop_worker', isOk: false, reason: 'abort-check', pid })
    return { deny: `${PLUGIN}: refused: the Abort check before the stop does not prove pid ${pid} is the live process of session ${sid}: ${before.text}. A dead or reused pid is never signalled; nothing was signalled.` }
  }
  const start = facts.pidProof.get(pid)?.startTicks ?? ''
  let report: StopReport | undefined
  let failure: string | undefined
  try {
    const container = entryDevcontainer(entry)
    report = await machine.stopProcessTree(portOf($), { pid, start, ...(container === undefined ? {} : { devcontainer: container }) })
  } catch (err) {
    traceError($, 'stop_worker', err)
    failure = errorText(err)
  }
  if (report?.steps.some(step => step.kind === 'skip' && step.pid === pid && step.reason === 'own') === true) {
    trace($, 'guard', { tool: 'stop_worker', isOk: false, reason: 'own', pid })
    return { deny: `${PLUGIN}: refused: pid ${pid} is this session's own process or one of its ancestors; nothing was signalled.` }
  }
  // The Abort check after the stop decides what is said, whatever the stop answered.
  const after = abortCheck(entry, await probe($, [entry]), isWindows)
  const signals = report?.steps.filter(step => step.kind === 'signal').length ?? 0
  const survivors = report?.final.filter(one => one.pid !== pid && one.status === 'alive').length ?? 0
  trace($, 'guard', { tool: 'stop_worker', isOk: true, pid, signals, isDeadAfter: !after.isAlive, survivors, ...(failure === undefined ? {} : { isFailed: true }) })
  const given = typeof reason === 'string' ? reason : undefined
  return { result: stopProofText({ entry, ...(given === undefined ? {} : { reason: given }), before, ...(report === undefined ? {} : { report }), ...(failure === undefined ? {} : { failure }), after, isWindows }) }
}

// ---------------------------------------------------------------- the read-only inspection tools (inspect.ts)
// They read the registry, the probe, run files, transcripts and directory listings; they write nothing, start no
// process but the probe, the transcript tail and the listing, and answer plain text that inspect.ts redacts and bounds.

/** The registry entry a tool names, with the registry and the probe; or the refusal (an unknown or ambiguous id among them). */
async function sessionAsked($: EngineInterface, id: unknown) {
  const reg = await registryAndFacts($)
  if ('deny' in reg) return reg
  const found = matchSession(reg.entries, typeof id === 'string' ? id : '')
  if ('error' in found) return { deny: `${PLUGIN}: ${found.error}` }
  return { ...reg, entry: found.entry }
}

/**
 * A worker's transcript: the whole file when $.fs reads it (under 4 MiB), else its tail (host.tail, in `shape` when
 * given); or why it cannot be read.
 */
async function transcriptText($: EngineInterface, entry: SessionEntry, shape?: TailShape): Promise<{ text: string; isWhole: boolean; path: string } | { missing: string; path?: string }> {
  const machine = await hostOf($)
  const path = machine.transcriptPath(entry)
  if (path === undefined) return { missing: 'the entry lacks the config_dir, cwd or session_id that place it' }
  const whole = await $.fs.read(path).catch(() => undefined)
  if (whole !== undefined) return { text: whole, isWhole: true, path }
  const tail = await machine.tail(portOf($), path, shape)
  return tail === undefined ? { missing: `${path} cannot be read`, path } : { text: tail, isWhole: false, path }
}

/** list_sessions: the panel's rows from a fresh probe, finished ones too unless left out. */
async function listSessions($: EngineInterface, includeFinished: boolean) {
  const reg = await registryAndFacts($)
  if ('deny' in reg) return reg
  const nowSec = Math.floor((await $.clock.now()) / 1000)
  return { result: listSessionsText(buildRows(reg.entries, reg.facts, nowSec), reg.entries, reg.facts, nowSec, includeFinished, shownAgents(await read($, agents)).map(agentRowText)) }
}

/** read_result: the result file, its error file and, for the chatter fallback, the transcript. */
async function readResult($: EngineInterface, id: unknown, maxChars: unknown) {
  const asked = await sessionAsked($, id)
  if ('deny' in asked) return asked
  const { entry, facts } = asked
  const file = typeof entry.result_file === 'string' && entry.result_file !== '' ? entry.result_file : undefined
  const resultText = file === undefined ? undefined : await $.fs.read(file).catch(() => undefined)
  const isThere = file !== undefined && resultText === undefined ? await $.fs.exists(file).catch(() => false) : false
  const resultMissing =
    file === undefined ? 'the entry names no result file' : resultText !== undefined ? undefined : isThere ? 'the result file cannot be read (over the 4 MiB read cap?)' : 'the result file is not there (the run has not ended, or wrote none)'
  const errText = typeof entry.err_file === 'string' && entry.err_file !== '' ? await $.fs.read(entry.err_file).catch(() => '') : ''
  const transcript = await transcriptText($, entry, REPORT_TAIL)
  const chars = typeof maxChars === 'number' && Number.isFinite(maxChars) ? Math.min(READ_RESULT_CHARS.max, Math.max(READ_RESULT_CHARS.min, Math.floor(maxChars))) : READ_RESULT_CHARS.default
  const text = readResultText({
      entry,
      facts,
      ...(resultText === undefined ? {} : { resultText }),
      ...(resultMissing === undefined ? {} : { resultMissing }),
      errText,
      ...('text' in transcript ? { transcript: { text: transcript.text, isWhole: transcript.isWhole } } : { transcriptMissing: transcript.missing }),
      maxChars: chars,
    })
  await secretsAnswered($, entry, text, 'result')
  return { result: text }
}

/** worker_tail: the log pane's tail of the transcript, its age and the process. */
async function workerTail($: EngineInterface, id: unknown, lines: unknown) {
  const asked = await sessionAsked($, id)
  if ('deny' in asked) return asked
  const { entry, facts } = asked
  const wanted = typeof lines === 'number' && Number.isFinite(lines) ? Math.min(TAIL_LINES.max, Math.max(1, Math.floor(lines))) : TAIL_LINES.default
  const path = (await hostOf($)).transcriptPath(entry)
  const tail = path === undefined ? undefined : await transcriptTail($, path)
  const nowSec = (await $.clock.now()) / 1000
  const statSec = path === undefined ? undefined : await $.fs.stat(path).then(one => one.mtimeMs / 1000, () => undefined)
  const mtime = facts.transcriptMtime.get(entry.session_id) ?? statSec
  const text = workerTailText({
    entry,
    facts,
    ...(path === undefined ? {} : { path }),
    ...(mtime === undefined ? {} : { ageSec: Math.max(0, nowSec - mtime) }),
    ...(tail === undefined ? {} : { lines: summarizeTranscript(tail, wanted) }),
    wanted,
  })
  await secretsAnswered($, entry, text, 'transcript tail')
  return { result: text }
}

/** session_writes: the start from the transcript (or the entry), the listing under the cwd (host.filesNewerThan). */
async function sessionWrites($: EngineInterface, id: unknown) {
  const asked = await sessionAsked($, id)
  if ('deny' in asked) return asked
  const { entry } = asked
  if (typeof entry.cwd !== 'string' || entry.cwd === '') return { deny: `${PLUGIN}: the entry of ${entry.session_id} has no cwd to list` }
  const machine = await hostOf($)
  const transcript = await transcriptText($, entry)
  const first = 'text' in transcript && transcript.isWhole ? firstTimestamp(transcript.text) : undefined
  const startedMs = typeof entry.started_at === 'number' ? entry.started_at * 1000 : undefined
  const why = 'text' in transcript ? (transcript.isWhole ? 'the transcript has no timestamp' : 'the transcript is over the read cap, so its first timestamp cannot be read; a resumed session\'s earlier runs are not covered') : transcript.missing
  const start = first !== undefined ? { ms: first, source: "the transcript's first timestamp" } : startedMs !== undefined ? { ms: startedMs, source: `the entry's started_at, because ${why}` } : undefined
  if (start === undefined) return { deny: `${PLUGIN}: no start time for ${entry.session_id}: ${why}, and the entry has no started_at` }
  const listing = await machine.filesNewerThan(portOf($), machine.nativePath(entry.cwd), Math.floor(start.ms / 1000))
  return {
    result: sessionWritesText({
      entry,
      start,
      listing,
      orchestratorDir: config.orchestratorDir,
      registryPath: await registryPath($),
      isWindows: machine.platform === 'windows',
      ...('text' in transcript ? { transcript: { text: transcript.text, isWhole: transcript.isWhole } } : {}),
    }),
  }
}

/** The entries of a registry's text; null when it does not parse. */
function registryEntries(text: string): SessionEntry[] | null {
  const parsed = parseRegistry(text)
  return parsed.ok ? parsed.entries : null
}

/** panel_snapshot: the panel's own atoms, as the last poll left them, drawn as text; nothing gathered. */
async function panelSnapshot($: EngineInterface, asked: unknown) {
  const detail = snapshotDetail(asked)
  if ('error' in detail) return { deny: `${PLUGIN}: ${detail.error}` }
  // detail full: the same reads as the list actions (one read of each file, nothing created or written) and the registry's text; no probe, so the tool answers without Node too.
  const full =
    detail.detail === 'full'
      ? {
          pointsText: (await $.fs.read(orchPath('open-points.json')).catch(() => undefined)) ?? freshText('open-points.json') ?? '',
          queueText: (await $.fs.read(orchPath('task-queue.json')).catch(() => undefined)) ?? freshText('task-queue.json') ?? '',
          entries: registryEntries(await readRegistryText($)),
        }
      : undefined
  const workspace = full === undefined ? undefined : await readWorkspace($, full.queueText)
  const [snap, queue, list, sel, view, pointSel, exp, group] = await Promise.all([read($, snapshot), read($, queued), read($, points), read($, selected), read($, watch), read($, selectedPoint), read($, expanded), read($, expandedGroup)])
  const log = sel !== null && view !== null ? { title: view.title, lines: view.lines } : null
  return { result: panelSnapshotText({ snap, queue, points: list, agents: shownAgents(await read($, agents)).map(agentRowText), selectedPoint: pointSel, expandedGroup: group, log, expanded: log === null ? exp : null, nowMs: await $.clock.now(), ...(polledAt === undefined ? {} : { polledAt }), ...(full === undefined ? {} : { full: { ...full, ...(workspace === undefined ? {} : { workspace }) } }) }) }
}

/**
 * The sign-off guard on the orchestrator's own Bash and PowerShell commands (guard.ts, README Sign-off guard): a git
 * force-push, remote deletion, reset --hard, forced clean or branch -D is refused; undefined lets the call on.
 */
function signoffRefusal($: EngineInterface, input: Record<string, unknown>): string | undefined {
  const tool = String(input.tool ?? '')
  if (tool !== 'Bash' && tool !== 'PowerShell') return undefined
  const hit = signoffVerdict(typeof input.command === 'string' ? input.command : '', tool === 'PowerShell' ? 'powershell' : 'bash')
  if (hit === undefined) return undefined
  trace($, 'guard', { check: 'sign-off', tool, action: hit.how, isOk: false })
  return signoffDenyText(tool, hit)
}

/** A directory's entries ($.fs.list), a folder's mtime from $.fs.stat; undefined when it is not there. */
async function listed($: EngineInterface, dir: string): Promise<ListedFile[] | undefined> {
  const entries = await $.fs.list(dir).catch(() => undefined)
  if (entries === undefined) return undefined
  return Promise.all(
    entries.map(async one => ({
      name: one.name,
      kind: one.kind,
      size: one.size,
      mtimeMs: one.kind === 'dir' ? ((await $.fs.stat(`${dir}/${one.name}`).catch(() => undefined))?.mtimeMs ?? 0) : one.mtimeMs,
    })),
  )
}

/**
 * The orchestrator directory's git state, by git run as a process with read commands only (status without optional
 * locks, so the index is not refreshed); undefined when git cannot start or the directory is no repository.
 */
async function gitState($: EngineInterface, dir: string): Promise<GitState | undefined> {
  if (dir === '') return undefined
  const git = (args: readonly string[]) => run($, ['git', '--no-optional-locks', '-C', dir, ...args], { timeoutMs: 10_000 }).catch(() => undefined)
  const inside = await git(['rev-parse', '--is-inside-work-tree'])
  if (inside === undefined || inside.exitCode !== 0 || inside.stdout.trim() !== 'true') return undefined
  const head = await git(['symbolic-ref', '--short', '-q', 'HEAD'])
  const branch = head?.exitCode === 0 && head.stdout.trim() !== '' ? head.stdout.trim() : undefined
  const origin = await git(['symbolic-ref', '--short', '-q', 'refs/remotes/origin/HEAD'])
  let defaultBranch = origin?.exitCode === 0 && origin.stdout.trim() !== '' ? origin.stdout.trim().replace(/^origin\//, '') : undefined
  for (const name of ['main', 'master']) {
    if (defaultBranch !== undefined) break
    if ((await git(['show-ref', '--verify', '-q', `refs/heads/${name}`]))?.exitCode === 0) defaultBranch = name
  }
  const status = await git(['status', '--porcelain=v1', '-z', '--untracked-files=no'])
  const paths = status?.exitCode === 0 ? porcelainPaths(status.stdout) : []
  const top = await git(['rev-parse', '--show-toplevel'])
  const root = top?.exitCode === 0 && top.stdout.trim() !== '' ? (await hostOf($)).nativePath(top.stdout.trim()) : dir
  const changed = await Promise.all(paths.slice(0, 50).map(async path => ({ path, mtimeMs: (await $.fs.stat(`${root}/${path}`).catch(() => undefined))?.mtimeMs })))
  return { ...(branch === undefined ? {} : { branch }), ...(defaultBranch === undefined ? {} : { defaultBranch }), changed: changed.map(one => (one.mtimeMs === undefined ? { path: one.path } : { path: one.path, mtimeMs: one.mtimeMs })) }
}

/** The paths of `git status --porcelain=v1 -z`: each record `XY path`, a rename's source the record after it. */
function porcelainPaths(stdout: string): string[] {
  const records = stdout.split('\0')
  const paths: string[] = []
  for (let at = 0; at < records.length; at++) {
    const record = records[at] ?? ''
    if (record.length < 4) continue
    paths.push(record.slice(3))
    if (record[0] === 'R' || record[0] === 'C') at++
  }
  return paths
}

/** audit_state: everything the end-of-unit audit reads, read; the findings told; nothing changed. */
async function auditState($: EngineInterface) {
  const parsed = parseRegistry(await readRegistryText($))
  const entries = parsed.ok ? parsed.entries : []
  const facts = await probe($, entries)
  const runs = await runsPath($)
  const text = (path: string) => $.fs.read(path).catch(() => undefined)
  const [queueText, pointsText, decisionsText, clearedText, instructionsText] = await Promise.all([readQueue($), text(orchPath('open-points.json')), text(orchPath('agreed-decisions.md')), text(`${runs}/cleared.jsonl`), text(orchPath('CLAUDE.md'))])
  const retired = retiredIds(clearedText)
  const [backups, runFiles, reports] = await Promise.all([listed($, orchPath('backups')), listed($, runs), listed($, orchPath('reports'))])
  const git = await gitState($, config.orchestratorDir)
  return {
    result: auditText({
      entries,
      facts,
      ...(parsed.ok ? {} : { registryError: parsed.error }),
      nowMs: await $.clock.now(),
      ...(queueText === undefined ? {} : { queueText }),
      ...(pointsText === undefined ? {} : { pointsText }),
      ...(decisionsText === undefined ? {} : { decisionsText }),
      ...(retired === undefined ? {} : { retired }),
      ...(backups === undefined ? {} : { backups }),
      ...(runFiles === undefined ? {} : { runs: runFiles }),
      ...(reports === undefined ? {} : { reports }),
      ...(git === undefined ? {} : { git }),
      instructionsText: instructionsText ?? null,
      isHeadingNeeded: !isDirOptionSet,
    }),
  }
}

// ---------------------------------------------------------------- the licence tools (licences.ts)
// A licence is a config directory holding both .credentials.json and .claude.json as regular files: the scan reads
// directory listings and asks $.fs.stat what kind each of those two paths is, nothing else; no file of a licence is ever
// opened.

/** Two config directories compared as the host compares them (the registry and the launch compare them so). */
async function sameDirOf($: EngineInterface): Promise<(a: string, b: string) => boolean> {
  const machine = await hostOf($)
  return (a, b) => machine.isDefaultConfigDir(a, b)
}

/** What a licence scan is made for: the home, the default directory a launch inherits, and its cache key (with the licenceDirs option). */
async function licenceKey($: EngineInterface): Promise<{ home: string; defaultDir: string; key: string }> {
  const machine = await hostOf($)
  const home = await homeDir($)
  const defaultDir = machine.defaultConfigDir(home, await ownConfigDir($))
  return { home, defaultDir, key: JSON.stringify([home, defaultDir, config.licenceDirs]) }
}

/**
 * The machine's licences (licences.ts) as they are now: the default directory, <home>/.claude, <home>/.claude/<name>,
 * <home>/.claude-<name> and the licenceDirs option, by directory listings and the presence of the two files.
 */
async function discoverLicences($: EngineInterface, home: string, defaultDir: string, nowMs: number): Promise<LicenceScan> {
  const machine = await hostOf($)
  const isSame = await sameDirOf($)
  const listed = async (dir: string) => (await $.fs.list(dir).catch(() => [])).map(one => ({ name: one.name, kind: one.kind }))
  // A regular file, or a link that leads to one ($.fs.stat follows a link): a directory, a broken link or anything else
  // in the file's place does not count. A stat opens nothing.
  const isThere = (path: string) => $.fs.stat(path).then(one => one.kind === 'file', () => false)
  const isAbsolute = (path: string) => (machine.platform === 'windows' ? isWinAbsolute(path) : path.startsWith('/'))
  const explicit = licenceDirsOf(config.licenceDirs, home, isAbsolute)
  const found = licenceCandidates({ home, defaultDir, children: await listed(`${home}/.claude`), homeEntries: await listed(home), explicit: explicit.dirs.map(dir => machine.nativePath(dir)), isSame })
  const homeConfig = await isThere(`${home}/.claude.json`)
  const licences: Licence[] = []
  for (const candidate of found.candidates) {
    const credentials = await isThere(`${candidate.configDir}/.credentials.json`)
    const one = licenceOf(candidate, { credentials, config: credentials && (await isThere(`${candidate.configDir}/.claude.json`)), homeConfig })
    if (one !== undefined) licences.push(one)
  }
  return { licences, skipped: found.skipped, ignored: explicit.ignored, scannedAt: nowMs }
}

/**
 * The licence tools' scan (discoverLicences), kept SCAN_CACHE_MS in memory; a call after that, or with another home,
 * default directory or option, scans again.
 */
async function scanLicences($: EngineInterface): Promise<{ scan: LicenceScan; isCached: boolean }> {
  const { home, defaultDir, key } = await licenceKey($)
  const nowMs = await $.clock.now()
  const kept = licenceScan
  if (kept !== undefined && kept.key === key && nowMs >= kept.scan.scannedAt && nowMs - kept.scan.scannedAt < SCAN_CACHE_MS) return { scan: kept.scan, isCached: true }
  const scan = await discoverLicences($, home, defaultDir, nowMs)
  licenceScan = { key, scan }
  trace($, 'licences.scan', { licences: scan.licences.length, skipped: scan.skipped, ignored: scan.ignored })
  return { scan, isCached: false }
}

/**
 * Where the Windows probe also looks for sessions files: the orchestrator's own CLAUDE_CONFIG_DIR and the folder of
 * each discovered licence (discoverLicences), each once. Kept SCAN_CACHE_MS in memory apart from the licence tools'
 * scan, whose age list_licences reports.
 */
async function probeConfigDirs($: EngineInterface): Promise<string[]> {
  const machine = await hostOf($)
  const { home, defaultDir, key } = await licenceKey($)
  const nowMs = await $.clock.now()
  const kept = probeDirs
  if (kept !== undefined && kept.key === key && nowMs >= kept.at && nowMs - kept.at < SCAN_CACHE_MS) return kept.dirs
  const own = await ownConfigDir($)
  const scan = await discoverLicences($, home, defaultDir, nowMs)
  const dirs: string[] = []
  for (const dir of [...(own === undefined ? [] : [machine.nativePath(own)]), ...scan.licences.map(one => one.configDir)]) {
    if (!dirs.some(one => machine.isDefaultConfigDir(one, dir))) dirs.push(dir)
  }
  probeDirs = { key, dirs, at: nowMs }
  return dirs
}

/** list_licences: the scan, and the registry's sessions per licence from a fresh probe (paths normalised, links not resolved). */
async function listLicences($: EngineInterface) {
  const { scan, isCached } = await scanLicences($)
  const parsed = parseRegistry(await readRegistryText($))
  const registry = parsed.ok ? { entries: parsed.entries, facts: await probe($, parsed.entries) } : undefined
  const isWindows = (await hostOf($)).platform === 'windows'
  return {
    result: listLicencesText({ scan, nowMs: await $.clock.now(), isCached, ...(registry === undefined ? {} : { registry }), ...(parsed.ok ? {} : { registryError: parsed.error }), isSame: await sameDirOf($), isWindows }),
  }
}

/**
 * probe_licence_usage: the discovered licences (or the one asked, by its config_dir or name; any other is refused),
 * each answered from memory while its probe is fresh, else probed by the host (host.probeUsage), one after the other. A
 * probe starts only while one more fits in USAGE_CALL_BUDGET_MS from the call's start and no other call is probing;
 * the licences left are named for the next call.
 */
async function probeLicenceUsage($: EngineInterface, asked: unknown) {
  const startedAt = await $.clock.now()
  const { scan } = await scanLicences($)
  let targets: readonly Licence[] = scan.licences
  if (asked !== undefined) {
    const one = typeof asked === 'string' ? findLicence(scan.licences, asked, await sameDirOf($)) : undefined
    if (one === undefined) {
      trace($, 'guard', { tool: 'probe_licence_usage', isOk: false, reason: 'not-discovered' })
      return { deny: `${PLUGIN}: not a discovered licence` }
    }
    targets = [one]
  }
  const isOwnUnset = (await ownConfigDir($)) === undefined
  const isElsewhere = isUsageProbing
  if (!isElsewhere) isUsageProbing = true
  try {
    const rows = await probeEach($, targets, isOwnUnset, startedAt, !isElsewhere)
    return { result: `${probeUsageText(rows, await $.clock.now())}${isElsewhere ? '\nAnother call was probing: this one probed nothing and answered from memory.' : ''}` }
  } finally {
    if (!isElsewhere) isUsageProbing = false
  }
}

/** The rows of probeLicenceUsage, in the licences' order; the default directory a launch inherits is probed without CLAUDE_CONFIG_DIR. */
async function probeEach($: EngineInterface, targets: readonly Licence[], isOwnUnset: boolean, startedAt: number, canProbe: boolean): Promise<UsageRow[]> {
  const machine = await hostOf($)
  const rows: UsageRow[] = []
  for (const licence of targets) {
    const nowMs = await $.clock.now()
    const kept = usageSeen.get(licence.configDir)
    if (kept !== undefined && isUsageFresh(kept, nowMs)) {
      rows.push({ licence, seen: kept, isCached: true })
      trace($, 'licences.usage', { configDir: licence.configDir, isCached: true, ...(kept.result.ok ? {} : { code: kept.result.code }) })
      continue
    }
    if (!canProbe || !hasProbeRoom(nowMs - startedAt)) {
      rows.push({ licence, isCached: false })
      continue
    }
    let result: UsageSeen['result']
    try {
      result = await machine.probeUsage(portOf($), licence.configDir, isOwnUnset && licence.source === 'default')
    } catch (err) {
      traceError($, 'probe_licence_usage', err)
      result = { ok: false, code: 'FAILED' }
    }
    const seen = { at: await $.clock.now(), result }
    usageSeen.set(licence.configDir, seen)
    rows.push({ licence, seen, isCached: false })
    trace($, 'licences.usage', { configDir: licence.configDir, isCached: false, ...(result.ok ? {} : { code: result.code }) })
  }
  return rows
}

/** Turn the board on: register the launch tool, start the poll once, gather. */
async function activate($: EngineInterface): Promise<void> {
  isActive = true
  startTrace($)
  // A failure here (a read-only home, say) must not stop the board: the panel then shows what it can read. Without a
  // usable Node nothing is made: the first gather shows the warning, and the tools make a missing file when they write it.
  if (await nodeReady($).catch(() => false)) await ensureHelperFiles($).catch(async err => noteError($, `helper files: ${String(err).slice(0, 120)}`, await $.clock.now()))
  if (!isArmed) {
    isArmed = true
    await $.tool.register({
      name: 'launch_worker',
      description:
        'Launch (or resume) a headless claude -p worker with licence pick, cwd and resume guards. ' +
        'Runs it as a background task, finds the real pid and session id and registers the worker. ' +
        'A fresh launch needs dir, model, effort, title and exactly one of prompt_file and prompt (inline text the mod writes to a prompt file of its own); ' +
        'a resume (resume_sid) takes dir, model, effort and title from its entry unless given. section appends a decisions section as binding; ' +
        'rules appends the standard rules block when the prompt lacks the items the guard checks. ' +
        'The sign-off guard reads only the prompt as given (the text, or the prompt_file as read); the section block and the rules block are appended after it and never read by it. ' +
        'config_dir runs a fresh launch under a discovered licence (list_licences) instead of the licence picker; with resume_sid of a session no entry has it takes that session over (registered, then resumed). ' +
        'session_name names the session (its folder name, for a session reused across units of work) in place of a generated worker name. ' +
        'devcontainer_workspace and devcontainer_config (together; Linux host only) run the worker inside that running devcontainer, with config_dir the host licence directory it mounts; a resume of such a worker runs there again.',
      inputSchema: LAUNCH_SCHEMA as unknown as Record<string, unknown>,
    })
    await $.tool.register({
      name: 'acknowledge_workers',
      description:
        'Mark finished workers as acknowledged once their result is reported: they show as finished instead of ' +
        'finished-unreported. Use keep=true when the session is still needed for a resume or as context of new work.',
      inputSchema: ACK_SCHEMA as unknown as Record<string, unknown>,
    })
    await $.tool.register({
      name: 'retire_workers',
      description:
        'Remove finished workers from the registry once their work is acknowledged and they are not needed for a resume ' +
        'or for new work with their context. Refuses a live session, one marked keep, one with an outcome that needs a resume ' +
        'and one named in the task queue; removed entries are logged first. When the stored outcome (login, limit, killed) ' +
        'is wrong because you read the transcript and the run succeeded, or the work was deliberately abandoned, pass ' +
        '`reviewed`: session id to a non-empty reason; the outcome check is skipped for that session only, and the ' +
        'original outcome and the reason are logged in cleared.jsonl. Not a way past a live, kept, unclassified or queue-named session.',
      inputSchema: RETIRE_SCHEMA as unknown as Record<string, unknown>,
    })
    for (const [name, description, schema] of [
      ['open_point', 'Add, answer, close, hold or release an open point in open-points.json, or list them (action list, optional status open, held, answered, closed or all; without it the open and held ones; id, status, title, detail, recommendation, resolution; read-only, writes nothing); settled entries older than 7 days rotate into the archive; the file is backed up once per day. The list action does not redact secrets; ids, session ids and paths stay readable.', POINT_SCHEMA],
      ['queue_task', 'Add, update or remove a task in task-queue.json, or list them (action list: every task with id, title, status, project and its fields; read-only, writes nothing); the file is backed up once per day. project names the group the panel lists the task under (else the project folder of its dir, else General). The list action does not redact secrets; ids, session ids and paths stay readable.', QUEUE_SCHEMA],
      ['record_decision', 'Append one numbered line to a unit section of agreed-decisions.md (the section is created when missing); backed up once per day.', DECISION_SCHEMA],
    ] as const) {
      await $.tool.register({ name, description, inputSchema: schema as unknown as Record<string, unknown> })
    }
    // The read-only inspection tools: they change nothing and answer plain text, redacted and bounded.
    for (const [name, description, schema] of [
      [
        'list_sessions',
        'Read-only. Every worker registry row as the panel shows it (title, session id, name, cwd, config dir, model, effort, status, pid, elapsed, outcome, cost) and each live headless claude process no entry claims (orphan: pid, cwd, config dir, age; licence probes left out), after a count line.',
        LIST_SESSIONS_SCHEMA,
      ],
      [
        'read_result',
        "Read-only. A worker's final report: its result file's .result, or, when that is chatter or missing, the last substantial assistant message of its transcript; with the source used, the outcome, cost, duration, turns, is_error and subtype. Redacted as the debug trace is (the count said); the head kept up to max_chars, the cut said.",
        READ_RESULT_SCHEMA,
      ],
      [
        'worker_tail',
        "Read-only. The last lines of a worker's transcript, summarised as the panel's log shows them, with the seconds since the transcript was last written and whether its process is alive.",
        WORKER_TAIL_SCHEMA,
      ],
      [
        'session_writes',
        "Read-only. The files a session wrote under its cwd since its transcript's first timestamp (by mtime, .git left out, newest first, at most 200 with the true count), each one under the orchestrator directory or the registry flagged, and the transcript's own writes to either.",
        SESSION_WRITES_SCHEMA,
      ],
      ['panel_snapshot', 'Read-only. The text the side panel shows now: the sessions rows, the queued work and the open points (and the log, when one is open), as plain text. detail titles (default) is the panel as drawn, the points and tasks as titles. detail full prints each open point and each queued task as the open_point and queue_task list actions return it (those blocks are not wrapped to the panel width) and, under each session row, its session id, pid, cwd, config dir and outcome (wrapped to the panel width), read from the files when called, without a probe; the rows and the poll age stay those of the last poll. Free text is redacted as the rest of this answer is; the list actions do not redact.', PANEL_SNAPSHOT_SCHEMA],
      [
        'audit_state',
        'Read-only. The end-of-unit audit of the helper files as findings (kind, subject, evidence, suggested action), the most important first: queue statuses, running tasks with no live session, queued tasks waiting on a finished session, done tasks, sessions to retire or acknowledge, old kept sessions, held or old open points, spent backups, run files and reports, stale decision sections, the orchestrator directory\'s git state, and its CLAUDE.md against its line and byte budget and its first-line heading. Changes nothing.',
        AUDIT_SCHEMA,
      ],
    ] as const) {
      await $.tool.register({ name, description, inputSchema: schema as unknown as Record<string, unknown> })
    }
    // The write-side tools after them: the registry and the decisions file, each through the code of the tools above.
    for (const [name, description, schema] of [
      [
        'close_worker',
        'Acknowledge and retire finished workers in one call: exactly acknowledge_workers, then retire_workers, with their refusals and their answers one after the other (reviewed as retire_workers takes it). keep=true only acknowledges and keeps (a resume or follow-up is expected); nothing is retired. A retire of a clean or reviewed session deletes its result, error, pid and mod-written prompt files in the runs directory, its cost and duration kept in cleared.jsonl.',
        CLOSE_SCHEMA,
      ],
      [
        'archive_decisions',
        'Move whole sections of agreed-decisions.md into agreed-decisions-archive.md (created when missing; appended, the text byte for byte under a dated header line) and leave one summary line each (heading, id range, date, archived) under "## Archived sections". Refuses a Standing section, an unknown heading and a section that a queue task not done, a running session or an open point still names (by its heading, a decision id or a branch or T-number of its heading), saying which; then nothing is archived. The file is backed up first.',
        ARCHIVE_SCHEMA,
      ],
      [
        'stop_worker',
        "Stop a registered worker that is alive and prove it dead (CLAUDE.md step 6, Abort, by tool). Only a registry entry with a recorded pid that passes the Abort check (its sessions file names the session and its start is the process's own); never an orphan, an unregistered pid or this session's own process. Lists the worker's descendants first, then SIGTERM, re-checks every second for up to 10 s, SIGKILL (Windows: taskkill /T, then /T /F), then each descendant still alive the same way. Answers the proof: the Abort check before and after, each signal with its time, the descendants found and stopped, and any survivor. Changes no registry field.",
        STOP_SCHEMA,
      ],
    ] as const) {
      await $.tool.register({ name, description, inputSchema: schema as unknown as Record<string, unknown> })
    }
    // Registered last: every tool before it keeps its name, description, schema and place.
    await $.tool.register({
      name: 'turn_digest',
      description:
        "Read-only: writes no file (it keeps the time of the call in the mod's store). What changed since the previous call: worker completions harvested, " +
        'notices fired by kind and count, sessions that became orphans or stalled, queue tasks that became ready, open points that aged past 24 h, ' +
        'unacknowledged peer messages, then one state line (sessions alive and finished, queue queued and running, open points); everything is then ' +
        "marked seen. The first call reports from the mod's load. At most 40 lines, redacted, plain text.",
      inputSchema: DIGEST_SCHEMA as unknown as Record<string, unknown>,
    })
    // The licence tools after it: every tool before them keeps its name, description, schema and place.
    await $.tool.register({
      name: 'list_licences',
      description:
        'Read-only. The licences of this machine: config directories that hold both .credentials.json and .claude.json, a test of presence only (neither file is opened): ' +
        'the default directory a launch without a picker uses, ~/.claude, ~/.claude/<name>, ~/.claude-<name> and the licenceDirs option. Per licence: config_dir, name, ' +
        'source (default, home, child, dash, explicit), logged_in (the two files are there) and the registry sessions under it (live, in all). The directory scan is kept 60 s.',
      inputSchema: LIST_LICENCES_SCHEMA as unknown as Record<string, unknown>,
    })
    await $.tool.register({
      name: 'probe_licence_usage',
      description:
        "Read-only. The usage of the discovered licences (or of the one config_dir names, by its path or name): per licence the five-hour session window and the seven-day all-models window " +
        "(floored percent and reset, as the CLI's claude -p /usage shows them, no model turn), age_seconds and cached, or a fixed code (NO_CLAUDE, TIMEOUT, NOT_LOGGED_IN, PARSE, FAILED). " +
        'A probe is kept 60 s (a failed one 15 s); probes run one at a time and a call takes at most 40 s: licences left are named for the next call. No credential is read; the figures can be stale.',
      inputSchema: PROBE_USAGE_SCHEMA as unknown as Record<string, unknown>,
    })
  }
  if (!isPolling) {
    isPolling = true
    $.clock.every(config.pollMs, () => tick($))
  }
  await refresh($)
  await driftCheck($, await $.clock.now())
}

/** session.start: register the command; in the orchestrator directory turn the board on. */
async function startSession($: EngineInterface, sessionCwd: string): Promise<void> {
  // /session-control is registered everywhere; the board starts by itself only in the orchestrator dir.
  await $.command.register({
    name: 'session-control',
    description: 'Session-control panel: open or close the side panel (sessions, queued work, open points)',
  })
  // Without the option, the orchestrator directory is the one whose CLAUDE.md is the orchestrator's.
  // Both are taken in the host's path form and compared as the host compares paths.
  const machine = await hostOf($)
  const cwd = machine.sessionDir(sessionCwd)
  // A hot reload runs session.start again from the session's current directory, which a cd in Bash may have moved: the
  // directory an earlier load of this session turned the board on for stays the session's own.
  const earlier = await read($, boardDir)
  if (config.orchestratorDir === '' && earlier !== '') config.orchestratorDir = earlier
  if (config.orchestratorDir === '' && (await $.fs.read(`${cwd}/CLAUDE.md`).catch(() => '')).startsWith(ORCHESTRATOR_HEADING)) {
    config.orchestratorDir = cwd
  }
  if (config.orchestratorDir !== '') config.orchestratorDir = machine.nativePath(config.orchestratorDir)
  const isHere = machine.isSameDir(earlier === '' ? cwd : earlier, config.orchestratorDir)
  if (isTraceWanted) {
    // The picker command is a command line of its own: the trace says only whether one is set. modSource and lockDirs
    // are left to the drift and locks lines (whether a source is there, how many folders were read).
    const { pollMs, registrySetting, licencePickCommand, modSource, lockDirs, licenceDirs, ...rest } = config
    const options = { ...rest, registryPath: registrySetting, pollSeconds: pollMs / 1000, licencePickCommand: licencePickCommand.trim() === '' ? 'empty' : 'set' }
    traceStart = { cwd, platform: machine.platform, isOrchestratorDir: config.orchestratorDir !== '' && isHere, options }
  }
  if (config.orchestratorDir !== '' && isHere) {
    if (earlier !== config.orchestratorDir) await update($, boardDir, () => config.orchestratorDir)
    await activate($)
    isGuarded = true
    if (config.unitRecord) await armRecord($).catch((err: unknown) => traceError($, 'record.start', err))
    if (config.instructionGate) await armGate($).catch((err: unknown) => traceError($, 'gate.start', err))
  }
}

/** /session-control: refused outside an orchestrator directory; else the board on and the panel shown or hidden. */
async function togglePanel($: EngineInterface): Promise<{ text: string }> {
  if (config.orchestratorDir === '') {
    return { text: `session-control: this directory is not an orchestrator directory (its CLAUDE.md does not start with "${ORCHESTRATOR_HEADING}") and no orchestratorDir option is set.` }
  }
  startTrace($)
  trace($, 'command.run', { command: 'session-control' })
  await activate($)
  const isUp = (await $.ui.panes()).some(pane => pane.id === PANE)
  if (isUp) {
    await $.ui.close({ id: PANE })
    stopDisplayTick()
    stopPreviewLoop()
    isPreviewLoopWanted = false
    await finishAnimation($)
    await update($, selected, () => null)
    await update($, expanded, () => null)
    await update($, logPage, () => false)
    await update($, expandedGroup, () => null)
    trace($, 'panel', { isShown: false })
    return { text: 'Session-control panel hidden, session-control stays on.' }
  }
  // A pane the engine's close mark closed during an animation or a preview loop: the new one starts on neither.
  stopPreviewLoop()
  await finishAnimation($)
  await refresh($)
  // Each panel starts with no section expanded and every queue group collapsed, also after the engine's close mark closed the last one.
  await update($, expanded, () => null)
  await update($, logPage, () => false)
  await update($, expandedGroup, () => null)
  const opened = await $.ui.open({ id: PANE, title: 'Session control' })
  const shownSec = Math.floor((await $.clock.now()) / 1000)
  await update($, now, () => shownSec)
  await armDisplayTick($, true)
  await armPreviewLoop($)
  trace($, 'panel', { isShown: true, isPlaced: opened.isPlaced })
  return { text: opened.isPlaced ? 'Session-control panel opened.' : `Session-control panel waits: ${opened.reason}` }
}

/**
 * A tool hook's work: the call's line with the named fields of its input, the work, the answer's line (the refusal or
 * the mod's own result text, as traceMessage keeps them; with `isResultText` only its length: an inspection tool's
 * answer quotes files and transcripts, which the trace never holds), then the lines written.
 */
async function tracedTool<T extends object>($: EngineInterface, tool: string, e: unknown, fields: readonly string[], work: () => Promise<T>, isResultText = false): Promise<T | { deny: string }> {
  if (isTracing) trace($, 'tool.call', { tool, ...pickFields(e, fields) })
  return traced($, async () => {
    const answer = await nodeGuarded($, tool, work)
    if (isTracing) {
      const shown = (result: string) => (isResultText ? { resultChars: result.length } : { result: traceMessage(result, TRACE_MAX_STRING) })
      const text = 'deny' in answer ? messageFields(String(answer.deny), 'deny') : 'result' in answer ? shown(String(answer.result)) : {}
      trace($, 'tool.result', { tool, ...text })
    }
    return answer
  })
}

/** The tools that run no machine operation and answer without Node too: panel_snapshot reads the panel's own state. */
const NODE_FREE_TOOLS: ReadonlySet<string> = new Set(['panel_snapshot'])

/**
 * A tool's work; while no usable Node is found, NODE_REFUSAL before anything is done (every tool but those of
 * NODE_FREE_TOOLS). An operation that finds Node gone meanwhile rejects, and the tool answers the same.
 */
async function nodeGuarded<T>($: EngineInterface, tool: string, work: () => Promise<T>): Promise<T | { deny: string }> {
  if (!NODE_FREE_TOOLS.has(tool) && !(await nodeReady($))) return { deny: NODE_REFUSAL }
  try {
    return await work()
  } catch (err) {
    if (isNodeMissing(err)) return { deny: NODE_REFUSAL }
    throw err
  }
}

/** The orchestrator's own CLAUDE_CONFIG_DIR, which a worker launched without one inherits; undefined when unset or unreadable. */
async function ownConfigDir($: EngineInterface): Promise<string | undefined> {
  try {
    const dir = await $.env.get('CLAUDE_CONFIG_DIR')
    return dir === '' ? undefined : dir
  } catch {
    return undefined
  }
}

/** SESSION_CONTROL_DEBUG, or undefined when the environment cannot be read. */
async function debugSwitch($: EngineInterface): Promise<string | undefined> {
  try {
    return await $.env.get('SESSION_CONTROL_DEBUG')
  } catch {
    return undefined
  }
}

/**
 * The drift check's interval (drift.ts, driftEverySec): DRIFT_EVERY_SEC unless the test-only shortening is set, which
 * counts only with SESSION_CONTROL_TEST=1; an environment that cannot be read leaves the default.
 */
async function driftInterval($: EngineInterface): Promise<number> {
  try {
    return driftEverySec(await $.env.get('SESSION_CONTROL_TEST'), await $.env.get('SESSION_CONTROL_DRIFT_SECONDS'))
  } catch {
    return DRIFT_EVERY_SEC
  }
}

/** The fields of a tool call the trace shows: the named ones that are set, never free text. */
function pickFields(e: unknown, names: readonly string[]): Record<string, unknown> {
  const input = plain(e)
  return Object.fromEntries(names.filter(name => input[name] !== undefined).map(name => [name, input[name]]))
}

export const register: Register = (on, options) => {
  quietFailuresTraced.clear()
  isNodeWarned = false
  polledAt = undefined
  host = undefined
  temp = undefined
  isGuarded = false
  gateLoading = undefined
  isGateArmed = false
  gateBusy = []
  gateFailedAt = undefined
  recordChain = Promise.resolve()
  isRecordLoaded = false
  isRecordArmed = false
  recordSize = 0
  recordTurn = undefined
  recordUnits = []
  noticeState = undefined
  noticeKey = undefined
  noticeSaved = ''
  noticeChain = Promise.resolve()
  isStoreFailTraced = false
  registryWatch = {}
  driftEvery = DRIFT_EVERY_SEC
  driftAt = undefined
  isDriftChecking = false
  lockAt = undefined
  digestEvents = []
  digestDropped = 0
  loadedAt = 0
  licenceScan = undefined
  probeDirs = undefined
  unreadableSeen = 0
  usageSeen.clear()
  isUsageProbing = false
  lateLaunches = []
  inboxWaits = []
  launchTasks.clear()
  keptStatuses.clear()
  refreshing = undefined
  isProbing = false
  isLaunchSearching = false
  pollRestUntil = 0
  trackingToasted = undefined
  toastHold = undefined
  heldToasts = []
  queueMore = 0
  isToastHeldHere = false
  isUnattached = false
  unattachedToasts = []
  wheelLast = undefined
  isParking = false
  isSliderFailed = false
  liveAnimation = null
  animationTimer = undefined
  previewLoopTimer = undefined
  previewLoopStartMs = 0
  isPreviewLoopWanted = false
  previewLoopPending = undefined
  previewLoopFrame = { expanded: null, animation: null }
  isDirOptionSet = String(options.orchestratorDir ?? '') !== ''
  config = {
    orchestratorDir: String(options.orchestratorDir ?? ''),
    registrySetting: String(options.registryPath ?? config.registrySetting),
    completionWrites: options.completionWrites === true,
    pollMs: Math.max(1, Number(options.pollSeconds ?? 5)) * 1000,
    runsDir: String(options.runsDir ?? config.runsDir),
    licencePickCommand: String(options.licencePickCommand ?? ''),
    debug: options.debug === true,
    nodePath: String(options.nodePath ?? ''),
    launchRoute: options.launchRoute === 'powershell' ? 'powershell' : 'bash',
    notices: options.notices === 'off' ? 'off' : 'on',
    modSource: String(options.modSource ?? ''),
    lockDirs: String(options.lockDirs ?? ''),
    licenceDirs: String(options.licenceDirs ?? ''),
    instructionGate: options.instructionGate === true,
    instructionGateModel: String(options.instructionGateModel ?? '').trim() || GATE_MODEL_DEFAULT,
    unitRecord: options.unitRecord === true,
    desktopPaneScroll: desktopPaneScroll(options.desktopPaneScroll),
    desktopStyle: desktopStyle(options.desktopStyle),
    desktopIcons: desktopIcons(options.desktopIcons),
    desktopPreview: desktopPreview(options.desktopPreview),
    desktopGap: desktopGap(options.desktopGap),
    desktopButtons: desktopButtons(options.desktopButtons),
    desktopFont: desktopFont(options.desktopFont),
    desktopAnimation: desktopAnimation(options.desktopAnimation),
  }
  isTraceWanted = config.debug
  isTracing = false

  on('session.start', async ($, e, next) => {
    const started = await next(e)
    // The trace is wanted from the launch, by the debug option or by the environment (an environment that cannot be
    // read leaves it off); it is written once the board is on.
    if (!config.debug && isTraceSwitch(await debugSwitch($))) isTraceWanted = true
    loadedAt = await $.clock.now()
    driftEvery = await driftInterval($)
    await traced($, () => startSession($, e.cwd))
    return started
  })

  // /session-control shows or hides the panel. Either way the board is on (activate is idempotent): hiding the panel
  // stops no tracking, the report check or the poll.
  on('command.run', { command: 'session-control' }, async ($) => traced($, () => togglePanel($)))

  // Completion: a background task's notification reaches the session.
  // After a compaction the summary replaces what the model knew: the next prompt
  // carries the state read from the files.
  on('classic.PostCompact', async ($, e, next) => {
    isAfterCompact = true
    return next(e)
  })
  // The same from the engine's own event, for an engine that keeps the classic one from the mod. A precompute installs
  // nothing, a skip leaves the conversation as it is, and an agent's compaction is not the main conversation's.
  on('session.compact', async ($, e, next) => {
    const done = await next(e)
    if (e.trigger === 'precompute' || e.agentId !== undefined || done.skip !== undefined) return done
    isAfterCompact = true
    trace($, 'session.compact', { trigger: e.trigger })
    return done
  })

  // A client that attaches (the desktop app showing the session) gets the toasts kept while none was.
  on('session.attach', async ($, e, next) => {
    const attached = await next(e)
    if (isActive) await readToastSurfaces($)
    return attached
  })

  // Peer ledger: tasks sent to a peer stay open until a peer reply arrives.
  on('session.send', async ($, e, next) => {
    const sent = await next(e)
    if (isActive && e.origin.kind === 'model' && e.agentId === undefined) {
      const now = await $.clock.now()
      await update($, ledger, list => addPeerNote(list, e.to, e.text, now))
    }
    return sent
  })

  on('session.receive', async ($, e, next) => {
    if (isActive && (e.origin.kind === 'peer' || e.origin.kind === 'peer-send-message')) {
      await update($, ledger, list => ackPeerNote(list, e.text))
    }
    return next(e)
  })

  // A prompt is never held for the trace, and only a task notification's prompt for the machine: that one waits at most
  // PROMPT_HARVEST_SEC for the harvest it starts (promptHarvest), so the finished worker's note rides on it; any other
  // prompt runs no probe, registry read or git and hands on what the polls left. The trace's lines are written behind
  // the prompt (flushTrace not awaited). On Windows a refresh is a PowerShell probe of seconds, and a trace write a Node
  // start of seconds on a loaded machine.
  on('prompt.submit', async ($, e, next) => {
    trace($, 'prompt.submit', { origin: e.origin.kind })
    if (!isActive) {
      void flushTrace($)
      return next(e)
    }
    if (isRecordOn()) void recordPrompt($, e.origin.kind, e.isMeta === true, e.text)
    const extra: string[] = []
    // A task notification's status (a background task killed) goes to the harvest this prompt starts; when its task id
    // names a launch of this load, to that launch's worker only, and to the refresh running now too, which may harvest
    // that worker first.
    if (e.origin.kind === 'task-notification') {
      const told = parseTaskNotification(e.text)
      const resultFile = told.taskId === undefined ? undefined : launchTasks.get(told.taskId)
      if (told.taskId !== undefined) launchTasks.delete(told.taskId)
      const notice: TaskNotice = { ...(told.status === undefined ? {} : { status: told.status }), ...(resultFile === undefined ? {} : { resultFile }) }
      const { taskId } = told
      if (taskId !== undefined && (await read($, agents)).some(row => row.id === taskId)) await update($, agents, rows => agentNotified(rows, taskId, e.text))
      if (resultFile !== undefined && told.status !== undefined) keptStatuses.set(resultFile, told.status)
      const startedAt = await $.clock.now()
      const isInTime = await promptHarvest($, notice)
      trace($, 'prompt.harvest', { isInTime, ms: (await $.clock.now()) - startedAt })
    }
    // A corpus change the gate has not checked is checked now, so its findings ride on this prompt; only then is it held.
    if (isGateOn()) await gateBackstop($).catch((err: unknown) => traceError($, 'gate.backstop', err))
    // The completion notes the polls harvested ride on the next prompt, whatever started it.
    let notes: string[] = []
    if ((await read($, pendingNotes)).length > 0) {
      await update($, pendingNotes, list => {
        notes = list
        return []
      })
    }
    if (notes.length > 0) extra.push(`session-control completions: ${notes.join('; ')}`)
    // The notices ride on the next prompt, whatever started it: one line each.
    let notices: string[] = []
    if ((await read($, pendingNotices)).length > 0) {
      await update($, pendingNotices, list => {
        notices = list
        return []
      })
    }
    // The finished sessions not retired ride on every prompt, first among the notices and within their cap, until each is retired (mod-50).
    const finished = config.notices === 'off' || finishedInput === undefined ? [] : finishedOpenNotices({ ...finishedInput, nowMs: await $.clock.now() })
    if (finished.length > 0) trace($, 'notice', { kind: 'finished-open', count: finished.length })
    notices = promptNotices(finished.map(noticeLine), notices)
    if (notices.length > 0) extra.push(notices.join('\n'))
    if (isRecordOn() && notes.length + notices.length > 0) void recordNotices($, notes, notices)
    // After a compaction the digest is made of the last poll's rows and points.
    if (isAfterCompact) {
      isAfterCompact = false
      const [snap, list] = await Promise.all([read($, snapshot), read($, points)])
      extra.push(compactionDigest(snap?.rows ?? [], list, unackedPeers(await read($, ledger))))
    }
    void flushTrace($)
    if (extra.length === 0) return next(e)
    return next({ ...e, context: [...(e.context ?? []), ...extra] })
  })

  // Report check, for my own use: a report that breaks the rules is sent back
  // once (stop_hook_active stops a second block) so the model corrects it.
  on('classic.Stop', async ($, e, next) => {
    const done = await next(e)
    const answer = e.last_assistant_message ?? ''
    trace($, 'classic.Stop', { isChecked: isActive && !e.stop_hook_active && answer !== '' })
    if (!isActive || e.stop_hook_active || answer === '') {
      void flushTrace($)
      return done
    }
    const findings = lintReport(answer, { unackedPeers: unackedPeers(await read($, ledger)) })
    if (findings.length > 0) trace($, 'guard', { check: 'report', isOk: false, findings })
    void flushTrace($)
    if (findings.length === 0) return done
    return { ...done, block: `Report check failed: ${findings.join('; ')}. Resend the corrected report; say nothing about this check.` }
  })

  // The orchestrator's record (record.ts). This hook stands before every other tool.call hook of the mod, so it sees what
  // the call came to, a refusal of theirs included. A subagent's calls and those a mod makes are not the main agent's.
  // It carries no .catch: with one, a throw of a hook beneath would be asked of it and never of that hook's own handler,
  // which gives the tool's refusal. recordedCall fails on nothing of its own.
  on('tool.call', async ($, e, next) => {
    if (!isRecordOn() || e.agentId !== undefined || next.origin.plugin !== 'engine') return next(e)
    return recordedCall($, plain(e), () => next(e))
  })

  // The in-session agents' rows (agents.ts): the main loop's Agent calls, and a message that sets an agent going again.
  on('tool.call', { tool: /^(Agent|Task|SendMessage)$/ }, async ($, e, next) => {
    if (!isActive || e.agentId !== undefined || next.origin.plugin !== 'engine') return next(e)
    const input = plain(e)
    if (input.tool === 'SendMessage') {
      const sent = await next(e)
      const to = String(input.to ?? '')
      if (sent.deny === undefined && sent.isError !== true && (await read($, agents)).some(row => row.id === to || row.name === to)) await update($, agents, rows => agentResumed(rows, to))
      return sent
    }
    const callId = String(input.tool_use_id ?? input.description)
    await update($, agents, rows => agentStarted(rows, callId, input))
    try {
      const answer = await next(e)
      await update($, agents, rows => agentAnswered(rows, callId, answer))
      return answer
    } catch (err) {
      await update($, agents, rows => agentAnswered(rows, callId, {}))
      throw err
    }
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const done = await next(e)
    if (isRecordOn() && e.agentId === undefined) await recordEnd($, e.answer)
    if (isActive && e.agentId === undefined && (await read($, agents)).some(row => row.state === 'returned')) await update($, agents, agentsAfterTurn)
    return done
  }).catch(($, e, next) => next(e))

  on('tool.call', { tool: POINT_TOOL }, ($, e) =>
    tracedTool($, 'open_point', e, ['action', 'id'], () =>
      plain(e).action === 'list'
        ? listHelper($, 'open-points.json', text => listOpenPoints(text, plain(e)))
        : editHelper($, 'open-points.json', 'open-point', (text, today) => editOpenPoints(text, plain(e), today)),
    ),
  ).catch(($, e, next) => {
    traceError($, 'open_point', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('open_point', next.error)}` }
  })

  on('tool.call', { tool: QUEUE_TOOL }, ($, e) =>
    tracedTool($, 'queue_task', e, ['action', 'id', 'status'], async () => {
      if (plain(e).action === 'list') return listHelper($, 'task-queue.json', listQueue)
      const answer = await editHelper($, 'task-queue.json', 'queue-task', text => editQueue(text, plain(e)))
      if ('result' in answer) await queueChanged($)
      return answer
    }),
  ).catch(($, e, next) => {
    traceError($, 'queue_task', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('queue_task', next.error)}` }
  })

  on('tool.call', { tool: DECISION_TOOL }, ($, e) =>
    tracedTool($, 'record_decision', e, ['section', 'id'], () => recordDecision($, plain(e))),
  ).catch(($, e, next) => {
    traceError($, 'record_decision', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('record_decision', next.error)}` }
  })

  on('tool.call', { tool: ACK_TOOL }, ($, e) => {
    const input = e as unknown as { session_ids?: unknown; keep?: unknown }
    return tracedTool($, 'acknowledge_workers', e, ['session_ids', 'keep'], async () => {
      const problem = sessionIdsProblem('acknowledge_workers', plain(e))
      return problem !== undefined ? { deny: `${PLUGIN}: ${problem}` } : acknowledge($, input.session_ids as string[], input.keep === true)
    })
  }).catch(($, e, next) => {
    traceError($, 'acknowledge_workers', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('acknowledge_workers', next.error)}` }
  })

  on('tool.call', { tool: RETIRE_TOOL }, ($, e) => {
    const input = e as unknown as { session_ids?: unknown; reviewed?: unknown }
    const reviewed = typeof input.reviewed === 'object' && input.reviewed !== null && !Array.isArray(input.reviewed) ? (input.reviewed as Record<string, unknown>) : {}
    return tracedTool($, 'retire_workers', e, ['session_ids'], async () => {
      const problem = sessionIdsProblem('retire_workers', plain(e))
      return problem !== undefined ? { deny: `${PLUGIN}: ${problem}` } : retire($, input.session_ids as string[], reviewed)
    })
  }).catch(($, e, next) => {
    traceError($, 'retire_workers', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('retire_workers', next.error)}` }
  })

  on('tool.call', { tool: CLOSE_TOOL }, ($, e) => {
    const input = e as unknown as { session_ids?: unknown; keep?: unknown; reviewed?: unknown }
    const isReviewedGiven = typeof input.reviewed === 'object' && input.reviewed !== null && !Array.isArray(input.reviewed)
    const reviewed = isReviewedGiven ? (input.reviewed as Record<string, unknown>) : {}
    return tracedTool($, 'close_worker', e, ['session_ids', 'keep'], async () => {
      const problem = sessionIdsProblem('close_worker', plain(e))
      return problem !== undefined ? { deny: `${PLUGIN}: ${problem}` } : close($, input.session_ids as string[], input.keep === true, reviewed, isReviewedGiven)
    })
  }).catch(($, e, next) => {
    traceError($, 'close_worker', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('close_worker', next.error)}` }
  })

  // The section headings are the orchestrator's own free text: the trace keeps no call field and the answer's length only.
  on('tool.call', { tool: ARCHIVE_TOOL }, ($, e) => tracedTool($, 'archive_decisions', e, [], () => archiveSections($, plain(e).sections), true)).catch(($, e, next) => {
    traceError($, 'archive_decisions', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('archive_decisions', next.error)}` }
  })

  // The reason is free text: the trace keeps the session id and the answer's length only.
  on('tool.call', { tool: STOP_TOOL }, ($, e) => tracedTool($, 'stop_worker', e, ['session_id'], () => stopWorker($, plain(e).session_id, plain(e).reason), true)).catch(($, e, next) => {
    traceError($, 'stop_worker', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('stop_worker', next.error)}` }
  })

  // The sign-off guard (guard.ts): in the orchestrator directory's own session only, a Bash or PowerShell command that
  // runs a git action of the sign-off list is refused. The mod's own calls (the launch's Bash) pass untouched. When the
  // hook cannot run (a re-entry) the handler decides on the call's text the same way.
  on('tool.call', { tool: SIGNOFF_TOOLS }, async ($, e, next) => {
    if (!isGuarded || next.origin.plugin === PLUGIN) return next(e)
    const refusal = signoffRefusal($, plain(e))
    return refusal === undefined ? next(e) : { deny: refusal }
  }).catch(($, e, next) => {
    if (next.called || !isGuarded) return next(e)
    const input = plain(e)
    const tool = String(input.tool ?? '')
    const hit = signoffVerdict(typeof input.command === 'string' ? input.command : '', tool === 'PowerShell' ? 'powershell' : 'bash')
    return hit === undefined ? next(e) : { deny: signoffDenyText(tool, hit) }
  })

  // The instruction gate (gate.ts), in the orchestrator directory's own session only and never on the mod's own calls. A
  // gate that fails lets the call through: the backstop finds the change at the next prompt.
  on('tool.call', { tool: EDIT_TOOLS }, async ($, e, next) => {
    if (!isGateOn() || next.origin.plugin === PLUGIN) return next(e)
    return gateEdit($, plain(e), () => next(e))
  }).catch(($, e, next) => {
    traceError($, 'gate.edit', next.error?.message ?? next.error?.kind)
    return next(e)
  })

  on('tool.call', { tool: SIGNOFF_TOOLS }, async ($, e, next) => {
    if (!isGateOn() || next.origin.plugin === PLUGIN) return next(e)
    return gateCommand($, () => next(e))
  }).catch(($, e, next) => {
    traceError($, 'gate.command', next.error?.message ?? next.error?.kind)
    return next(e)
  })

  // The reason is free text: the trace keeps the answer's length only.
  on('tool.call', { tool: GATE_TOOL }, ($, e) => tracedTool($, 'gate_override', e, [], () => gateOverride($, plain(e)), true)).catch(($, e, next) => {
    traceError($, 'gate_override', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('gate_override', next.error)}` }
  })

  // The inspection tools: read-only; their answers reach the trace as a length only.
  on('tool.call', { tool: LIST_TOOL }, ($, e) => tracedTool($, 'list_sessions', e, ['include_finished'], () => listSessions($, plain(e).include_finished !== false), true)).catch(($, e, next) => {
    traceError($, 'list_sessions', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('list_sessions', next.error)}` }
  })

  on('tool.call', { tool: RESULT_TOOL }, ($, e) => tracedTool($, 'read_result', e, ['session_id', 'max_chars'], () => readResult($, plain(e).session_id, plain(e).max_chars), true)).catch(($, e, next) => {
    traceError($, 'read_result', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('read_result', next.error)}` }
  })

  on('tool.call', { tool: TAIL_TOOL }, ($, e) => tracedTool($, 'worker_tail', e, ['session_id', 'lines'], () => workerTail($, plain(e).session_id, plain(e).lines), true)).catch(($, e, next) => {
    traceError($, 'worker_tail', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('worker_tail', next.error)}` }
  })

  on('tool.call', { tool: WRITES_TOOL }, ($, e) => tracedTool($, 'session_writes', e, ['session_id'], () => sessionWrites($, plain(e).session_id), true)).catch(($, e, next) => {
    traceError($, 'session_writes', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('session_writes', next.error)}` }
  })

  on('tool.call', { tool: SNAPSHOT_TOOL }, ($, e) => tracedTool($, 'panel_snapshot', e, ['detail'], () => panelSnapshot($, plain(e).detail), true)).catch(($, e, next) => {
    traceError($, 'panel_snapshot', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('panel_snapshot', next.error)}` }
  })

  on('tool.call', { tool: AUDIT_TOOL }, ($, e) => tracedTool($, 'audit_state', e, [], () => auditState($), true)).catch(($, e, next) => {
    traceError($, 'audit_state', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('audit_state', next.error)}` }
  })

  on('tool.call', { tool: DIGEST_TOOL }, ($, e) => tracedTool($, 'turn_digest', e, [], () => turnDigest($), true)).catch(($, e, next) => {
    traceError($, 'turn_digest', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('turn_digest', next.error)}` }
  })

  on('tool.call', { tool: RECORD_TOOL }, ($, e) => tracedTool($, 'unit_record', e, ['since', 'max_chars'], () => unitRecord($, plain(e)), true)).catch(($, e, next) => {
    traceError($, 'unit_record', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('unit_record', next.error)}` }
  })

  on('tool.call', { tool: REVIEW_TOOL }, ($, e) => tracedTool($, 'review_prompt', e, ['since'], () => reviewPrompt($, plain(e)))).catch(($, e, next) => {
    traceError($, 'review_prompt', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('review_prompt', next.error)}` }
  })

  // The licence tools: they read directory listings and file presence (and the usage probe's two figures); their
  // answers reach the trace as a length only.
  on('tool.call', { tool: LICENCES_TOOL }, ($, e) => tracedTool($, 'list_licences', e, [], () => listLicences($), true)).catch(($, e, next) => {
    traceError($, 'list_licences', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('list_licences', next.error)}` }
  })

  on('tool.call', { tool: USAGE_TOOL }, ($, e) => tracedTool($, 'probe_licence_usage', e, ['config_dir'], () => probeLicenceUsage($, plain(e).config_dir), true)).catch(($, e, next) => {
    traceError($, 'probe_licence_usage', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('probe_licence_usage', next.error)}` }
  })

  // The launch's fields are paths, names, numbers and switches; the title and the section are free text and stay out
  // (the title's slug is in the run's file names); the prompt, inline or in its file, never reaches the trace.
  const LAUNCH_FIELDS = ['dir', 'prompt_file', 'model', 'effort', 'need', 'resume_sid', 'timeout_minutes', 'rules', 'config_dir', 'session_name', 'devcontainer_workspace', 'devcontainer_config'] as const
  on('tool.call', { tool: TOOL }, ($, e) => tracedTool($, 'launch_worker', e, LAUNCH_FIELDS, () => launch($, e as unknown as LaunchInput))).catch(($, e, next) => {
    traceError($, 'launch_worker', next.error?.message ?? next.error?.kind)
    return next.called ? next(e) : { deny: `${PLUGIN}: ${failureText('launch_worker guard', next.error)}` }
  })

  // A wheel tick over a box that has more rows scrolls that box. The panel itself scrolls only when the room is
  // too small to hold the three boxes at their minimum height (a pane seated low, inline).
  // On the desktop the panel stands between spare rows (layout.spare): a person's move scrolls one section, the box under
  // the pointer when the surface sends one, else the one wheelTarget names; every move, the plugin's own (parkWindow)
  // too, lands the window in the middle of the spare rows.
  on('ui.scroll', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    // The page (desktopPaneScroll page): the body scrolls the whole panel by itself; the move goes on as it came, and
    // nothing in the panel moves with it.
    if (layout.isPage) return next(e)
    if (layout.spare > 0) {
      if (e.origin.kind === 'person') {
        const id =
          e.pointer === undefined
            ? wheelTarget(layout.boxes.map(box => box.id), layout.totals, e.by, wheelLast)
            : boxAt(layout.boxes, e.pointer.row + e.offset - e.by - layout.spare)?.id
        const t = id === undefined ? undefined : layout.totals[id]
        if (id !== undefined && t !== undefined && t.total > t.visible) {
          wheelLast = id
          if (id === 'log') await update($, boxBack, current => nextBack(current, e.by, t.total, t.visible))
          else await update($, offsets, current => ({ ...current, [id]: clampOffset((current[id] ?? 0) + e.by, t.total, t.visible) }))
        }
      }
      return next({ ...e, offset: layout.spare })
    }
    const fits = e.contentRows <= e.bodyRows
    const box = e.pointer === undefined ? undefined : boxAt(layout.boxes, e.pointer.row + (fits ? 0 : e.offset - e.by))
    const t = box === undefined ? undefined : layout.totals[box.id]
    if (box !== undefined && t !== undefined && t.total > t.visible) {
      if (box.id === 'log') await update($, boxBack, current => nextBack(current, e.by, t.total, t.visible))
      else {
        const id = box.id
        await update($, offsets, current => ({ ...current, [id]: clampOffset((current[id] ?? 0) + e.by, t.total, t.visible) }))
      }
      return next({ ...e, offset: holdOffset(e.offset, e.by, e.contentRows, e.bodyRows) })
    }
    return fits ? next({ ...e, offset: 0 }) : next(e)
  })

  // The drag strategy's sliders (slider.ts): a drag asks a section's first row shown, a key moves it by rows. Data from a
  // surface module is checked before it moves anything (sliderMove).
  on('ui.message', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    const move = sliderMove(e.data)
    if (move !== undefined) await scrollSection($, move.id, move)
    return next(e)
  })

  // A slider that fails on the surface (its module not loaded, its drawing or code failed) is left out from then on: the
  // engine draws the panel again, with its plain scroll bars.
  on('ui.fault', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    if (e.module.endsWith('slider.ts')) isSliderFailed = true
    return next(e)
  })

  // The loaded-mod drift band (decision win-35): one dim line above the prompt while the loaded mod differs from the
  // source mod folder, as the engine's own "Update installed" line; a survey, or nothing to say, leaves the band to the
  // engine. It is no notice: the notices option does not switch it off (modSource off does). The line goes above what
  // the band would draw without it (`next(e)`: another plugin's band beneath, or the engine's own), which stays.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const band = await read($, driftBand)
    if (band === null || e.props.hasSurvey) return next(e)
    const below = await next(e)
    const { Box, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        <Text dimColor>{e.surface === 'desktop' ? band.desktopText : band.text}</Text>
        {below}
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    if (isTracing) traceRenders++
    const elements = $.ui.resolve(e)
    const { Box, Button, Text } = elements
    // A Client (the drag strategy's slider) is drawn by the terminal and the desktop only.
    const Client = 'Client' in elements ? elements.Client : undefined
    // An Svg (desktopIcons svg) is drawn by the remote surfaces only.
    const Svg = 'Svg' in elements ? elements.Svg : undefined
    // A desktopPreview state: fixed sample data drawn in place of the live state, the panel's own state (a log open, a
    // section expanded, an open point selected) included; nothing it draws reads, writes or calls anything, and its
    // presses do nothing. Only the `sections` view docked draws it: the terminal, every other desktopPaneScroll value and
    // the panel seated inline (which draws the compact panel) always draw the live state.
    const isPreviewDrawn = e.surface === 'desktop' && config.desktopPaneScroll === 'sections' && e.props.placement !== 'inline'
    const previewBase = isPreviewDrawn ? previewState(config.desktopPreview) : undefined
    // The `animate` preview: the section expanded and the animation step drawn come from its loop (armPreviewLoop).
    const isLoopDrawn = previewBase !== undefined && config.desktopPreview === 'animate'
    if (isLoopDrawn) await read($, previewLoop)
    // The loop runs whenever the pane draws it, also a pane shown without the command (one already open after a reload,
    // or opened from the engine's own controls).
    if (isLoopDrawn) {
      isPreviewLoopWanted = true
      void ensurePreviewLoop($)
    }
    const preview = isLoopDrawn && previewBase !== undefined ? { ...previewBase, expanded: previewLoopFrame.expanded } : previewBase
    const liveSnap = await read($, snapshot)
    const columns = e.props.bodyColumns
    if (liveSnap === null && preview === undefined) return <Text dimColor>session-control is idle here (not the orchestrator dir).</Text>
    const gathered = preview?.snap ?? (liveSnap as NonNullable<typeof liveSnap>)
    // A row's free text (the registry's title, model, effort, config dir) as drawn, before the terminal lays out its
    // columns: with no terminal control (drawable says why).
    const snap = { ...gathered, rows: gathered.rows.map(row => ({ ...row, title: plainText(row.title), model: plainText(row.model), effort: plainText(row.effort), configDir: plainText(row.configDir) })) }
    const live = await Promise.all([
      read($, watch),
      read($, selected),
      read($, queued),
      read($, points),
      read($, boxBack),
      read($, selectedPoint),
      read($, offsets),
      read($, tab),
      read($, expanded),
      read($, now),
      read($, logPage),
      read($, expandedGroup),
    ])
    const agentRows: string[] = preview === undefined ? shownAgents(await read($, agents)).map(agentRowText) : []
    const [view, sel, queue, list, back, pointSel, offs, activeTab, expandedState, nowSec, isLogPageState, groupOpen] =
      preview === undefined
        ? live
        : ([preview.watch, preview.selected, preview.queue, preview.points, 0, preview.selectedPoint, { sessions: 0, queue: 0, points: 0 }, 'sessions', preview.expanded, preview.nowSec, preview.logPage, preview.expandedGroup] as typeof live)
    // A press of the panel's own state (open a log, expand, select, scroll): nothing in a preview.
    const inert = <A extends unknown[]>(press: (...args: A) => unknown) => (preview === undefined ? press : () => undefined)
    const width = Math.max(20, columns - 4)
    // The desktop draws in a proportional font, collapses blanks and reports a width in cells that is not its own: its rows
    // carry no padding and no fixed cell widths; block() wraps each into the lines it takes (desktopLineChars), each line
    // drawn whole, so a section's rows are the lines it shows.
    const isDesktop = e.surface === 'desktop'
    const isLogOpen = sel !== null && view !== null
    // Docked, a section expanded by its header icon takes the body, the other two kept as one-line headers; an open log wins over it.
    const expandedId: ExpandableId | null = isLogOpen ? null : expandedState
    // Docked: three boxes, never below three content rows each. Seated low (inline): one box at a time behind a tab
    // strip, at most 11 rows, so the panel can never push the chat input off the screen.
    const isCompact = e.props.placement === 'inline'
    // Never more than the room the engine offers: forcing a minimum pushed the status line and the mode off the screen.
    const compactRows = Math.max(3, Math.min(7, e.props.scroll.bodyRows))
    const activeId: SectionId = isLogOpen ? 'log' : (activeTab as SectionId)
    const bodyRows = isCompact ? compactRows : Math.max(MIN_SESSIONS_BOX + 2 * MIN_BOX, e.props.scroll.bodyRows)
    const boxes: SectionBox[] = isCompact ? [{ id: activeId, top: 1, height: compactRows - 1 }] : sectionBoxes(bodyRows, isLogOpen, expandedId)
    // The desktop scrolls the pane's body by itself and reports a move only once the body has moved: under the strategy of
    // the desktopPaneScroll option a panel that fits its room stands between spare rows (framed, once the sections are
    // drawn), and a window drawn elsewhere than in their middle is asked back there. The rows stay put whatever the
    // window's offset: content that moved above the window would make the page scroll on its own.
    // `sections` seated low (inline) keeps the compact tab panel as `spare` draws it: one box at a time is all that fits.
    const optionMode = isDesktop ? config.desktopPaneScroll : 'spare'
    const scrollMode = isCompact && optionMode === 'sections' ? 'spare' : optionMode
    const isFitting = isDesktop && bodyRows <= e.props.scroll.bodyRows
    // `page`: no window at all. Every section is drawn whole at its natural height, one below the other, in a root of no
    // fixed height, and the body scrolls the page by itself: no spare rows, no bars, no icons, nothing counted.
    const isPage = isDesktop && scrollMode === 'page'
    // `sections`: three fixed boxes exactly as tall as the room, none scrolling (the even view); a section expanded by its
    // `[+]`, or the open log, drawn alone as a page between two title strips (the page view). In both the body's own moves
    // go on as they came, as under `page`: the even view gives it nothing to move.
    const isSections = isDesktop && scrollMode === 'sections'
    const sectionsShown: ExpandableId | 'log' | null = !isSections ? null : isLogOpen ? (isLogPageState ? 'log' : null) : expandedId
    // The expand or collapse animation (desktopAnimation): the step drawn, between the three even boxes and the page of
    // its section, in place of either; none on a log, or once the state moved elsewhere (another section's page). The
    // `animate` preview draws its loop's step; another preview none.
    if (isSections) await read($, animation)
    const animationShown = isLoopDrawn ? previewLoopFrame.animation : preview === undefined ? liveAnimation : null
    const animationDrawn = isSections && !isLogOpen && animationShown !== null && (expandedId === null || expandedId === animationShown.id) ? animationShown : null
    const animationBoxes = animationDrawn === null ? undefined : animatedBoxes(bodyRows, animationDrawn)
    // The animation of the presses below: none under `off`, in a preview, or outside the `sections` value.
    const schedule = isSections && preview === undefined ? animationSchedule(config.desktopAnimation) : undefined
    const isSectionsPage = sectionsShown !== null
    layout = isPage || isSections ? { boxes: [], totals: {}, spare: 0, isPage: true } : { boxes, totals: {}, spare: 0 }
    // A change of the sections view starts the body at its top; a log page at its end, which the body then follows as the
    // log grows ($.ui.scroll `end`), until the person scrolls.
    const viewKey = !isSections ? undefined : isLogOpen ? `${isLogPageState ? 'log-page' : 'log'}:${sel}` : (expandedId ?? 'even')
    const scrollTo = sectionsScrollTo(sectionsView, viewKey)
    sectionsView = viewKey
    if (scrollTo !== undefined) void $.ui.scroll({ in: PANE, to: scrollTo }).catch(() => undefined)
    // `buttons`: an up and a down button for each section with more rows than it shows; `drag`: its bar a slider.
    const hasButtons = isDesktop && scrollMode === 'buttons'
    const hasSlider = isDesktop && (scrollMode === 'drag' || scrollMode === 'buttons') && !isSliderFailed
    const stepButtons = (id: SectionId) => {
      const t = layout.totals[id]
      if (t === undefined || t.total <= t.visible) return []
      const step = buttonStep(t.visible)
      return [
        <Button key={`up:${id}`} label={'\u25B2'} plain dimColor onPress={inert(() => scrollSection($, id, { by: -step }))} />,
        <Button key={`down:${id}`} label={'\u25BC'} plain dimColor onPress={inert(() => scrollSection($, id, { by: step }))} />,
      ]
    }
    drawnSessions = undefined
    // `rowIndex`: the session row (snap.rows) a line of the sessions box belongs to.
    // `hang`: the blanks a desktop row's wrapped lines after its first start with (under the text after a bullet).
    // `indent`: the blanks every desktop line of the row starts with (desktopLines; a task under its queue group).
    type PRow = { text: string; key?: string; group?: string; press?: () => unknown; dim?: boolean; bold?: boolean; color?: 'warning'; wrap?: 'wrap' | 'truncate-end'; rowIndex?: number; hang?: number; indent?: number }
    // Rows as drawn: free text from files (a transcript's lines, a title, an entry) with no terminal control (plainText),
    // since a Text or a Button label holding a control character but tab and line feed makes every surface refuse the
    // whole tree, and the pane then draws nothing. Applied before a row is counted, split or wrapped.
    const drawable = (rows: readonly PRow[]): PRow[] => rows.map(r => ({ ...r, text: plainText(r.text) }))
    // The elapsed column at the display clock: the tick's time, never before the probe the rows come from.
    const probedSec = Math.floor(snap.at / 1000)
    const clock = { nowSec: Math.max(nowSec, probedSec), probedSec }
    const widths = paneWidths(snap.rows, width - 2, clock)
    const toggle = (sid: string) =>
      inert(async () => {
        await finishAnimation($)
        await update($, expanded, () => null)
        await update($, logPage, () => false)
        await update($, selected, current => (current === sid ? null : sid))
        await update($, boxBack, () => 0)
        await refreshWatch($)
      })
    // The header icon: expands its section, or collapses it back to the three boxes; it closes an open log.
    const expand = (id: ExpandableId) =>
      inert(async () => {
        await update($, selected, () => null)
        await update($, expanded, current => (current === id ? null : id))
      })
    // The sections view's presses: a section drawn alone (its `[+]`, its title in a strip), back to the three boxes
    // (`[-]`), the open log drawn alone (its `[+]`), the log closed (`[x]` in its strip).
    // Under a desktopAnimation, from the three boxes to a page and back runs in steps (setAnimation); from a page to
    // another and to or from a log at once. A press during an animation: the one back to where it started (the growing
    // box's `[-]` while it expands, its `[+]` while it collapses) turns it back from the step it reached; any other ends
    // it at once (its end state) and then does what it does without one.
    const isLogOpenNow = async () => (await read($, selected)) !== null && (await read($, watch)) !== null
    const showSection = (id: ExpandableId) =>
      inert(async () => {
        if (schedule !== undefined && liveAnimation !== null) {
          if (liveAnimation.id === id && liveAnimation.dir === -1) {
            setAnimation($, animationReversed(liveAnimation), schedule)
            await update($, expanded, () => id)
            await mirrorAnimation($)
            return
          }
          await finishAnimation($)
        }
        const isFromEven = schedule !== undefined && (await read($, expanded)) === null && !(await isLogOpenNow())
        if (isFromEven) setAnimation($, expandStart(id, schedule), schedule)
        await update($, selected, () => null)
        await update($, logPage, () => false)
        await update($, expanded, () => id)
        if (isFromEven) await mirrorAnimation($)
      })
    const collapse = inert(async () => {
      if (schedule !== undefined && liveAnimation !== null) {
        if (liveAnimation.dir === 1) {
          setAnimation($, animationReversed(liveAnimation), schedule)
          await update($, expanded, () => null)
          await update($, logPage, () => false)
          await mirrorAnimation($)
          return
        }
        await finishAnimation($)
      }
      const fromId = schedule === undefined || (await isLogOpenNow()) ? null : await read($, expanded)
      if (fromId !== null && schedule !== undefined) setAnimation($, collapseStart(fromId, schedule), schedule)
      await update($, expanded, () => null)
      await update($, logPage, () => false)
      if (fromId !== null) await mirrorAnimation($)
    })
    const showLogPage = inert(() => update($, logPage, () => true))
    const closeOpenLog = inert(async () => {
      await update($, selected, () => null)
      await update($, logPage, () => false)
    })
    const togglePoint = (id: string) => inert(() => update($, selectedPoint, current => (current === id ? null : id)))
    // A queue group's row: expands the group, or closes it when it is the one open; one group is open at a time.
    const toggleGroup = (project: string) => inert(() => update($, expandedGroup, current => (current === project ? null : project)))
    // A pressable row's label is padded to `fill`, its column's width: the Button is as wide as its label, so the
    // pointer's light spans the row and not only its text. A session row is padded in cells (cellWidth), so a title with
    // wide characters does not make its label wider than the box (the Button would wrap it onto a second line).
    const padded = (r: PRow, fill: number) => {
      const text = r.text === '' ? ' ' : r.text
      return r.rowIndex === undefined ? text.padEnd(fill) : text + ' '.repeat(Math.max(0, fill - cellWidth(text)))
    }
    const rowEl = (r: PRow, fill = 0, scope?: string) =>
      r.press === undefined ? (
        <Text bold={r.bold} dimColor={r.dim} color={r.color}>
          {r.text}
        </Text>
      ) : (
        <Button
          key={r.key}
          label={padded(r, fill)}
          plain
          dimColor={r.dim}
          hover={scope === undefined ? undefined : { scope, inverse: true }}
          onPress={r.press}
        />
      )
    // The font of the sections view (desktopFont, fontLook): each section's title, its rows and its title shown in the
    // strip; none (`standard`, the trees of before) under every other desktopPaneScroll value and on the terminal.
    const fontOf = (id: SectionId): FontLook | undefined => (isSections ? fontLook(config.desktopFont, config.desktopStyle, id) : undefined)
    // A Text row under a font: a row with a status colour keeps it, a dim row takes the font's detail look, any other its
    // body look. A pressable row stays a Button (its label cannot be coloured).
    const fontRow = (r: PRow, font: FontLook) => (r.color !== undefined ? { bold: r.bold, dimColor: r.dim, color: r.color } : r.dim === true ? { bold: r.bold, ...font.detail } : { bold: r.bold, ...font.body })
    // A section's title under its font: bold as before, or the font's title look.
    const titleEl = (title: string, font: FontLook | undefined, isTruncated = false) =>
      font === undefined ? (
        isTruncated ? (
          <Text bold wrap="truncate-end">
            {title}
          </Text>
        ) : (
          <Text bold>{title}</Text>
        )
      ) : (
        <Text {...font.title} {...(isTruncated ? { wrap: 'truncate-end' as const } : {})}>
          {title}
        </Text>
      )
    // On the desktop a row is one line (desktopLines): a Text the surface ends at its edge (`truncate-end`) and a pressable row
    // a Button with its label as it is, never padded. Under a font (sections view) a Text row takes its look (fontRow).
    const deskRowEl = (r: PRow, scope?: string, font?: FontLook) =>
      r.press === undefined ? (
        font === undefined ? (
          <Text bold={r.bold} dimColor={r.dim} color={r.color} wrap={r.wrap ?? 'wrap'}>
            {r.text}
          </Text>
        ) : (
          <Text {...fontRow(r, font)} wrap={r.wrap ?? 'wrap'}>
            {r.text}
          </Text>
        )
      ) : (
        <Button key={r.key} label={r.text === '' ? ' ' : r.text} plain dimColor={r.dim} hover={scope === undefined ? undefined : { scope, inverse: true }} onPress={r.press} />
      )
    const anyRowEl = (r: PRow, fill = 0, scope?: string) => (isDesktop ? deskRowEl(r, scope) : rowEl(r, fill, scope))
    // The page's lists: at most PAGE_LIST_CAP rows of a list (its first, in the panel's order), PAGE_LOG_CAP of the log
    // (its latest), and a line saying how many are left out; elsewhere every row.
    // A page of the sections view caps its lists as `page` does and its log at SECTIONS_LOG_CAP.
    const logCap = isSections ? SECTIONS_LOG_CAP : PAGE_LOG_CAP
    const capped = <T,>(items: readonly T[], keep: 'first' | 'latest') => (isPage || isSectionsPage ? pageCap(items, keep === 'first' ? PAGE_LIST_CAP : logCap, keep) : { shown: [...items], more: 0 })
    const moreRow = (more: number, note = 'more'): PRow[] => (more === 0 ? [] : [{ text: `${more} ${note}`, dim: true }])
    // The look of the sections view (desktopStyle, desktopIcons): one table per section (PANEL_LOOKS), none of its colours
    // under `plain`, and none under any other desktopPaneScroll value, which draw as before.
    const panelLook = PANEL_LOOKS[isSections ? config.desktopStyle : 'plain']
    const lookOf = (id: SectionId) => panelLook.sections[id]
    // A section's box: the dim border of before, or its own border colour; its own background when it has one.
    const boxColours = (id: SectionId) => {
      const look = lookOf(id)
      return { ...(look.border === undefined ? { borderDimColor: true as const } : { borderColor: look.border }), ...(look.body === undefined ? {} : { backgroundColor: look.body }) }
    }
    // A section's title row starts on a bar of its accent when it has one (one row tall, so the row keeps its height).
    const accentBar = (id: SectionId) => {
      const accent = lookOf(id).accent
      return accent === undefined ? null : <Box key={`accent:${id}`} width={1} height={1} flexShrink={0} marginRight={1} backgroundColor={accent} />
    }
    // The shown section's title in the strip: its own background and the look's font style under a tinted look.
    const currentLook = (id: SectionId) => {
      const background = lookOf(id).current
      return background === undefined ? {} : { backgroundColor: background, ...panelLook.current }
    }
    // `[+]`, `[-]` and `[x]`: the text Buttons of before, or under desktopIcons svg (sections view only, where the surface
    // draws an Svg) the drawn icon in the section's colour, in a box one row tall: the Svg in the flow and a Button with
    // no visible label laid over it takes the press (Desktop drops a Button's children, so the Svg cannot be its label).
    const hasSvgIcons = isSections && config.desktopIcons === 'svg' && Svg !== undefined
    // The pressables' look (desktopButtons, sections view only): bare text under `plain`, else under `outline` each
    // title and icon a box of its own (buttonLook), in the hue its section takes under the desktopStyle.
    const buttons: DesktopButtons = isSections ? config.desktopButtons : 'plain'
    const chipsOf = (id: SectionId) => (buttons === 'plain' ? undefined : buttonLook(config.desktopStyle, id))
    // A chip's colours: its background, its rounded border (dim without a colour: a greyed title), its hover.
    const chipColours = (look: ChipLook) => ({
      borderStyle: 'round',
      ...(look.borderColor === undefined ? { borderDimColor: true as const } : { borderColor: look.borderColor }),
      ...(look.backgroundColor === undefined ? {} : { backgroundColor: look.backgroundColor }),
      ...(look.hover === undefined ? {} : { hover: look.hover }),
    })
    // The Button laid over a drawn icon to take its press, centred on the mark: a label of one no-break space, which
    // Desktop's padded plain Button never ends with an ellipsis (PANEL_ICON_PRESS_LABEL).
    const pressOver = (key: string, onPress: () => unknown) => (
      <Box position="absolute" top={0} left={0} right={0} bottom={0} alignItems="center" justifyContent="center">
        <Button key={key} label={PANEL_ICON_PRESS_LABEL} plain onPress={onPress} />
      </Box>
    )
    const iconButton = (icon: PanelIcon, key: string, onPress: () => unknown, id: SectionId) => {
      const chips = chipsOf(id)
      if (chips !== undefined) {
        // A rounded box one row tall (its 1 px borders inside the row: the box is border-box) and three cells wide, its
        // padding taken off (a bordered Box gets Desktop's own), holding the glyph's Button or the drawn mark under one.
        const frame = { key: `icon:${key}`, width: 3, height: 1, flexShrink: 0, overflow: 'hidden' as const, alignItems: 'center' as const, justifyContent: 'center' as const, padding: 0, ...chipColours(chips.icon) }
        if (!hasSvgIcons || Svg === undefined) {
          return (
            <Box {...frame}>
              <Button key={key} label={PANEL_ICON_GLYPH[icon]} plain onPress={onPress} />
            </Box>
          )
        }
        return (
          <Box {...frame}>
            <Svg source={panelIconSvg(icon, chips.ink, false)} alt={PANEL_ICON_TEXT[icon].alt} width={PANEL_MARK_PX} height={PANEL_MARK_PX} />
            {pressOver(key, onPress)}
          </Box>
        )
      }
      if (!hasSvgIcons || Svg === undefined) return <Button key={key} label={PANEL_ICON_TEXT[icon].label} plain dimColor onPress={onPress} />
      const look = lookOf(id)
      return (
        <Box key={`icon:${key}`} width={3} height={1} flexShrink={0} overflow="hidden" alignItems="center" justifyContent="center" hover={{ backgroundColor: look.iconHover }}>
          <Svg source={panelIconSvg(icon, look.icon)} alt={PANEL_ICON_TEXT[icon].alt} width={PANEL_ICON_PX} height={PANEL_ICON_PX} />
          {pressOver(key, onPress)}
        </Box>
      )
    }
    // A title of the strip under the outline look: a rounded box one row tall (its borders inside the row) with a
    // cell of padding a side and none above or below, holding the Button or the Text.
    const chip = (key: string, look: ChipLook, inner: ReturnType<typeof deskRowEl>) => (
      <Box key={key} height={1} flexShrink={0} overflow="hidden" alignItems="center" paddingX={1} paddingY={0} {...chipColours(look)}>
        {inner}
      </Box>
    )
    // A section of the page: its title, then its rows, each Text wrapped by the surface; a pressable row's lines are
    // Buttons (desktopLines), as a desktop Button draws its label on one line.
    const pageBlock = (id: SectionId, title: string, fixedIn: PRow[], bodyIn: PRow[]) => {
      const chars = isSections ? sectionsSplitter(columns) : desktopLineChars(columns)
      const rows = drawable([...fixedIn, ...bodyIn]).flatMap(r => (r.press === undefined ? [r] : desktopLines(r, chars, id)))
      if (id === 'sessions') drawnSessions = { rows: [...new Set(rows.flatMap(r => (r.rowIndex === undefined ? [] : [r.rowIndex])))].flatMap(i => snap.rows[i] ?? []), probedSec }
      const font = fontOf(id)
      return (
        <Box key={`page:${id}`} flexDirection="column" borderStyle="round" {...boxColours(id)}>
          {lookOf(id).accent === undefined ? (
            titleEl(title, font)
          ) : (
            <Box key={`title:${id}`} flexDirection="row" alignItems="center">
              {accentBar(id)}
              {titleEl(title, font)}
            </Box>
          )}
          {rows.map((r, i) =>
            r.press === undefined ? (
              font === undefined ? (
                <Text bold={r.bold} dimColor={r.dim} color={r.color} wrap="wrap">
                  {indented(r.text, r.indent)}
                </Text>
              ) : (
                <Text {...fontRow(r, font)} wrap="wrap">
                  {indented(r.text, r.indent)}
                </Text>
              )
            ) : (
              deskRowEl(r, r.group ?? `${id}:${i}`)
            ),
          )}
        </Box>
      )
    }
    const pagePanel = (sections: ReturnType<typeof pageBlock>[]) => <Box flexDirection="column">{sections}</Box>
    // A section's rows as the lines a fixed box of the sections view draws them (sectionsSplitter): its header lines
    // (`fixed`) and its other lines (`body`).
    const sectionLines = (id: SectionId, fixedIn: PRow[], bodyIn: PRow[]) => {
      const split = sectionsSplitter(columns)
      return { fixed: drawable(fixedIn).flatMap(r => desktopLines(r, split, id)), body: drawable(bodyIn).flatMap(r => desktopLines(r, split, id)) }
    }
    // One row of a fixed box: a Box one row tall that clips what it holds, so a line takes exactly the row it is counted
    // for whatever height Desktop gives its element (a plain Button sets its own font and line height, a Text inherits
    // the box's).
    const oneRow = (key: string, el: ReturnType<typeof deskRowEl>) => (
      <Box key={key} height={1} flexShrink={0} overflow="hidden" alignItems="center">
        {el}
      </Box>
    )
    // A fixed box of the sections view: its lines (sectionLines), each in a row of its own (oneRow), as many as its rows
    // hold (sectionFit, header lines first); a box with more ends on a `+N more` line (the log, which shows its newest
    // lines, starts on `+N more above`) and only then has `[+]` in its title row. No scroll bar: the rows take the box's
    // whole width.
    const sectionBox = (id: SectionId, title: string, fixedIn: PRow[], bodyIn: PRow[], onExpand: () => unknown, isTail = false, icon?: PanelIcon) => {
      const box = (animationBoxes ?? boxes).find(one => one.id === id) as SectionBox
      const { fixed, body } = sectionLines(id, fixedIn, bodyIn)
      const fit = sectionFit(box.height, fixed.length, body.length)
      const from = isTail ? body.length - fit.bodyShown : 0
      layout.totals[id] = { total: fixed.length + body.length, visible: Math.max(0, box.height - SECTION_BOX_CHROME), from }
      const more: PRow[] = fit.more === 0 ? [] : [{ text: `+${fit.more} more${isTail ? ' above' : ''}`, dim: true, wrap: 'truncate-end' }]
      const lines = body.slice(from, from + fit.bodyShown)
      const shown = isTail ? [...more, ...lines] : [...lines, ...more]
      if (id === 'sessions') drawnSessions = { rows: [...new Set(lines.flatMap(r => (r.rowIndex === undefined ? [] : [r.rowIndex])))].flatMap(i => snap.rows[i] ?? []), probedSec }
      const font = fontOf(id)
      return (
        <Box key={`sec:${id}`} flexDirection="column" height={box.height} overflow="hidden" borderStyle="round" {...boxColours(id)}>
          <Box flexDirection="row" height={1} flexShrink={0} overflow="hidden" alignItems="center">
            {accentBar(id)}
            <Box flexGrow={1}>{titleEl(title, font, true)}</Box>
            {(icon !== undefined || fit.more > 0) && iconButton(icon ?? 'plus', `x:${id}`, onExpand, id)}
          </Box>
          {fixed.slice(0, fit.fixedShown).map((r, i) => oneRow(`row:${id}:h${i}`, deskRowEl(r, undefined, font)))}
          {shown.map((r, i) => oneRow(`row:${id}:${i}`, deskRowEl(r, r.press === undefined ? undefined : (r.group ?? `${id}:${from + i}`), font)))}
        </Box>
      )
    }
    // The even view's gap between its boxes (desktopGap): a rowGap of half lines, none at 0. The boxes keep their heights
    // in lines; Desktop takes the gap from the room below each box's last row (a box with overflow hidden shrinks).
    const gapRows = isSections ? desktopRowGap(config.desktopGap) : 0
    const evenGap = gapRows === 0 ? {} : { rowGap: gapRows }
    // Whether a section's lines exceed its box in the even view (the three boxes, whichever section is shown now): the
    // room and width of this drawing, the section's lines as sectionBox draws them, its list uncapped.
    const evenBoxes = sectionBoxes(bodyRows, false, null)
    const overflowsEven = (id: ExpandableId) => {
      const box = evenBoxes.find(one => one.id === id) as SectionBox
      const uncapped = <T,>(items: readonly T[]) => ({ shown: [...items], more: 0 })
      const [fixedIn, bodyIn] =
        id === 'sessions' ? [[...warningRow, ...headerRows], sessionRowsOf(uncapped(snap.rows))] : id === 'queue' ? [[], queueRowsOf(uncapped)] : [[], pointRowsOf(uncapped(list ?? []))]
      const { fixed, body } = sectionLines(id, fixedIn, bodyIn)
      return sectionFit(box.height, fixed.length, body.length).more > 0
    }
    // The strip over a page of the sections view: the three section titles on the left (the one shown marked; another
    // whose lines exceed its box in the even view a Button that shows it, one whose lines fit greyed and not pressable),
    // on the right `[x]` closing an open log and `[-]` back to the boxes. A log page also ends on a row with `[-]` alone.
    const stripTitles: Record<ExpandableId, string> = { sessions: 'SESSIONS', queue: 'QUEUED WORK', points: 'OPEN POINTS' }
    // Under the outline look each title is a chip (chip, buttonLook): the shown one bold on its own colours, with no
    // brackets; another that can be shown a Button in its chip; a greyed one a dim Text in a dim-bordered chip, never
    // pressable. Wrapped titles stand desktopGap apart, as the boxes do (evenGap).
    // Under a font (desktopFont) the shown title takes the font's look for it: its colour, weight and styles, on the
    // section's own background, or on the chip's fill under outline buttons.
    const stripTitle = (id: SectionId, title: string, current: ExpandableId | 'log') => {
      const chips = chipsOf(id)
      const font = id === current ? fontOf(id) : undefined
      if (font !== undefined) {
        if (chips === undefined) {
          const background = lookOf(id).current
          return <Text {...(background === undefined ? {} : { backgroundColor: background })} {...font.current}>{`[ ${title} ]`}</Text>
        }
        return chip(`chip:${id}`, chips.current, <Text {...font.current}>{title}</Text>)
      }
      if (chips === undefined) {
        if (id === current) return <Text bold {...currentLook(id)}>{`[ ${title} ]`}</Text>
        if (id !== 'log' && overflowsEven(id)) return <Button key={`t:top:${id}`} label={title} plain onPress={showSection(id)} />
        return <Text dimColor>{title}</Text>
      }
      if (id === current) return chip(`chip:${id}`, chips.current, <Text bold>{title}</Text>)
      if (id !== 'log' && overflowsEven(id)) return chip(`chip:${id}`, chips.title, <Button key={`t:top:${id}`} label={title} plain onPress={showSection(id)} />)
      return chip(`chip:${id}`, chips.greyed, <Text dimColor>{title}</Text>)
    }
    const strip = (current: ExpandableId | 'log') => (
      <Box key="strip:top" flexDirection="row" paddingX={1} {...(buttons === 'plain' ? {} : { alignItems: 'flex-end' as const })}>
        <Box flexDirection="row" flexGrow={1} flexWrap="wrap" columnGap={1} {...evenGap}>
          {SECTION_ORDER.map(id => stripTitle(id, stripTitles[id], current))}
          {current === 'log' && stripTitle('log', 'LOG', current)}
        </Box>
        {current === 'log' && iconButton('close', 'close:top', closeOpenLog, 'log')}
        {iconButton('minus', 'c:top', collapse, current)}
      </Box>
    )
    // The page's strip, its box and a log's bottom row stand desktopGap apart, as the even view's boxes do (evenGap); the
    // page has no height of its own and scrolls natively, so the gap only lengthens it by its pixels.
    const sectionsPage = (current: ExpandableId | 'log', inner: ReturnType<typeof pageBlock>) => (
      <Box flexDirection="column" {...evenGap}>
        {strip(current)}
        {inner}
        {current === 'log' && (
          <Box key="strip:bottom" flexDirection="row" paddingX={1}>
            <Box flexGrow={1} />
            {iconButton('minus', 'c:bottom', collapse, 'log')}
          </Box>
        )}
      </Box>
    )
    const block = (id: SectionId, title: string, fixedIn: PRow[], bodyIn: PRow[], offset: number, isTail = false, isPlain = false) => {
      const box = boxes.find(one => one.id === id) as SectionBox
      // The desktop counts, shows and scrolls a section by the lines its rows take.
      const chars = desktopLineChars(columns, isPlain)
      const fixed = isDesktop ? drawable(fixedIn).flatMap(r => desktopLines(r, chars, id)) : drawable(fixedIn)
      const body = isDesktop ? drawable(bodyIn).flatMap(r => desktopLines(r, chars, id)) : drawable(bodyIn)
      const visible = Math.max(1, box.height - (isPlain ? 0 : 3) - fixed.length)
      const total = body.length
      const from = isTail ? Math.max(0, total - visible - back) : clampOffset(offset, total, visible)
      layout.totals[id] = { total, visible, from }
      const bar = scrollbar(total, visible, from)
      const shown = body.slice(from, from + visible)
      // The session rows in view, for the display tick (one line each on the terminal, two or more on the desktop).
      if (id === 'sessions') drawnSessions = { rows: [...new Set(shown.flatMap(r => (r.rowIndex === undefined ? [] : [r.rowIndex])))].flatMap(i => snap.rows[i] ?? []), probedSec }
      // The rows' column: the box's inner width less the scroll bar (no border in the compact panel).
      const fill = Math.max(1, columns - (isPlain ? 1 : 3))
      // A pressable row and its scroll-bar cell share a hover scope (a block's own when it has one), so the light
      // reaches the box's right edge as it starts at its left one; the cell lit at full strength, as the row is.
      const scopes = shown.map((r, i) => (r.press === undefined ? undefined : (r.group ?? `${id}:${from + i}`)))
      const rows = (
        <Box flexDirection="row" height={visible}>
          <Box flexDirection="column" flexGrow={1}>
            {shown.map((r, i) => anyRowEl(r, fill, scopes[i]))}
          </Box>
          {hasSlider && Client !== undefined && total > visible ? (
            <Client key={`bar:${id}`} module="./slider.ts" props={{ id, total, visible, from }} width={1} height={visible} />
          ) : (
            <Box flexDirection="column" width={1}>
              {bar.map((ch, i) => (
                <Text dimColor hover={scopes[i] === undefined ? undefined : { scope: scopes[i], inverse: true, dimColor: false }}>
                  {ch}
                </Text>
              ))}
            </Box>
          )}
        </Box>
      )
      // Compact (inline) panel: no border and no title, the tab strip names the box; every row counts.
      if (isPlain) {
        return (
          <Box flexDirection="column" height={box.height} overflow="hidden">
            {fixed.map(r => anyRowEl(r))}
            {rows}
          </Box>
        )
      }
      return (
        <Box flexDirection="column" height={box.height} overflow="hidden" borderStyle="round" borderDimColor>
          <Box flexDirection="row">
            <Box flexGrow={1}>
              <Text bold>{title}</Text>
            </Box>
            {id !== 'log' && <Button key={`x:${id}`} label={expandedId === id ? '[-]' : '[+]'} plain dimColor onPress={expand(id)} />}
            {hasButtons && stepButtons(id)}
          </Box>
          {fixed.map(r => anyRowEl(r))}
          {rows}
        </Box>
      )
    }
    // The rows of each list from the part of it a view draws (capped, or every item for the even view's overflow test).
    type Shown<T> = { shown: T[]; more: number }
    // The in-session agents first, a line each: they are few, and a long list of workers would push them out of the box.
    const agentLines: PRow[] = agentRows.map(text => (isDesktop ? { text } : { text: `  ${text.length > width - 2 ? `${text.slice(0, width - 3)}\u2026` : text}` }))
    const sessionRowsOf = (sessionsShown: Shown<(typeof snap.rows)[number]>): PRow[] => snap.rows.length === 0 ? [...agentLines, { text: 'No workers in the registry.', dim: true }] : [...agentLines, ...sessionsShown.shown.flatMap((row, rowIndex) => {
      const sid = row.sid
      const isSelected = sid !== undefined && sid === sel
      const color = row.status === 'dead' || row.status === 'orphan' ? ('warning' as const) : undefined
      if (isDesktop) {
        // The title is the line pressed (Buttons, a line each); the cells follow on lines of their own.
        const [title, cells] = desktopRowLines(row, clock)
        const head: PRow = sid === undefined ? { text: title, dim: row.status === 'done', color, rowIndex } : { text: (isSelected ? '\u25B8 ' : '') + title, key: `s:${sid}`, press: toggle(sid), dim: row.status === 'done', rowIndex, hang: isSelected ? 2 : 0 }
        return [head, { text: cells, dim: true, rowIndex }]
      }
      const text = (isSelected ? '\u25B8 ' : '  ') + formatRow(row, width - 2, widths, clock)
      if (sid === undefined) return [{ text, dim: row.status === 'done', color, rowIndex }]
      return [{ text, key: `s:${sid}`, press: toggle(sid), dim: row.status === 'done', rowIndex }]
    }), ...moreRow(sessionsShown.more)]
    const sessionRows = sessionRowsOf(capped(snap.rows, 'first'))
    const pick = (id: 'sessions' | 'queue' | 'points') =>
      inert(async () => {
        await update($, tab, () => id)
        await update($, selected, () => null)
      })
    const queueCount = queue?.length ?? 0
    const pointCount = list?.length ?? 0
    const tabButton = (id: 'sessions' | 'queue' | 'points', label: string) => (
      <Button key={`tab:${id}`} label={activeId === id || (isLogOpen && id === 'sessions') ? `[ ${label} ]` : `  ${label}  `} plain dimColor={!(activeId === id || (isLogOpen && id === 'sessions'))} onPress={pick(id)} />
    )
    const compactView = (inner: ReturnType<typeof block>) => (
      <Box flexDirection="column" height={bodyRows} overflow="hidden">
        <Box flexDirection="row">
          {tabButton('sessions', `Sessions ${snap.rows.length}`)}
          {tabButton('queue', `Queued ${queueCount}`)}
          {tabButton('points', `Open points ${pointCount}`)}
          {hasButtons && stepButtons(activeId)}
        </Box>
        {inner}
      </Box>
    )
    // The panel between its spare rows on the desktop (none on the terminal, or in a room too small for the boxes); the
    // sections are drawn by then, so a strategy that wants the rows only while a section has more rows than it shows knows.
    const framed = (panel: ReturnType<typeof block>) => {
      const spare = isFitting ? desktopSpareRows(scrollMode, isAnyOverflowing(layout.totals)) : 0
      layout.spare = spare
      if (spare > 0 && e.props.scroll.offset !== spare) parkWindow($)
      return spare === 0 ? (
        panel
      ) : (
        <Box flexDirection="column" height={bodyRows + 2 * spare}>
          <Box height={spare} />
          {panel}
          <Box height={spare} />
        </Box>
      )
    }
    const warningRow: PRow[] =
      snap.error === undefined ? [] : isDesktop ? [{ text: `! session-control: ${snap.error}`, dim: false, wrap: 'truncate-end' }] : [{ text: wrapText(`! session-control: ${snap.error}`, width)[0] ?? '', dim: false }]
    const headerRows: PRow[] = isDesktop ? DESKTOP_HEADER.map(text => ({ text, dim: true })) : [{ text: '  ' + formatHeader(width - 2, widths), dim: true }]
    const sessionsBlock = (isPlain = false) => block('sessions', 'SESSIONS', [...warningRow, ...headerRows], sessionRows, offs.sessions, false, isPlain)
    const sessionsPage = () => pageBlock('sessions', 'SESSIONS', [...warningRow, ...headerRows], sessionRows)
    // The queued work as one row per project group (queueGroups), each `<project> (<tasks>)`; the open group (one at a
    // time, groupOpen) marked and bold as a selected open point, its tasks under it as the bullets of before, indented two
    // blanks further. `cap` keeps a view's part of a list (the groups, and the open group's tasks): capped or every item.
    const queueRowsOf = (cap: <T>(items: readonly T[]) => Shown<T>): PRow[] => {
      if (queue === null) return [{ text: 'task queue unreadable.', dim: true }]
      if (queue.length === 0) return [{ text: 'none', dim: true }]
      const groupsShown = cap(queueGroups(queue))
      return [
        ...groupsShown.shown.flatMap(group => {
          const id = groupKey(group.project)
          const press = toggleGroup(group.project)
          const label = groupLabel(group)
          if (group.project !== groupOpen) {
            if (isDesktop) return [{ text: label, key: `q:${id}:0`, press }]
            const row = `  ${label}`
            return [{ text: row.length > width ? row.slice(0, width - 1) + '\u2026' : row, key: `q:${id}:0`, press }]
          }
          const tasks = cap(group.tasks)
          if (isDesktop) {
            return [
              { text: `\u25B8 ${label}`, key: `q:${id}:t:0`, group: `q:${id}:t`, press, bold: true, hang: 2 },
              ...tasks.shown.map(task => ({ text: '\u2022 ' + task.title, hang: 2, indent: 2 })),
              ...moreRow(tasks.more).map(r => ({ ...r, indent: 2 })),
            ]
          }
          // Rows of one block share a hover scope: hovering any line of the group's title lights them together.
          const lines: PRow[] = []
          wrapText(label, width - 2).forEach((text, i) => lines.push({ text: (i === 0 ? '\u25B8 ' : '  ') + text, key: `q:${id}:t:${i}`, group: `q:${id}:t`, press, bold: true }))
          for (const task of tasks.shown) wrapText(task.title, width - 6).forEach((text, i) => lines.push({ text: (i === 0 ? '    \u2022 ' : '      ') + text }))
          return [...lines, ...moreRow(tasks.more).map(r => ({ ...r, text: '    ' + r.text }))]
        }),
        ...moreRow(groupsShown.more),
      ]
    }
    const pointRowsOf = (pointsShown: Shown<NonNullable<typeof list>[number]>): PRow[] =>
      list === null
        ? [{ text: 'open points unreadable.', dim: true }]
        : list.length === 0
          ? [{ text: 'none', dim: true }]
          : [...pointsShown.shown.flatMap((point, index) => {
              const id = point.id || String(index)
              const press = togglePoint(point.id)
              if (point.id === '' || point.id !== pointSel) {
                if (isDesktop) return [{ text: `${index + 1}. ${point.title}`, key: `p:${id}:0`, press }]
                const row = `  ${index + 1}. ${point.title}`
                return [{ text: row.length > width ? row.slice(0, width - 1) + '\u2026' : row, key: `p:${id}:0`, press }]
              }
              if (isDesktop) {
                return [
                  { text: `\u25B8 ${index + 1}. ${point.title}`, key: `p:${id}:t:0`, group: `p:${id}:t`, press, bold: true, hang: 2 },
                  ...(point.detail === '' ? [] : [{ text: point.detail, dim: true }]),
                  ...(point.recommendation === '' ? [] : [{ text: 'Recommendation: ' + point.recommendation, dim: true }]),
                ]
              }
              // Rows of one block share a hover scope: hovering any row lights every row of the block together.
              const lines: PRow[] = []
              wrapText(`${index + 1}. ${point.title}`, width - 2).forEach((text, i) =>
                lines.push({ text: (i === 0 ? '\u25B8 ' : '  ') + text, key: `p:${id}:t:${i}`, group: `p:${id}:t`, press, bold: true }),
              )
              const body = [
                ...(point.detail === '' ? [] : wrapText(point.detail, width - 4)),
                ...(point.recommendation === '' ? [] : wrapText('Recommendation: ' + point.recommendation, width - 4)),
              ]
              body.forEach(text => lines.push({ text: '    ' + text, dim: true }))
              return lines
            }), ...moreRow(pointsShown.more)]
    const queueRows = queueRowsOf(<T,>(items: readonly T[]) => capped(items, 'first'))
    const pointRows = pointRowsOf(capped(list ?? [], 'first'))
    if (isLogOpen && view !== null) {
      // The desktop ends each log line at its own width: one row per line, so the newest lines stay in the box.
      const logShown = capped(view.lines, 'latest')
      // Each line and the title as drawn (drawable), before the terminal wraps a line: a transcript holds NUL bytes and
      // escape sequences.
      const logTitle = `LOG ${plainText(view.title)}`
      const logRows: PRow[] = [...moreRow(logShown.more, 'more above'), ...logShown.shown.flatMap(raw => {
        const line = plainText(raw)
        const dim = line.startsWith('  <') || line.startsWith('>')
        if (isDesktop) return [{ text: line, dim, wrap: 'truncate-end' as const }]
        const wrapped = wrapLogLine(line, width).slice(0, 2)
        return wrapped.map(text => ({ text, dim }))
      })]
      if (logRows.length === 0) logRows.push({ text: 'Waiting for output.', dim: true })
      if (isPage) return pagePanel([sessionsPage(), pageBlock('log', logTitle, [], logRows)])
      if (isSections) {
        if (isSectionsPage) return sectionsPage('log', pageBlock('log', logTitle, [], logRows))
        return framed(
          <Box flexDirection="column" height={bodyRows} overflow="hidden" {...evenGap}>
            {sectionBox('sessions', 'SESSIONS', [...warningRow, ...headerRows], sessionRows, showSection('sessions'))}
            {sectionBox('log', logTitle, [], logRows, showLogPage, true)}
          </Box>,
        )
      }
      if (isCompact) return framed(compactView(block('log', logTitle, [], logRows, 0, true, true)))
      return framed(
        <Box flexDirection="column" height={bodyRows} overflow="hidden">
          {sessionsBlock()}
          {block('log', logTitle, [], logRows, 0, true)}
        </Box>,
      )
    }
    if (isPage) return pagePanel([sessionsPage(), pageBlock('queue', 'QUEUED WORK', [], queueRows), pageBlock('points', 'OPEN POINTS', [], pointRows)])
    if (isSections) {
      // A step of the animation: the boxes of animatedBoxes, the growing one with `[-]` while it expands (back to the
      // three boxes) and `[+]` while it collapses (back to its page), the others as the even view draws them.
      if (animationDrawn !== null && animationBoxes !== undefined) {
        const isGrowing = (id: ExpandableId) => id === animationDrawn.id
        const pressOf = (id: ExpandableId) => (isGrowing(id) && animationDrawn.dir === 1 ? collapse : showSection(id))
        const iconOf = (id: ExpandableId): PanelIcon | undefined => (!isGrowing(id) ? undefined : animationDrawn.dir === 1 ? 'minus' : 'plus')
        const stepBoxes: Record<ExpandableId, () => ReturnType<typeof sectionBox>> = {
          sessions: () => sectionBox('sessions', 'SESSIONS', [...warningRow, ...headerRows], sessionRows, pressOf('sessions'), false, iconOf('sessions')),
          queue: () => sectionBox('queue', 'QUEUED WORK', [], queueRows, pressOf('queue'), false, iconOf('queue')),
          points: () => sectionBox('points', 'OPEN POINTS', [], pointRows, pressOf('points'), false, iconOf('points')),
        }
        return framed(
          <Box flexDirection="column" height={bodyRows} overflow="hidden" {...evenGap}>
            {animationBoxes.map(one => stepBoxes[one.id as ExpandableId]())}
          </Box>,
        )
      }
      if (sectionsShown === 'sessions') return sectionsPage('sessions', sessionsPage())
      if (sectionsShown === 'queue') return sectionsPage('queue', pageBlock('queue', 'QUEUED WORK', [], queueRows))
      if (sectionsShown === 'points') return sectionsPage('points', pageBlock('points', 'OPEN POINTS', [], pointRows))
      return framed(
        <Box flexDirection="column" height={bodyRows} overflow="hidden" {...evenGap}>
          {sectionBox('sessions', 'SESSIONS', [...warningRow, ...headerRows], sessionRows, showSection('sessions'))}
          {sectionBox('queue', 'QUEUED WORK', [], queueRows, showSection('queue'))}
          {sectionBox('points', 'OPEN POINTS', [], pointRows, showSection('points'))}
        </Box>,
      )
    }
    if (isCompact) {
      return framed(
        compactView(
          activeId === 'queue'
            ? block('queue', 'QUEUED WORK', [], queueRows, offs.queue, false, true)
            : activeId === 'points'
              ? block('points', 'OPEN POINTS', [], pointRows, offs.points, false, true)
              : sessionsBlock(true),
        ),
      )
    }
    const sections: Record<ExpandableId, () => ReturnType<typeof block>> = {
      sessions: () => sessionsBlock(),
      queue: () => block('queue', 'QUEUED WORK', [], queueRows, offs.queue),
      points: () => block('points', 'OPEN POINTS', [], pointRows, offs.points),
    }
    const titles: Record<ExpandableId, string> = { sessions: 'SESSIONS', queue: 'QUEUED WORK', points: 'OPEN POINTS' }
    // A collapsed section while another is expanded: one row, its title and its icon in the columns the box draws them.
    const header = (id: ExpandableId) => (
      <Box key={`h:${id}`} flexDirection="row" height={1} paddingX={1}>
        <Box flexGrow={1}>
          <Text bold>{titles[id]}</Text>
        </Box>
        <Button key={`x:${id}`} label="[+]" plain dimColor onPress={expand(id)} />
      </Box>
    )
    return framed(
      <Box flexDirection="column" height={bodyRows} overflow="hidden">
        {boxes.map(one => (one.isHeader === true ? header(one.id as ExpandableId) : sections[one.id as ExpandableId]()))}
      </Box>,
    )
  })
}
