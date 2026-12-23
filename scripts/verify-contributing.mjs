#!/usr/bin/env node
// M138b (`M136a-02`) — the gate set of this repo, held to the workflow that decides its merges.
//
// The sibling of `testFlow/scripts/verify-contributing.test.mjs`, and the same mechanism: `ci.yml`
// is authoritative because it is the thing that decides whether a merge is allowed, and
// `CONTRIBUTING.md` is prose checked against it. **Every `run:` command in every workflow is
// classified** as `gate` / `setup` / `ci-only` with a written reason, and a command matching no
// entry FAILS. That is the property that catches a gate arriving unannounced — which is not a
// hypothetical here: `npm run verify:external-targets` arrived in this file's own job two days
// before this milestone, and the plan being written at the time to enumerate the gate set did not
// know about it.
//
// A PLAIN SCRIPT RATHER THAN A TEST, because this repo has no test runner for `scripts/`: its
// `npm test` is `tflw run` — a suite of `.tflw` files against a running Docker stack, which is a
// different thing entirely. So this runs as a step in `acceptance-check`, beside
// `verify-external-targets.mjs`, which is the same shape: static, no Docker, no `.env`, no
// Playwright, seconds.
//
// AND IT RUNS THERE FOR A SECOND REASON. `acceptance-check` is **the only job that checks out both
// repositories** (it packs tflw to refresh the dependency), so it is the one place in either repo
// where a claim about the sibling can actually be verified. That is what the last check below does:
// tflw's `CONTRIBUTING.md` points here for the cross-repo diagnostic-code pair, and this asserts the
// pointer resolves and that the section it points at exists.
//
// **NO SKIP-IF-ABSENT.** If the sibling checkout is missing, this fails. A guard that passes when
// the thing it guards is not there is `M131-03`'s "green about nothing", and it is refused. The
// consequence is deliberate and is the merge order: **tflw merges first**, then this repo, chained
// (`D511`). Between the two merges this repo's `main` is red, which is the same accepted window a
// new `TF0xx` code opens and the reason the two PRs are one unit of work.
//
// WHAT IT DOES NOT CHECK: the prose. A gate's *command string* must appear in `CONTRIBUTING.md`
// exactly; the sentence explaining it is not read, and a gate whose condition lives in YAML rather
// than in its command text is required to carry a footnote marker, not a particular wording.
// Checking sentences for keywords cannot tell a claim from a citation.

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));
const WORKFLOW_DIR = join(repoRoot, '.github', 'workflows');

/**
 * Every `run:` command in every workflow, and what a contributor is supposed to do about it.
 *
 * Keyed by `(workflow, job, cmd)` — class is a property of the **step**, not of the command. The
 * sibling repo has `npm run build` as a gate in one job and setup in another; here the same point is
 * made by `npm ci`, which appears in three jobs and is setup in all of them, and by `npm test`,
 * which is a gate **inside `apiV2/`** and is not the same command as this repo's root `npm test`
 * (that one is `tflw run` and is reached through the regression sweep, never on its own).
 */
