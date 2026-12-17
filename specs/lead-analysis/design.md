# Design — PlayClay Lead Analysis

| Field | Value |
|---|---|
| Spec ID | `SPEC-lead-analysis` |
| Feature | `Lead Analysis` |
| Intent | `INT-lead-analysis-01` |
| Requirements | `requirements.md` v1.1 (read-only source of truth) |
| Principles | `principles.md` v1.0 (read-only source of truth) |
| ICP rules | `ICP rules- Lead Analysis Fit.md`, ICP_Rules_Version v1.0 |
| Status | Draft |
| Version | 1.3 |
| Last updated | 2026-12-17 |

---

## Overview

Lead Analysis is a staging web application with four screens: Login, Leads List, Lead Detail, and the Analysis page at `/leads/{id}/analysis`. The Analysis page shows six sections: Snapshot, Fit, Activity, AI Summary, Risks and Gaps, and Next Best Action.

Snapshot, Fit and Activity are computed in code from PlayClay data. AI Summary, Risks and Gaps, and Next Best Action are written by Claude on Amazon Bedrock from the computed output only, and every statement cites a PlayClay record (P6, P7).

### 1.1 Tech stack

| Layer | Technology |
|---|---|
| Analysis service (agent) | Node.js 20+, ES modules, built-in `node:http`, no web framework |
| LLM | Claude on Amazon Bedrock through `@aws-sdk/client-bedrock-runtime` (Converse API) |
| Hosting | Amazon Bedrock AgentCore Runtime, container image (`linux/arm64`), region `ap-south-1` |
| Data source | PlayClay HTTP APIs (login, leads, activity). PlayClay is the system of record. |
| Web app | Angular 19, standalone components, TypeScript |
| Tests | Node `node:test`, `fast-check` for property tests (at least 100 runs each), Angular testing utilities |
| Packaging | npm. `agent/` and `web/` are separate folders with separate `package.json` files. |

### 1.2 Key decisions

| # | Decision | Reason |
|---|---|---|
| D1 | The agent enforces access itself with a pure `canAccess(user, lead)` function on every lead-scoped action and on the leads list. It also forwards the user's PlayClay token on every upstream call, and maps an upstream 401 or 403 to the same status. | P17 requires enforcement at the API layer. Forwarding the token keeps PlayClay's own checks in force. |
| D2 | Existence is checked before access. A lead that does not exist returns 404 for every caller. A lead that exists but fails `canAccess` returns 403. | R3.AC5, R4.AC3, P18. |
| D3 | Snapshot, Fit, Activity, duplicate detection and `canAccess` are pure functions with no I/O. | P13. They stay available when the LLM is not. |
| D4 | One LLM call returns all three written sections as JSON. Each section is validated on its own. | One call bounds cost and latency. One failed section does not discard the others. |
| D5 | ICP_Rules are a versioned configuration object separate from the scoring code. | R15.AC21. A rules change is a new version string. |
| D6 | The Fit section shows the R15 weighted Fit_Score and Fit_Label as well as the five criterion rows. | R15 requires the score and label. R6 one-row-per-dimension visibility is kept. |
| D7 | The cache is in-process memory behind a `get`/`set` interface. | Staging only. A durable store can replace it behind the same interface. |
| D8 | Invalidation is revision-based. The revision is checked on every open and by a background recheck every 5 minutes for each cached lead. | PlayClay exposes no change events to this service. The recheck keeps a changed lead within the 15-minute limit even if nobody opens it (R13.AC2, R13.AC3). |
| D9 | The request path never waits for the LLM. A cache miss starts a background job and returns HTTP 202 at once; the page polls. | P14. |
| D10 | NBA decisions are stored in process memory behind a `get`/`add` interface. | Staging only. |
| D11 | The browser calls one endpoint, `POST /invocations`, with an `action` field. | AgentCore exposes `POST /invocations` and `GET /ping`. |

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser
    A[Angular app<br/>Login · Leads · Detail · Analysis]
  end
  subgraph AgentCore Runtime
    S[server<br/>flag · CORS · dispatch · error mapping]
    AS[Analysis_Service<br/>cache · jobs · recheck · assembly]
    C[compute<br/>pure functions]
    ICP[icp-rules<br/>versioned config]
    L[llm<br/>prompt · validation]
    P[playclay client]
    K[(Cache)]
    D[(NBA decisions)]
  end
  PC[(PlayClay APIs)]
  BR[[Amazon Bedrock<br/>Claude]]

  A -- POST /invocations --> S
  S --> AS
  S --> D
  AS --> P --> PC
  AS --> C --> ICP
  AS --> L --> BR
  AS <--> K
