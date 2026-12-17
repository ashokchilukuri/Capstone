# Implementation Plan: PlayClay Lead Analysis

## Overview

This plan implements `design.md` v1.3 for `requirements.md` v1.1. The agent (`agent/`) is Node.js 20+ with ES modules and `node:http`. The web app (`web/`) is Angular 19 with standalone components. Tests use `node:test` and `fast-check` with at least 100 runs per property test. All fixtures use synthetic data only (P8).

Each subtask is one pull request (P16). Tasks marked `*` are optional test tasks. Section numbers such as "design 4.2" refer to `design.md`.

## Tasks

- [ ] 1. Set up tooling and test fixtures
  - [ ] 1.1 Add test dependencies and scripts
    - Add `fast-check` as a dev dependency in `agent/package.json` and `web/package.json`
    - `npm test` in `agent/` runs `node --test`; `web/` gets a single-run test script
    - Done when both test commands run and exit 0 with no tests
    - _Requirements: R15.AC22_
  - [ ] 1.2 Create synthetic fixtures and fakes
    - `agent/test/fixtures.js`: builders for User (rep, manager, other), Lead, Activity and raw PlayClay records, using invented names and `example.com` emails
    - Fake PlayClay client, fake LLM (scripted replies, delays, errors), recording fake `fetch`, and an injectable clock
    - Done when fixtures are importable from every test file
    - _Requirements: R12.AC1, R12.AC3_

- [ ] 2. Build the server foundation in `agent/src/server.js`
  - [ ] 2.1 Implement the feature flag check
    - Enabled only when `FEATURE_LEAD_ANALYSIS === "enabled"`, checked once before routing
    - When disabled, every route including `/ping` returns 404 `Not found`
    - Done when no route handler reads the flag
    - _Requirements: R1.AC5, NFR8_
  - [ ] 2.2 Load configuration from environment variables
    - Read `FEATURE_LEAD_ANALYSIS`, `BEDROCK_MODEL_ID`, `WEB_ORIGIN`, `PORT`, PlayClay URLs and optional `PLAYCLAY_ORG_ID` (design, Security)
    - Committed example env file holds placeholders only
    - _Requirements: R12.AC4_
  - [ ] 2.3 Read the session from the invocation body
    - Every action except `login` reads `session.token` and `session.organizationId`; missing values return 401 `Unauthenticated`
    - No server-side session store
    - _Requirements: R1.AC1, R1.AC4, NFR3_
  - [ ] 2.4 Implement status mapping and error logging
    - Map every row of design 8.1, with the 404 check before the 403 check
    - On 5xx log only `{ status, path }`; never log bodies, lead fields, tokens or upstream error text
    - _Requirements: R3.AC3, R3.AC5, R4.AC3, R4.AC4, R12.AC3, NFR6_
  - [ ] 2.5 Implement CORS and `GET /ping`
    - Allow browser calls only from `WEB_ORIGIN`
    - `GET /ping` returns `{ "status": "Healthy" }` while the flag is enabled
    - _Requirements: R12.AC1_
  - [ ]* 2.6 Write integration tests for the server foundation
    - Flag unset, `"true"` and `"disabled"` each return 404 on every route; `"enabled"` opens them
    - Missing session returns 401; each row of design 8.1 returns its code and message
    - _Requirements: R1.AC1, R1.AC4, R1.AC5, R3.AC3, R3.AC5, R4.AC3, R4.AC4, NFR3, NFR8_

- [ ] 3. Implement the PlayClay client in `agent/src/playclay.js`
  - [ ] 3.1 Implement record normalisation
    - `normalizeLead` returns every field in design 3.2, including `rating` (PlayClay `rating`, then `lead_rating`) and `assigneeIds`; blank values become `""`
    - `normalizeActivity` maps PlayClay types to `email`, `visit`, `meeting` or `note`; unknown types become `note`
    - `normalizeUser` returns design 3.1, with `role` and `teamMemberIds` from the login profile
    - _Requirements: R3.AC1, R5.AC1, R7.AC1, R15.AC1, R15.AC7_
  - [ ] 3.2 Implement upstream calls
    - `login`, `lead`, `leads` (all pages, capped), `activities` (all pages) per design 7.2
    - Forward the user's token on every call; carry upstream 401 and 403; return `null` for a missing lead
    - Login failure throws 401 `Invalid email or password`
    - If the login profile has no role or team data, record it against design open item O1
    - _Requirements: R1.AC2, R1.AC3, R2.AC1, R2.AC2, R3.AC1, R3.AC2, R3.AC5_
  - [ ]* 3.3 Write unit tests for the PlayClay client
    - Normalisation of complete, sparse and whitespace-only records, including `rating`
    - Token forwarding, status propagation and `null` for a missing lead, using a fake `fetch`
    - _Requirements: R1.AC3, R3.AC5, R15.AC8_

