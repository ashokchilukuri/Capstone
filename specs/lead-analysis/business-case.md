# Business case — PlayClay Lead Analysis

## Document control

| Item | Value |
| --- | --- |
| Status | G1 and G2 signed 15 December 2026. |
| Artifact | D2 |
| Owner | Naren Rathod, Business analyst |
| Sponsor | Ashok |
| Date drafted | 15 December 2026 |
| Related intent | [specs/lead-analysis/intent.md](intent.md) |
| Provenance | Drafted with AI assistance in Cursor from the 10 December 2026 capstone brief and the synthetic lead payload supplied for this exercise; revised after a sceptical-sponsor critique. Business baselines that the brief does not measure are workshop planning assumptions dated 15 December 2026. Names and the G1 decision below were supplied by the team. |

## 1. Problem

PlayClay sales reps prepare for a lead by moving across separate tabs for lead fields, activities, emails, meetings, and notes. The capstone brief states three effects:

- Reps spend time assembling a lead manually before every first call; signals such as a demo request or a pricing-page visit get missed, and first contact is slower and less relevant.
- Sales managers cannot see how well their team understands its leads.
- The PlayClay product owner wants a dedicated Lead Analysis page, opened from the lead record, that tells a rep who the lead is, how well they fit, what they have done, and what to do next.

The file [qa/data/leads-sample.json](../../qa/data/leads-sample.json) is a simulated page of leads, not the product boundary. The analysis page takes any lead id. A payload `total` may be larger or smaller than the `records` array, and the page must not treat either number as a fixed store size.

The working numbers for this exercise are 15 minutes of prep today and 5 minutes with the page, and 40% of first contacts mentioning a demo request or a pricing-page visit today versus 80% with the page. Those are planning assumptions from 15 December 2026, applied per first contact. They are not multiplied by a lead count.

## 2. Objectives and KPIs

The objective is to reduce manual tab-switching before first contact, show fit and activity in one grounded view, and log rep decisions on suggested next steps so managers have an auditable trail.

Product pass criteria P1–P10 are defined in [intent.md](intent.md). B1–B3 use the same formulas. Their numbers are workshop planning assumptions from 15 December 2026, not a PlayClay measurement. Ashok can replace them.

| KPI | Outcome it tracks | Measurement method | Baseline | Target | Source |
| --- | --- | --- | --- | --- | --- |
| B1 Time to prepare for first contact | Rep efficiency before first call | Minutes from opening Analyse lead to the first logged outreach | 15 minutes | 5 minutes | Workshop planning assumption, 15 Dec 2026 |
| B2 Share of first contacts that mention a demo request or a pricing-page visit | Fewer missed demo requests and pricing-page visits | Those first contacts divided by all first contacts | 40% | 80% | Workshop planning assumption, 15 Dec 2026 |
| B3 Next-best-action decision rate | Auditable rep engagement. This is a decision count, not a comprehension score | Logged accept or dismiss decisions, divided by analyses opened | 0% (the log does not exist yet) | 90% of analyses opened in the staging pilot | Baseline follows from R6 not existing yet. Target is a workshop planning assumption, 15 Dec 2026 |
| P5 AI summary grounding pass rate | Factual accuracy | Every narrative sentence cites a source id that exists on that lead, and the summary is at most 120 words | N/A (new capability) | 100% of sentences | Capstone brief (R5) |
| P7 Analysis refresh after a lead or activity change | Data freshness | Time from the source change to the cached analysis that includes it | Training default, not a measured baseline | Within 15 minutes | Capstone brief, 10 Dec 2026 (R7) |
| P8 Cached page load time | Usable speed during call prep | Time to show `/leads/{id}/analysis` from cache | Training default, not a measured baseline | Within 3 seconds | Capstone brief, 10 Dec 2026 (R8) |

ICP fit is a product capability rather than a financial benefit. Draft rules (`v1.0.0`) are in [qa/data/icp-rules-v1.json](../../qa/data/icp-rules-v1.json) and require sponsor confirmation.

## 3. Options

### Option A — Do nothing

Reps continue assembling each lead manually across existing PlayClay tabs. Managers remain without a single view of lead preparation or next-step decisions.

- **Direct build, training, and model cost**: None.
- **Opportunity cost**: First-contact prep stays at the planning baseline of 15 minutes, and the share of first contacts that mention a demo request or a pricing-page visit stays at the planning baseline of 40%.

### Option B — Configure existing views, checklist, and coaching (no new page, no LLM)

Publish a first-call prep checklist, coach reps on tab order, and make low-cost layout/configuration tweaks to surface key fields where existing PlayClay views allow.

- **Cost**: About 4 person-hours to write the checklist and coach the team. Workshop planning assumption, 15 Dec 2026. No model usage cost.
- **Limitation**: Activities, emails, meetings, notes, and ICP fit rules still do not compute into one profile, so this case does not credit Option B with the move from 15 minutes to 5, or from 40% to 80%.

### Option C — Build a code-only Lead Analysis page (3 computed sections, no LLM)

