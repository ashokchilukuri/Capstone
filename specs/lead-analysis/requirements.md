# Requirements — PlayClay Lead Analysis

| Field | Value |
|---|---|
| Spec ID | `SPEC-lead-analysis` |
| Feature | `Lead Analysis` |
| Intent | `INT-lead-analysis-01` |
| Business analyst (owner) | |
| Product owner | |
| Status | Draft |
| Version | 1.1 |
| Last updated | 2026-12-17 |

## 1. Summary

The Lead Analysis feature is a standalone web application delivered to staging. It gives every sales rep four screens: Login, Leads List, Lead Detail, and a Lead Analysis page at `/leads/{id}/analysis`. The Lead Analysis page consolidates who the lead is, how well they fit the ICP, what activity they have shown, and what to do next — eliminating manual tab-switching before a first call and targeting a reduction in call preparation time from 15 minutes to 5 minutes.

## 2. Glossary

| Term | Definition |
|---|---|
| Analysis_Page | The UI page at `/leads/{id}/analysis` displaying the full six-section analysis for one lead |
| Analysis_Service | The backend service that computes deterministic sections, assembles the LLM_Input, calls the LLM, and writes the result to the Cache |
| Cache | The stored result of a completed analysis computation, invalidated when the lead record or any of its activities changes |
| Data_Completeness | (populated required fields ÷ total required fields) × 100, rounded to the nearest whole number |
| Feature_Flag | A configuration toggle that enables the application only in the staging environment |
| Fit_Rule | A versioned, code-defined rule mapping a PlayClay lead field to an ICP dimension, classifying the value as Matched, Partial, Missing, or Unknown |
| ICP | Ideal Customer Profile — firmographic and demographic criteria defining the best-fit lead for PlayClay |
| ICP_Rules | The versioned, configuration-defined set of ICP criteria, match values, weights, scoring values, and fit-label thresholds used for ICP-Based Lead Fit Assessment (R15) |
| ICP_Rules_Version | The identifier of the ICP_Rules configuration used for an assessment (for example "v1.0") |
| ICP_Result | The outcome of checking one ICP criterion against a lead's field value: Match, Partial match, No match, or Not available |
| Fit_Score | (points earned ÷ weights of criteria with data) × 100%, where points = weight × ICP_Result value |
| Fit_Label | The classification derived from the Fit_Score and data availability: Strong fit, Medium fit, Weak fit, or Not enough data to assess fit |
| LLM | Large Language Model — a Claude model accessed via Amazon Bedrock in the approved environment |
| LLM_Input | The structured computed profile (Snapshot, Fit, Activity) assembled by the Analysis_Service and passed to the LLM; contains no raw personal data |
| Leads_List_Page | The UI page displaying a paginated, searchable table of leads accessible to the logged-in user |
| Lead_Detail_Page | The existing PlayClay lead record view, augmented with an "Analyse lead" button |
| Login_Page | The authentication screen where users enter credentials to access the application |
| Manager | An authenticated user with the manager role who can open any lead belonging to their team members |
| NBA_Decision | A rep's explicit Accept or Dismiss response to the Next_Best_Action, stored with rep ID, lead ID, action text, decision, and UTC timestamp |
| Next_Best_Action | A single suggested step and its rationale, written by the LLM and stored with the analysis |
| Possible_Duplicate | A lead record sharing an email address with another lead, or sharing both first name + last name and company name with another lead |
| Rep | A PlayClay sales representative — an authenticated user who owns or is assigned to one or more leads |
| Source_Reference | A structured citation naming the PlayClay record (type and ID) from which a specific LLM statement was derived |

## 3. Epics and user stories

| Epic | Story ID | As a… | I want… | So that… | Requirements |
|---|---|---|---|---|---|
| E1 — Auth | S1 | sales rep | log in with my credentials | my leads and analysis are protected from unauthorised access | R1 |
| E2 — Leads | S2 | sales rep | see a list of my leads after logging in | I can quickly find the lead I want to prepare for | R2 |
| E3 — Lead Detail | S3 | sales rep | view all fields and activity for a lead | I have full context before opening the analysis | R3 |
| E4 — Analysis Page | S4 | sales rep | open a dedicated analysis page for a lead | I can review the full analysis without switching tabs | R4 |
| E4 — Analysis Page | S5 | sales rep | see the lead's key fields at a glance | I can orient myself before reading the deeper sections | R5 |
| E4 — Analysis Page | S6 | sales rep | see how the lead matches the ICP field by field | I can quickly judge fit without manually looking up ICP criteria | R6 |
| E4 — Analysis Page | S7 | sales rep | see a timeline of all lead activity and a 30/60/90-day trend | I can understand the lead's engagement history at a glance | R7 |
| E4 — Analysis Page | S8 | sales rep | read a plain-language profile of the lead | I can read a quick summary without scanning all sections | R9 |
| E4 — Analysis Page | S9 | sales rep | see flagged risks and data gaps | I can address them before my first contact | R10 |
| E4 — Analysis Page | S10 | sales rep | see one suggested next step with its rationale | I can decide whether to act on it without being forced to | R11 |
| E5 — Platform | S11 | PlayClay administrator | all lead analysis to stay within the approved environment | lead personal data never reaches an unauthorised service | R12 |
| E5 — Platform | S12 | sales rep | the analysis to be current within 15 minutes of any change | I do not act on stale information | R13 |
| E5 — Platform | S13 | sales rep | the page to show useful output even when lead data is sparse | I am never shown a blank or misleading page | R14 |
| E4 — Analysis Page | S14 | sales rep | see an ICP-based fit score and label with the result for each ICP criterion | I can judge how well the lead fits the ICP and see exactly why | R15 |

## 4. Functional requirements

---

### R1 — Login

| Field | Value |
|---|---|
| Story | S1 |
| Priority | Must |
| Traces to | E1 |

**Requirement (EARS)**
```
WHEN an unauthenticated user visits any page, THE SYSTEM SHALL redirect them to the Login_Page.
WHEN a user submits valid credentials, THE SYSTEM SHALL create an authenticated session and redirect to the Leads_List_Page.
WHEN a user submits invalid credentials, THE SYSTEM SHALL display an error message and SHALL NOT create a session.
WHEN an authenticated session expires, THE SYSTEM SHALL redirect the user to the Login_Page on their next request.
WHERE the Feature_Flag is disabled, THE SYSTEM SHALL return HTTP 404 for all routes.
```

