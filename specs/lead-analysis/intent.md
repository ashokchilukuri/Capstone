# Intent: PlayClay Lead Analysis page

|Field|Value|
|-|-|
|Status|Signed|
|Version|0.3|
|Owner (BA)|Naren|
|Sponsor (PlayClay product owner)|Ashok|
|Draft date|2026-12-16|
|Location|`/specs/lead-analysis/intent.md`|
|Related|Business case (D2): `/specs/lead-analysis/business-case.md`. Requirements (D3): `/specs/lead-analysis/requirements.md`|

> Template note: drafted from the capstone brief. The FocalCXM IDD and SDD template pack, the draft ICP definition and the sample stakeholder notes were not available to the drafter. Re-map this content to the official `intent.md` template and check it against the stakeholder notes before G1.

## 1\. Intent statement

Give every PlayClay sales rep one page per lead that shows who the lead is, how well they fit, what they have done, what they want and what to do next, so that reps prepare faster, miss fewer buying signals and make a more relevant first contact. Give managers a way to see how well their team understands its leads (see open question 1 on how much of this is in v1).

## 2\. Problem

PlayClay sales reps cannot see a lead clearly in one place. Lead fields, activities, emails, meetings and notes sit across different tabs, so reps piece a lead together by hand before every first call.

## 3\. Who is affected and how

|Who|Effect (from the brief)|
|-|-|
|Sales reps|Preparation takes time. First contact is slower and less relevant.|
|Sales managers|They cannot see how well their team understands its leads.|

Evidence for the size of these effects: \[DATA NEEDED from product owner].

## 4\. Stakeholders and owners

|Role|Name|Responsibility in this intent|
|-|-|-|
|PlayClay product owner (sponsor)|Ashok|Supplies business context, baselines and priorities. Signs stories at G2.|
|Business analyst|Naren|Owns this intent, the business case, stories and acceptance criteria. Signs G1 with the sponsor.|
|Developers (team lead: Amaresh)|Amaresh, Ramu, Sowmyasree, Saiteja|Design, tasks, code, tests, pipeline, deployment to staging. Peer review every PR (G4).|
|Testers|Nandini, Kumar|Test approach, synthetic data, data and AI-output checks, QA verdict (G5).|
|Mentor (trainer)|Sreeni|Plays tech lead at G3.|

## 5\. Desired outcome

A dedicated Lead Analysis page, opened from the lead record with "Analyse lead" at `/leads/{id}/analysis`. For one lead it tells a rep:

* who the lead is
* how well they fit
* what they have done
* what they want
* what to do next

## 6\. Success measures

The brief names the effects above but gives no measures, baselines or targets. S1 to S4 are proposals for the BA and sponsor to confirm, replace or delete. S5 and S6 restate two baseline requirements that the brief marks as training defaults. No baseline or target below has been estimated.

|ID|Measure|Baseline|Target|Source|Status|
|-|-|-|-|-|-|
|S1|Rep preparation time per lead before a first call|15 minutes|5 minutes|Product owner|Confirmed|
|S2|Share of leads where a demo request or pricing-page visit is seen before first contact|Share of leads where the rep saw a demo request or pricing-page visit before first contact, today|Agreed share after the page|Product owner|Confirmed|
|S3|Time to first contact|Average time from lead creation to first contact, today|Agreed time after the page|Product owner|Confirmed|
|S4|Manager visibility of how well the team understands its leads |0%|90%|Product owner|Confirmed|
|S5|Page load time using the cached analysis|5 seconds|5 seconds|Brief (R8)|Confirmed|
|S6|Time for the analysis to refresh after a change to the lead or its activities|15 minutes|15 minutes|Brief (R7)|Confirmed|

## 7\. Scope (v1)

The page has eight sections.

**Computed in code from PlayClay data (no AI):**

1. **Snapshot:** status, source, owner, lead age, data completeness %.
2. **Fit:** match against the ideal customer profile (ICP), field by field, with missing fields flagged. Uses versioned rules.
3. **Activity:** timeline of emails, visits, meetings and notes; 30/60/90-day trend by channel.

**Written by an LLM from the computed profile only, each statement linked to its source record:**
6. **AI summary:** plain-language profile of at most 120 words.
7. **Risks and gaps:** missing data, stalled engagement, possible duplicates.
8. **Next best action:** one suggested step with rationale. The rep accepts or dismisses it and the decision is logged. A human decides.

The brief states that every LLM-written statement links to its source record. The baseline requirement R5 names only the AI summary, so `requirements.md` should state whether R5 applies to sections 7 and 8 as well.

## 8\. Out of scope for v1

* Lead ranking across leads
* Auto-assignment of leads
* Drafting emails to leads
* Enrichment from outside sources (web or third-party data)
* Production deployment

**Stretch goal (not committed):** similar converted leads.

## 9\. Baseline requirements

These are the floor from the brief, not the ceiling. They are refined into `requirements.md` (D3), which is the authoritative version once approved.