const CLASSIFIED = [
  // --- job `apiv2` — one multi-line block, three commands, two classes ---------------------------
  { wf: 'ci.yml', job: 'apiv2', cmd: 'npm ci', name: 'apiV2 lint', class: 'setup', why: 'apiV2 has its own dependency tree; this block runs with `working-directory: apiV2`' },
  {
    wf: 'ci.yml',
    job: 'apiv2',
    cmd: 'npm run lint',
    name: 'apiV2 lint',
    class: 'gate',
    local: 'npm --prefix apiV2 run lint',
    why: 'eslint over the NestJS target app. The local form names the directory explicitly because this repo\'s root has no `lint` at all. **No `--fix`** as of `M141`/`D538` — an autofixing linter only fails on the unfixable subset, so the job was reporting on a tree it had just rewritten (`M141-01`). This job had a third command, `npm test`, until the same change: it was `jest --passWithNoTests` over a tree with no test files (`M138b-01`), and it was DELETED rather than filled in, because apiV2 is a dogfood target meant to keep changing shape',
  },

  // --- job `acceptance-check` — static, both trees checked out ------------------------------------
  { wf: 'ci.yml', job: 'acceptance-check', cmd: 'npm ci', name: 'Install tflw workspace deps', class: 'setup', why: 'installs the tflw monorepo\'s dev deps so `npm pack` can rebuild what refresh-tflw packs' },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run refresh-tflw',
    name: 'Refresh tflw from the checked-out build',
    class: 'setup',
    why: 'packs ../testFlow/packages/cli and installs the tarball — this repo dogfoods tflw\'s live main, unpinned on purpose. Also this repo\'s own dependency install; there is nothing else in package.json',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run check:acceptance',
    name: 'Check every acceptance corpus parses against current tflw',
    class: 'gate',
    local: 'npm run check:acceptance',
    why: 'every tflw-acceptance/ corpus still parses. That tree is excluded from bare discovery, so before this existed nothing checked it and two checker tightenings silently un-parsed 10 of 12 files across four milestones',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:journeys',
    name: 'Every browser statement has its journeys',
    class: 'gate',
    local: 'npm run verify:journeys',
    why: "`S-3b`/`S-3c` (tflw `M239` arc, decisions 16 and 17). Every browser statement is used by at least three journeys under `tests/` and every workload shape by one, counted through action calls, and CONSTRUCTS.md's `## Journeys` table says how many. A journey removed below a floor is red; a count that moves is a table diff (`--write`). Static, milliseconds",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:fmt',
    name: 'The corpus is formatted',
    class: 'gate',
    local: 'npm run verify:fmt',
    why: "`M191` (tflw `D997`). `tflw fmt --check` over every tracked `.tflw` here — `tests/`, `tflw-acceptance/`, `shared/` — against the vendored build, which is the formatter this corpus has to satisfy. The round-trip claim (same tokens, same indent structure, same comments) is tflw's and is held by tflw's own `verify:fmt-roundtrip`; this gate asserts only that the corpus IS formatted, so a hand edit that drifts from the rule goes red here. `--check` only, never in place (`M141-01`). `tests/.checkonly/` is excluded by name: ten of its sixty fixtures exist so as not to lex, and the other fifty are `verify-check-diagnostics.mjs`'s inputs, whose bytes are the test. Seconds, no Docker",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:external-targets',
    name: 'Every external target is declared and fenced',
    class: 'gate',
    local: 'npm run verify:external-targets',
    why: 'the one host this repo does not own stays fenced, and a NEW external target fails until somebody writes down what it is for. **This is the gate that arrived while the plan enumerating the gate set was being written**, and not knowing about it is why this table exists',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:perf-parity',
    name: 'The perf ladder\'s runners agree, and every host is ours',
    class: 'gate',
    local: 'npm run verify:perf-parity',
    why: 'the perf ladder\'s three runners agree on the fixture values, every rung is rostered, and every host a load generator points at is ours — the last of which nothing asserted before, because the gate above walks `tflw.config` roots and k6/Artillery files can never hold one',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:perf-baseline',
    name: 'The perf baseline covers every comparable rung',
    class: 'gate',
    local: 'npm run verify:perf-baseline',
    why: 'the perf regression baseline still covers every rung that has a co-runner, and declares no band so wide it cannot fail. The comparison itself runs on the box inside the scheduled run — but a rung quietly dropping out of the baseline is a document defect, and from the outside it reads exactly like a rung with no regressions',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:grader-reachability',
    name: 'Every grader in scripts/ is reachable from something that runs',
    class: 'gate',
    local: 'npm run verify:grader-reachability',
    why: '`M163-01`/`D828` — the audit that found `verify-screenshot-step.mjs` asserting four known answers with zero callers was a hand pass, and three earlier instances of the same shape were each found by somebody who happened to be editing that file for another reason. A contributor gate rather than ci-only because the failure it catches is *created* locally, in the same edit that adds a script: the cheapest moment to be told is before the push, and it costs one node start with no stack and no sibling checkout',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:grader-reachability:self-test',
    name: "The reachability gate's own controls fire on the input they exist for",
    class: 'gate',
    local: 'npm run verify:grader-reachability:self-test',
    why: '`M172e`\'s rule for a gate that is green the day it lands: the unreachable set and the declared `EXEMPT` set are the same three files, so the real run cannot go red today and a permanent green is later read as an argument for deletion. These seven controls are the proof it can refuse — including the two directions of the hand list (`D895`), an entry naming a file that does not exist and an exemption that has become stale',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:sibling-pin-landed',
    name: 'The commit tflw pins actually landed here',
    class: 'ci-only',
    why: '`M179c` (`D915`/`D917`/`D918`) — and the FIRST `ci-only` in this table, on the exact inverse of the argument `verify:build-provenance:self-test` makes above. That one is a contributor gate because the contributor is the only person who can be in the states it covers; this one is ci-only because CI is. Its subject is the state of `main` immediately after a merge, and a contributor before pushing cannot be in that state: under `D511` the pull request tflw pins is *necessarily* still open at that moment, so run locally the clause takes its tolerate-`OPEN` branch every time and answers nothing. That is not a cost of running it early, it is `M141` — an instrument never pointed at its corpus — which is also why it does not live in tflw\'s CI at all (`D916`). It is gated to `github.event_name == \'push\'` for the same reason. The verdict logic is not left unrunnable by this: the self-test below is a contributor gate and covers every branch',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:sibling-pin-landed:self-test',
    name: "The landed-clause's own controls fire on the input they exist for",
    class: 'gate',
    local: 'npm run verify:sibling-pin-landed:self-test',
    why: '`M172e`\'s rule, applied to a clause that is green the day it lands and can only go red on an event nobody wants: the eight controls are the proof it refuses. They run on every event rather than only on a push, because a gate whose verdict logic is exercised solely in the one job shape that can fire it is a gate whose repair nobody sees until it matters. A contributor gate rather than ci-only for `verify:redaction:self-test`\'s reason — milliseconds, no network, no sibling checkout. One control is the whole reason the clause is written the way it is: `gh api .../pulls/N --jq .state` returns **`closed` for a merged pull request** (measured on `#83`, whose `.state` is `closed` and whose `.merged` is `true`), so a clause reading `state === \'MERGED\'` would fail on every correctly merged pull request — `M166`\'s gate that fails *plausibly*. Mutating the verdict back to that spelling reddens two of the eight',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:provenance:self-test',
    name: 'The two provenance corpora are different on purpose',
    class: 'gate',
    local: 'npm run verify:provenance:self-test',
    why: '`M169d1` — the gate above now reads TWO corpora (resolution over every tracked non-prose file, the escaping-link and `**Notation.**` rules over the 14 markdown ones), and this is the assertion that the split is deliberate rather than accidental: it measures that widening rule 2 would redden 394 files, that the corpora are disjoint, and that every exclusion in `D-M164-06-1`\'s list actually excludes something here. A contributor gate rather than ci-only for `verify:redaction:self-test`\'s reason — it is milliseconds, it needs no sibling checkout, and a corpus rule that has stopped discriminating is the one failure a green gate cannot report',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:build-provenance:self-test',
    name: 'The build-provenance state machine answers each state on a real repository',
    class: 'gate',
    local: 'npm run verify:build-provenance:self-test',
    why: '`M170-02` — `verify:construct-coverage` below REFUSES to grade on a build whose provenance is not `current`, so which state a build lands in decides whether anything can be graded at all, and CI is structurally unable to check that: `refresh-tflw` makes the vendored build and the sibling the same commit here by construction, so provenance in CI is always `current`. Every other branch of that state machine exists only where a human works, which is exactly how `diverged` — whose advice is "look first" — went on being the answer to an ordinary squash merge. A contributor gate rather than ci-only precisely because the contributor is the only person who can be in the states it covers; it costs milliseconds and builds its own throwaway repository, so it needs neither a sibling checkout nor a network',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:bundle-identity:self-test',
    name: 'The bundle identity is one rule, and each of its clauses fires',
    class: 'gate',
    local: 'npm run verify:bundle-identity:self-test',
    why: '`M211` `S3` / `M203-01` — `D847`\'s bundle identity is what lets a recorded `sha=` be checked against a rebuild, which `M196-01`/`D1023` made every milestone close-out print as evidence and which the raw sha could never support: `builtAt` is baked in, so two builds of one tree differ (measured `03c152c7` against `46eb062f`, both 2,529,854 B). It had TWO copies when this was written — `reach.mjs` and `discover-mutation-kills.mjs` — differing by one clause, and they agreed only because the real bundle carries no trailing source-map comment, so the divergence was latent and would have surfaced as the census\'s writer and reader keyed on different digests. That is the failure `census-shape.mjs` exists to prevent and its own comment already claimed was fixed. A contributor gate rather than ci-only because it is pure string work over literals — no build, no network, no sibling checkout, milliseconds — and because the person who edits the normalisation is the person who needs it to fire',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:construct-coverage',
    name: 'Every construct tflw ships is rostered or explicitly unrostered',
    class: 'gate',
    local: 'npm run verify:construct-coverage',
    why: 'every construct tflw ships is rostered in `CONSTRUCTS.md` or explicitly on the ratchet, measured against `tflw spec --json` from the build under test (`M154b`, `D723`/`D730`). A contributor gate rather than ci-only because the thing it catches is a construct arriving with nowhere to be graded, and the person who can cheapest write that row is the one who just added it. It **refuses to run** against a vendored tflw that is not current with the sibling checkout (`D741`), so running it locally without `npm run refresh-tflw` first tells you so by name instead of guessing',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:redaction:self-test',
    name: 'The redaction gate\'s own guards fire on the input they exist for',
    class: 'gate',
    local: 'npm run verify:redaction:self-test',
    why: '`scripts/verify-redaction.mjs`\'s own guards, driven against synthetic fixtures (`M154g`, carrying `M154f-03`). The gate itself needs apiV2, a real `--env safetyRedaction` run and a direct ground-truth fetch, and runs as the `safety-redaction-check` regression phase — its guards need none of that. A contributor gate rather than ci-only because it is milliseconds and it is the thing that tells you a guard stopped discriminating, which is the one failure a green gate cannot report',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run read:mutation-matrix:gate',
    name: 'The hand-authored mutation covers table matches the measured kill matrix',
    class: 'gate',
    local: 'npm run read:mutation-matrix:gate',
    why: "the hand-authored half of `M164b`'s kill matrix — `scripts/lib/mutation-covers.mjs`, one line of reasoning per relation (`D842`) — is held to the measured half in `tflw-acceptance/mutation/kill-detail.json`, in both directions. A contributor gate rather than ci-only because it reads four committed files (`census-shape.json` since `M168-09`), runs no stack and takes milliseconds, and because a hand-maintained table nothing reads is `D767` by definition. It deliberately asserts **nothing** about how much of the roster is covered: `D851` measured that at one plant of 102 and refused to pin it",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:kill-detail:self-test',
    name: "The kill-detail producer reads the grader's page the way the reader expects",
    class: 'gate',
    local: 'npm run verify:kill-detail:self-test',
    why: "`scripts/lib/kill-detail.mjs` — the producer `M188b` (`D968`) gave `tflw-acceptance/mutation/kill-detail.json`, which until then was transcribed from the grader's page by hand once per census and had no writer in either tree (`M176-05`). Its controls drive `detailFromRosterOutput` over a page carrying all four kinds, the `M168-05` shape (asserted, held, skipped), a `got:` payload with its own ✗, and a red id the table does not carry, which must refuse. A contributor gate rather than ci-only because it is milliseconds with no stack, and because the thing it catches — a page shape the reader has silently stopped matching — would otherwise surface as a census writing a wrong file two box-days later",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:reach:self-test',
    name: "The reach fold's controls fire",
    class: 'gate',
    local: 'npm run verify:reach:self-test',
    why: "`scripts/lib/reach.mjs` — `M189a` (`D974`): the source-map decode, the innermost-range sweep over V8 block coverage and the `find`-region location behind `measure-mutation-reach.mjs`. Its controls are the VLQ known vectors, a fold where an outer count-1 must not rescue an inner count-0 and a second process ORs in, a region whose guard line ran and whose body did not, an unmapped region that must read `unmapped` and not `unreached`, and the alignment control that catches offsets which are not the file's own. A contributor gate because it is milliseconds with no stack, and because the thing it catches — a fold that has quietly stopped matching V8's or esbuild's output — would otherwise surface as a plausible reach written two box-hours later",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:reach-verdicts:self-test',
    name: "The reach reading's controls fire",
    class: 'gate',
    local: 'npm run verify:reach-verdicts:self-test',
    why: "`scripts/lib/reach-verdicts.mjs` — the bins over the census's surviving runtime mutants and every way the hand table can disagree with them: a reached survivor with no verdict, a verdict about an unreached, killed, non-runtime or unlocated mutation, a verdict outside the two-word vocabulary, one with no family or a one-word why, and a missing, stampless or partial measurement, each of which must refuse. Milliseconds, no stack",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:reach-verdicts',
    name: 'Every reached survivor has a verdict, and every verdict names a reached survivor',
    class: 'gate',
    local: 'npm run verify:reach-verdicts',
    why: "`M189a` (`D974`). `tflw-acceptance/mutation/reach.json` is measured — one instrumented roster run per census, on the box — and `reach-verdicts.json` is hand-read, one verdict per reached survivor: `not-asserted` (a plant runs through it and its known answer does not depend on the result) or `out-of-reach-by-design` (visible only where the roster does not look). This holds the two to each other in both directions, `mutation-covers.mjs`'s arrangement (`D842`, `D767`), and refuses outright when the measurement is absent or partial, because a gate green about nothing is `D722`. A contributor gate because it reads three committed files and runs nothing",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:contention:self-test',
    name: "The contention gate fires on the incident's shape",
    class: 'gate',
    local: 'npm run verify:contention:self-test',
    why: "`scripts/lib/box-contention.mjs` — `M190b` (`D991`). The census asks the box before its baseline and before every window close, through `statsctl tenants` and `statsctl check --for tflw:load`, and refuses beside a render in flight, a running model server or a memory stall. The decision is a pure function over the two payloads, and its controls are the 2026-09-13 22:40 incident's own shape (a render queued, psi high) against the 2026-09-14 10:40 one (ComfyUI resident and idle, a clean sweep beside it) — resident is not the hazard, rendering is. Milliseconds, no box, no render",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:exec-argv:self-test',
    name: 'The driver refuses a detaching command',
    class: 'gate',
    local: 'npm run verify:exec-argv:self-test',
    why: "`scripts/lib/exec-argv.mjs` — `M190b` (`D992`, `M190-03`). `exec.mjs exec -- '… &'` never returned: the detached child kept the remote wrapper alive and the driver's `tflw:exec` lease with it. The driver now refuses a command whose last token is `&` and names the box-side rule; the controls are the overnight launch verbatim, `&&` and `2>&1` as the non-detaching neighbours, and the refusal text. Milliseconds",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:argv-contract',
    name: 'Two scripts\' flags are validated and read from one table',
    class: 'gate',
    local: 'npm run verify:argv-contract',
    why: "`M164-04` — `discover-mutation-kills.mjs` validated its flags with a set of spellings and read them with index arithmetic over raw `argv`, two independently written things that nothing made agree, so four of nine flags were wrong in four different ways and none of them made a sound: an eighteen-word `--why` recorded one word, `--limit=5` was read by nothing, a forgotten `--limit` value swept zero candidates and exited 0, and a forgotten `--window` value disabled the baseline bracket. One table now; both the validator and the readers are projections of it. A contributor gate rather than ci-only because it is milliseconds and static, and because its own case set is the fragile part — each case declares whether it discriminates against the previous implementation, which the gate reimplements and compares against, so a case that quietly stops proving anything is refused rather than reported green. It is table-driven over a second consumer, `perf-conformance.mjs` (`M164-05`), where the same defect cost more: with no validation of any kind, a typo'd `--dry-run` there ran a real measured ladder under the box lease. Each consumer keeps its own model of the implementation it replaced — the census script could refuse an unknown flag and the perf script could refuse nothing at all — because one shared control would have silently stopped discriminating for whichever consumer it did not describe",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:sweep-size',
    name: 'No tracked file states how many phases the sweep has',
    class: 'gate',
    local: 'npm run verify:sweep-size',
    why: "`M167` (`D767`, `D857`) — no tracked file states how many phases the regression sweep has. `D504` keeps the phase list out of prose because a copy has no guard; a count is that copy compressed and drifted three times regardless. `M154g` deleted seven occurrences across four files and this file's guard was pointed at one of them; `M166-02` found the count still in six files, in three disagreeing numbers, one of them a file that repair's close-claim names as finished. A contributor gate rather than ci-only because it is milliseconds and because the person who will next write the number is the one editing the prose. Quoting a stale count is allowed — `CONTRIBUTING.md` shows the sentence that carried the defect — and asserting one is not",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:scrub',
    name: 'What this public repository publishes',
    class: 'gate',
    local: 'npm run verify:scrub',
    why: 'what this **public** repository publishes: an address that reaches a person, or a filesystem path naming a real account, over every tracked text file. In this job because the rules are tflw\'s and are imported rather than copied (`D882`), so it needs both trees — and it does NOT skip when the sibling is absent, for the reason the step below states. It arrived with 37 real hits, 25 of them the box account\'s home path in five committed perf artifacts, published since `M160d`. The build host\'s name is deliberately outside its corpus (`D876`) and is named 45 times here without being a finding',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:notation-parity',
    name: 'The two notation implementations share one grammar',
    class: 'gate',
    local: 'npm run verify:notation-parity',
    why: "`M171d` (`M164-12`) — `D711` keeps two implementations of the citation notation on purpose, and nothing was paying the other half of that cost: nothing held the two grammars to one shape, so the only thing that had ever detected a divergence between them was a red neither repository could clear. They disagreed on 10 of 16 fixtures when this was written, and had since tflw tightened its side nine milestones earlier. A `gate` rather than ci-only on the same footing as `verify:scrub` and `verify:provenance` — it needs both trees, it is milliseconds, and the person who will next edit one of the four patterns is the one who needs the answer before pushing rather than after. It does NOT skip when the sibling is absent",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:notation-parity:self-test',
    name: 'The notation gate\'s own controls fire on the input they exist for',
    class: 'gate',
    local: 'npm run verify:notation-parity:self-test',
    why: "the gate above is green over this repository's real prose BY CONSTRUCTION — measured, the two grammars extract the same 288 identifiers over the 14 tracked markdown files, and did so throughout the nine milestones they were diverging — so a corpus of real prose would have been green on the day the divergence was found. That makes its hand-written fixtures the only thing between it and `M141`'s vacuous shape, and this runs the controls that show each one fires. It earned its place immediately: it found that an exemption waiving a *case* rather than an *observation* silently swallowed a `RANGE` regression on the same fixture",
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:contributing',
    name: 'The gate set and CONTRIBUTING.md agree',
    class: 'gate',
    local: 'npm run verify:contributing',
    why: 'this file. It is in the set it guards — adding it meant classifying it and naming it in CONTRIBUTING.md, which is the mechanism working on its first day rather than an oversight',
  },
  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:tflw-resolution',
    name: 'One answer to "which tflw am I running?"',
    class: 'gate',
    local: 'npm run verify:tflw-resolution',
    why: 'M141 (`M115-03`, `M128-04`) — every script that grades a tflw declares WHICH tflw and prints the entry it resolved, and nothing resolves one outside `scripts/lib/tflw-bin.mjs`. In `acceptance-check` rather than `apiv2` for a load-bearing reason and not just cheapness: half of it asserts that `released` and `branch` resolve to two different programs, which is only checkable where both trees exist, and this is the only job that checks out both',
  },

  {
    wf: 'ci.yml',
    job: 'acceptance-check',
    cmd: 'npm run verify:provenance',
    name: 'Prose links inside the repo, and citations that resolve',
    class: 'gate',
    local: 'npm run verify:provenance',
    why: 'M152e (`D673`/`D709`/`D711`) — no tracked prose file links out of the repository, every file citing tflw\'s notation declares WHICH sequence it means (both repos number milestones from 1, and 35 identifiers are defined in both record sets), and every unqualified citation resolves in tflw\'s published `DECISIONS.md`. Also checks tflw\'s tracked pin of this repository\'s citations in both directions — like the two gates above it needs both trees, and this is the only job that has them',
  },

  // --- job `regression` — the sweep, 4 matrix legs ------------------------------------------------
  { wf: 'ci.yml', job: 'regression', cmd: 'npm ci', name: 'Install tflw workspace deps', class: 'setup', why: 'the tflw monorepo again — each matrix leg is a fresh runner' },
  {
    wf: 'ci.yml',
    job: 'regression',
    cmd: 'cp .env.example .env',
    name: 'Configure env (dev-safe defaults, matches docker-compose.yml\'s own fallbacks)',
    class: 'setup',
    why: 'dev-safe defaults matching docker-compose.yml\'s own fallbacks; no GitHub Secret is involved. Locally this is the same line README\'s Setup section documents',
  },
  { wf: 'ci.yml', job: 'regression', cmd: 'npm run refresh-tflw', name: 'Refresh tflw from the checked-out build', class: 'setup', why: 'as above, plus this repo\'s dependency install' },
  // --- job `merge-reports` (tflw `M249` `C`, `D1369` / `T-3`) — one report out of four legs ----------
  { wf: 'ci.yml', job: 'merge-reports', cmd: 'npm ci', name: 'Install tflw workspace deps', class: 'setup', why: 'the tflw monorepo, for the same reason every leg installs it: `tflw merge` is graded from the checked-out build' },
  { wf: 'ci.yml', job: 'merge-reports', cmd: 'npm run refresh-tflw', name: 'Refresh tflw from the checked-out build', class: 'setup', why: 'packs that build into this repository, as each leg does' },
  {
    wf: 'ci.yml',
    job: 'merge-reports',
    cmd: 'npm run merge-phases',
    name: 'Merge every group\'s passing phases into one report',
    class: 'ci-only',
    why: 'its input is the four legs\' downloaded archives, which only this job ever holds; a contributor\'s single sweep is already merged by the leg itself (`scripts/lib/archive-check.mjs`, graded inside `npm run regression`), so the local form of this claim is the sweep, not this command',
  },
  // --- job `supply-chain` (tflw `M239` `E`, `D1320`; at moderate since tflw `M268`, `D1451`) ----
  { wf: 'ci.yml', job: 'supply-chain', cmd: 'npm audit --audit-level=moderate', name: 'No moderate-or-worse advisory in the repository\'s tree', class: 'gate', local: 'npm audit --audit-level=moderate', why: 'the scripts\' own dependency tree, read from the lockfile against the registry; no install needed' },
  { wf: 'ci.yml', job: 'supply-chain', cmd: 'npm --prefix apiV2 audit --audit-level=moderate', name: 'No moderate-or-worse advisory in apiV2\'s tree', class: 'gate', local: 'npm --prefix apiV2 audit --audit-level=moderate', why: 'the application under test has its own lockfile; a dependency of the fixture is part of what the corpus measures, so an advisory in it is reviewed as a change to the fixture. Moderate, not high (`D1451`): a high-only gate passed apiV2\'s moderate `js-yaml` for as long as it was there' },
  // `M268b` (`D1454`): the other three lockfiles, and the gate that every committed one is covered.
  { wf: 'ci.yml', job: 'supply-chain', cmd: 'npm --prefix inventory-service audit --audit-level=moderate', name: 'No moderate-or-worse advisory in inventory-service\'s tree', class: 'gate', local: 'npm --prefix inventory-service audit --audit-level=moderate', why: 'the second service the stack builds, with its own lockfile; until `M268b` no step read it, and switching Dependabot\'s alerts on found high advisories in it (multer, js-yaml, fast-uri)' },
  { wf: 'ci.yml', job: 'supply-chain', cmd: 'npm --prefix webV2 audit --audit-level=moderate', name: 'No moderate-or-worse advisory in webV2\'s tree', class: 'gate', local: 'npm --prefix webV2 audit --audit-level=moderate', why: 'the storefront the browser phases drive, built from its own lockfile; unread until `M268b`, when it held a high `react-router` advisory behind an exact pin' },
  { wf: 'ci.yml', job: 'supply-chain', cmd: 'npm --prefix webV2/admin audit --audit-level=moderate', name: 'No moderate-or-worse advisory in webV2/admin\'s tree', class: 'gate', local: 'npm --prefix webV2/admin audit --audit-level=moderate', why: 'the SSR admin console, an Express app with its own lockfile; unread until `M268b`, when it held `qs` and `brace-expansion` advisories' },
  { wf: 'ci.yml', job: 'supply-chain', cmd: 'npm run verify:lockfiles', name: 'Every committed lockfile is audited, scanned and watched', class: 'gate', local: 'npm run verify:lockfiles', why: 'the three lists above, in the deprecation scan and in `dependabot.yml` were each written by naming trees, and three trees went unnamed in all of them (`D1454`). This asks git which lockfiles exist and fails on one any list misses, or on a name for one that has gone; a contributor adding a lockfile meets it in the same change' },
  { wf: 'ci.yml', job: 'supply-chain', cmd: 'npm run verify:lockfiles:self-test', name: 'The lockfile coverage gate\'s controls', class: 'gate', local: 'npm run verify:lockfiles:self-test', why: 'the controls for the gate above (`D922`): a lockfile missing from each of the three lists fails, an audit at high does not count, a stale name fails in each list, and no lockfile at all fails as checking nothing' },
  // --- deps-weekly.yml, job `deprecations` (tflw `M268` `D`, `D1448`) ---------------------------
  { wf: 'deps-weekly.yml', job: 'deprecations', cmd: 'npm run verify:deprecations', name: 'No deprecated package in any lockfile', class: 'ci-only', why: 'scheduled for Mondays and run by hand, never on a pull request (`D1448`): a deprecation published upstream is not something a contributor\'s change caused, so it is not a pre-push obligation. The command runs locally as written, and the job is where its red is meant to land' },
  { wf: 'deps-weekly.yml', job: 'deprecations', cmd: 'npm run verify:deprecations:self-test', name: 'The deprecation scan\'s controls', class: 'ci-only', why: 'the controls for the scan above, on the same schedule (`D922`): a deprecated version, an allowlist entry with no reason or a stale one, a 404, a lookup that throws twice and a locked version the registry lacks each fail; a 503 is retried once; one live lookup against the real registry' },
  { wf: 'deps-weekly.yml', job: 'deprecations', cmd: 'npm audit --audit-level=moderate', name: 'No moderate-or-worse advisory in the root\'s tree', class: 'ci-only', why: 'the audit `ci.yml` runs on a push, run on a schedule too, because in a quiet month nothing pushes (tflw `M271`, `D1461`)' },
  { wf: 'deps-weekly.yml', job: 'deprecations', cmd: 'npm --prefix apiV2 audit --audit-level=moderate', name: 'No moderate-or-worse advisory in apiV2\'s tree', class: 'ci-only', why: 'the audit `ci.yml` runs on a push, run on a schedule too, because in a quiet month nothing pushes (tflw `M271`, `D1461`)' },
  { wf: 'deps-weekly.yml', job: 'deprecations', cmd: 'npm --prefix inventory-service audit --audit-level=moderate', name: 'No moderate-or-worse advisory in inventory-service\'s tree', class: 'ci-only', why: 'the audit `ci.yml` runs on a push, run on a schedule too, because in a quiet month nothing pushes (tflw `M271`, `D1461`)' },
  { wf: 'deps-weekly.yml', job: 'deprecations', cmd: 'npm --prefix webV2 audit --audit-level=moderate', name: 'No moderate-or-worse advisory in webV2\'s tree', class: 'ci-only', why: 'the audit `ci.yml` runs on a push, run on a schedule too, because in a quiet month nothing pushes (tflw `M271`, `D1461`)' },
  { wf: 'deps-weekly.yml', job: 'deprecations', cmd: 'npm --prefix webV2/admin audit --audit-level=moderate', name: 'No moderate-or-worse advisory in webV2/admin\'s tree', class: 'ci-only', why: 'the audit `ci.yml` runs on a push, run on a schedule too, because in a quiet month nothing pushes (tflw `M271`, `D1461`)' },
  { wf: 'deps-weekly.yml', job: 'deprecations', cmd: 'node scripts/weekly-issue.mjs --self-test', name: 'The issue step\'s controls', class: 'ci-only', why: 'the controls for the issue step below (`D922`): a first failure opens one issue, the next rewrites it, a green run closes it, a person\'s issue is left alone and a cancelled run does nothing' },
  { wf: 'deps-weekly.yml', job: 'deprecations', cmd: 'node scripts/weekly-issue.mjs ${{ job.status }}', name: 'Open, update or close the issue that says so', class: 'ci-only', why: 'tflw `M271` (`D1461`). Opens, rewrites or closes the one issue that reports this job, so a red Monday reaches somebody. It writes to the repository, so it has no local form' },
  {
    wf: 'ci.yml',
    job: 'regression',
    cmd: 'npx playwright install chromium',
    name: 'Install Playwright browsers',
    class: 'setup',
    why: 'playwright has no postinstall download hook and the webV2 phases drive a real browser. Chromium only — this suite never runs firefox or webkit. NO `--with-deps` since `M143c`, where two legs of one run sat in this step for three hours; `CONTRIBUTING.md` keeps the flag for local setup on purpose and says why',
  },
  {
    wf: 'ci.yml',
    job: 'regression',
    cmd: 'xvfb-run -a npm run regression -- --group ${{ matrix.group }}',
    name: 'Regression sweep — group ${{ matrix.group }} (each phase its own fresh Docker restart)',
    class: 'gate',
    local: 'xvfb-run -a npm run regression',
    alsoInDoc: [
      'xvfb-run -a npm run regression -- --group core',
      'xvfb-run -a npm run regression -- --group tooling',
      'xvfb-run -a npm run regression -- --group safety',
      'xvfb-run -a npm run regression -- --group security-ui',
    ],
    why:
      'the sweep, dealt into four duration-packed groups. **CONTRIBUTING names the four group commands and never the phases — nor, since `M154g`/`D767`, how many there are** (`D504`): the phase list changes every milestone, PHASE_GROUPS is already held to PHASES by a partition guard that exits 1 on an ungrouped phase, and a copy of the phase list in prose would be a copy with no guard. The count was such a copy and had drifted 30 vs 38 (`M154g-14`). `xvfb-run -a` is mandatory (`M131-04`) — the watch-check phase spawns a real headed browser',
  },
];