**Acceptance criteria**
```gherkin
R1.AC1 — Unauthenticated redirect
Given a user is not logged in
When they navigate to any page of the application
Then the Login_Page is displayed

R1.AC2 — Successful login
Given a user is on the Login_Page
When they submit a valid email and password
Then an authenticated session is created
And the user is redirected to the Leads_List_Page

R1.AC3 — Failed login
Given a user is on the Login_Page
When they submit an invalid email or password
Then the Login_Page displays "Invalid email or password"
And no session is created
And the email field is not cleared

R1.AC4 — Session expiry
Given a user has an expired session
When they make a request to any protected page
Then the application redirects them to the Login_Page

R1.AC5 — Feature flag disabled
Given the Feature_Flag is not set to "enabled"
When any HTTP request is made to any route
Then the application returns HTTP 404
```

---

### R2 — Leads List

| Field | Value |
|---|---|
| Story | S2 |
| Priority | Must |
| Traces to | E2 |

**Requirement (EARS)**
```
WHEN an authenticated Rep navigates to the Leads_List_Page, THE SYSTEM SHALL display only leads owned by or assigned to that Rep.
WHEN an authenticated Manager navigates to the Leads_List_Page, THE SYSTEM SHALL display all leads belonging to their team members.
THE SYSTEM SHALL filter the leads table when the user enters text in the search field.
WHEN the leads table exceeds 20 rows, THE SYSTEM SHALL paginate results at 20 leads per page.
WHEN no leads match the current filter, THE SYSTEM SHALL display "No leads found".
```

**Acceptance criteria**
```gherkin
R2.AC1 — Rep-scoped list
Given an authenticated Rep is logged in
When they navigate to the Leads_List_Page
Then the table shows only leads owned by or assigned to that Rep
And each row shows lead name, company name, lead status, lead owner, and lead age in days

R2.AC2 — Manager-scoped list
Given an authenticated Manager is logged in
When they navigate to the Leads_List_Page
Then the table shows all leads belonging to members of their team

R2.AC3 — Search filtering
Given the Leads_List_Page is displayed
When the user types text into the search field
Then the table updates to show only rows where the lead name or company name contains that text (case-insensitive)

R2.AC4 — Pagination
Given the leads list has more than 20 leads
When the Leads_List_Page loads
Then results are paginated to 20 leads per page
And navigation controls are displayed to move between pages

R2.AC5 — Row navigation
Given the Leads_List_Page is displayed
When the user clicks a lead row
Then the application navigates to the Lead_Detail_Page for that lead

R2.AC6 — Analyse shortcut
Given the Leads_List_Page is displayed
When the user clicks "Analyse lead" on a row
Then the application navigates directly to the Analysis_Page for that lead

R2.AC7 — Empty search result
Given the user has entered a search term that matches no leads
When the filtered table is rendered
Then the page displays "No leads found"
```

---

### R3 — Lead Detail

| Field | Value |
|---|---|
| Story | S3 |
| Priority | Must |
| Traces to | E3 |

**Requirement (EARS)**
```
WHEN an authenticated Rep navigates to a lead they own or are assigned to, THE SYSTEM SHALL display all lead fields, notes, and activities.
WHEN an authenticated Manager navigates to any lead in their team, THE SYSTEM SHALL display the same lead fields, notes, and activities.
WHEN an authenticated user with no access right navigates to the Lead_Detail_Page, THE SYSTEM SHALL return HTTP 403.
WHEN the lead ID in the URL does not exist, THE SYSTEM SHALL return HTTP 404.
```

**Acceptance criteria**
```gherkin
R3.AC1 — Rep accesses own lead
Given an authenticated Rep
When they navigate to the Lead_Detail_Page for a lead they own or are assigned to
Then all lead fields, associated notes, and a reverse-chronological activity list are displayed

R3.AC2 — Manager accesses team lead
Given an authenticated Manager
When they navigate to the Lead_Detail_Page for any lead in their team
Then all lead fields, notes, and activities are displayed

R3.AC3 — Unauthorised access
Given an authenticated user who is neither the lead owner nor a Manager
When they navigate to the Lead_Detail_Page for that lead
Then the application returns HTTP 403
And displays "Access denied"

R3.AC4 — Analyse button present
Given the Lead_Detail_Page is displayed
When the user views the page
Then an "Analyse lead" button is visible
And clicking it navigates to the Analysis_Page for that lead

R3.AC5 — Lead not found
Given a lead ID that does not exist
When a user navigates to the Lead_Detail_Page for that ID
Then the application returns HTTP 404
And displays "Lead not found"
```

---

### R4 — Open the Lead Analysis Page

| Field | Value |
|---|---|
| Story | S4 |
| Priority | Must |
| Traces to | E4 |

**Requirement (EARS)**
```
WHEN an authenticated Rep selects "Analyse lead" for a lead they own or are assigned to, THE SYSTEM SHALL open the Analysis_Page at `/leads/{id}/analysis`.
THE SYSTEM SHALL display all six sections on the Analysis_Page: Snapshot, Fit, Activity, AI Summary, Risks and Gaps, and Next Best Action.
WHEN the Analysis_Page is requested for a non-existent lead ID, THE SYSTEM SHALL return HTTP 404.
WHEN an unauthorised authenticated user requests the Analysis_Page, THE SYSTEM SHALL return HTTP 403.
WHEN an unauthenticated user requests the Analysis_Page, THE SYSTEM SHALL redirect to the Login_Page.
```

**Acceptance criteria**
```gherkin
R4.AC1 — Authorised rep opens analysis
Given an authenticated Rep
When they select "Analyse lead" for a lead they own or are assigned to
Then the Analysis_Page opens at /leads/{id}/analysis

R4.AC2 — All six sections displayed
Given the Analysis_Page has loaded successfully
When the user views the page
Then all six sections are present: Snapshot, Fit, Activity, AI Summary, Risks and Gaps, and Next Best Action

R4.AC3 — Lead not found
Given a lead ID that does not exist
When any user navigates to /leads/{id}/analysis
Then the application returns HTTP 404
And displays "Lead not found"

R4.AC4 — Unauthorised authenticated user
Given an authenticated user who is neither the lead owner nor a Manager
When they navigate to the Analysis_Page for that lead
Then the application returns HTTP 403
And displays "Access denied"

R4.AC5 — Unauthenticated user
Given a user who is not logged in
When they navigate to any Analysis_Page URL
Then the application redirects them to the Login_Page
```

