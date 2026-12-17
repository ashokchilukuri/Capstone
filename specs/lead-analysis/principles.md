# Principles — PlayClay Lead Analysis

| Field | Value |
|---|---|
| Spec ID | `SPEC-lead-analysis` |
| Feature | `Lead Analysis` |
| Owner | Naren (BA) |
| Status | Draft |
| Version | 1.0 |
| Last updated | 2026-12-17 |

---

## 1. Purpose

This document records the design and delivery principles that govern every decision made on the Lead Analysis feature — from requirements through to deployment. Any choice that conflicts with a principle here must be escalated and explicitly approved by the product owner and BA before proceeding.

---

## 2. Product principles

### P1 — One page, full picture
A rep should be able to open a single page before a first call and leave knowing who the lead is, how well they fit, what engagement they have shown, and what to do next. No tab-switching. No manual assembly.

### P2 — Human decides
The system informs and suggests; the rep acts. The Next Best Action is a suggestion, not an instruction. Every recommended action must have an explicit Accept or Dismiss control. The decision is logged — the system never acts on behalf of the rep.

### P3 — Show what you know, say what you don't
When data is missing or the LLM cannot produce grounded output, the system says so clearly and continues to show everything it can compute. Blank sections and silent failures are not acceptable. A partial result with an honest message is always better than nothing or a guess.

### P4 — Fit is factual, not scored
The ICP fit section shows each dimension's raw classification — Matched, Partial, Missing, or Unknown — against the versioned rule that produced it. No aggregate score, rating, or colour-coded summary in v1. Reps see the evidence; they form the judgement.

### P5 — Freshness matters
Analysis that is more than 15 minutes stale can mislead a rep. The system must always show how old the current analysis is and must recompute automatically when a lead or its activities change. When a refresh is in progress, the previous result is shown — never a blank.

---

## 3. Data and AI principles

### P6 — Computed first, LLM second
The three deterministic sections (Snapshot, Fit, Activity) are always computed in code from PlayClay data. The LLM receives only the structured output of those computations — never raw lead records. This keeps the LLM grounded, keeps cost bounded, and means the computed sections remain available even when the LLM is not.

### P7 — Every LLM statement cites its source
No LLM-written sentence is accepted unless it carries a Source_Reference identifying the PlayClay record (type and ID) it was derived from. Any output that cannot be fully grounded is discarded and the section is shown as unavailable. The system never allows the LLM to infer or fabricate.

### P8 — Synthetic data only
No real customer, lead, or employee data appears anywhere in this system — not in prompts, code, tests, fixtures, seed scripts, or logs. This is a hard constraint for the capstone. Violation fails the project.

### P9 — Approved environment only
All LLM calls go to Claude on Amazon Bedrock in the approved environment. No lead data or repository code is pasted into personal AI tools, public APIs, or any other external service. No secrets appear in source code, prompts, or configuration files; all credentials are read from environment variables at runtime.

### P10 — Word limits are correctness constraints, not style guides
The 120-word limit on AI Summary and the 80-word limit on Risks and Gaps and Next Best Action are enforced by the Analysis_Service, not suggested to the LLM. Any LLM response that exceeds its limit is discarded and treated as unavailable. This prevents verbose or unfocused output from reaching the rep.

---

## 4. Engineering principles

### P11 — Spec before code
The order is always: intent → requirements → design → code. No gate is skipped. If a requirement or design decision is wrong or unclear, the spec is updated first. Code that gets ahead of the spec is not reviewed until the spec catches up.

### P12 — Feature flag gates all routes
The entire application is disabled (HTTP 404 on all routes) unless the `FEATURE_LEAD_ANALYSIS` environment variable is set to `"enabled"`. This is enforced in middleware, not in individual route handlers. No feature-flag bypass is introduced for tests or development convenience.

### P13 — Deterministic sections have no I/O
`compute_snapshot`, `compute_fit`, `compute_activity`, and `detect_possible_duplicates` are pure functions. They take data, return data, and have no side effects. This makes them fully testable in isolation and keeps the Analysis_Service's I/O layer thin and replaceable.

### P14 — Cache first, compute on miss
The Analysis_Page never triggers a synchronous LLM call in the request path. On a cache hit, the stored result is returned immediately. On a cache miss, the compute job is enqueued and the caller receives a 202. The page polls for status. This keeps page response time predictable and Bedrock cost bounded.

### P15 — Tests are written from acceptance criteria
Tests derive from the acceptance criteria in `requirements.md`, not from the implementation. A test that passes only because it mirrors the code's internal structure is not a correctness test. Property-based tests (Hypothesis on the backend, fast-check on the frontend) are used wherever a behavioural invariant can be expressed for all inputs.

### P16 — One task per branch per PR
Each pull request addresses exactly one task from `tasks.md`. The PR description names the task ID and all requirement IDs it satisfies. AI-assisted PRs carry an `ai-assisted` label and record the tool, model, task, and what the human changed. Every PR is reviewed by a teammate before merge.

---

## 5. Authorisation principles

### P17 — Least privilege by default
A rep sees only leads owned by or assigned to them. A manager sees only leads belonging to their team. Any other authenticated user receives HTTP 403. Unauthenticated requests are redirected to the Login_Page. Access rules are enforced at the API layer, not only in the UI.

### P18 — Non-existence is 404, not 403
When a lead does not exist, the system returns HTTP 404 regardless of who is asking. It does not leak the existence of a lead to an unauthorised user via a different error code.

---

## 6. Out-of-scope principles (v1)

The following are not principles to design against in v1. They are recorded here to prevent scope creep:

- No aggregate fit score or rating
- No manager dashboard view
- No lead ranking or auto-assignment
- No email drafting
- No data enrichment from external sources
- No production deployment

---

## 7. Change log

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-17 | Naren | Initial draft |