/**
 * Gates that are real and deliberately absent from CI. One-way checked: the string must appear in
 * `CONTRIBUTING.md`, since there is no step to compare it against.
 */
const ABSENT_FROM_CI = [
  {
    local: 'npm run verify:own-identifiers',
    why: '`M169d2` (`D-M164-06-7`) — `scripts/own-identifiers.json` is tracked so a CI checkout can read it, but only a machine with this repository\'s `.gitignore`d `PLAN_*.md`/`PROGRESS.md` can check it is CURRENT, so this is a developer discipline for `D859`\'s exact reason rather than a step. It is the one thing standing between a bare `M22` in `docker-compose.yml` and tflw\'s coverage audit: 63 identifiers are defined in both repositories and already published by tflw, so an omission here is not a red — it is a green answer from the wrong sequence. `verify:provenance` fails if the manifest is missing or malformed, which is the half CI can hold',
  },
  {
    local: 'npm run refresh-tflw && node scripts/verify-check-diagnostics.mjs',
    why: 'the cross-repo pair. It belongs to both repos and to neither\'s ci.yml — it answers in seconds, BEFORE either PR exists, which is the whole point. M132 found that nobody knew it existed, after it would have caught the same failure three times',
  },
];

// --- reading the workflows ------------------------------------------------------------------------