---

### R5 — Snapshot Section

| Field | Value |
|---|---|
| Story | S5 |
| Priority | Must |
| Traces to | E4 |

**Requirement (EARS)**
```
THE SYSTEM SHALL display the Snapshot section with lead status, lead source, lead owner name, lead age in days, and Data_Completeness.
WHEN any required field is unpopulated, THE SYSTEM SHALL reflect it in the Data_Completeness calculation.
WHEN Data_Completeness is below 100%, THE SYSTEM SHALL list the unpopulated required fields.
```

**Acceptance criteria**
```gherkin
R5.AC1 — Snapshot fields present
Given the Analysis_Page is displayed
When the user views the Snapshot section
Then the section shows: lead status, lead source, lead owner name, lead age in days since creation, and Data_Completeness percentage

R5.AC2 — Full completeness
Given all ten required fields are populated (first name, last name, email, company name, job title, phone, lead source, lead status, industry, company size)
When the Snapshot section is rendered
Then Data_Completeness is displayed as 100%

R5.AC3 — Partial completeness
Given one or more required fields are not populated
When the Snapshot section is rendered
Then Data_Completeness is displayed as a percentage below 100%
And each unpopulated required field is listed below the percentage

R5.AC4 — Completeness formula
Given a lead with N of 10 required fields populated
When Data_Completeness is computed
Then the value equals round((N / 10) × 100)
```

---

### R6 — Fit Section

| Field | Value |
|---|---|
| Story | S6 |
| Priority | Must |
| Traces to | E4 |

**Requirement (EARS)**
```
THE SYSTEM SHALL display one row per ICP dimension in the active Fit_Rule set.
THE SYSTEM SHALL classify each ICP dimension as Matched, Partial, Missing, or Unknown using the active versioned Fit_Rule.
WHEN a lead field feeding an ICP dimension is not populated, THE SYSTEM SHALL classify that dimension as Missing and flag it visually.
THE SYSTEM SHALL display the version identifier of the Fit_Rule set used.
WHEN the active Fit_Rule set is updated, THE SYSTEM SHALL recompute Fit on the next cache refresh for any lead analysed with an older version.
```

**Acceptance criteria**
```gherkin
R6.AC1 — One row per ICP dimension
Given the Analysis_Page is displayed
When the user views the Fit section
Then there is exactly one row for each ICP dimension defined in the active Fit_Rule set

R6.AC2 — Classification values
Given any ICP dimension row in the Fit section
When the row is rendered
Then the classification badge shows one of: Matched, Partial, Missing, or Unknown

R6.AC3 — Missing field flagged
Given a lead field that feeds an ICP dimension is not populated
When the Fit section is rendered
Then that dimension is classified as Missing
And the row is visually flagged

R6.AC4 — Rule version displayed
Given the Fit section is rendered
When the user views the section
Then the version identifier of the Fit_Rule set used for the computation is displayed

R6.AC5 — Stale rule recomputed
Given a lead whose cached analysis was computed with an older Fit_Rule version
When the Fit_Rule set is updated and the cache is next refreshed
Then the Fit section is recomputed using the latest Fit_Rule version
```

---

### R7 — Activity Section

| Field | Value |
|---|---|
| Story | S7 |
| Priority | Must |
| Traces to | E4 |

**Requirement (EARS)**
```
THE SYSTEM SHALL display a reverse-chronological timeline of all emails, visits, meetings, and notes for the lead.
THE SYSTEM SHALL display a 30/60/90-day activity breakdown by channel.
WHEN a lead has no recorded activity, THE SYSTEM SHALL display "No activity yet".
THE SYSTEM SHALL compute the Activity section from PlayClay activity records only, without AI.
```

**Acceptance criteria**
```gherkin
R7.AC1 — Timeline displayed
Given the Analysis_Page is displayed
When the user views the Activity section
Then a reverse-chronological timeline of all emails, visits, meetings, and notes is shown

R7.AC2 — Channel breakdown
Given the Analysis_Page is displayed
When the user views the Activity section
Then a 30/60/90-day activity breakdown is shown, with counts per channel (email, visit, meeting, note) for each period

R7.AC3 — No activity state
Given a lead with no recorded activity
When the Activity section is rendered
Then "No activity yet" is displayed in place of the timeline and breakdown

R7.AC4 — No AI involvement
Given any lead
When the Activity section is computed
Then the content is derived solely from PlayClay activity records with no LLM involvement
```

---

### R9 — AI Summary Section

| Field | Value |
|---|---|
| Story | S8 |
| Priority | Must |
| Traces to | E4 |

**Requirement (EARS)**
```
WHEN the Analysis_Page loads, THE SYSTEM SHALL display a prose-only AI Summary of at most 120 words written by the LLM from the LLM_Input.
THE SYSTEM SHALL include a Source_Reference inline after each sentence in the AI Summary.
IF the LLM is unreachable or does not respond within 30 seconds, THEN THE SYSTEM SHALL display a section-specific unavailability message.
THE SYSTEM SHALL NOT include any lead personal data outside the approved Bedrock environment.
```

**Acceptance criteria**
```gherkin
R9.AC1 — Prose summary displayed
Given the Analysis_Page has loaded and the LLM responded successfully
When the user views the AI Summary section
Then a prose paragraph is displayed with no bullet points, tables, or headings

R9.AC2 — Word limit enforced
Given the LLM returns an AI Summary
When the Analysis_Service processes the response
Then the summary contains at most 120 words (counted by splitting on whitespace)
And any response exceeding 120 words is discarded and treated as unavailable

R9.AC3 — Inline source references
Given the AI Summary is available
When the user views the section
Then each sentence is followed immediately by an inline Source_Reference badge identifying the PlayClay record type and ID it was derived from

R9.AC4 — LLM unavailable
Given the LLM is unreachable or does not respond within 30 seconds
When the Analysis_Page renders the AI Summary section
Then the section displays "Summary unavailable — LLM service unreachable. Computed sections are up to date."

R9.AC5 — LLM input contains no raw personal data
Given the Analysis_Service is about to call the LLM
When the LLM_Input is assembled
Then it contains only computed section data
And no raw personal fields (email, phone, first name, last name) are included
```