- [ ] 4. Implement deterministic computation in `agent/src/compute.js` and `agent/src/icp-rules.js`
  - [ ] 4.1 Implement `snapshot` and `ageDays`
    - Ten required fields in design 4.1 order; `completeness = round(N ÷ 10 × 100)`; `missingFields` lists empty fields
    - Copy status, source and owner name; `ageDays` or `null`
    - _Requirements: R5.AC1, R5.AC2, R5.AC3, R5.AC4, R14.AC2_
  - [ ]* 4.2 Write property test for Data_Completeness
    - **Property 1: Data_Completeness formula**
    - **Validates: Requirements R5.AC2, R5.AC3, R5.AC4**
  - [ ] 4.3 Create the ICP_Rules configuration
    - Export `ICP_RULES` exactly as design 3.4: version `v1.0`, five criteria with fields, value lists and weights, result values, minimum of 3 criteria, thresholds 70 and 40
    - Assert at load time that weights sum to 100 and no value is listed twice within a criterion
    - _Requirements: R15.AC1, R15.AC2, R15.AC21_
  - [ ]* 4.4 Write property test for ICP_Rules integrity
    - **Property 10: Rules configuration integrity**
    - **Validates: Requirements R15.AC2, R15.AC21**
  - [ ] 4.5 Implement `fit(lead, rules)`
    - Follow design 4.2 steps 1 to 9: classify each criterion as `Match`, `Partial match`, `No match` or `Not available`; unlisted values are `No match`; trimmed, case-insensitive matching
    - Points as weight × value; exclude `Not available` rows from points and weight; half-unit integer arithmetic for thresholds
    - Minimum-data rule first, then `Strong fit`, `Medium fit` or `Weak fit` on the unrounded score; score rounded to one decimal; `score: null` for `Not enough data to assess fit`
    - Return the five rows with criterion, value, result, weight and points, plus `version`, totals and the summary line (design 3.5)
    - _Requirements: R6.AC1, R6.AC2, R6.AC3, R6.AC4, R15.AC1, R15.AC3, R15.AC4, R15.AC5, R15.AC6, R15.AC7, R15.AC8, R15.AC9, R15.AC10, R15.AC11, R15.AC12, R15.AC13, R15.AC14, R15.AC15, R15.AC16, R15.AC17, R15.AC18, R15.AC19, R15.AC20, R15.AC22_
  - [ ]* 4.6 Write property test for Fit row structure
    - **Property 4: Fit row structure**
    - **Validates: Requirements R15.AC1, R15.AC18, R6.AC1, R6.AC2**
  - [ ]* 4.7 Write property test for empty and unlisted values
    - **Property 5: Empty and unlisted values**
    - **Validates: Requirements R15.AC8, R15.AC9, R6.AC3**
  - [ ]* 4.8 Write property test for points and score
    - **Property 6: Points and score**
    - **Validates: Requirements R15.AC10, R15.AC11**
  - [ ]* 4.9 Write property test for exclusion of missing criteria
    - **Property 7: Missing criteria excluded**
    - **Validates: Requirements R15.AC12, R15.AC24**
  - [ ]* 4.10 Write property test for Fit_Label assignment
    - **Property 8: Fit_Label assignment**
    - **Validates: Requirements R15.AC13, R15.AC14, R15.AC15, R15.AC16, R15.AC17**
  - [ ]* 4.11 Write property test for Fit determinism
    - **Property 9: Fit determinism**
    - **Validates: Requirements R15.AC20, R15.AC22**
  - [ ]* 4.12 Write example tests for ICP classification and worked scenarios
    - Every listed value of each criterion from R15.AC3 to R15.AC7 gives the stated ICP_Result
    - R15.AC23 to R15.AC30 with the exact points, weight assessed, score, label and summary line, including `Strong fit (73.5%) · ICP rules v1.0 · Lead rating: Not available`
    - _Requirements: R15.AC3, R15.AC4, R15.AC5, R15.AC6, R15.AC7, R15.AC19, R15.AC23, R15.AC24, R15.AC25, R15.AC26, R15.AC27, R15.AC28, R15.AC29, R15.AC30_
  - [ ] 4.13 Implement `activity(rows, asOf)`
    - Timeline newest first, invalid dates last; overlapping 30/60/90-day counts for email, visit, meeting and note
    - No rows returns `{ empty: true, message: "No activity yet", timeline: [], trend: null }`
    - _Requirements: R7.AC1, R7.AC2, R7.AC3, R7.AC4, R14.AC1_
  - [ ]* 4.14 Write property test for Activity
    - **Property 2: Activity ordering and windows**
    - **Validates: Requirements R7.AC1, R7.AC2**
  - [ ] 4.15 Implement `duplicates(lead, others)`
    - Match on equal non-empty email, or equal non-empty first name, last name and company name, case-insensitive; never return the target
    - _Requirements: R10.AC6_
  - [ ]* 4.16 Write property test for duplicate detection
    - **Property 3: Duplicate detection**
    - **Validates: Requirements R10.AC6**
  - [ ] 4.17 Implement `sourceCatalog` and `revisionOf`
    - Catalog of `{ type, id }` for the lead, each activity with a PlayClay ID, and each duplicate (design 3.8)
    - Revision from lead ID, `updatedAt`, latest activity time, activity count and `ICP_RULES.version` (design 4.5)
    - _Requirements: R6.AC5, R9.AC3, R13.AC2, R15.AC20_
  - [ ] 4.18 Implement `canAccess(user, lead)`
    - True for owner or assignee, or for a manager whose `teamMemberIds` contains the lead owner; false otherwise (design 4.6)
    - _Requirements: R2.AC1, R2.AC2, R3.AC1, R3.AC2, R3.AC3, R4.AC4, NFR4_
  - [ ]* 4.19 Write property test for the access rule
    - **Property 15: Access rule**
    - **Validates: Requirements R2.AC1, R2.AC2, R3.AC3, R4.AC4, NFR4**

