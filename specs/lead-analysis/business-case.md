# Business Case — PlayClay Lead Analysis

| Field | Value |
|---|---|
| Spec ID | `SPEC-lead-analysis` |
| Feature | `Lead Analysis` |
| Intent | `INT-lead-analysis-01` (v0.3) |
| Owner (BA) | Naren |
| Sponsor (product owner) | Ashok |
| Status | Draft |
| Version | 1.0 |
| Last updated | 2026-12-17 |
| Gate | G1 — approved with intent |

---

## 1. Executive summary

PlayClay sales reps currently spend an average of 15 minutes assembling lead context from multiple tabs before each first call. This slows time-to-contact and reduces relevance of that contact. The Lead Analysis feature delivers a single page per lead that consolidates who the lead is, how well they fit the ICP, what engagement they have shown, and one suggested next step — cutting target preparation time to 5 minutes. The feature ships to staging behind a feature flag using synthetic data only.

---

## 2. Problem statement

### 2.1 Current situation

Sales reps at PlayClay access lead information across separate tabs: lead fields in one view, activity in another, notes elsewhere. Before making first contact with a lead, a rep must:

1. Open the lead record and read all fields
2. Switch to activities and read emails, meetings, and notes in sequence
3. Cross-reference fields against ICP criteria manually
4. Decide on a next step without a summary or suggestion

This manual assembly takes approximately 15 minutes per lead and is error-prone. Reps may miss signals (e.g. a recent meeting, a stalled email thread, a missing required field) that would change how they approach the call.

### 2.2 Impact

| Who | Impact |
|---|---|
| Sales reps | Preparation is slow (15 min avg). Signals are missed. First contact is less relevant. |
| Sales managers | No visibility into how well team members understand their leads before first contact. |
| PlayClay (business) | Slower time-to-first-contact. Lower conversion from lead to opportunity due to poorly prepared calls. |

*Note: Quantified baselines for conversion rates and time-to-contact are to be confirmed by the product owner. The 15-minute baseline is confirmed (S1, intent v0.3).*

---

## 3. Proposed solution

A four-screen standalone web application delivered to staging:

1. **Login page** — email/password authentication with session management
2. **Leads List page** — paginated, searchable table scoped to the rep's or manager's leads
3. **Lead Detail page** — existing PlayClay lead record view, augmented with an "Analyse lead" button
4. **Lead Analysis page** — new page at `/leads/{id}/analysis` (primary deliverable)

The Lead Analysis page has six sections:

| Section | Computed by | Method |
|---|---|---|
| Snapshot | Analysis_Service | Code — lead fields + data completeness % |
| Fit | Analysis_Service | Code — versioned ICP rules, field-by-field |
| Activity | Analysis_Service | Code — PlayClay activity records |
| AI Summary | LLM (Claude via Bedrock) | Grounded, ≤ 120 words |
| Risks and Gaps | LLM (Claude via Bedrock) | Grounded, ≤ 80 words, includes possible duplicates |
| Next Best Action | LLM (Claude via Bedrock) | Grounded, ≤ 80 words, rep Accept/Dismiss logged |

The LLM receives only the structured output of the three computed sections — no raw personal data.

---

## 4. Success measures

| ID | Measure | Baseline | Target | Owner to confirm |
|---|---|---|---|---|
| S1 | Rep preparation time per lead before first call | 15 minutes | 5 minutes | Confirmed (Ashok, 2026-12-16) |
| S2 | Share of leads where buying signals are spotted before first contact | Current share (TBD) | Agreed target after page (TBD) | Product owner |
| S3 | Time from lead creation to first contact | Current average (TBD) | Agreed target after page (TBD) | Product owner |
| S4 | Manager visibility of team's lead understanding | 0% | 90% | Confirmed — deferred to v2 |
| S5 | Analysis_Page load time (cached result) | — | ≤ 5 seconds at p95 | Confirmed |
| S6 | Analysis refresh time after a lead or activity change | — | ≤ 15 minutes | Confirmed |

*S2 and S3 baselines are not yet available. They must be confirmed or removed by the product owner before G2.*

---

## 5. Options considered

### Option A — Build the Lead Analysis page (recommended)

Deliver a dedicated `/leads/{id}/analysis` page as described in section 3. Computed sections are deterministic and always available. LLM sections degrade gracefully when the LLM is unavailable.

**Advantages:** Directly addresses the preparation-time problem. LLM is bounded by computed input. Versioned ICP rules allow improvement without re-deployment. Graceful degradation means reps always see the computed sections.

**Disadvantages:** Requires Bedrock access and per-team budget. Requires synthetic data discipline throughout. Manager dashboard is deferred to v2.

### Option B — Improve the existing Lead Detail page only

Add a data-completeness indicator and an activity summary panel to the existing lead record view.

**Advantages:** Smaller scope. No LLM dependency.

**Disadvantages:** Does not address ICP fit assessment, AI summary, or suggested next action. Does not reduce preparation time to the 5-minute target. Does not achieve S2 or S3.