---

### R10 — Risks and Gaps Section

| Field | Value |
|---|---|
| Story | S9 |
| Priority | Must |
| Traces to | E4 |

**Requirement (EARS)**
```
WHEN the Analysis_Page loads, THE SYSTEM SHALL display a Risks and Gaps section of at most 80 words written by the LLM from the LLM_Input.
THE SYSTEM SHALL include a Source_Reference inline after each sentence in the Risks and Gaps section.
WHEN the Analysis_Service detects a Possible_Duplicate, THE SYSTEM SHALL list those duplicate lead IDs with links in the Risks and Gaps section.
IF the LLM is unreachable or does not respond within 30 seconds, THEN THE SYSTEM SHALL display a section-specific unavailability message.
THE SYSTEM SHALL evaluate Possible_Duplicate matches by email address and by first name + last name + company name.
```

**Acceptance criteria**
```gherkin
R10.AC1 — Section displayed
Given the Analysis_Page has loaded and the LLM responded successfully
When the user views the Risks and Gaps section
Then the section content is shown

R10.AC2 — Word limit enforced
Given the LLM returns a Risks and Gaps response
When the Analysis_Service processes the response
Then the content contains at most 80 words
And any response exceeding 80 words is discarded and treated as unavailable

R10.AC3 — Inline source references
Given the Risks and Gaps section is available
When the user views the section
Then each sentence is followed immediately by an inline Source_Reference badge

R10.AC4 — Possible duplicate links
Given the Analysis_Service has detected one or more Possible_Duplicate leads
When the Risks and Gaps section is rendered
Then each duplicate lead ID is listed with a link to that lead's Lead_Detail_Page

R10.AC5 — LLM unavailable
Given the LLM is unreachable or does not respond within 30 seconds
When the Analysis_Page renders the Risks and Gaps section
Then the section displays "Risks and Gaps unavailable — LLM service unreachable. Computed sections are up to date."

R10.AC6 — Duplicate detection logic
Given a target lead
When the Analysis_Service checks for Possible_Duplicates
Then it matches any other lead with the same email address (case-insensitive, non-null)
Or any other lead with the same first name, last name, and company name (all three non-null, case-insensitive)
And it never includes the target lead itself in the results
```

---

### R11 — Next Best Action Section

| Field | Value |
|---|---|
| Story | S10 |
| Priority | Must |
| Traces to | E4 |

**Requirement (EARS)**
```
WHEN the Analysis_Page loads, THE SYSTEM SHALL display a Next Best Action section of at most 80 words written by the LLM from the LLM_Input.
THE SYSTEM SHALL present Accept and Dismiss controls alongside the Next Best Action.
WHEN a Rep selects Accept or Dismiss, THE SYSTEM SHALL store an NBA_Decision log entry.
WHEN an NBA_Decision already exists for the current action, THE SYSTEM SHALL display the recorded decision and timestamp instead of the controls.
IF the LLM is unreachable or does not respond within 30 seconds, THEN THE SYSTEM SHALL display a section-specific unavailability message.
```

**Acceptance criteria**
```gherkin
R11.AC1 — Section displayed
Given the Analysis_Page has loaded and the LLM responded successfully
When the user views the Next Best Action section
Then the suggested action and its rationale are displayed

R11.AC2 — Word limit enforced
Given the LLM returns a Next Best Action response
When the Analysis_Service processes the response
Then the content contains at most 80 words
And any response exceeding 80 words is discarded and treated as unavailable

R11.AC3 — Inline source references
Given the Next Best Action section is available
When the user views the section
Then each statement in the rationale is followed by an inline Source_Reference badge

R11.AC4 — Accept and Dismiss controls shown
Given no NBA_Decision has been recorded for the current action
When the user views the Next Best Action section
Then Accept and Dismiss buttons are displayed

R11.AC5 — Decision stored
Given a Rep clicks Accept or Dismiss
When the action is submitted
Then an NBA_Decision log entry is created containing: rep ID, lead ID, action text, decision, and UTC timestamp

R11.AC6 — Decision already recorded
Given an NBA_Decision already exists for the current Next Best Action
When the user views the Next Best Action section
Then the recorded decision and its UTC timestamp are displayed
And the Accept and Dismiss buttons are not shown

R11.AC7 — LLM unavailable
Given the LLM is unreachable or does not respond within 30 seconds
When the Analysis_Page renders the Next Best Action section
Then the section displays "Next Best Action unavailable — LLM service unreachable. Computed sections are up to date."
```

---

### R12 — Data Privacy and Security

| Field | Value |
|---|---|
| Story | S11 |
| Priority | Must |
| Traces to | E5 |

**Requirement (EARS)**
```
THE SYSTEM SHALL NOT transmit any lead personal data to any service outside the approved Amazon Bedrock environment.
THE SYSTEM SHALL pass only the LLM_Input to the LLM; raw lead records SHALL NOT be included in the prompt.
THE SYSTEM SHALL NOT log any lead personal data to application logs, error reports, or monitoring systems.
THE SYSTEM SHALL read all credentials and configuration from environment variables; no secrets SHALL appear in source code or committed configuration files.
```

**Acceptance criteria**
```gherkin
R12.AC1 — No personal data outside Bedrock
Given the Analysis_Service is processing a lead
When it makes any outbound call
Then no personal data fields (email, phone, first name, last name) are transmitted to any endpoint other than the approved Amazon Bedrock environment

R12.AC2 — LLM prompt contains only computed data
Given the Analysis_Service is about to call the LLM
When the prompt is assembled
Then it contains only the structured LLM_Input (Snapshot, Fit, Activity sections)
And raw lead record fields are not present

R12.AC3 — No personal data in logs
Given the application is running
When any log, error report, or monitoring event is emitted
Then it contains no lead personal data fields

R12.AC4 — Secrets from environment variables only
Given the application starts up
When configuration is loaded
Then all API keys, tokens, and secrets are read from environment variables
And none appear in source code, prompts, or committed configuration files
```

---

### R13 — Caching and Refresh