- [ ] 5. Checkpoint: compute layer complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 6. Implement the LLM pipeline in `agent/src/llm.js`
  - [ ] 6.1 Implement LLM_Input assembly
    - Include only the fields in design 5.1; exclude first name, last name, email, phone, company name, owner name, notes and activity summaries
    - Set `sparse` when completeness is below 50% and there is no activity
    - _Requirements: R9.AC5, R12.AC1, R12.AC2, R-AI5_
  - [ ]* 6.2 Write property test for the prompt boundary
    - **Property 12: Prompt contains no personal data**
    - **Validates: Requirements R9.AC5, R12.AC2, R-AI5**
  - [ ] 6.3 Implement the Bedrock call
    - Converse API, model from `BEDROCK_MODEL_ID`, `AbortSignal.timeout(30000)`; skip the call when the model ID is empty
    - Prompt contents and reply shape as design 5.2; AI Summary not requested for a sparse lead
    - _Requirements: R9.AC4, R10.AC5, R11.AC7, R12.AC1, R-AI1_
  - [ ] 6.4 Implement per-section validation and source resolution
    - Apply design 5.3 checks 1 to 6 to each section independently: non-empty, a source on every statement, catalog IDs only, one sentence per statement, prose-only AI Summary, word limits 120 / 80 / 80
    - Resolve each cited ID to `{ type, id }`; discard a failing section without affecting the others; malformed JSON fails all three
    - _Requirements: R9.AC1, R9.AC2, R9.AC3, R10.AC1, R10.AC2, R10.AC3, R11.AC1, R11.AC2, R11.AC3, R14.AC4, R-AI1, R-AI4_
  - [ ]* 6.5 Write property test for LLM output validation
    - **Property 11: LLM output validation**
    - **Validates: Requirements R9.AC2, R10.AC2, R11.AC2, R14.AC4, R-AI1, R-AI4**
  - [ ] 6.6 Implement section messages
    - The three unavailable messages and "Insufficient data for summary" exactly as design 5.4, including the `summaryInsufficient` reply
    - _Requirements: R9.AC4, R10.AC5, R11.AC7, R14.AC3, R-AI2_
  - [ ]* 6.7 Write unit tests for LLM failure handling
    - Timeout, SDK error, empty model ID and malformed JSON each give the three unavailable messages
    - One invalid section leaves the other two intact
    - _Requirements: R9.AC4, R10.AC5, R11.AC7, R14.AC4, R-AI2_
  - [ ]* 6.8 Write AI grounding example tests
    - Fake LLM replies with an unknown source ID, a statement without a source, bullets, a heading, two sentences in one statement, 121 and 81 words, and `summaryInsufficient: true`
    - A sparse lead shows "Insufficient data for summary" and no inferred facts
    - _Requirements: R9.AC1, R9.AC3, R14.AC3, R14.AC4, R-AI1, R-AI2_