```

### 2.1 Modules

| Module | File | Responsibility | I/O |
|---|---|---|---|
| Server | `agent/src/server.js` | Feature flag check, CORS, body parsing, session read, action dispatch, status mapping, error logging | HTTP |
| PlayClay client | `agent/src/playclay.js` | Login, lead detail, full lead list, paged activities. Normalises PlayClay records into User, Lead and Activity. | HTTPS to PlayClay |
| Compute | `agent/src/compute.js` | `snapshot`, `fit`, `activity`, `duplicates`, `canAccess`, `sourceCatalog`, `revisionOf`, `ageDays` | None |
| ICP rules | `agent/src/icp-rules.js` | The active ICP_Rules configuration | None |
| LLM | `agent/src/llm.js` | Build the LLM_Input prompt, call Bedrock with a 30 s abort, parse and validate the reply | HTTPS to Bedrock |
| Analysis service | `agent/src/analysis.js` | Load data, check access, check cache, start or join compute jobs, background recheck, assemble the result, NBA decision store | Uses the modules above |
| Web | `web/src/app/*` | Routes and guard, session holder, API service, HTTP interceptor, four page components | HTTPS to agent |

---

## Data Models

All shapes are plain JSON. There is no database.

### 3.1 User (session)

| Field | Type | Notes |
|---|---|---|
| `token` | string | PlayClay token from login. Sent with every invocation. |
| `organizationId` | string | |
| `userId` | string | |
| `name` | string | |
| `role` | `"rep"`, `"manager"` or `"other"` | From the PlayClay login profile (open item O1) |
| `teamMemberIds` | string[] | User IDs of the manager's team; empty for other roles (open item O1) |

### 3.2 Lead

| Field | Type | Used by |
|---|---|---|
| `id` | string | all |
| `firstName`, `lastName`, `email`, `phone` | string | Snapshot completeness, duplicates, Lead Detail |
| `companyName` | string | Snapshot completeness, duplicates, Lead Detail |
| `jobTitle` | string | Snapshot completeness, ICP Buyer role (PlayClay Title) |
| `source` | string | Snapshot, ICP Lead source |
| `status` | string | Snapshot, ICP Engagement status |
| `industry` | string | Snapshot completeness, ICP Industry |
| `companySize` | string | Snapshot completeness |
| `rating` | string | ICP Lead rating (open item O2) |
| `ownerId`, `ownerName` | string | Snapshot, `canAccess` |
| `assigneeIds` | string[] | `canAccess` |
| `createdAt`, `updatedAt` | ISO string or null | Age, revision |
| `notes` | `{ id, body }[]` | Lead Detail |

Empty and whitespace-only values normalise to `""`. A field is "empty" when it equals `""`.

### 3.3 Activity

| Field | Type | Notes |
|---|---|---|
| `id` | string | PlayClay ID |
| `channel` | `email`, `visit`, `meeting` or `note` | Unknown PlayClay types map to `note` |
| `occurredAt` | ISO string or null | |
| `summary` | string | Shown in the browser only. Never sent to the LLM. |

### 3.4 ICP_Rules configuration (R15.AC1, R15.AC2, R15.AC21)

```js
export const ICP_RULES = {
  version: "v1.0",
  minCriteriaWithData: 3,
  thresholds: { strong: 70, medium: 40 },          // percent, compared on the unrounded score
  values: { "Match": 1, "Partial match": 0.5, "No match": 0 },
  criteria: [
    { key: "industry",   label: "Industry",          field: "industry", weight: 25,
      match:   ["Wholesale/distribution", "Manufacturing", "Professional services", "Financial services", "Technology"],
      partial: ["Retail", "Healthcare", "Education"],
      none:    ["Government", "Non-profit", "Personal/individual"] },
    { key: "buyerRole",  label: "Buyer role",        field: "jobTitle", weight: 25,
      match:   ["Owner", "CEO", "Director", "VP", "Head of Sales", "CIO/IT Head"],
      partial: ["Sales Manager", "IT Manager", "Operations Manager"],
      none:    ["Executive", "Intern", "Student", "Consultant"] },
    { key: "leadSource", label: "Lead source",       field: "source",   weight: 20,
      match:   ["Referral", "Partner", "Demo request"],
      partial: ["Webinar", "Trade show", "Web form"],
      none:    ["Purchased list", "Cold call"] },
    { key: "engagement", label: "Engagement status", field: "status",   weight: 15,
      match:   ["Working", "Contacted"],
      partial: ["Open/New"],
      none:    ["Unqualified", "Not interested"] },
    { key: "rating",     label: "Lead rating",       field: "rating",   weight: 15,
      match:   ["Hot"],
      partial: ["Warm"],
      none:    ["Cold"] },
  ],
};
```

| # | Criterion | PlayClay field | Lead field | Weight |
|---|---|---|---|---|
| 1 | Industry | Industry | `industry` | 25 |
| 2 | Buyer role | Title | `jobTitle` | 25 |
| 3 | Lead source | Lead Source | `source` | 20 |
| 4 | Engagement status | Lead Status | `status` | 15 |
| 5 | Lead rating | Rating | `rating` | 15 |
| | **Total** | | | **100** |

The module asserts at load time that the weights sum to 100 and that no value appears in more than one list of the same criterion. Any change to criteria, fields, values, weights, result values or thresholds must change `version` (R15.AC21). The version is part of the cache revision, so a new version recomputes Fit on the next refresh (R6.AC5).

### 3.5 Fit result

```jsonc
{
  "version": "v1.0",
  "label": "Strong fit",            // "Strong fit" | "Medium fit" | "Weak fit" | "Not enough data to assess fit"
  "score": 73.5,                    // one decimal; null when label is "Not enough data to assess fit"
  "pointsEarned": 62.5,
  "weightAssessed": 85,
  "criteriaWithData": 4,
  "summary": "Strong fit (73.5%) · ICP rules v1.0 · Lead rating: Not available",
  "rows": [
    { "key": "industry",   "criterion": "Industry",          "value": "Manufacturing", "result": "Match",         "weight": 25, "points": 25 },
    { "key": "buyerRole",  "criterion": "Buyer role",        "value": "Sales Manager", "result": "Partial match", "weight": 25, "points": 12.5 },
    { "key": "leadSource", "criterion": "Lead source",       "value": "Webinar",       "result": "Partial match", "weight": 20, "points": 10 },
    { "key": "engagement", "criterion": "Engagement status", "value": "Working",       "result": "Match",         "weight": 15, "points": 15 },
    { "key": "rating",     "criterion": "Lead rating",       "value": "",              "result": "Not available", "weight": 15, "points": null }
  ]
}
```

`rows` always has five entries in the order of section 3.4. The ICP_Result vocabulary is exactly `Match`, `Partial match`, `No match` and `Not available`, as written in R15.

### 3.6 Analysis result (cache value and API response)

```jsonc
{
  "leadId": "string",
  "computedAt": "2026-12-17T10:15:00.000Z",
  "snapshot": {
    "status": "", "source": "", "ownerName": "",
    "ageDays": 12,
    "completeness": 80,
    "missingFields": ["phone", "company size"]
  },
  "fit": { /* section 3.5 */ },
  "activity": {
    "empty": false,
    "message": null,
    "timeline": [ { "id": "", "channel": "email", "occurredAt": "", "summary": "" } ],
    "trend": { "30": { "email": 0, "visit": 0, "meeting": 0, "note": 0 }, "60": { }, "90": { } }
  },
  "duplicateIds": ["lead-id"],
  "aiSummary":      { "available": true, "statements": [ { "text": "", "sources": [ { "type": "lead", "id": "" } ] } ] },
  "risks":          { "available": false, "message": "Risks and Gaps unavailable — LLM service unreachable. Computed sections are up to date." },
  "nextBestAction": { "available": true, "step": "", "sources": [ { "type": "lead", "id": "" } ], "rationale": [ { "text": "", "sources": [] } ] },
  "refreshing": false,
  "refreshSlow": false,
  "refreshFailed": false,
  "refreshMessage": null,
  "decision": null
}
```

While a first computation is still running the response is HTTP 202 with `{ "pending": true, "slow": false, "message": null }` (section 6.2).

### 3.7 NBA_Decision

`{ repId, leadId, actionText, decision: "Accept" | "Dismiss", at: ISO-8601 UTC }`. The identity key is `repId|leadId|actionText`. A second submission for the same key returns the stored entry and does not overwrite it (R11.AC5, R11.AC6).

### 3.8 Source_Reference

`{ type: "lead" | "activity", id: string }`. The source catalog for one lead contains the lead, every activity with a PlayClay ID, and every Possible_Duplicate lead. The LLM may cite only IDs from this catalog. The agent resolves each cited ID to its `{ type, id }` before returning the statement (R9.AC3).

---

## Deterministic Computation

All functions in this section are pure (P13). None calls the LLM (R7.AC4, R15.AC22).

### 4.1 Snapshot (R5, R14.AC2)

- Required fields (10), in this order: first name, last name, email, company name, job title, phone, lead source, lead status, industry, company size.
- `completeness = round(N ÷ 10 × 100)` where N is the number of non-empty required fields (R5.AC2, R5.AC4).
- `missingFields` lists the labels of empty required fields in the order above (R5.AC3, R14.AC2).
- `ageDays = max(0, floor((asOf − createdAt) ÷ 86 400 000))`, or `null` when `createdAt` is missing or invalid.
- `status`, `source` and `ownerName` are copied from the lead (R5.AC1).

### 4.2 Fit (R6, R15)

`fit(lead, rules)` returns the Fit result in section 3.5.

1. **Read.** For each criterion in rule order, `value = trim(lead[criterion.field])`.
2. **Classify** (comparison is case-insensitive on trimmed text, see open item O4):
   - `value === ""` → `Not available` (R15.AC8).
   - `value` in `match` → `Match`; in `partial` → `Partial match`; in `none` → `No match` (R15.AC3, R15.AC4, R15.AC5, R15.AC6, R15.AC7).
   - Any other non-empty value → `No match` (R15.AC9).
3. **Points.** For a row with data, `points = weight × values[result]`: Match = weight × 1, Partial match = weight × 0.5, No match = 0 (R15.AC10). A `Not available` row has `points = null`.
4. **Totals.** `criteriaWithData` = rows not `Not available`. `weightAssessed` = sum of their weights. `pointsEarned` = sum of their points. A `Not available` row adds to neither total (R15.AC12).
5. **Minimum data.** If `criteriaWithData < 3`, `label = "Not enough data to assess fit"` and `score = null`. This check runs before any threshold, so it wins even when the available criteria would score 100% (R15.AC16, R15.AC29).
6. **Score.** Otherwise `score = pointsEarned ÷ weightAssessed × 100` (R15.AC11, R15.AC17).
7. **Label** on the unrounded score (open item O3): `score ≥ 70` → `Strong fit`; `40 ≤ score < 70` → `Medium fit`; `score < 40` → `Weak fit` (R15.AC13 to R15.AC15).
8. **Display score** is rounded to one decimal place (R15.AC19).
9. **Summary line** is `"{label} ({score}%) · ICP rules {version}"`, followed by `" · {criterion}: Not available"` for each row without data, in rule order. With `Not enough data to assess fit` the `({score}%)` part is omitted (R15.AC19).

**Arithmetic.** Points are held as integers in half-units (Match = 2 × weight, Partial match = weight, No match = 0), and threshold checks compare `100 × halfPoints` with `threshold × 2 × weightAssessed`. Only the displayed score uses division. This keeps the exact 70% and 40% boundaries in R15.AC25 and R15.AC26 free of floating-point error.

**Worked example (R15.AC23).** Manufacturing → Match 25; Sales Manager → Partial match 12.5; Webinar → Partial match 10; Working → Match 15; Rating empty → Not available. Points 62.5, weight assessed 85, score 73.5, `Strong fit`, summary `Strong fit (73.5%) · ICP rules v1.0 · Lead rating: Not available`. Counting the empty rating as No match would give 62.5% and Medium fit, which R15.AC24 forbids.

**R6 alignment.** R6 governs layout: one row per ICP dimension (R6.AC1), a classification badge per row (R6.AC2), a visual flag when the feeding field is empty (R6.AC3), the rules version (R6.AC4), and recomputation on a new rules version (R6.AC5). R15 supplies the classification values. The R6 words map as: Matched → `Match`, Partial → `Partial match`, Missing → `Not available`, Unknown → `No match` (see Conflicts C1).

### 4.3 Activity (R7, R14.AC1)

- `timeline` is every activity sorted by `occurredAt`, newest first. Rows with an invalid or missing date sort last (R7.AC1).
- `trend["30" | "60" | "90"][channel]` counts activities of that channel with `0 ≤ asOf − occurredAt ≤ N days`, for channels email, visit, meeting and note. The windows overlap (R7.AC2).
- With no activities: `{ empty: true, message: "No activity yet", timeline: [], trend: null }` (R7.AC3, R14.AC1).

### 4.4 Possible duplicates (R10.AC6)

Another lead in the organisation is a Possible_Duplicate when its ID differs from the target and either:

- both emails are non-empty and equal, case-insensitive; or
- first name, last name and company name are all non-empty on both leads and equal, case-insensitive.

The target lead is never returned. Duplicates are found across all organisation leads the agent reads, not only leads the caller can access. A duplicate link to a lead the caller cannot open shows "Access denied" on Lead Detail.

### 4.5 Source catalog and revision

- `sourceCatalog(lead, activities, duplicateIds)` returns `{ type, id }` for the lead, each activity with a PlayClay ID, and each duplicate.
- `revisionOf(lead, activities, rulesVersion) = leadId | lead.updatedAt | latest activity occurredAt | activity count | rulesVersion`.

### 4.6 Access (R2.AC1, R2.AC2, R3.AC1 to R3.AC3, R4.AC4, NFR4)

`canAccess(user, lead)` returns true when:

- `lead.ownerId === user.userId`, or `lead.assigneeIds` contains `user.userId`; or
- `user.role === "manager"` and `user.teamMemberIds` contains `lead.ownerId`.

It returns false otherwise, including for every user with role `other`.

---

## LLM Pipeline

### 5.1 LLM_Input (R9.AC5, R12.AC1, R12.AC2, R-AI5)

| Included | Excluded |
|---|---|
| Lead ID and a `sparse` flag (section 5.4) | First name, last name, email, phone |
| Snapshot: completeness, missing field labels, age, status, source | Company name, owner name |
| Fit: version, label, score, and per row the criterion, value and result | Notes text, activity summaries |
| Activity: per item `id`, `channel`, `occurredAt`, and the 30/60/90 trend | |
| Duplicate lead IDs | |
| `sources`: the source catalog | |

Fit row values (industry, title, lead source, status, rating) are included as grounding. None is a personal data field named in R9.AC5 or R12.AC1.

### 5.2 Call

- Bedrock Converse API. Model ID from `BEDROCK_MODEL_ID`. Credentials from the runtime's AWS role.
- `AbortSignal.timeout(30000)`. A timeout or SDK error counts as "LLM unreachable" (R9.AC4, R10.AC5, R11.AC7).
- If `BEDROCK_MODEL_ID` is empty, no call is made and the three sections are unavailable.
- The prompt states: use only the given JSON; write one sentence per statement; cite only IDs from `sources`; AI Summary is prose with no bullets, tables or headings; return `summaryInsufficient: true` instead of a summary when the data is not enough; Risks and Gaps cover missing fields and Possible_Duplicates in the input; Next Best Action is one step with its rationale.
- Expected reply: `{ summary: Statement[], summaryInsufficient?: boolean, risks: Statement[], nextBestAction: { step, sources[], rationale: Statement[] } }` with `Statement = { text, sources[] }`.

### 5.3 Validation (enforced in code, P7, P10)

Each section is validated independently and accepted only when every check passes:

1. It is a non-empty list of statements (for Next Best Action, a non-empty `step` plus its rationale).
2. Each statement has non-empty text and at least one source (R9.AC3, R10.AC3, R11.AC3, R-AI1).
3. Every cited ID is in the source catalog. An unknown ID fails the section (R14.AC4, R-AI1).
4. Each statement is one sentence: at most one terminal `.`, `!` or `?`, and only at the end.
5. AI Summary only: no statement starts with `-`, `*`, `#`, `|` or a list number, and none contains a line break (R9.AC1).
6. Word count, splitting on whitespace across all statements of the section, is at most 120 for AI Summary, 80 for Risks and Gaps, and 80 for Next Best Action counting the step and rationale together (R9.AC2, R10.AC2, R11.AC2, R-AI4).