| Field | Value |
|---|---|
| Story | S12 |
| Priority | Must |
| Traces to | E5 |

**Requirement (EARS)**
```
WHEN a cached analysis exists, THE SYSTEM SHALL return it within 5 seconds of the page navigation request.
WHEN the lead record or any associated activity record changes, THE SYSTEM SHALL invalidate the Cache for that lead.
WHEN the Cache is invalidated, THE SYSTEM SHALL recompute the analysis so it completes within 15 minutes of the change.
WHEN the Cache is being recomputed, THE SYSTEM SHALL display the previously cached analysis with a "Refreshing…" indicator.
WHEN no cached analysis exists, THE SYSTEM SHALL trigger an immediate computation and display a loading indicator.
WHEN a recomputation fails, THE SYSTEM SHALL retain and display the previously cached analysis with a failure message.
```

**Acceptance criteria**
```gherkin
R13.AC1 — Cache hit performance
Given a completed cached analysis exists for a lead
When the user navigates to the Analysis_Page
Then the analysis content is displayed within 5 seconds

R13.AC2 — Cache invalidation on change
Given a lead record or one of its activity records is updated
When the change is persisted
Then the Cache for that lead is invalidated

R13.AC3 — Recomputation within 15 minutes
Given the Cache for a lead has been invalidated
When the recomputation is triggered
Then the new analysis is available within 15 minutes of the original change

R13.AC4 — Recomputing state — previous result shown
Given the Cache for a lead is being recomputed
When the user navigates to the Analysis_Page
Then the previously cached analysis is displayed
And a "Refreshing…" indicator is shown

R13.AC5 — Recomputation timeout message
Given the Cache is being recomputed
When 60 seconds have elapsed without completion
Then the page displays "Refresh taking longer than expected — showing last cached analysis"

R13.AC6 — First open — no cache
Given no cached analysis exists for a lead
When the user navigates to the Analysis_Page
Then an immediate computation is triggered
And a loading indicator is displayed

R13.AC7 — First open timeout message
Given no cached analysis exists and computation was triggered
When 60 seconds have elapsed without completion
Then the page displays "Analysis is taking longer than expected — please try again shortly"

R13.AC8 — Computed_at timestamp displayed
Given a completed analysis is displayed
When the user views the Analysis_Page
Then the UTC timestamp of the most recent completed computation is shown

R13.AC9 — Recomputation failure — previous result retained
Given a recomputation fails due to a system error
When the failure occurs
Then the previously cached analysis is retained
And the page displays "Refresh failed — showing last cached analysis. Retry by reloading the page."
```

---

### R14 — Empty and Incomplete Lead Handling

| Field | Value |
|---|---|
| Story | S13 |
| Priority | Must |
| Traces to | E4, E5 |

**Requirement (EARS)**
```
WHEN a lead has no recorded activity, THE SYSTEM SHALL display "No activity yet" in the Activity section.
WHEN Data_Completeness is below 100%, THE SYSTEM SHALL list the unpopulated required fields in the Snapshot section.
WHEN a lead's data is insufficient for the LLM to produce a grounded AI Summary, THE SYSTEM SHALL display "Insufficient data for summary".
IF the LLM produces output that cannot be grounded to at least one Source_Reference per statement, THEN THE SYSTEM SHALL discard that output and display the appropriate unavailability message.
```

**Acceptance criteria**
```gherkin
R14.AC1 — No activity
Given a lead with no recorded activity
When the Activity section is rendered
Then "No activity yet" is displayed in place of the timeline and breakdown

R14.AC2 — Incomplete data listed
Given a lead with one or more unpopulated required fields
When the Snapshot section is rendered
Then each unpopulated required field is listed below the Data_Completeness percentage

R14.AC3 — Insufficient data for AI Summary
Given a lead whose data is insufficient for the LLM to produce a grounded AI Summary
When the AI Summary section is rendered
Then "Insufficient data for summary" is displayed

R14.AC4 — Ungrounded LLM output discarded
Given the LLM produces output where one or more statements lack a Source_Reference
When the Analysis_Service validates the response
Then that output is discarded
And the affected section displays the appropriate unavailability message
```

---

### R15 — ICP-Based Lead Fit Assessment

| Field | Value |
|---|---|
| Story | S14 |
| Priority | Must |
| Traces to | E4 |
| Source of truth | `ICP rules- Lead Analysis Fit.md` (approved ICP rules, ICP_Rules_Version v1.0) |

**Purpose and scope**

The ICP_Rules decide how well a lead fits the Ideal Customer Profile (ICP) of a CRM distributor. The Fit section of the Analysis_Page applies them. Five criteria are assessed, their weights add up to 100%, and each is checked against a single PlayClay lead field.

**Relationship to R6 and other Fit decisions (conflict flagged)**

R15 extends R6 (Fit Section): R6 continues to govern the Fit section's one-row-per-dimension layout and rule-version display. The approved ICP rules add a weighted Fit_Score and Fit_Label. This conflicts with the earlier decision of "field-by-field display only, no aggregate score" recorded in R6 (Matched / Partial / Missing / Unknown), Section 7 (Out of scope), Open question Q2, and principle P4. R6, Section 7, and Q2 are left unchanged. Open question Q5 asks the product owner to confirm that the ICP rules supersede them. Until it is resolved, R15 states the required behaviour for ICP-based assessment.

**ICP criteria, PlayClay fields, values, and weights**

| # | Criterion | PlayClay field | Match (value 1) | Partial match (value 0.5) | No match (value 0) | Weight |
|---|---|---|---|---|---|---|
| 1 | Industry | Industry | Wholesale/distribution, Manufacturing, Professional services, Financial services, Technology | Retail, Healthcare, Education | Government, Non-profit, Personal/individual | 25% |
| 2 | Buyer role | Title | Owner, CEO, Director, VP, Head of Sales, CIO/IT Head | Sales Manager, IT Manager, Operations Manager | Executive, Intern, Student, Consultant | 25% |
| 3 | Lead source | Lead Source | Referral, Partner, Demo request | Webinar, Trade show, Web form | Purchased list, Cold call | 20% |
| 4 | Engagement status | Lead Status | Working, Contacted | Open/New | Unqualified, Not interested | 15% |
| 5 | Lead rating | Rating | Hot | Warm | Cold | 15% |
| | **Total** | | | | | **100%** |