- [ ] 7. Implement the Analysis_Service in `agent/src/analysis.js`
  - [ ] 7.1 Implement the cache
    - `get(leadId, revision, now)` returns fresh when the revision matches and age is under 15 minutes, otherwise stale; `set(leadId, revision, value, now)`
    - _Requirements: R13.AC1, R13.AC2, R13.AC3, NFR1, NFR2_
  - [ ] 7.2 Implement `openLead` and `open`
    - `openLead`: load the lead, 404 when missing, 403 when `canAccess` is false, then load activities
    - `open`: compute revision and look up the cache; start or join one job per lead and revision; never wait for the job in the request path
    - Return every case of design 6.2, including 202 pending, slow messages after 60 s, refreshing and refresh failed
    - Job computes all sections, calls the LLM, sets `computedAt` in UTC and writes the cache; an LLM failure still completes the job
    - _Requirements: R4.AC2, R4.AC3, R4.AC4, R13.AC4, R13.AC5, R13.AC6, R13.AC7, R13.AC8, R13.AC9, NFR7, NFR9_
  - [ ]* 7.3 Write property test for cache reuse
    - **Property 13: Cache reuse**
    - **Validates: Requirements R13.AC1**
  - [ ]* 7.4 Write integration tests for refresh states
    - With an injected clock and slow or failing fakes: refreshing, refresh slow at 60 s, refresh failed keeps the previous value, first-open 202 and slow 202 at 60 s, `computedAt` present
    - An LLM outage still returns the computed sections
    - _Requirements: R13.AC4, R13.AC5, R13.AC6, R13.AC7, R13.AC8, R13.AC9, NFR7_
  - [ ] 7.5 Implement the NBA decision store
    - `get(repId, leadId, actionText)` and `add(entry)` keyed by `repId|leadId|actionText`; a second add returns the stored entry unchanged
    - _Requirements: R11.AC5, R11.AC6, R-AI3_
  - [ ]* 7.6 Write property test for decision idempotence
    - **Property 14: Decision idempotence**
    - **Validates: Requirements R11.AC5, R11.AC6**
  - [ ] 7.7 Implement the background recheck
    - Every 5 minutes, for each cached lead, re-read the lead and activities with the last opener's token, and start a job when the revision changed
    - Keep that token in memory only; skip a lead when PlayClay rejects its token
    - _Requirements: R13.AC2, R13.AC3, NFR2_
  - [ ]* 7.8 Write tests for the background recheck
    - With an injected clock, a lead changed upstream has a new analysis within 15 minutes without being opened
    - A rejected token skips that lead and does not affect others
    - _Requirements: R13.AC2, R13.AC3, NFR2_
  - [ ]* 7.9 Write performance tests
    - p95 under 5 s over repeated cache-hit opens, and during a simulated LLM outage
    - _Requirements: R13.AC1, NFR1, NFR7_