### Decision

Option A. Option B does not meet success measures S1–S3. The LLM risk (K1, K2) is mitigated by grounding requirements and the approved Bedrock environment constraint.

---

## 6. Risks and mitigations

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| K1 | LLM states facts not in the lead's PlayClay data, or cites a non-existent source record | Medium | High — rep acts on false information | Every LLM sentence requires a Source_Reference. Ungrounded output is discarded (R-AI1, R-AI2). |
| K2 | Lead personal data reaches a service outside the approved environment | Low | High — data breach, capstone failure | LLM_Input contains only computed data. No raw personal fields in prompts. Automated boundary check in CI (R12). |
| K3 | Incomplete or missing lead data produces a misleading fit or summary | High | Medium — rep misreads the lead | Data_Completeness % shown prominently. Missing fields listed. LLM instructed to flag gaps, not fill them (R14). |
| K4 | Cached analysis becomes stale and the rep acts on old information | Medium | Medium — prep based on outdated lead state | Cache invalidated on lead or activity change. computed_at timestamp always visible. Auto-recompute within 15 minutes (R13). |
| K5 | Possible duplicate leads are missed or silently excluded | Medium | Medium — rep contacts a lead already engaged by another rep | Duplicate detection logic is deterministic and property-tested. Duplicate IDs linked in Risks and Gaps section (R10). |
| K6 | Rep follows the Next Best Action without exercising judgement | Medium | Low — suboptimal call | Accept/Dismiss is explicit. Decision is logged. UI copy frames the action as a suggestion, not an instruction (R11, P2). |
| K7 | Baselines for S2 and S3 are not available, so outcome cannot be measured | High | Low (capstone context) | Measures confirmed as targets; baselines are open questions for the product owner. The page is evaluated against S1 and S5/S6 at minimum. |

---

## 7. Constraints

| ID | Constraint |
|---|---|
| C1 | Synthetic data only. No real customer, lead, or employee data anywhere in the system. |
| C2 | Approved tools and Amazon Bedrock environment only. No data or code in personal AI accounts. |
| C3 | No secrets in source code, prompts, or committed configuration. Environment variables only. |
| C4 | No production deployment. Delivery to staging behind a feature flag. |
| C5 | Intent before requirements, requirements before design, design before code. No gate is skipped. |
| C6 | Per-team Bedrock budget applies. LLM calls are bounded by cache-first architecture (no call per page load). |

---

## 8. Assumptions

| ID | Assumption | Owner to confirm |
|---|---|---|
| A1 | All work uses synthetic data only | Trainers |
| A2 | A staging environment and training PlayClay repository are provided per team | Trainers |
| A3 | Claude models on Amazon Bedrock are available in the approved environment with per-team budget | Trainers |
| A4 | PlayClay holds the activity and account data the computed sections need | Developers, product owner |
| A5 | The 15-minute refresh and 5-second load time are confirmed thresholds | Confirmed (Ashok, 2026-12-16) |
| A6 | The ICP definition (industry, company size, and other dimensions) is provided by the product owner before design begins | Product owner |
| A7 | Manager dashboard (S4) is confirmed out of scope for v1 | Confirmed (Ashok, 2026-12-16) |

---

## 9. Out of scope (v1)

- Lead ranking or scoring across the pipeline
- Auto-assignment of leads
- Drafting outbound emails to leads
- Data enrichment from external or third-party sources
- Production deployment
- Manager dashboard view (deferred to v2)
- Similar converted leads (stretch goal, not committed)

---

## 10. Delivery plan

| Phase | Deliverables | Gate |
|---|---|---|
| Inception | Intent (D1), Business case (D2) | G1 — sponsor and BA |
| Requirements | Requirements (D3), Epics and stories | G2 — product owner |
| Design and planning | Design (D4), Tasks | G3 — mentor as tech lead |
| Build | Implementation per tasks, CI pipeline | G4 — peer review per PR |
| Test and QA | Test cases, QA sign-off (D10) | G5 — QA verdict |
| Close | Retro (D11), staging demo | — |

All work uses synthetic data. Delivery target is the team's staging environment.

---

## 11. Open questions

| # | Question | Owner | Status |
|---|---|---|---|
| Q1 | What are the baselines for S2 (buying signal detection) and S3 (time to first contact)? | Product owner | Open |
| Q2 | What are the final ICP dimension values and weights for the Fit section? | Product owner | Open |
| Q3 | Which PlayClay fields feed Data_Completeness, and are they all weighted equally? | Product owner / BA | Resolved — 10 fields, equal weight (requirements.md R5) |
| Q4 | How will success be measured given only staging and synthetic data are available? | Product owner / BA | Open |

---

## 12. Approval — Gate G1

| Role | Name | Decision | Date |
|---|---|---|---|
| Sponsor (product owner) | Ashok | Approved | 2026-12-16 |
| Business analyst | Naren | Approved | 2026-12-17 |

---

## 13. Change log

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-17 | Naren | Initial draft, drawn from intent.md v0.3 |