**Result values**

| ICP_Result | Value | Effect |
|---|---|---|
| Match | 1 | Earns the full weight |
| Partial match | 0.5 | Earns half the weight |
| No match | 0 | Earns nothing |
| Not available | none | Left out of the calculation |

**Calculation and labels**

- Points for a criterion = weight × value.
- Fit_Score = (points earned ÷ weights of criteria with data) × 100%.
- Fit_Label: 70% or more = Strong fit; 40% to 69% = Medium fit; below 40% = Weak fit; fewer than 3 of the 5 criteria have data = Not enough data to assess fit.

**Requirement (EARS)**
```
THE SYSTEM SHALL assess every lead against the five ICP criteria (Industry, Buyer role, Lead source, Engagement status, Lead rating), each checked against its corresponding PlayClay field, using the ICP_Rules.
THE SYSTEM SHALL classify each criterion as Match, Partial match, or No match according to the values listed for that criterion in the ICP_Rules.
WHEN the PlayClay field for a criterion is empty, THE SYSTEM SHALL classify that criterion as Not available.
WHEN the PlayClay field for a criterion is populated with a value that is not listed in the Match, Partial match, or No match column for that criterion, THE SYSTEM SHALL classify that criterion as No match.
THE SYSTEM SHALL assign the values Match = 1, Partial match = 0.5, and No match = 0, and SHALL leave Not available criteria out of the calculation.
THE SYSTEM SHALL calculate points for each criterion with data as weight × value.
THE SYSTEM SHALL calculate the Fit_Score as (points earned ÷ sum of the weights of criteria with data) × 100%.
THE SYSTEM SHALL NOT count a Not available criterion towards the weight assessed or the points earned, so that missing data does not lower the Fit_Score.
THE SYSTEM SHALL assign the Fit_Label Strong fit WHEN the Fit_Score is 70% or more, Medium fit WHEN it is 40% to 69%, and Weak fit WHEN it is below 40%.
WHEN fewer than 3 of the 5 criteria have data, THE SYSTEM SHALL assign the Fit_Label "Not enough data to assess fit", and this SHALL take precedence over any Fit_Score that could be calculated.
THE SYSTEM SHALL display in the Fit section every one of the five criteria with its ICP_Result and the lead value it was based on, and SHALL display "Not available" for criteria without data.
THE SYSTEM SHALL display the Fit_Label and the ICP_Rules_Version in the Fit section, and SHALL display the Fit_Score WHEN a Strong fit, Medium fit, or Weak fit label is assigned.
THE SYSTEM SHALL represent the ICP_Rules (criteria, field mapping, match values, weights, result values, and label thresholds) as a versioned configuration, and SHALL identify the ICP_Rules_Version used for each assessment.
THE SYSTEM SHALL compute the ICP assessment deterministically in code from PlayClay data, and SHALL NOT use an LLM to classify criteria, calculate the Fit_Score, or assign the Fit_Label.
```