- [ ] 8. Implement the invocation actions in `agent/src/server.js`
  - [ ] 8.1 Implement the `login` action
    - Return `{ token, organizationId, userId, name, role, teamMemberIds }`, or 401 `Invalid email or password`
    - _Requirements: R1.AC2, R1.AC3_
  - [ ] 8.2 Implement the `leads` action
    - Filter organisation leads with `canAccess`, then by case-insensitive name or company search, then return page `page` of 20 with `pages` and `total`
    - Each row has id, lead name, company name, status, owner name and `ageDays`
    - _Requirements: R2.AC1, R2.AC2, R2.AC3, R2.AC4, R2.AC7_
  - [ ] 8.3 Implement the `lead` action
    - Use `openLead`; return all lead fields, notes and activities newest first
    - _Requirements: R3.AC1, R3.AC2, R3.AC3, R3.AC5_
  - [ ] 8.4 Implement the `analysis` action
    - Use `open`; return 200 with the result and `decision` for the current Next Best Action step, or 202 pending
    - _Requirements: R4.AC1, R4.AC2, R4.AC3, R4.AC4, R11.AC6, R13.AC6_
  - [ ] 8.5 Implement the `decision` action
    - Accept only `Accept` or `Dismiss`; take the action text from the server's result; store rep ID, lead ID, action text, decision and UTC timestamp; 409 when no Next Best Action
    - _Requirements: R11.AC5, R11.AC6, R-AI3_
  - [ ]* 8.6 Write integration tests for invocation actions
    - Success and error responses for each action in design 7.1, using fakes
    - Leads search, page size 20, empty result, and lead row fields
    - _Requirements: R1.AC2, R1.AC3, R2.AC1, R2.AC3, R2.AC4, R2.AC7, R3.AC1, R3.AC5, R4.AC2, R4.AC3, R11.AC5, R11.AC6_
  - [ ]* 8.7 Write access-scoping tests
    - Rep sees only owned or assigned leads; Manager sees team leads; an outsider gets 403 `Access denied` on `lead`, `analysis` and `decision`
    - A missing lead returns 404 to all three users
    - _Requirements: R2.AC1, R2.AC2, R3.AC2, R3.AC3, R3.AC5, R4.AC3, R4.AC4, NFR4_

- [ ] 9. Checkpoint: agent complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 10. Implement the web application in `web/src/app/`
  - [ ] 10.1 Implement routes, route guard and SessionService
    - Routes from design 9.1; the guard redirects users without a session to `/login`; session in memory only
    - _Requirements: R1.AC1, R4.AC5, NFR3_
  - [ ] 10.2 Implement ApiService and environment configuration
    - One `invoke` method posting to `/api/invocations` locally or to the AgentCore runtime URL when `runtimeArn` is set, with bearer token and runtime session ID headers
    - Methods `login`, `leads`, `lead`, `analysis`, `decide`; `environment.ts` holds the runtime ARN and region
    - _Requirements: R1.AC2, R2.AC1, R3.AC1, R4.AC1, R11.AC5_
  - [ ] 10.3 Implement the HTTP interceptor
    - On 401 clear the session and navigate to `/login`
    - _Requirements: R1.AC4, NFR3_
  - [ ] 10.4 Implement LoginComponent
    - On failure show "Invalid email or password", keep the email, store no session; on success go to `/leads`
    - _Requirements: R1.AC2, R1.AC3_
  - [ ] 10.5 Implement LeadsComponent
    - Table of lead name, company, status, owner and age; search; page controls; "No leads found"
    - Row click opens `/leads/{id}`; "Analyse lead" opens `/leads/{id}/analysis`
    - _Requirements: R2.AC1, R2.AC2, R2.AC3, R2.AC4, R2.AC5, R2.AC6, R2.AC7_
  - [ ] 10.6 Implement DetailComponent
    - All lead fields, notes and activities newest first; "Analyse lead" button; "Access denied" on 403; "Lead not found" on 404
    - _Requirements: R3.AC1, R3.AC2, R3.AC3, R3.AC4, R3.AC5, R4.AC1_
  - [ ] 10.7 Implement the header and computed sections of AnalysisComponent
    - Header: computed-at UTC timestamp, loading indicator, refreshing, slow and failure messages
    - Snapshot: fields, completeness, and missing fields listed below the percentage
    - Fit: label badge, score to one decimal for Strong, Medium or Weak only, ICP rules version, summary line, and all five criteria with value and ICP_Result; `Not available` rows flagged
    - Activity: timeline and 30/60/90 channel table, or "No activity yet"
    - "Access denied" on 403 and "Lead not found" on 404
    - _Requirements: R4.AC2, R4.AC3, R4.AC4, R5.AC1, R5.AC3, R6.AC1, R6.AC2, R6.AC3, R6.AC4, R7.AC1, R7.AC2, R7.AC3, R13.AC4, R13.AC5, R13.AC7, R13.AC8, R13.AC9, R14.AC1, R14.AC2, R15.AC18, R15.AC19, NFR9_
  - [ ] 10.8 Implement the AI sections of AnalysisComponent
    - AI Summary: one prose paragraph with a `type:id` badge after each sentence, or its message
    - Risks and Gaps: sentences with badges or its message, and duplicate IDs as links to `/leads/{id}`
    - Next Best Action: step and rationale with badges; Accept and Dismiss, or the recorded decision with UTC timestamp; or its message
    - _Requirements: R9.AC1, R9.AC3, R9.AC4, R10.AC1, R10.AC3, R10.AC4, R10.AC5, R11.AC1, R11.AC3, R11.AC4, R11.AC6, R11.AC7, R14.AC3_
  - [ ] 10.9 Implement polling on the Analysis page
    - Re-request every 5 seconds while the response is 202 or `refreshing`; stop on a completed result, `refreshFailed`, `refreshSlow` or a slow 202 (design 6.3)
    - _Requirements: R13.AC4, R13.AC6, R13.AC7_
  - [ ]* 10.10 Write web unit tests
    - Guard and interceptor redirects; Login error keeps email; Leads empty state and navigation; Detail error messages
    - Fit rendering of label, score, version, summary line and five rows, including `Not enough data to assess fit` with no score
    - Unavailable messages; Accept and Dismiss hidden when a decision exists; polling stop conditions
    - _Requirements: R1.AC1, R1.AC3, R1.AC4, R2.AC5, R2.AC6, R2.AC7, R3.AC4, R11.AC4, R11.AC6, R13.AC6, R15.AC18, R15.AC19_

