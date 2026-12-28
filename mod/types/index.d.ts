// session-control's PluginState contract: the values the /session-control pane
// draw from. Self-contained: no import, no reference.

/** One registry entry as read (unknown fields kept, typed loosely). */
export type SessionEntry = {
  title?: string
  session_id?: string
  config_dir?: string
  /** The worker's pid on the host while it runs (what /proc is checked by); dropped when its completion is harvested. */
  pid?: number
  /**
   * The pid the worker has inside its own pid namespace (a worker inside a container), beside `pid`: its sessions file
   * is `<config_dir>/sessions/<ns_pid>.json`. Absent for a worker on the host; dropped with `pid`.
   */
  ns_pid?: number
  /**
   * The devcontainer the worker runs in (launch_worker's devcontainer_workspace and devcontainer_config): the host
   * path of the workspace folder the container was started for, and of its devcontainer configuration file. A resume
   * runs in the same one. Absent for a worker on the host.
   */
  devcontainer?: { workspace: string; config: string }
  model?: string
  effort?: string
  cwd?: string
  reported?: boolean
  result_file?: string
  err_file?: string
  /** Session name given with -n; other sessions message the worker by it. */
  name?: string
  /** The worker's messaging socket (messagingSocketPath of its sessions file), valid while its pid lives; null after a resume whose file had none. */
  socket_path?: string | null
  /** When the launch started the current run (epoch seconds); a resume sets the new run's. Absent in older entries. */
  started_at?: number
  /** When the mod harvested the run's completion (epoch seconds); a resume drops it. */
  ended_at?: number
  /** The session's total cost before the current run, from the outcome of the run before it; absent or null for a first run and when that outcome had no cost. */
  cost_before_usd?: number | null
  /** The prompt file the mod wrote for the run (an inline prompt, or one it extended), in the runs directory; absent when the launch used the orchestrator's file as it was. */
  prompt_file?: string
  /** The agreed-decisions.md section the launch appended to the prompt. */
  section?: string
  [field: string]: unknown
}

export type SessionRowStatus = 'alive' | 'dead' | 'orphan' | 'unreported' | 'queued' | 'done'

export type SessionOutcomeKind = 'clean' | 'limit' | 'login' | 'killed' | 'chatter' | 'error'

export type SessionOutcome = {
  kind: SessionOutcomeKind
  /** One line for a toast or the model. */
  summary: string
  costUsd?: number
  sessionId?: string
}

export type SessionRow = {
  title: string
  /** Full session id; absent for a row with none (queued, orphan). */
  sid?: string
  sid8: string
  model: string
  effort: string
  configDir: string
  status: SessionRowStatus
  pid?: number
  /** Seconds the process had run at the probe (alive and orphan rows). */
  elapsedSec?: number
  /** The entry's `started_at` (epoch seconds), when it has one. */
  startedAt?: number
  /** The entry's `ended_at` (epoch seconds), when it has one. */
  endedAt?: number
  /** Seconds since the newest transcript write. */
  transcriptAgeSec?: number
  costUsd?: number
}

export type SessionSnapshot = {
  /** Epoch ms of the gather. */
  at: number
  rows: SessionRow[]
  /** Set when the gather itself failed (registry unreadable, /proc probe failed). */
  error?: string
}

/** What an in-session agent used, as its tool result or its task notification gives it; a figure not given is absent. */
export type AgentUsage = { tokens?: number; toolUses?: number; durationMs?: number }

/** An in-session agent (agents.ts): `gone` once the turn that received its result has ended; the panel then leaves it out. */
export type AgentRow = { id: string; name?: string; description: string; state: 'running' | 'returned' | 'gone'; usage?: AgentUsage }

/**
 * One step of a section's expand or collapse animation (desktopAnimation): the section, the frame drawn (`step` of
 * `steps`, 0 the three even boxes and `steps` the page, neither drawn as a step) and the way it runs (1 expanding, -1
 * collapsing).
 */
export type SectionAnimation = { id: 'sessions' | 'queue' | 'points'; step: number; steps: number; dir: 1 | -1 }

declare module 'claude-code' {
  interface PluginState {
    'session-control': {
      snapshot: SessionSnapshot | null
      /** The display clock of the elapsed column (epoch seconds), moved on by the one-second tick while the panel is shown; 0 before the first tick. */
      now: number
      /** The orchestrator directory an earlier load of this session turned the board on for, kept across a hot reload (which starts again from the session's current directory); '' while none did. */
      boardDir: string
      /** Completion lines not yet handed to the model. */
      pendingNotes: string[]
      /** Notice lines (`session-control notice: <kind>: ...`) not yet handed to the model; the next prompt of any origin carries them. */
      pendingNotices: string[]
      /**
       * The loaded-mod drift band's line (drift.ts) while the loaded mod differs from the source mod folder, per surface:
       * `desktopText` drawn on the desktop, `text` everywhere else; null when they match or nothing could be compared.
       */
      drift: { text: string; desktopText: string } | null
      /** The agents the orchestrator's main loop started in this session (agents.ts), oldest first. */
      agents: AgentRow[]
      /** The watched worker's recent readable transcript lines, with the session id they were read for; null before a watch. */
      watch: { sid: string; title: string; lines: string[] } | null
      /** The box shown in the compact (inline) panel. */
      tab: string
      /** Rows each scrollable box of the panel is scrolled down from its top. */
      offsets: { sessions: number; queue: number; points: number }
      /** Lines scrolled back from the newest in the output box (0 follows the newest). */
      boxBack: number
      /** Id of the open point whose description is open in the panel; null when none. */
      selectedPoint: string | null
      /** The tasks of the task queue file whose status is `queued`, each with the project it is grouped under; null when unreadable. */
      queued: { title: string; project: string }[] | null
      /** The project whose queue group is open in the panel (its tasks listed under it); null when every group is collapsed. */
      expandedGroup: string | null
      /** Session id whose output box is open in the panel; null when none. */
      selected: string | null
      /** Section a header icon expanded to the whole docked panel; null shows the three boxes. */
      expanded: 'sessions' | 'queue' | 'points' | null
      /** The open log drawn alone as a page the body scrolls (desktopPaneScroll sections); false: its box under the sessions. */
      logPage: boolean
      /** The step of the expand or collapse animation the `sections` view draws (desktopAnimation); null: none runs. */
      animation: SectionAnimation | null
      /** What the desktopPreview `animate` loop draws now: the section expanded and the step of its animation, if any. */
      previewLoop: { expanded: 'sessions' | 'queue' | 'points' | null; animation: SectionAnimation | null }
      /** Tasks sent to peers; an entry is acknowledged once a peer reply arrives. */
      ledger: { to: string; at: number; excerpt: string; isAcked: boolean }[]
      /** Open, not held points of open-points.json; null when unreadable. */
      points: { id: string; title: string; detail: string; recommendation: string }[] | null
    }
  }
}