**Acceptance criteria**
```gherkin
R15.AC1 — Five criteria mapped to PlayClay fields
Given the active ICP_Rules
When a lead is assessed
Then exactly five criteria are assessed: Industry (Industry), Buyer role (Title), Lead source (Lead Source), Engagement status (Lead Status), and Lead rating (Rating)
And each criterion is checked only against its corresponding PlayClay field

R15.AC2 — Weights total 100%
Given the active ICP_Rules
When the criterion weights are read
Then the weights are Industry 25%, Buyer role 25%, Lead source 20%, Engagement status 15%, and Lead rating 15%
And the weights sum to 100%

R15.AC3 — Industry classification
Given a lead with the Industry value <value>
When the Industry criterion is assessed
Then the ICP_Result is <result>
Examples:
| value | result |
| Wholesale/distribution, Manufacturing, Professional services, Financial services, Technology (each) | Match |
| Retail, Healthcare, Education (each) | Partial match |
| Government, Non-profit, Personal/individual (each) | No match |

R15.AC4 — Buyer role classification
Given a lead with the Title value <value>
When the Buyer role criterion is assessed
Then the ICP_Result is <result>
Examples:
| value | result |
| Owner, CEO, Director, VP, Head of Sales, CIO/IT Head (each) | Match |
| Sales Manager, IT Manager, Operations Manager (each) | Partial match |
| Executive, Intern, Student, Consultant (each) | No match |

R15.AC5 — Lead source classification
Given a lead with the Lead Source value <value>
When the Lead source criterion is assessed
Then the ICP_Result is <result>
Examples:
| value | result |
| Referral, Partner, Demo request (each) | Match |
| Webinar, Trade show, Web form (each) | Partial match |
| Purchased list, Cold call (each) | No match |

R15.AC6 — Engagement status classification
Given a lead with the Lead Status value <value>
When the Engagement status criterion is assessed
Then the ICP_Result is <result>
Examples:
| value | result |
| Working, Contacted (each) | Match |
| Open/New | Partial match |
| Unqualified, Not interested (each) | No match |

R15.AC7 — Lead rating classification
Given a lead with the Rating value <value>
When the Lead rating criterion is assessed
Then the ICP_Result is <result>
Examples:
| value | result |
| Hot | Match |
| Warm | Partial match |
| Cold | No match |

R15.AC8 — Empty field is Not available
Given a lead whose PlayClay field for a criterion is empty
When that criterion is assessed
Then the ICP_Result is Not available
And the criterion is left out of the points earned and the weight assessed
And this applies to each of the five criteria

R15.AC9 — Unlisted value is No match
Given a lead whose PlayClay field for a criterion is populated with a value not listed in any column for that criterion
When that criterion is assessed
Then the ICP_Result is No match (value 0)
And the criterion's weight is included in the weight assessed
And the criterion counts as a criterion with data

R15.AC10 — Result values and points
Given a criterion with weight W and data
When points are calculated
Then points = W × 1 for Match, W × 0.5 for Partial match, and W × 0 for No match

R15.AC11 — Weighted score calculation
Given a lead with at least 3 criteria with data
When the Fit_Score is calculated
Then Fit_Score = (sum of points earned ÷ sum of weights of criteria with data) × 100%

R15.AC12 — Missing criteria excluded from the denominator
Given a lead with at least one Not available criterion
When the Fit_Score is calculated
Then the weight of each Not available criterion is excluded from the denominator
And the points of each Not available criterion are excluded from the numerator
And the Fit_Score is calculated only from the criteria with data, so a missing criterion does not lower the score

R15.AC13 — Strong fit
Given a lead with at least 3 criteria with data and a Fit_Score of 70% or more
When the Fit_Label is assigned
Then the Fit_Label is "Strong fit"

R15.AC14 — Medium fit
Given a lead with at least 3 criteria with data and a Fit_Score of 40% to 69%
When the Fit_Label is assigned
Then the Fit_Label is "Medium fit"

R15.AC15 — Weak fit
Given a lead with at least 3 criteria with data and a Fit_Score below 40%
When the Fit_Label is assigned
Then the Fit_Label is "Weak fit"

R15.AC16 — Minimum-data condition
Given a lead with fewer than 3 of the 5 criteria with data
When the Fit_Label is assigned
Then the Fit_Label is "Not enough data to assess fit"
And no Strong fit, Medium fit, or Weak fit label is shown
And this applies even when the Fit_Score that could be calculated from the available criteria would be 70% or more

R15.AC17 — Minimum data met exactly
Given a lead with exactly 3 of the 5 criteria with data
When the Fit_Label is assigned
Then the Fit_Score is calculated and a Strong, Medium, or Weak fit label is assigned

R15.AC18 — All five criteria displayed
Given the Fit section is rendered for any lead
When the user views the section
Then all five criteria are listed
And each shows its ICP_Result and the lead value it was based on
And each criterion without data shows "Not available"

R15.AC19 — Fit_Label, Fit_Score, and rules version displayed
Given the Fit section is rendered
When the user views the section
Then the Fit_Label and the ICP_Rules_Version are displayed
And, when the Fit_Label is Strong fit, Medium fit, or Weak fit, the Fit_Score is displayed to one decimal place
And the summary line reads in the form "Strong fit (73.5%) · ICP rules v1.0 · Lead rating: Not available"

R15.AC20 — ICP rules version recorded
Given an assessment has been computed
When the stored analysis is read
Then it identifies the ICP_Rules_Version used for that assessment

R15.AC21 — ICP rules are versioned configuration
Given the ICP_Rules
When they are loaded
Then the criteria, field mapping, match values, weights, result values, and label thresholds come from a versioned configuration
And changing the ICP_Rules produces a new ICP_Rules_Version

R15.AC22 — Deterministic and reproducible
Given identical lead data and an identical ICP_Rules configuration
When the assessment is computed any number of times
Then the ICP_Results, Fit_Score, Fit_Label, and ICP_Rules_Version are identical each time
And no LLM call is made to compute any of them

R15.AC23 — Worked example
Given a lead with Industry "Manufacturing", Title "Sales Manager", Lead Source "Webinar", Lead Status "Working", and an empty Rating
And the active ICP_Rules_Version is v1.0
When the Fit section is computed
Then the ICP_Results are Industry = Match (25 × 1 = 25), Buyer role = Partial match (25 × 0.5 = 12.5), Lead source = Partial match (20 × 0.5 = 10), Engagement status = Match (15 × 1 = 15), and Lead rating = Not available (left out)
And points earned = 62.5
And weight assessed = 85
And the Fit_Score = 62.5 ÷ 85 × 100% = 73.5%
And the Fit_Label = "Strong fit"
And the Fit section reads "Strong fit (73.5%) · ICP rules v1.0 · Lead rating: Not available"

R15.AC24 — Worked example: missing data is not penalised
Given the lead in R15.AC23
When the Fit_Score is calculated
Then the empty Rating is not treated as No match
And the Fit_Score is not 62.5 ÷ 100 = 62.5% (Medium fit)

R15.AC25 — Boundary: Strong fit at 70%
Given a lead with Industry "Manufacturing", Title "Owner", Lead Source "Referral", Lead Status "Not interested", and Rating "Cold"
When the Fit section is computed
Then points earned = 70, weight assessed = 100, Fit_Score = 70%
And the Fit_Label = "Strong fit"

R15.AC26 — Medium fit scenario
Given a lead with Industry "Retail", Title "Student", Lead Source "Referral", Lead Status "Unqualified", and Rating "Warm"
When the Fit section is computed
Then points earned = 12.5 + 0 + 20 + 0 + 7.5 = 40, weight assessed = 100, Fit_Score = 40%
And the Fit_Label = "Medium fit"

R15.AC27 — Weak fit scenario
Given a lead with Industry "Government", Title "Intern", Lead Source "Webinar", Lead Status "Unqualified", and Rating "Cold"
When the Fit section is computed
Then points earned = 0 + 0 + 10 + 0 + 0 = 10, weight assessed = 100, Fit_Score = 10%
And the Fit_Label = "Weak fit"

R15.AC28 — Unlisted value scenario
Given a lead with Industry "Agriculture" (not listed), Title "Owner", Lead Source "Referral", Lead Status "Working", and Rating "Hot"
When the Fit section is computed
Then Industry = No match and counts as a criterion with data
And points earned = 0 + 25 + 20 + 15 + 15 = 75, weight assessed = 100, Fit_Score = 75%
And the Fit_Label = "Strong fit"

R15.AC29 — Minimum-data precedence scenario
Given a lead with Industry "Manufacturing" and Title "Owner", and empty Lead Source, Lead Status, and Rating
When the Fit section is computed
Then only 2 of 5 criteria have data
And the Fit_Label = "Not enough data to assess fit" although the calculable score from the available criteria would be 100%
And the three empty criteria show "Not available"

R15.AC30 — Minimum data met with missing criteria excluded
Given a lead with Industry "Manufacturing", Title "Owner", and Rating "Hot", and empty Lead Source and Lead Status
When the Fit section is computed
Then 3 of 5 criteria have data
And points earned = 25 + 25 + 15 = 65, weight assessed = 65, Fit_Score = 100%
And the Fit_Label = "Strong fit"
```

---

## 5. Non-functional requirements