Build `/leads/{id}/analysis` with only the three deterministic sections: Snapshot, Fit (versioned ICP rules), and Activity (timeline and 30/60/90-day trend).

- **Strength**: Eliminates cross-tab assembly, guarantees 100% deterministic output, carries zero Bedrock inference cost, avoids LLM hallucination risk, and meets R8 latency most predictably.
- **Limitation**: Does not provide a 120-word synthesis for rapid call prep, does not synthesize cross-section risks/gaps, and does not provide the R6 accept/dismiss next-best-action workflow and decision log requested by the product owner.
- **Cost**: Included in the capstone envelope of 6 session hours for the team (capstone brief, 10 Dec 2026). Model usage cost: none.

### Option D — Build the full Lead Analysis page (3 computed sections + 3 grounded LLM sections)

Build `/leads/{id}/analysis` with all six sections: the three deterministic sections from Option C plus AI summary (max 120 words, source-linked), Risks and gaps, and Next best action (human accepts or dismisses, decision logged), all running behind a feature flag in staging with Bedrock inside the approved environment.

- **Architecture safeguard**: Snapshot, Fit, and Activity must render independently (Option C behavior as degraded mode) if Bedrock is unavailable, times out, or hits its budget cap, so the page still delivers value within R8.
- **Cost**: The same 6 session hours cover Option C plus the three narrative sections, the cache, and the decision log (capstone brief, 10 Dec 2026). Model calls stay inside the trainer-set team budget. The budget amount is not stated in the brief, so no currency figure is used.
- **Scope boundary**: Staging deployment behind a feature flag only; production deployment is out of scope for v1.

## 4. Recommendation

**Recommend Option D for the staging capstone build, with Option C built as its deterministic foundation and degraded-mode fallback.**

Why Option D over the alternatives:

- **Versus Option A and Option B**: Both leave reps piecing together signals across tabs and provide no computed ICP fit, unified activity trend, or auditable decision log.
- **Versus Option C**: Option C solves data consolidation at lower cost and risk, and must be delivered cleanly as the core layer (R2). Adding the three grounded LLM sections in Option D tests whether a concise 120-word brief, risk callouts, and an auditable accept/dismiss next-step loop materially improve rep call prep and manager visibility. If the staging pilot shows the LLM layer does not clear accuracy, latency, or budget thresholds, the feature flag allows falling back to Option C.

**Financial caveat**: B1–B3 are planning assumptions, and the build cost used here is the 6 session hours in the capstone brief. This is not a sourced return in currency. Benefits are stated per first contact, not times a lead count. Production funding still needs a measured baseline from Ashok and the staging pilot exit criteria.

## 5. Costs and benefits

| Cost or benefit item | Option A (Do nothing) | Option B (Config + training) | Option C (Code-only page) | Option D (Full 8-section page) | Source |
| --- | --- | --- | --- | --- | --- |
| Engineering build cost | None | About 4 person-hours | Inside the 6 session hours | 6 session hours for the team | Brief for the 6 hours. 4 person-hours is a planning assumption, 15 Dec 2026 |
| Cache / refresh infrastructure (R7, R8) | None | None | Inside the 6 session hours | Inside the 6 session hours | Capstone brief, 10 Dec 2026 |
| Training and enablement cost | None | Included in the 4 person-hours | Included in the 6 session hours | Included in the 6 session hours | Same as the build row |
| Model usage cost (Bedrock) | None | None | None | Inside the trainer-set team budget. No currency amount is stated | Capstone brief names the budget cap and does not give the amount |
| Ongoing maintenance and AI-output QA monitoring | None | None beyond the session | None beyond the session | None beyond the session | This case prices the capstone only |
| Rep prep time saved per first contact | 0 minutes | 0 minutes. A checklist does not remove the tabs | 10 minutes, if prep falls from 15 to 5 | 10 minutes, if prep falls from 15 to 5 | B1 planning assumption, 15 Dec 2026 |
| First contacts that mention a demo request or a pricing-page visit | Stays at 40% | Stays at 40% | 80% | 80% | B2 planning assumption, 15 Dec 2026 |
| Decision rate on opened analyses | 0% | 0% | 0%. Option C has no next-step decision | 90% in the staging pilot | B3. Baseline is 0% because the log does not exist |
| Manager visibility into lead handling | None | Unchanged | Unchanged | Decision log on that lead's analysis page | Signed at G2 (R6) |

## 6. Risks and mitigations