/** Every `run:` command, as `{job, cmd}`. Multi-line `run: |` blocks are split per line: the apiv2
 *  block is `npm ci` (setup) followed by two gates, so classifying the block as a unit would be
 *  either blind or noisy. `${{ ... }}` is left as written — expanding YAML would mean reimplementing
 *  the matrix, and the `local` field is what that expansion would have been for. */
function runSteps(text) {
  const lines = text.split('\n');
  const out = [];
  let job = null;
  let inJobs = false;

  let name = null;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^jobs:\s*$/.test(line)) { inJobs = true; continue; }
    const jobMatch = inJobs && /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (jobMatch) { job = jobMatch[1]; name = null; continue; }

    // `M170-03`. The step's human-readable label, carried alongside the command it labels. This
    // parser read `run:` and nothing else, which is why `ci.yml` could describe a one-script gate for
    // a day after the gate grew a second consumer with every check green: the command was checked,
    // the local form was checked, and the two things a reader actually reads — the name and the
    // comment above it — were the only unchecked text in the block.
    //
    // A `run: |` block's commands share one name, deliberately: the label names the step, not each
    // line in it, so several CLASSIFIED entries may carry the same one.
    const nameMatch = /^\s*-\s+name:\s*(.+?)\s*$/.exec(line);
    if (nameMatch) { name = nameMatch[1]; continue; }

    const runMatch = /^(\s*)(?:- )?run:(.*)$/.exec(line);
    if (!runMatch) continue;
    const col = line.indexOf('run:');
    const value = runMatch[2].trim();

    if (value !== '|' && value !== '|-' && value !== '>' && value !== '>-') {
      out.push({ job, cmd: value, name });
      continue;
    }
    for (let j = i + 1; j < lines.length; j += 1) {
      const body = lines[j];
      if (body.trim() === '') continue;
      const indent = body.length - body.trimStart().length;
      if (indent <= col) break;
      if (body.trim().startsWith('#')) continue;
      out.push({ job, cmd: body.trim(), name });
    }
  }
  return out;
}

