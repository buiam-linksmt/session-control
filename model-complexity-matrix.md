# Task-complexity-to-model matrix

Reference for the session orchestrator's model/effort dispatch decision when launching a worker.
`session_control/CLAUDE.md` owns the procedure; this file is the lookup table.

## The matrix

Model and effort are **two independent axes**, not one derived from the other. Model answers "how
much raw capability/context/cost-tier does this task's *scope* need" — effort answers "how much
deliberation does correctness on *this specific task* benefit from," regardless of which model
runs it. A big-context endurance run can still be mechanical per turn (`fable` + `medium`); a
single narrow question can still be worth maximum deliberation on a cheap model (`sonnet` +
`max`). Pick a row and a column independently — don't default to reading one off the other.

**Pass the full model id, never the alias.** `opus` and `sonnet` resolve by the Claude Code version
that runs the worker: on 2026-12-22 the host CLI (2.1.352) resolved `opus` to `claude-opus-5-5`, the
CLI inside a devcontainer (2.1.355) to `claude-opus-5-6`; the same host CLI ran both
`claude-opus-5-6` and `claude-sonnet-5-6` when given the id. A resume keeps the model its entry records.

**Model axis — what determines the row:**
- `claude-haiku-5-5` — the answer comes from a command, not judgement; a wrong answer is caught
  immediately by the same tool that produced it. Build/test re-runs, `find`/`grep` inventories,
  container/port liveness checks, byte-identical propagation across repos, `CURRENT STATUS`
  file listings.
- `claude-sonnet-5-6` (Sonnet 5.6: 1M context, $2/$10) — target shape given in advance (schema, sibling file, stated criterion); correctness
  checkable without understanding the wider system. A dashboard panel from a named metric, an
  OTTL/CEL block following existing statements, a test mirroring an existing test, a single-file
  change with a stated acceptance criterion.
- `claude-opus-5-6` — must stay consistent across places the worker has to find for itself (call sites, a
  patch series, a worktree reconciled with its source). Rewriting call sites to a new signature,
  porting an already-merged fix into a worktree after its source moved, a refactor that must find
  every consumer. Also: why a count doesn't reconcile, why a field captures nothing, why a
  resume/hang has no visible cause, whether a symptom reproduced elsewhere is actually confirming
  evidence — diagnosis work is Opus's row regardless of file count, just pushed to `xhigh`/`max`.
  **Updated 2026-12-22: Opus 5.6** — 1M context, 128K output, $4/$20, cache reads $0.20, the
  price of Opus 5.5 (still served as `claude-opus-5-5`). Fable 5.2 costs twice as much ($8/$40):
  its row is endurance/context-survival and final-word work, not general capability — don't reach
  for Fable on capability grounds alone.
- `claude-fable-5-2` (Fable 5.2) — the run spans hours, must survive its own context filling up, or is the final word on
  something costly; chosen for endurance/context/frontier ceiling, not necessarily per-turn depth.
  A whole-lab convergence pass, a security-relevant number needing adversarial verification, a run
  expected to hit the usage limit and resume. A skill-under-test run is `claude-opus-5-6` at
  `medium` on a small sample project; Fable only when the user asks for a run on a large real
  project. Measured 2026-12-23/25: a Fable `high` skill test on a 15-component project used a full
  5-hour window in about 80 minutes, about 11% of the week per window.

**Effort axis — what determines the column, independent of model:**
- unset/`low` — default reasoning is enough; extra deliberation buys nothing on a mechanical or
  directly-matched-shape task.
- `medium` — some judgement, not high-stakes; a task holding a plan across many turns but where
  each individual step is fairly mechanical once oriented.
- `high` — real hypothesis-forming needed, not yet at the "gets acted on as fact" stakes.
- `xhigh` — holding a plan across many tool calls where an incomplete job looks identical to a
  complete one until something breaks, and a diagnosis. It was the documented sweet spot of the
  previous generation; for Opus 5.6 and Sonnet 5.6 Anthropic's documented starting point is
  `medium`, for Fable 5.2 `high`, going higher only where it pays (updated 2026-12-22). The
  defaults below sit one step above those starting points at most; they are not measured on this
  workspace's own runs.
- `max` — correctness matters more than cost: a consequential claim about to be relayed as fact, a
  root-cause hunt already burned by one wrong hypothesis, the final word on something costly.

| Model ↓ / Effort → | unset / low | medium | high | xhigh | max |
|---|---|---|---|---|---|
| `claude-haiku-5-5` | **default.** Build/test re-run, inventory sweep, port liveness check. | — | — | — | rare — if this seems needed, the task probably belongs on Opus's row instead |
| `claude-sonnet-5-6` | **default.** Schema-bound single-file authoring, a test mirroring an existing test. | A bounded task with real but modest judgement — choosing between two already-scoped implementation options. | Sonnet-fallback-on-overload work that would normally be on Opus's row, downgraded on Opus overload; an independent read-only checker. | Sustained plan-holding on a schema-bound task that runs many turns (rare — usually signals it's actually T2). | A narrow, well-scoped, high-stakes check where the *scope* doesn't need Opus — e.g. independently re-verifying one specific claimed fact or number, not a broad investigation. |
| `claude-opus-5-6` | — | An endurance-shaped task cut down to fit T2 (needs Opus's breadth, not extra deliberation per step); a skill-under-test run on a small sample project. | **default.** Multi-file/cross-repo consistency work, a worktree resync, a project's long-lived session. | A diagnosis; sustained work where an incomplete job looks identical to a complete one. | Consequential-claim verification; a T3 root-cause hunt already burned by a wrong hypothesis. |
| `claude-fable-5-2` | — | A long-horizon/endurance run (hours, huge context, survives compaction) whose per-turn reasoning is actually repetitive once oriented — Fable chosen for stamina/context, not depth. | **default.** Whole-lab convergence pass. | A frontier-grade task that isn't yet the final word on something costly. | Adversarial verification at the highest stakes, the final word on something costly. |

Model-axis activation is by the task's **weakest** property: a one-file edit whose correctness
can't be checked mechanically needs Opus's row, not Haiku's, regardless of file count.

**Effort goes through `launch_worker`'s `effort`**, which sets `CLAUDE_CODE_EFFORT_LEVEL` for the worker (the CLI's
`--effort` flag does not reliably take hold). A fresh launch needs a value: the unset/low column is `low`.

**Standing overrides, outrank any cell above:**
- Usage headroom decides the launch, not the matrix (CLAUDE.md, Launch).
- Opus returning overload errors drops Opus-row work to `claude-sonnet-5-6` at the same effort level where
  reasonable (`sonnet-fallback-on-overload` memory) — check `overloaded_error` count in recent
  transcripts before switching blind.