| Risk | Impact if realized | Mitigation / fallback | Owner | Target gate |
| --- | --- | --- | --- | --- |
| Planning assumptions treated as measurements | A mentor can reject 15 minutes, 5 minutes, 40%, 80%, and 90% because they were not timed on a PlayClay team | Each number is labeled "workshop planning assumption, 15 Dec 2026". Ashok can replace the row. The 6 session hours come from the brief | BA | G1 |
| Real PlayClay data-availability gap | Supplied `leads-sample.json` lacks ICP fields, activity logs, and `account_id` join keys; live integration could stall | Build v1 against the agreed synthetic fixtures in `qa/data/`; validate real PlayClay endpoints/schema before any post-capstone production work | Tech Lead & PO | G2 / G3 |
| ICP or stalled rule drifts from the signed version | Fit scores and stalled flags disagree with the stories | ICP `1.0.0`, the completeness fields, and the 14-day rule are signed in requirements.md. A change updates that file first | BA and Ashok | G2 |
| LLM hallucination or ungrounded claims (R5) | Reps lose trust or act on false statements | Restrict LLM input strictly to the computed profile; enforce source-record ID citation per statement; block release on QA grounding test failures | Developers & Testers | G4 / G5 |
| Bedrock outage, latency spike, or budget cap hit | Page misses 3-second load target (R8) or breaks during demos | Cache computed analysis (R7/R8); degrade gracefully to Option C (render Snapshot, Fit, and Activity, and say the narrative sections are unavailable) | Developers | G3 / G4 |
| Rep non-adoption or "rubber-stamp" Accept clicks | Decision log looks busy but adds no real value to call prep or manager insight | Track accept vs. dismiss mix and optional dismissal reason in G2 stories; rehearse feature-flag rollback if quality or usability fails | PO & BA | G2 / G5 |
| Personal data exposure outside approved environment (R4) | Pass/fail compliance breach | Synthetic data only in capstone; Bedrock in approved environment only; secret scanning in CI; confirm InfoSec/platform requirements before any production phase | Developers & Mentor | G3 / G4 |
| Simulated page treated as the whole store | The page only works for the leads in the sample file, or a `total` on one payload is hardcoded | Analysis is by lead id and works for any store size. `records.length` and `total` are payload fields, not a compiled limit | Developers | G3 |
| Scope creep into v1 exclusions | Ranking, auto-assignment, email drafting, outside enrichment, or production deploy derail delivery | Hard out-of-scope boundary enforced at G2/G3/G4; similar converted leads strictly deferred as stretch goal | Team Lead & PO | G2–G4 |

## 7. Governance: G1 vs. G2 decisions and pilot exit criteria

**Signed at G1 on 15 December 2026**:
- Naren Rathod (business analyst) and Ashok (sponsor) approved the problem, Option D with Option C as fallback, and the v1 scope exclusions.

**Signed at G2 on 15 December 2026** in [requirements.md](requirements.md):
- Ashok confirmed ICP `1.0.0`, the completeness fields, a 14-day stalled rule, duplicate matching on phone, a 15-minute refresh, a 3-second cached load, and the decision log on the lead analysis page.
- The workshop targets stand: prep time 15 minutes to 5 minutes, demo-request or pricing-page mention 40% to 80%, decision rate 90% in the staging pilot.

**Staging pilot exit criteria (before any future production business case)**:
- All five capstone gates (G1–G5) signed with zero data/security breaches (R4).
- 100% of AI summary statements verified against valid source record IDs (R5) in QA validation.
- Cached page load meets R8 (<= 3s), refresh meets R7 (<= 15m), and degraded mode (Option C fallback) + feature-flag rollback are rehearsed and proven.
- Real PlayClay schema mapping and sourced cost/baseline figures are provided to build a production ROI case.

## 8. Assumptions

| # | Assumption | Status |
| --- | --- | --- |
| A1 | The problem statement in the 10 December 2026 brief reflects the sponsor's actual priority | Signed at G1 by Ashok |
| A2 | R1–R8 are the floor; requirements may refine them but not drop them without sponsor sign-off | Taken from brief |
| A3 | Refresh within 15 minutes (R7) and cached load within 3 seconds (R8) | Signed at G2 |
| A4 | ICP `1.0.0` in `qa/data/icp-rules-v1.json` | Signed at G2 |
| A5 | `qa/data/leads-sample.json` is the supplied synthetic sample; companion profiles and activities are generated sandbox fixtures | Synthetic only; live PlayClay endpoint parity unverified |
| A6 | `qa/data/leads-sample.json` is a simulated page of leads. The live or later store may contain any number of leads. `total` on a payload is the collection size that response reports | Sample for tests. Not a product limit |
| A7 | A lead with zero activities displays `"No activity yet"` (demonstrated by `lead_8f92a1c408`) | Taken from R3 |
| A8 | All data is synthetic and stays inside the approved environment and Bedrock account (R4) | Pass/fail capstone rule |
| A9 | Production deployment is out of scope for v1; staging runs behind a feature flag with rehearsed rollback | Taken from brief |
| A10 | Prep moves from 15 minutes to 5. Demo-request or pricing-page mention moves from 40% to 80%. Staging decision rate target is 90%. Option B effort is about 4 person-hours | Workshop planning assumptions, 15 Dec 2026. Not a PlayClay measurement |

## 9. Approval (G1)

| Role | Name | Decision | Date |
| --- | --- | --- | --- |
| Business analyst | Naren Rathod | Approved | 15 December 2026 |
| Sponsor | Ashok | Approved | 15 December 2026 |

G2 is signed in [requirements.md](requirements.md). ICP `1.0.0`, the 15-minute refresh, the 3-second cached load, and the 14-day stalled rule are confirmed there.