| ID | Category | Requirement (EARS) | Measure / threshold | Verified by |
|---|---|---|---|---|
| NFR1 | Performance | WHEN a cached analysis exists, THE SYSTEM SHALL return the Analysis_Page within 5 seconds of the navigation request. | p95 < 5 s | Integration test (R13.AC1) |
| NFR2 | Performance | WHEN the Analysis_Service triggers a recomputation, THE SYSTEM SHALL complete it within 15 minutes of the cache invalidation event. | p95 < 15 min | Integration test (R13.AC3) |
| NFR3 | Security | THE SYSTEM SHALL authenticate every request to protected routes and return HTTP 302 to the Login_Page for unauthenticated requests. | 100% of protected routes | Automated route test |
| NFR4 | Security | THE SYSTEM SHALL return HTTP 403 for any authenticated user accessing a lead they are not authorised to view. | 100% of unauthorised requests | Integration test |
| NFR5 | Privacy | THE SYSTEM SHALL NOT transmit lead personal data to any endpoint outside the approved Amazon Bedrock environment. | 0 violations in CI | Automated boundary check (R12.AC1) |
| NFR6 | Privacy | THE SYSTEM SHALL NOT write lead personal data to application logs or monitoring systems. | 0 violations in CI | Log scan in CI (R12.AC3) |
| NFR7 | Availability | THE SYSTEM SHALL display the previously cached analysis when the LLM is unavailable, within 5 seconds of the page request. | p95 < 5 s during LLM outage | Integration test |
| NFR8 | Configurability | WHERE the Feature_Flag is not set to "enabled", THE SYSTEM SHALL return HTTP 404 for all routes. | 100% of routes | Integration test (R1.AC5) |
| NFR9 | Observability | THE SYSTEM SHALL record the UTC timestamp of every completed analysis computation and expose it on the Analysis_Page. | Timestamp present on every complete result | UI + unit test (R13.AC8) |

---

## 6. AI behaviour requirements

| ID | Requirement (EARS) | Acceptance check |
|---|---|---|
| R-AI1 | THE SYSTEM SHALL only state facts present in the LLM_Input and SHALL link each statement to its Source_Reference. | Every LLM sentence cites a valid record type and record ID |
| R-AI2 | IF source data is insufficient THEN THE SYSTEM SHALL display a section-specific unavailability message and SHALL NOT infer missing facts. | Empty-data test cases for all three LLM sections |
| R-AI3 | WHEN the LLM suggests a Next Best Action THE SYSTEM SHALL let the Rep accept or dismiss it and SHALL log the NBA_Decision with rep ID, lead ID, action text, decision, and UTC timestamp. | Decision record verified in unit and integration tests |
| R-AI4 | THE SYSTEM SHALL enforce word limits (120 words for AI Summary; 80 words for Risks and Gaps and Next Best Action) and SHALL discard any LLM response that exceeds the applicable limit. | Word-count property test (Property 11) |
| R-AI5 | THE SYSTEM SHALL NOT include raw lead personal data in any LLM prompt; only the structured LLM_Input (Snapshot, Fit, Activity) SHALL be passed to the model. | Automated Bedrock input boundary check (R12.AC2) |

---

## 7. Out of scope

- Manager dashboard view (deferred to v2)
- Aggregate fit score or rating (field-by-field display only in v1)
- Engagement section / stalled engagement detection
- Production deployment (staging only)
- Real personal data (all data is synthetic)

---

## 8. Traceability matrix

| Requirement | Story | Tasks | Status |
|---|---|---|---|
| R1 | S1 | T1, T5, T7, T12, T13, T14, T15 | Not started |
| R2 | S2 | T5, T8, T12, T13, T14 | Not started |
| R3 | S3 | T5, T9, T12, T14 | Not started |
| R4 | S4 | T5, T10, T12, T14 | Not started |
| R5 | S5 | T3, T10, T12, T13 | Not started |
| R6 | S6 | T2, T3, T10, T12, T13 | Not started |
| R7 | S7 | T3, T10, T12, T13 | Not started |
| R9 | S8 | T4, T11, T12, T13 | Not started |
| R10 | S9 | T3, T4, T11, T12, T13 | Not started |
| R11 | S10 | T4, T5, T11, T12, T13 | Not started |
| R12 | S11 | T1, T4, T12, T15 | Not started |
| R13 | S12 | T4, T5, T10, T12, T15 | Not started |
| R14 | S13 | T3, T4, T10, T11, T12 | Not started |
| R15 | S14 | TBD (tasks.md to be updated) | Not started |
| NFR1 | S12 | T15 | Not started |
| NFR5 | S11 | T15 | Not started |

---

## 9. Open questions

| # | Question | Owner | Due | Status / answer |
|---|---|---|---|---|
| Q1 | Confirm manager dashboard is out of scope for v1 | Product owner | | Open |
| Q2 | Confirm field-by-field fit display (no aggregate score) for v1 | Product owner | | Open |
| Q3 | Confirm 80-word limit applies to both Risks and Gaps and Next Best Action | Product owner | | Open |
| Q4 | Confirm ten required fields for Data_Completeness calculation | Product owner / BA | | Open |
| Q5 | The approved ICP rules (R15) add a weighted Fit_Score and Fit_Label. Confirm they supersede the "field-by-field, no aggregate score" decision in R6, Section 7, Q2, and principle P4, and that the R6 classifications (Matched / Partial / Missing / Unknown) map to Match / Partial match / No match / Not available | Product owner / BA | | Open |
| Q6 | The ICP rules give label bands of "70% or more", "40% to 69%", and "below 40%", and show the score to one decimal. Confirm the thresholds apply to the unrounded score (so 69.5% is Medium fit) | Product owner / BA | | Open |
| Q7 | The ICP rules do not state whether value matching is case-insensitive or ignores surrounding whitespace, or whether the numeric Fit_Score is still shown when the label is "Not enough data to assess fit" | Product owner / BA | | Open |

---

## 10. Approval — Gate G2

| Role | Name | Decision | Date |
|---|---|---|---|
| Product owner | | | |
| Business analyst | | | |
| QA lead (testability review) | | | |

---

## 11. Change log

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-17 | | Initial draft converted to SDD format with Given/When/Then acceptance criteria |
| 1.1 | 2026-12-17 | | Added R15 (ICP-Based Lead Fit Assessment) and story S14 from the approved ICP rules; added glossary terms, traceability row, and open questions Q5–Q7. Existing requirements unchanged |