|ID|Requirement|Linked measure|
|-|-|-|
|R1|Selecting "Analyse lead" on a lead record opens `/leads/{id}/analysis` with all eight sections|S1, S2, S3|
|R2|Fit, activity are computed from PlayClay data using versioned rules, not AI|S1, S2|
|R3|A lead with no activity shows "No activity yet"; data completeness is shown below 100% when fields are missing|S1|
|R4|No lead personal data is sent to services outside the approved environment|Constraint (section 11)|
|R5|The AI summary states only facts present in the lead's PlayClay data and links each statement to its source|S1, S2|
|R6|The rep can accept or dismiss the next best action, and the decision is logged|S3, S4|
|R7|The analysis refreshes within 15 minutes of a change to the lead or its activities|S6|
|R8|The page loads within 5 seconds, using the cached analysis|S5|

The links to S1 to S4 are proposals and change if those measures change.

## 10\. Assumptions and dependencies

|ID|Assumption or dependency|Owner to confirm|
|-|-|-|
|A1|Teams work from synthetic data only.|Trainers|
|A2|A training copy of the PlayClay repository (synthetic data only) and a staging environment per team are provided.|Trainers|
|A3|Claude models on Amazon Bedrock are available in the approved environment, with a per-team budget limit.|Trainers|
|A4|The sandbox database and the Zoho Projects board are wired and accessible.|Trainers|
|A5|The ICP values, the 15-minute refresh and the 3-second load time are training defaults. The draft ICP definition is the starting point, and the BA confirms or changes all three with the product owner in the business case.|BA, product owner|
|A6|PlayClay's services may not be in Python. If so, the same tasks and tests apply in the PlayClay stack.|Developers, trainers|
|A7|The product owner supplies baselines and acts as sponsor during the capstone.|Product owner|
|A8|PlayClay data includes the activity, visit, intent and account information the five computed sections need. Not confirmed.|Developers, product owner|

## 11\. Constraints

* Synthetic data only. No real customer, lead or employee data in prompts, code, tests, fixtures or logs.
* Approved tools and the approved Bedrock environment only. No pasting repository code or data into personal AI accounts.
* No secrets in code, prompts or MCP configs. Use `${env:NAME}` and repository secrets.
* No pushes to main, no production deployment, no migrations on shared databases.
* Delivery to staging behind a feature flag.
* Intent before requirements, requirements before design, design before code. No gate is skipped.

## 12\. Risks

|ID|Risk|Related requirement|
|-|-|-|
|K1|The LLM states facts that are not in the lead's PlayClay data, or cites a source record that does not exist.|R5|
|K2|Lead personal data reaches a service outside the approved environment.|R4|
|K3|Incomplete or missing lead data produces a misleading fit or summary.|R3|
|K4|Cached analysis becomes stale and the rep acts on old information.|R7, R8|
|K5|Possible duplicate leads are missed or wrongly merged in the analysis.|None yet (to be added in `requirements.md`)|
|K6|The rep follows the next best action without judgement.|R6|
|K7|Baselines are not available, so the outcome cannot be measured.|Section 6|

Mitigations are decided in the business case and the design.

## 13\. Open questions

For the product owner:

1. Is manager visibility in v1? Section 1 and S4 include managers, but the page in section 7 is a per-lead view. If it is in v1, what is delivered; if not, should it move to out of scope?
2. Which of S1 to S4 are right, what are the baselines and targets, and how will they be measured when only synthetic data and staging are available?
3. What are the final ICP values? Does Fit show a score, a rating or only field-by-field matches?
4. Are the 15-minute refresh and the 3-second load time confirmed or changed?
5. Which PlayClay fields feed data completeness %, and are they weighted?
6. Does PlayClay hold visit, pricing-page and topic-of-interest data, and where?
7. What defines "stalled engagement" and "possible duplicate"? Which computed section supplies the input to Risks and gaps?
8. Who are the named sponsor and BA for G1 sign-off?

For the team (BA, developers, testers):

9. What is the PlayClay stack?
10. What triggers an LLM call (every change, or on refresh) and how does that fit the per-team Bedrock budget?
11. What is shown when the LLM is unavailable, and do the computed sections still display?
12. Who may open which leads, and what happens for a lead that does not exist or is not visible to the user?
13. Does R5 (grounding) and the 120-word limit apply to sections 7 and 8?

## 14\. AI use record

|Item|Detail|
|-|-|
|Tool and model|Kiro, Cursor, Zoho, Github and Opus 5.5|
|What AI did|Drafted this document from the capstone brief and an earlier draft (v0.2), and proposed success measures S1 to S4 and risks K1 to K7.|
|What AI did not do|Estimate or fill in any figure.|
|Human changes|Reviewed against the capstone brief and stakeholder notes.|

## 15\. G1 readiness checklist

* \[ ] Every `\[TBD]` and `\[DATA NEEDED]` is resolved or accepted by the sponsor
* \[ ] S1 to S4 confirmed, replaced or removed by the sponsor
* \[ ] ICP, refresh time and load time confirmed
* \[ ] Open question 1 (manager visibility) decided and section 1 or section 8 updated
* \[ ] Sponsor and BA names and dates recorded in section 16
* \[ ] Business case (D2) approved and linked from the README

## 16\. Approval (G1)

|Role|Name|Date|Signature|
|-|-|-|-|
|Sponsor (product owner)|Ashok|2026-12-16|Ashok|
|Business analyst|Naren|2026-12-17|Narender Rathod|