/** Every job and whether it declares its own `timeout-minutes`, as `{job, bounded}`. Indent 4
 *  EXACTLY: a step may carry a `timeout-minutes` of its own at indent 8, and a step-level bound is
 *  not a job-level one — `M143c` was caused by a job with no bound at all, and a check that counted
 *  a step's bound as the job's would have passed over it. */
function jobBounds(text) {
  const lines = text.split('\n');
  const out = [];
  let inJobs = false;
  let current = null;

  for (const line of lines) {
    if (/^jobs:\s*$/.test(line)) { inJobs = true; continue; }
    const jobMatch = inJobs && /^ {2}([A-Za-z0-9_-]+):\s*$/.exec(line);
    if (jobMatch) {
      current = { job: jobMatch[1], bounded: false };
      out.push(current);
      continue;
    }
    if (current && /^ {4}timeout-minutes:/.test(line)) current.bounded = true;
  }
  return out;
}

let failures = 0;
const fail = (msg) => {
  failures += 1;
  console.log(`✗ ${msg}`);
};

const workflowFiles = (await readdir(WORKFLOW_DIR)).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'));
const steps = [];
const jobs = [];
for (const wf of workflowFiles) {
  const text = await readFile(join(WORKFLOW_DIR, wf), 'utf8');
  for (const s of runSteps(text)) steps.push({ wf, ...s });
  for (const j of jobBounds(text)) jobs.push({ wf, ...j });
}