A failing section is discarded and replaced by its message from section 5.4 (R14.AC4). Malformed JSON fails all three sections.

### 5.4 Section messages (R9.AC4, R10.AC5, R11.AC7, R14.AC3, R-AI2)

| Condition | AI Summary | Risks and Gaps | Next Best Action |
|---|---|---|---|
| LLM unreachable, timeout, unconfigured, or section failed validation | `Summary unavailable — LLM service unreachable. Computed sections are up to date.` | `Risks and Gaps unavailable — LLM service unreachable. Computed sections are up to date.` | `Next Best Action unavailable — LLM service unreachable. Computed sections are up to date.` |
| Insufficient data | `Insufficient data for summary` | as above | as above |

"Insufficient data" applies when `sparse` is true (completeness below 50% and no activity), or when the model returns `summaryInsufficient: true`. For a sparse lead the AI Summary is not requested; Risks and Gaps and Next Best Action are still requested.

Possible_Duplicate links are rendered from `duplicateIds`, not from LLM text, so they appear even when the Risks and Gaps text is unavailable (R10.AC4).

### 5.5 Next Best Action decisions (R11, R-AI3, P2)

- The `decision` action loads the current analysis for the lead, takes `nextBestAction.step` from the server's own result, and stores an NBA_Decision with rep ID, lead ID, action text, decision and UTC timestamp (R11.AC5). The client sends only the lead ID and the choice.
- It returns 409 when no Next Best Action is available.
- Each `analysis` response carries `decision` for the current step. When it is set, the browser shows the decision and its UTC timestamp and hides Accept and Dismiss (R11.AC4, R11.AC6).
- The system never acts on the suggestion.