- [ ] 11. Add security and privacy tests
  - [ ]* 11.1 Write static scan tests
    - Fail when source contains literal secrets, when log calls reference lead fields or tokens, or when a fixture email domain is not `example.com`
    - _Requirements: R12.AC3, R12.AC4, NFR6_
  - [ ]* 11.2 Write outbound boundary tests
    - With a recording fake `fetch` and fake Bedrock client, a full analysis calls only the configured PlayClay hosts and Bedrock, and the Bedrock request contains no first name, last name, email or phone value
    - _Requirements: R12.AC1, R12.AC2, NFR5_

- [ ] 12. Package and deploy to staging
  - [ ] 12.1 Build the agent container
    - Dockerfile producing a `linux/arm64` image with no secrets inside
    - _Requirements: R12.AC4_
  - [ ] 12.2 Write the AgentCore deploy script in `agent/infra/`
    - Create the ECR repository, an IAM role limited to Bedrock model invocation, and the runtime in `ap-south-1`; pass configuration as environment variables
    - _Requirements: R12.AC1, R12.AC4_

- [ ] 13. Final checkpoint
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Design open items O1 to O5 must be confirmed before tasks 3.1, 3.2, 4.5, 4.18 and 6.1 are merged.
- Design conflicts C1 to C5 are recorded in `design.md` and need product owner decisions; they do not block these tasks.

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1", "1.2"] },
    { "id": 1, "tasks": ["2.1", "2.2", "2.3", "2.4", "2.5", "3.1", "4.1", "4.3", "4.13", "4.15", "4.18"] },
    { "id": 2, "tasks": ["2.6", "3.2", "4.2", "4.4", "4.5", "4.14", "4.16", "4.19"] },
    { "id": 3, "tasks": ["3.3", "4.6", "4.7", "4.8", "4.9", "4.10", "4.11", "4.12", "4.17"] },
    { "id": 4, "tasks": ["5"] },
    { "id": 5, "tasks": ["6.1", "6.3", "7.1", "7.5"] },
    { "id": 6, "tasks": ["6.2", "6.4", "7.6"] },
    { "id": 7, "tasks": ["6.5", "6.6"] },
    { "id": 8, "tasks": ["6.7", "6.8", "7.2"] },
    { "id": 9, "tasks": ["7.3", "7.4", "7.7", "7.9", "8.1", "8.2", "8.3", "8.4", "8.5"] },
    { "id": 10, "tasks": ["7.8", "8.6", "8.7"] },
    { "id": 11, "tasks": ["9"] },
    { "id": 12, "tasks": ["10.1", "10.2"] },
    { "id": 13, "tasks": ["10.3", "10.4", "10.5", "10.6", "10.7"] },
    { "id": 14, "tasks": ["10.8"] },
    { "id": 15, "tasks": ["10.9"] },
    { "id": 16, "tasks": ["10.10", "11.1", "11.2", "12.1"] },
    { "id": 17, "tasks": ["12.2"] },
    { "id": 18, "tasks": ["13"] }
  ]
}
```