const key = (s) => `${s.wf} · ${s.job} · ${s.cmd}`;
const contributing = await readFile(join(repoRoot, 'CONTRIBUTING.md'), 'utf8');

/** The delimited region of CONTRIBUTING.md that presents commands as gates. Delimiters rather than a
 *  heading so the section can be retitled without silently disarming the guard. */
const gateStart = contributing.indexOf('<!-- gates:begin -->');
const gateEnd = contributing.indexOf('<!-- gates:end -->');
if (gateStart === -1 || gateEnd <= gateStart) {
  console.log('✗ CONTRIBUTING.md has lost its `<!-- gates:begin -->` / `<!-- gates:end -->` markers — the guard reads that region, so removing them disarms it');
  process.exit(1);
}
const region = contributing.slice(gateStart, gateEnd);

/** Command lines inside fenced blocks in that region, split from any trailing ` #` comment — the
 *  comment is where a footnote marker lives, the command is what is matched exactly. */
const claimed = [];
{
  let fenced = false;
  for (const raw of region.split('\n')) {
    if (/^\s*```/.test(raw)) { fenced = !fenced; continue; }
    if (!fenced) continue;
    const line = raw.trim();
    if (line === '' || line.startsWith('#')) continue;
    const hash = line.indexOf(' #');
    claimed.push({ cmd: (hash === -1 ? line : line.slice(0, hash)).trim(), comment: hash === -1 ? '' : line.slice(hash + 1) });
  }
}

// --- 1. every run: command is classified ----------------------------------------------------------

const known = new Set(CLASSIFIED.map(key));
const unclassified = steps.filter((s) => !known.has(key(s)));
for (const s of unclassified) {
  fail(
    `unclassified CI step \`${key(s)}\`.\n` +
      `    A step must not arrive without somebody deciding, IN WRITING, whether a contributor has to run it\n` +
      `    before pushing — that decision going unmade is M136a-02 itself. Add an entry to CLASSIFIED in\n` +
      `    scripts/verify-contributing.mjs: gate (and name its local form in CONTRIBUTING.md), setup, or ci-only.`,
  );
}
if (unclassified.length === 0) console.log(`✓ ${steps.length} run: command(s) across ${workflowFiles.length} workflow(s), every one classified`);

// --- 1b. the step's NAME is a checked field too (`M170-03`) ---------------------------------------
//
// The classification keys on `wf · job · cmd`, so for a day `ci.yml` announced *"The census script's
// flags are validated and read from one table"* over a gate that had grown a second consumer the day
// before, with every check here green. `CONTRIBUTING.md` said "two scripts' flags"; those had been
// one sentence before `M170a` moved one copy and not the other — `M163-02`'s two-copies-one-fact
// shape, arriving in a block where every other line is enforced.
//
// The name is the thing a reader of a CI run actually sees: a check conclusion is `success` or
// `failure`, and the label beside it is the whole of what it claims to have done. Checking the
// command and not the label is a gate whose reach is wider than its output's claim — the inverse of
// what `PLAN_M175` collects, and the cheaper direction to create, because widening a gate does not
// prompt anybody to re-read the label.
//
// Verbatim, like the `local` form and for the same reason: a keyword match would accept "The census
// script's flags…" against an entry saying "Two scripts'…", which is precisely the drift.
const named = new Map(CLASSIFIED.map((c) => [key(c), c]));
let nameProblems = 0;
for (const s of steps) {
  const c = named.get(key(s));
  if (!c) continue; // already reported as unclassified above
  if (c.name === s.name) continue;
  nameProblems += 1;
  fail(
    `the step name in ${s.wf} · ${s.job} does not match its classification.\n` +
      `    workflow says:  ${s.name === null ? '(no name: on the step)' : s.name}\n` +
      `    CLASSIFIED says: ${c.name}\n` +
      `    for \`${s.cmd}\`. The label is what a reader of a green run sees, so it is a checked field —\n` +
      `    M170-03, filed when this file described a one-script gate for a day after the gate grew a second.`,
  );
}
if (unclassified.length === 0 && nameProblems === 0)
  console.log(`✓ ${steps.length} step name(s) match their classification verbatim`);

// --- 2. no fossils: every entry still matches a live step ------------------------------------------

const live = new Set(steps.map(key));
for (const c of CLASSIFIED) {
  if (!live.has(key(c))) {
    fail(
      `classification entry \`${key(c)}\` matches no CI step any more.\n` +
        `    A deleted or edited step leaves a fossil that reads as coverage. This is the direction that makes\n` +
        `    the table a PAIR with the workflow rather than a list beside it. Delete it, or fix the command text.`,
    );
  }
}

// --- 3. every gate's local form appears in CONTRIBUTING.md, exactly --------------------------------

const gates = CLASSIFIED.filter((c) => c.class === 'gate');
for (const g of gates) {
  if (!g.local) {
    fail(`\`${key(g)}\` is classed \`gate\` but names no local form — a gate a contributor cannot type is not a gate`);
    continue;
  }
  for (const needed of [g.local, ...(g.alsoInDoc ?? [])]) {
    if (!region.includes(needed)) {
      fail(`CONTRIBUTING.md's gate list does not contain \`${needed}\` (from ${key(g)}). Exact string, not a keyword — wrong flags are a mismatch, which is the whole objection this check answers.`);
    }
  }
}
for (const a of ABSENT_FROM_CI) {
  if (!region.includes(a.local)) {
    fail(`CONTRIBUTING.md's gate list does not contain \`${a.local}\`, a real gate with no CI step to compare against — this assertion is the only thing holding it`);
  }
}
if (failures === 0) console.log(`✓ ${gates.length} gate(s) + ${ABSENT_FROM_CI.length} absent-from-CI gate(s), each named verbatim in CONTRIBUTING.md`);

// --- 4. and the reverse: prose cannot invent a gate ------------------------------------------------

const allowed = new Set([...gates.flatMap((g) => [g.local, ...(g.alsoInDoc ?? [])]), ...ABSENT_FROM_CI.map((a) => a.local)]);
for (const c of claimed) {
  if (!allowed.has(c.cmd)) {
    fail(
      `CONTRIBUTING.md presents \`${c.cmd}\` as a gate, and this file does not classify it.\n` +
        `    Prose cannot invent a gate any more than it can omit one. Classify it, or move it out of the gates\n` +
        `    region — setup and environment notes belong outside it.`,
    );
  }
}

// --- 5. README points here rather than carrying its own copy ---------------------------------------

const readme = await readFile(join(repoRoot, 'README.md'), 'utf8');
if (!readme.includes('CONTRIBUTING.md')) {
  fail('README.md no longer points at CONTRIBUTING.md. The gate list has one home and every other place points at it — that is the entire fix M136a-02 asked for.');
}
if (readme.includes('node scripts/verify-check-diagnostics.mjs')) {
  fail(
    'README.md carries the cross-repo pair command again. It was MOVED into CONTRIBUTING.md, not copied\n' +
      '    (D509): two homes for one command become one correct home and one stale one, which is the drift this\n' +
      '    milestone exists to end.',
  );
}

// --- 6. the sibling's pointer resolves — the check only this job can make ---------------------------

const siblingPath = join(repoRoot, '..', 'testFlow', 'CONTRIBUTING.md');
let sibling = null;
try {
  sibling = await readFile(siblingPath, 'utf8');
} catch {
  fail(
    `../testFlow/CONTRIBUTING.md is not readable from here.\n` +
      `    NO SKIP-IF-ABSENT, deliberately: a guard that passes when the thing it guards is missing is green about\n` +
      `    nothing (M131-03). If this is failing on a PR, tflw's half has not merged yet — the two merge chained,\n` +
      `    tflw FIRST (D511). If it is failing locally, clone tflw as a sibling directory.`,
  );
}
if (sibling !== null) {
  if (!sibling.includes('testFlow-tests/CONTRIBUTING.md')) {
    fail('tflw\'s CONTRIBUTING.md no longer points here for the cross-repo pair, so that command now has no reachable home from the repo where a contributor starts');
  } else if (!contributing.includes('verify-check-diagnostics.mjs')) {
    fail('tflw\'s CONTRIBUTING.md points here for the cross-repo pair and this file does not document it — the pointer resolves to nothing');
  } else {
    console.log('✓ tflw\'s CONTRIBUTING.md points here for the cross-repo pair, and the section it points at exists');
  }
}

// --- 6b. *a new construct owes*, in order (tflw `D1376`, this repo's `T-5d`) -----------------------

// The five steps are held by their order, not their wording: each is found by the phrase that names
// its artefact, and each must come after the one before it. A reordered list is the defect this
// catches — the order is the section's whole claim.
{
  const start = contributing.indexOf('## A new construct owes, in order');
  const section = start === -1 ? '' : contributing.slice(start, contributing.indexOf('\n## ', start + 1));
  const steps = ['lang golden', 'runtime known-answer', '`examples/storefront`', 'one journey in `tests/`', '`.constructs` plant'];
  if (start === -1) {
    fail('CONTRIBUTING.md has no "## A new construct owes, in order" section (tflw D1376) — the list of what a construct owes, which both repositories carry');
  } else {
    const at = steps.map((phrase) => section.indexOf(phrase));
    const missing = steps.filter((_, i) => at[i] === -1);
    const outOfOrder = at.some((pos, i) => i > 0 && pos !== -1 && at[i - 1] !== -1 && pos < at[i - 1]);
    if (missing.length > 0) fail(`"A new construct owes" no longer names ${missing.map((m) => JSON.stringify(m)).join(', ')} — each of the five steps is held by the phrase naming its artefact`);
    else if (outOfOrder) fail('"A new construct owes" lists its five steps out of order — the order (golden → known-answer → example → journey → plant) is the section\'s claim');
    else console.log('✓ CONTRIBUTING.md states what a new construct owes, all five steps, in order');
  }
}

// --- 7. every job is bounded in time --------------------------------------------------------------

// `M143c`. Not a claim about CONTRIBUTING.md, and the only check here that is not — it lives in this
// file because this file already parses every workflow and runs in the one job that is static,
// Docker-free and seconds long. A separate script would have meant a new gate to classify and name
// in the prose, growing the gate set M138b exists to hold still, for one regex.
//
// WHAT IT IS FOR. `timeout-minutes` is not a budget and a job crossing it is not slow — it is the
// bound that turns a hung job into a red one. Every job in this file went unbounded until `M143c`,
// so run 32270050039's stalled Playwright install was heading for GitHub's 6-hour default while
// tflw's identical stall — on a matrix that IS bounded — surfaced as twelve cancelled shards in
// thirty minutes and got diagnosed the same day. Size it off measured duration, generously; the
// number is chosen so that only a hang can reach it.
for (const j of jobs) {
  if (j.bounded) continue;
  fail(
    `job \`${j.wf}:${j.job}\` declares no \`timeout-minutes\`.\n` +
      `    An unbounded job does not fail when it hangs, it occupies a runner until GitHub's 6-hour default and\n` +
      `    reports nothing in the meantime. Add one at indent 4, sized off the job's measured maximum.`,
  );
}
if (jobs.every((j) => j.bounded)) console.log(`✓ ${jobs.length} job(s) across ${workflowFiles.length} workflow(s), every one time-bounded`);

if (failures > 0) {
  console.log(`\n✗ contributing gate set: ${failures} problem(s)`);
  process.exit(1);
}
console.log('\n✓ contributing gate set: the workflows and CONTRIBUTING.md agree, in both directions');