---

## Caching and Refresh

### 6.1 Open flow

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  participant A as Analysis_Service
  participant P as PlayClay
  participant K as Cache
  participant L as Bedrock

  B->>S: analysis(leadId)
  S->>A: open(user, leadId)
  A->>P: lead(id)
  A->>A: 404 if missing, 403 if !canAccess
  A->>P: activities(id)
  A->>K: get(leadId, revision)
  alt fresh hit
    A-->>B: 200 cached result
  else stale value exists
    A->>A: start or join job
    A-->>B: 200 previous result + refreshing
  else no value
    A->>A: start or join job
    A-->>B: 202 pending
  end
  Note over A,L: background job: compute sections, call Bedrock, validate, K.set(result)
  B->>S: poll every 5 s while pending or refreshing
```

### 6.2 Rules

| Case | Behaviour | Requirement |
|---|---|---|
| Revision equal and age under 15 minutes | 200 with the cached result. No job started. | R13.AC1, NFR1 |
| Revision changed or age 15 minutes or more, previous result exists | 200 with the previous result, `refreshing: true`, `refreshMessage: "Refreshing…"`. Start or join one job for this lead and revision. | R13.AC2, R13.AC3, R13.AC4 |
| No cached result | Start or join the job and return 202 `{ pending: true }` at once. The page shows a loading indicator. | R13.AC6, P14 |
| No cached result, job running 60 s or more | 202 `{ pending: true, slow: true, message: "Analysis is taking longer than expected — please try again shortly" }`. | R13.AC7 |
| Refresh running 60 s or more | 200 with the previous result, `refreshSlow: true`, `refreshMessage: "Refresh taking longer than expected — showing last cached analysis"`. | R13.AC5 |
| Refresh failed, previous result exists | 200 with the previous result, `refreshFailed: true`, `refreshMessage: "Refresh failed — showing last cached analysis. Retry by reloading the page."`. The previous value stays in the cache. | R13.AC9 |
| First computation failed, no previous result | 502 `PlayClay is unavailable`. | Error handling |
| Background recheck every 5 minutes | For each cached lead, re-read the lead and activities with the token of the last user who opened it, recompute the revision, and start a job when it changed. A rejected token skips that lead until its next open. | R13.AC2, R13.AC3, NFR2 |
| Concurrent opens of the same lead and revision | Share one in-flight job. | P14 |
| Any completed result | Carries `computedAt` in UTC; the page shows it. | R13.AC8, NFR9 |

An LLM failure never fails a job. The job completes with the three computed sections and the AI sections marked unavailable, so a cached result is still served within 5 seconds during an LLM outage (NFR7). A job fails only when PlayClay data cannot be read.

Worst-case freshness: a change is detected within 5 minutes by the recheck, and the job finishes well inside the remaining 10 minutes (Bedrock call capped at 30 s), meeting the 15-minute limit (R13.AC3, NFR2).

### 6.3 Polling

The Analysis page re-requests every 5 seconds while the response is 202 or `refreshing` is true. It stops on a completed result, `refreshFailed`, `refreshSlow`, or a 202 with `slow: true`.

---

## Components and Interfaces

### 7.1 Invocation protocol

`POST /invocations` with a JSON body. For a deployed runtime the browser sends `Authorization: Bearer <PlayClay token>` and `X-Amzn-Bedrock-AgentCore-Runtime-Session-Id`. In local development the Angular dev server proxies `/api/invocations` to the local agent. While the feature flag is enabled, `GET /ping` returns `{ "status": "Healthy" }`.

Every action except `login` reads `session` from the body. A missing token or organisation ID returns 401.

| `action` | Fields | Success | Errors |
|---|---|---|---|
| `login` | `userName`, `password` | 200 `{ token, organizationId, userId, name, role, teamMemberIds }` | 401 `Invalid email or password` |
| `leads` | `session`, `page`, `q` | 200 `{ leads[], page, pages, total }` | 401, 502 |
| `lead` | `session`, `leadId` | 200 `{ lead, activities[] }`, activities newest first | 401, 403, 404, 502 |
| `analysis` | `session`, `leadId` | 200 analysis result (3.6), or 202 pending (6.2) | 401, 403, 404, 502 |
| `decision` | `session`, `leadId`, `decision` | 200 NBA_Decision | 400, 401, 403, 404, 409 |

**`leads`.** The agent reads the organisation's leads from PlayClay, keeps those where `canAccess(user, lead)` is true (R2.AC1, R2.AC2), filters by case-insensitive substring of `firstName + " " + lastName` or `companyName` when `q` is non-empty (R2.AC3), and returns page `page` of 20 (R2.AC4). Each row has `id`, lead name, company name, status, owner name and `ageDays` (R2.AC1). An empty result returns `leads: []`.

**`lead`.** Returns all lead fields, notes and activities (R3.AC1, R3.AC2).

### 7.2 Agent interfaces

| Function | Signature | Notes |
|---|---|---|
| `playclay.login` | `({ userName, password }) → User` | Throws status 401 on bad credentials |
| `playclay.lead` | `(id, user) → Lead \| null` | `null` when PlayClay has no such lead |
| `playclay.leads` | `(user) → Lead[]` | All organisation leads, paged internally |
| `playclay.activities` | `(id, user) → Activity[]` | All pages |
| `analysis.openLead` | `(user, id) → { lead, activities }` | 404, then 403 checks (D2) |
| `analysis.open` | `(user, id, now) → result \| pending` | Section 6.2 |
| `decisions.get` / `decisions.add` | `(repId, leadId, actionText)` / `(entry)` | Section 3.7 |
| `llm.complete` | `(llmInput) → { summary, risks, nextBestAction }` | Validated, section 5.3 |

---

## Error Handling

### 8.1 Status mapping

| Condition | HTTP | Message |
|---|---|---|
| Feature flag not `"enabled"` (every route, including `/ping`) | 404 | `Not found` |
| Missing session token or organisation ID; upstream 401 | 401 | `Unauthenticated` |
| Lead does not exist | 404 | `Lead not found` |
| Lead exists and `canAccess` is false; upstream 403 | 403 | `Access denied` |
| PlayClay 5xx, network failure or business error | 502 | `PlayClay is unavailable` |
| Invalid body (bad JSON, unknown action, bad decision value) | 400 | Specific message |
| No Next Best Action to decide on | 409 | `Next Best Action unavailable` |

The 404 check always runs before the 403 check, so a missing lead returns 404 to every caller (P18).

### 8.2 Failure behaviour

| Failure | Behaviour |
|---|---|
| Bedrock unreachable or slow | Computed sections shown; AI sections show their messages (5.4) |
| LLM output invalid or ungrounded | That section discarded and its message shown (5.3) |
| Refresh fails | Previous result kept and shown with the failure message (6.2) |
| Session expired | 401, then the web app clears the session and opens Login (9.2) |

Server errors log only `{ status, path }` (section 10).

---

## Web Application

### 9.1 Routes

| Path | Component | Guard |
|---|---|---|
| `/login` | `LoginComponent` | none |
| `/leads` | `LeadsComponent` | signed in |
| `/leads/:id` | `DetailComponent` | signed in |
| `/leads/:id/analysis` | `AnalysisComponent` | signed in |
| empty path | redirect to `/leads` | |

`SessionService` keeps the User in memory only. Only the AgentCore runtime session ID is kept in `sessionStorage`.

### 9.2 Behaviour by screen

| Screen | Behaviour | Requirement |
|---|---|---|
| Any route | The guard sends a user with no session to `/login`. An interceptor clears the session and navigates to `/login` on any 401. | R1.AC1, R1.AC4, R4.AC5, NFR3 |
| Login | Email and password form. On 401 show "Invalid email or password", keep the email value, store no session. On success store the session and go to `/leads`. | R1.AC2, R1.AC3 |
| Leads | Table of lead name, company, status, owner, age in days. Search box updates the table. Page controls when there is more than one page of 20. "No leads found" for an empty result. Row click opens `/leads/{id}`. "Analyse lead" on a row opens `/leads/{id}/analysis`. | R2.AC1, R2.AC2, R2.AC3, R2.AC4, R2.AC5, R2.AC6, R2.AC7 |
| Lead Detail | All lead fields, notes, activities newest first, and an "Analyse lead" button to `/leads/{id}/analysis`. "Access denied" on 403, "Lead not found" on 404. | R3.AC1, R3.AC2, R3.AC3, R3.AC4, R3.AC5, R4.AC1 |
| Analysis | Six sections in the order of section 9.3. "Access denied" on 403, "Lead not found" on 404. | R4.AC1, R4.AC2, R4.AC3, R4.AC4 |

### 9.3 Analysis page layout

| Section | Content | Requirement |
|---|---|---|
| Header | Back link, "Computed {UTC timestamp}", loading indicator, and the refreshing, slow and failure messages | R13.AC4 to R13.AC9 |
| Snapshot | Status, source, owner, age in days, Data_Completeness %, and the list of missing fields below the percentage when under 100% | R5.AC1 to R5.AC3, R14.AC2 |
| Fit | Fit_Label badge, Fit_Score to one decimal (for Strong, Medium or Weak only), ICP rules version, and the summary line. A table of all five criteria with lead value and ICP_Result. Rows with `Not available` show "Not available" and are visually flagged. | R6.AC1 to R6.AC4, R15.AC18, R15.AC19 |
| Activity | Reverse-chronological timeline and the 30/60/90 by channel table, or "No activity yet" instead of both | R7.AC1 to R7.AC3, R14.AC1 |
| AI Summary | One prose paragraph with a `type:id` source badge after each sentence, or its message | R9.AC1, R9.AC3, R9.AC4, R14.AC3 |
| Risks and Gaps | Sentences with source badges, or its message, and Possible_Duplicate IDs as links to `/leads/{id}` | R10.AC1, R10.AC3 to R10.AC5 |
| Next Best Action | Step, rationale with source badges, and Accept and Dismiss; or the recorded decision with UTC timestamp; or its message | R11.AC1, R11.AC3, R11.AC4, R11.AC6, R11.AC7 |

No section renders blank (P3).

---

## Security, Privacy and Configuration

| Concern | Design | Requirement |
|---|---|---|
| Feature flag | Enabled only when `FEATURE_LEAD_ANALYSIS === "enabled"`. Checked once at the top of the request handler, before routing. Otherwise every route returns 404. No per-route checks and no test bypass. | R1.AC5, NFR8, P12 |
| Configuration and secrets | Read from environment variables only: `FEATURE_LEAD_ANALYSIS`, `BEDROCK_MODEL_ID`, `WEB_ORIGIN`, `PORT`, PlayClay login, leads and activity URLs, optional `PLAYCLAY_ORG_ID`. Bedrock access uses the runtime's AWS role. The committed example env file holds placeholders only. | R12.AC4, P9 |
| Outbound calls | The agent calls only PlayClay (with the user's token) and Bedrock. Only the LLM_Input (5.1) is sent to Bedrock. | R12.AC1, R12.AC2, NFR5 |
| Logging | Only `{ status, path }` on 5xx. No request bodies, lead fields, tokens or upstream error text. | R12.AC3, NFR6 |
| Session | The PlayClay token, held in browser memory and sent with each invocation. It expires when PlayClay returns 401. The agent keeps the last token per cached lead in memory only, for the background recheck. | R1.AC4 |
| Access control | `canAccess` on every lead-scoped action and on the leads list (4.6). | R2.AC1, R2.AC2, R3.AC3, R4.AC4, NFR4, P17 |
| CORS | Browser calls are allowed only from `WEB_ORIGIN`. | R12.AC1 |
| AgentCore inbound auth | The runtime authorizer accepts the PlayClay Cognito token. | R1.AC1 |
| Synthetic data | Tests and fixtures use invented names and `example.com` addresses. | P8 |

---

## Deployment

- The agent is built from a Dockerfile into a `linux/arm64` image with no secrets inside, pushed to Amazon ECR, and run as an AgentCore runtime in `ap-south-1`.
- A deploy script in `agent/infra/` creates the ECR repository, an IAM role limited to Bedrock model invocation, and the runtime, and passes configuration as environment variables.
- The Angular app is built with `ng build` for a staging static host. `environment.ts` holds the runtime ARN and region. With an empty ARN the dev server proxies to a local agent.
- Staging only.

---

## Correctness Properties

Each property is checked by one `fast-check` test with at least 100 runs. The classification examples (R15.AC3, R15.AC4, R15.AC5, R15.AC6, R15.AC7) and worked scenarios (R15.AC23, R15.AC24, R15.AC25, R15.AC26, R15.AC27, R15.AC28, R15.AC29, R15.AC30) are separate example tests using the exact numbers in the requirements.

### Property 1: Data_Completeness formula

For any lead, `completeness = round(N ÷ 10 × 100)` where N is the number of non-empty required fields, and `missingFields.length = 10 − N`.

**Validates: Requirements R5.AC2, R5.AC3, R5.AC4**

### Property 2: Activity ordering and windows

For any activity list, the timeline is non-increasing by `occurredAt`, and for every channel the 30-day count ≤ 60-day count ≤ 90-day count.

**Validates: Requirements R7.AC1, R7.AC2**

### Property 3: Duplicate detection

For any target lead and lead list, `duplicates` never contains the target ID, and every returned lead shares a non-empty email with the target, or a non-empty first name, last name and company name triple, case-insensitive.

**Validates: Requirements R10.AC6**

### Property 4: Fit row structure

For any lead, `fit` returns exactly five rows in rule order, each with an ICP_Result of `Match`, `Partial match`, `No match` or `Not available`, and each row's `value` equals the trimmed lead field it was based on.

**Validates: Requirements R15.AC1, R15.AC18, R6.AC1, R6.AC2**

### Property 5: Empty and unlisted values

For any criterion, an empty field gives `Not available`, and a non-empty value not in any list for that criterion gives `No match` and counts as a criterion with data.

**Validates: Requirements R15.AC8, R15.AC9, R6.AC3**

### Property 6: Points and score

For any lead with at least three criteria with data, each row's points equal weight × value, and `score = Σpoints ÷ Σweights-with-data × 100`.

**Validates: Requirements R15.AC10, R15.AC11**

### Property 7: Missing criteria excluded

For any lead, a `Not available` row adds nothing to `pointsEarned` or `weightAssessed`. Replacing a `Not available` field with a `No match` value never raises the score.

**Validates: Requirements R15.AC12, R15.AC24**

### Property 8: Fit_Label assignment

For any lead, the label is `Not enough data to assess fit` whenever fewer than three criteria have data, regardless of score; otherwise `Strong fit` when score ≥ 70, `Medium fit` when 40 ≤ score < 70, and `Weak fit` when score < 40.

**Validates: Requirements R15.AC13, R15.AC14, R15.AC15, R15.AC16, R15.AC17**

### Property 9: Fit determinism

For any lead and rules, two calls of `fit` with equal inputs return deeply equal outputs, including `version`.

**Validates: Requirements R15.AC20, R15.AC22**

### Property 10: Rules configuration integrity

For the active ICP_Rules, the weights are Industry 25, Buyer role 25, Lead source 20, Engagement status 15, Lead rating 15, and they sum to 100.

**Validates: Requirements R15.AC2, R15.AC21**

### Property 11: LLM output validation

For any LLM reply, an accepted section is within its word limit, has at least one catalog source on every statement, and has one sentence per statement; any section breaking a rule is discarded.

**Validates: Requirements R9.AC2, R10.AC2, R11.AC2, R14.AC4, R-AI1, R-AI4**

### Property 12: Prompt contains no personal data

For any lead and activity set, the serialised LLM prompt contains none of the lead's first name, last name, email or phone values.

**Validates: Requirements R9.AC5, R12.AC2, R-AI5**

### Property 13: Cache reuse

For any sequence of opens within 15 minutes with an unchanged revision, only the first starts a compute job.

**Validates: Requirements R13.AC1**

### Property 14: Decision idempotence

For any decision submitted twice for the same rep, lead and action text, the stored entry is the first one.

**Validates: Requirements R11.AC5, R11.AC6**

### Property 15: Access rule

For any user and lead, `canAccess` is true exactly when the user owns or is assigned the lead, or is a manager whose team includes the lead's owner.

**Validates: Requirements R2.AC1, R2.AC2, R3.AC3, R4.AC4, NFR4**

---

## Testing Strategy

| Layer | Tool | Scope |
|---|---|---|
| Unit and property, agent | `node:test`, `fast-check` | Snapshot, Fit, ICP rules, Activity, duplicates, `canAccess`, LLM validation, word counting |
| Example, agent | `node:test` | R15 worked scenarios; section messages; flag behaviour |
| Integration, agent | `node:test` against the request handler with fake PlayClay and fake LLM | Each action; status mapping; Rep, Manager and outsider access; cache states with an injected clock; background recheck; decision storage |
| AI grounding, agent | `node:test` with a fake LLM | Unknown source ID, missing source, over-limit text, bullets, multi-sentence statements, `summaryInsufficient`, sparse lead |
| Security, agent | `node:test` | Prompt boundary; outbound host allow-list using a recording fake `fetch`; log scan; secret scan; fixture email domain check |
| Performance, agent | `node:test` with timing | p95 under 5 s for cache hits and during an LLM outage; new analysis within 15 minutes of a change with an injected clock |
| Unit, web | Angular testing utilities | Guard, interceptor, Login error, Leads table and empty state, Detail errors, Fit rendering, unavailable messages, Accept and Dismiss, polling |

| Criteria | Test type |
|---|---|
| R1, R2, R3, R4 | Integration and component examples |
| R5, R6, R7, R10.AC6, R15 | Property and example |
| R9, R10, R11, R14, R-AI1 to R-AI5 | Property (validation), AI grounding examples, component examples |
| R12, NFR5, NFR6 | Security tests |
| R13, NFR1, NFR2, NFR7, NFR9 | Integration with injected clock, performance tests |
| NFR3, NFR4, NFR8 | Integration |

Tests derive from the acceptance criteria (P15). All fixtures are synthetic (P8).

---

## Traceability

| Requirement | Design sections | Tasks |
|---|---|---|
| R1 | 7.1, 8.1, 9.1, 9.2, Security | 2.1, 2.3, 2.4, 2.6, 3.2, 8.1, 10.1, 10.3, 10.4, 10.10 |
| R2 | 4.6, 7.1, 9.2 | 3.2, 4.18, 4.19, 8.2, 8.6, 8.7, 10.5, 10.10 |
| R3 | 4.6, 7.1, 8.1, 9.2 | 3.1, 3.2, 4.18, 8.3, 8.6, 8.7, 10.6 |
| R4 | 7.1, 8.1, 9.2, 9.3 | 2.4, 2.6, 8.4, 8.6, 8.7, 10.1, 10.6, 10.7, 10.8 |
| R5 | 4.1, 9.3 | 4.1, 4.2, 10.7 |
| R6 | 3.4, 4.2, 4.5, 9.3 | 4.3, 4.5, 4.6, 4.7, 4.17, 10.7 |
| R7 | 4.3, 9.3 | 4.13, 4.14, 10.7 |
| R9 | 5.1 to 5.4, 9.3 | 6.1 to 6.8, 10.8 |
| R10 | 4.4, 5.3, 5.4, 9.3 | 4.15, 4.16, 6.4, 6.6, 6.7, 10.8 |
| R11 | 3.7, 5.3 to 5.5, 9.3 | 6.4, 6.6, 6.7, 7.5, 7.6, 8.4, 8.5, 8.6, 10.8, 10.10 |
| R12 | 5.1, Security, Deployment | 2.2, 2.4, 2.5, 6.1, 6.2, 11.1, 11.2, 12.1, 12.2 |
| R13 | 4.5, 6.1 to 6.3, 9.3 | 4.17, 7.1 to 7.4, 7.7 to 7.9, 8.4, 10.7, 10.9, 10.10 |
| R14 | 4.1, 4.3, 5.3, 5.4, 9.3 | 4.1, 4.13, 6.4, 6.6, 6.7, 6.8, 10.7, 10.8 |
| R15 | 3.4, 3.5, 4.2, 9.3 | 3.1, 4.3 to 4.12, 4.17, 10.7, 10.10 |
| NFR1 | 6.2 | 7.1, 7.9 |
| NFR2 | 6.2 | 7.1, 7.7, 7.8 |
| NFR3 | 8.1, 9.2 | 2.3, 2.6, 10.1, 10.3 |
| NFR4 | 4.6, 8.1 | 4.18, 4.19, 8.7 |
| NFR5 | 5.1, Security | 6.1, 6.2, 11.2 |
| NFR6 | Security | 2.4, 11.1 |
| NFR7 | 6.2 | 7.2, 7.4, 7.9 |
| NFR8 | Security | 2.1, 2.6 |
| NFR9 | 3.6, 6.2 | 7.2, 10.7 |
| R-AI1 | 5.2, 5.3 | 6.3, 6.4, 6.5, 6.8 |
| R-AI2 | 5.4 | 6.6, 6.7, 6.8 |
| R-AI3 | 5.5 | 7.5, 8.5 |
| R-AI4 | 5.3 | 6.4, 6.5 |
| R-AI5 | 5.1 | 6.1, 6.2 |

---

## Open Items and Conflicts

### Open items (assumptions in this design)

| # | Item | Assumption |
|---|---|---|
| O1 | Source of `role` and `teamMemberIds` in the PlayClay login profile | Available from PlayClay. If not, D1 falls back to PlayClay's own scoping, and task 3.2 records the gap. |
| O2 | PlayClay property name for Rating | `rating`, then `lead_rating`. Confirm against a live record. |
| O3 | Requirements Q6: thresholds on the unrounded score | Yes. 69.95 is `Medium fit` though it displays as 70.0%. |
| O4 | Requirements Q7: case and whitespace in matching | Trimmed and case-insensitive. No score shown for `Not enough data to assess fit`, as R15.AC19 requires. |
| O5 | Threshold for `sparse` (5.4) | Completeness below 50% and no activity. |

### Conflicts with read-only documents

These cannot be resolved without changing `requirements.md` or `principles.md`. The design follows R15.

| # | Conflict | Design position |
|---|---|---|
| C1 | R6 classifications (Matched, Partial, Missing, Unknown), requirements Section 7 ("Aggregate fit score … out of scope"), Q2, and principle P4 ("No aggregate score") versus R15's Fit_Score and Fit_Label. Q5 is open. | R15 is followed. The R6 layout is kept with R15 values (4.2). |
| C2 | Principle P15 names Hypothesis for backend property tests; the backend is Node.js. | `fast-check` is used. |
| C3 | NFR3 states HTTP 302 for unauthenticated requests. The agent serves JSON and the pages are a single-page app. | The agent returns 401; the Angular guard and interceptor redirect to Login. |
| C4 | R1.AC5 requires HTTP 404 for all routes when the flag is off. The agent does this; a static host serving the Angular files is outside the agent. | The web app receives 404 from every agent call. The static host must be configured separately to return 404. |
| C5 | Requirements Section 8 lists tasks T1 to T15, which do not exist in `tasks.md`. | The traceability table above is the current mapping. |

---

## Change Log

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-17 | | Initial design |
| 1.1 | 2026-12-17 | | Rewritten from the requirements only, on the Node.js and Angular stack |
| 1.2 | 2026-12-17 | | Removed manual refresh, partial-results message and cookie session; flag returns 404 on every route; added background recheck, scoping and performance tests |
| 1.3 | 2026-12-17 | | Agent-side `canAccess` (P17); 404 before 403 (P18); 202 on cache miss with no wait (P14); full R15 Fit spec with criterion table and result model; prose and one-sentence validation; insufficient-data rule; error handling section; traceability to tasks; conflicts listed |
