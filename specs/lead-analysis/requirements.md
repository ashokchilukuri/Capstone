# Requirements Document

## Introduction

The PlayClay Lead Analysis feature is a standalone web application delivered to staging. It gives every sales rep four screens: a Login page, a Leads List page, a Lead Detail page, and a Lead Analysis page at `/leads/{id}/analysis`. The Lead Analysis page is the primary deliverable — it does not exist today.

The page consolidates who the lead is, how well they fit the ideal customer profile (ICP), what activity they have shown, and what to do next. It eliminates manual tab-switching before a first call and reduces preparation time from a baseline of 15 minutes to a target of 5 minutes.

The Lead Analysis page has six sections. Three are computed deterministically from PlayClay data (Snapshot, Fit, Activity). Three are written by an LLM that works only from the computed profile (AI Summary, Risks and Gaps, Next Best Action). The LLM runs on Claude models via Amazon Bedrock in the approved environment. All data is synthetic. The application ships to staging behind a feature flag; no production deployment is in scope.

**Decisions made in requirements to resolve intent open questions:**

| Question | Decision | Owner to confirm |
|---|---|---|
| Manager visibility in v1? | A manager dashboard view is **out of scope for v1**. S4 is kept as a success measure for v2. | Product owner |
| Fit score, rating, or field-by-field? | Fit shows **field-by-field matches** only: each ICP field is marked Matched, Partial, Missing, or Unknown. No aggregate score or rating in v1. | Product owner |
| Does R5 (grounding + 120-word limit) apply to Risks and Gaps and Next Best Action? | **Yes.** Grounding (each statement linked to a source record) applies to all three LLM sections. The 120-word limit applies to AI Summary only; Risks and Gaps and Next Best Action each have a separate 80-word limit. | Product owner |
| Definition of "stalled engagement"? | Removed — the Engagement section is out of scope for v1. | — |
| Definition of "possible duplicate"? | Another lead record with the same email address, or the same first + last name and company name. | Product owner |
| Fields feeding data completeness %? | The required fields are listed in Requirement 3 (Snapshot). All required fields are weighted equally. | Product owner / BA |
| What is shown when the LLM is unavailable? | The computed sections display normally. The three LLM sections each show a section-specific "unavailable" message. | Product owner |
| Who may open which leads? | A rep may open only leads owned by or assigned to them. A manager may open any lead in their team. Any other authenticated user receives a 403. An unauthenticated request is redirected to sign-in. A lead that does not exist returns a 404 page. | Product owner |
| What triggers an LLM call? | The LLM is called **on cache miss or explicit refresh**, not on every field change. This keeps Bedrock cost bounded. The 15-minute staleness window (R7) governs when the cache is invalidated. | Product owner / BA |

---

## Glossary

- **Analysis_Page**: The UI page at `/leads/{id}/analysis` that displays the full six-section analysis for one lead.
- **Cache**: The stored result of a completed analysis computation, invalidated when the lead record or any of its activities changes.
- **Data_Completeness**: A percentage equal to (number of required lead fields that are populated ÷ total number of required lead fields) × 100, rounded to the nearest whole number.
- **Feature_Flag**: A configuration toggle that enables the application only in the staging environment.
- **Fit_Rule**: A versioned, code-defined rule that maps a PlayClay lead field to an ICP dimension and classifies the value as Matched, Partial, Missing, or Unknown.
- **ICP**: Ideal Customer Profile — the set of firmographic and demographic criteria that define the best-fit lead for PlayClay.
- **LLM**: Large Language Model — a Claude model accessed via Amazon Bedrock in the approved environment.
- **LLM_Input**: The structured computed profile (Snapshot, Fit, Activity sections) assembled by the Analysis_Service and passed to the LLM. It contains no data that has not already been computed from PlayClay records.
- **Analysis_Service**: The backend service that computes the three deterministic sections, assembles the LLM_Input, calls the LLM, and writes the result to the Cache.
- **Leads_List_Page**: The UI page that displays a paginated, searchable table of leads accessible to the logged-in user.
- **Lead_Detail_Page**: The existing PlayClay lead record view, augmented with an "Analyse lead" button.
- **Login_Page**: The authentication screen where users enter credentials to access the application.
- **Next_Best_Action**: A single suggested step and its rationale, written by the LLM and stored with the analysis.
- **NBA_Decision**: A rep's explicit Accept or Dismiss response to the Next_Best_Action, stored as a log entry with rep ID, lead ID, action text, decision, and UTC timestamp.
- **Source_Reference**: A structured citation that names the PlayClay record (type and ID) from which a specific LLM statement was derived.
- **Possible_Duplicate**: A lead record that shares an email address with another lead record, or shares both first name + last name and company name with another lead record.
- **Rep**: A PlayClay sales representative — an authenticated user who owns or is assigned to one or more leads.
- **Manager**: An authenticated user with the manager role who can open any lead belonging to members of their team.

---

## Requirements

### Requirement 1: Web Application — Login

**User Story:** As a sales rep, I want to log in with my credentials, so that my leads and analysis are protected from unauthorised access.

#### Acceptance Criteria

1. WHEN an unauthenticated user visits any page of the application, THE Login_Page SHALL be displayed.
2. WHEN a user submits valid credentials on the Login_Page, THE application SHALL create an authenticated session and redirect the user to the Leads_List_Page.
3. WHEN a user submits invalid credentials on the Login_Page, THE Login_Page SHALL display an "Invalid email or password" message and SHALL NOT create a session.
4. WHEN an authenticated user's session expires, THE application SHALL redirect the user to the Login_Page on their next request.
5. WHERE the Feature_Flag is disabled, THE application SHALL return an HTTP 404 response for all routes.

---

### Requirement 2: Web Application — Leads List

**User Story:** As a sales rep, I want to see a list of my leads after logging in, so that I can quickly find the lead I want to prepare for.

#### Acceptance Criteria

1. WHEN an authenticated Rep navigates to the Leads_List_Page, THE Leads_List_Page SHALL display a paginated table of leads owned by or assigned to that Rep, showing for each row: lead name, company name, lead status, lead owner, and lead age in days.
2. WHEN an authenticated Manager navigates to the Leads_List_Page, THE Leads_List_Page SHALL display a paginated table of all leads belonging to members of their team.
3. THE Leads_List_Page SHALL display a search field that filters the table to rows where the lead name or company name contains the entered text.
4. WHEN the table has more than 20 leads, THE Leads_List_Page SHALL paginate results to 20 leads per page and display navigation controls to move between pages.
5. WHEN a user selects a lead row, THE application SHALL navigate to the Lead_Detail_Page for that lead.
6. WHEN a user selects "Analyse lead" on a lead row, THE application SHALL navigate directly to the Analysis_Page for that lead.
7. WHEN no leads match the current search, THE Leads_List_Page SHALL display "No leads found".

---

### Requirement 3: Web Application — Lead Detail

**User Story:** As a sales rep, I want to view all fields and activity for a lead, so that I have the full context before opening the analysis.

#### Acceptance Criteria

1. WHEN an authenticated Rep navigates to the Lead_Detail_Page for a lead they own or are assigned to, THE Lead_Detail_Page SHALL display all lead fields, associated notes, and a reverse-chronological list of activities (emails, meetings, notes).
2. WHEN an authenticated Manager navigates to the Lead_Detail_Page for any lead in their team, THE Lead_Detail_Page SHALL display the same lead fields, notes, and activities.
3. WHEN an authenticated user who is neither the lead owner nor a Manager navigates to the Lead_Detail_Page, THE application SHALL return an HTTP 403 response and display an "Access denied" message.
4. THE Lead_Detail_Page SHALL display an "Analyse lead" button that navigates the user to the Analysis_Page for that lead.
5. WHEN the lead ID in the URL does not exist, THE application SHALL return an HTTP 404 response and display a "Lead not found" message.

---

### Requirement 4: Open the Lead Analysis Page

**User Story:** As a sales rep, I want to open a dedicated analysis page for a lead from the lead record, so that I can review the full analysis without switching tabs.

#### Acceptance Criteria

1. WHEN an authenticated Rep selects "Analyse lead" on a lead they own or are assigned to, THE Analysis_Page SHALL open at `/leads/{id}/analysis`.
2. THE Analysis_Page SHALL display all six sections: Snapshot, Fit, Activity, AI Summary, Risks and Gaps, and Next Best Action.
3. WHEN the Analysis_Page is requested for a lead ID that does not exist, THE Analysis_Page SHALL return an HTTP 404 response and display a "Lead not found" message.
4. WHEN an authenticated user who is neither the lead owner nor a Manager requests the Analysis_Page, THE Analysis_Page SHALL return an HTTP 403 response and display an "Access denied" message.
5. WHEN an unauthenticated user requests the Analysis_Page, THE Analysis_Page SHALL redirect the user to the Login_Page.

---

### Requirement 5: Snapshot Section

**User Story:** As a sales rep, I want to see the lead's key fields at a glance, so that I can orient myself before reading the deeper sections.

#### Acceptance Criteria

1. THE Analysis_Page SHALL display the Snapshot section with the following fields: lead status, lead source, lead owner name, lead age in days since creation, and Data_Completeness.
2. WHEN any of the following required fields is not populated — first name, last name, email, company name, job title, phone, lead source, lead status, industry, company size — THE Analysis_Page SHALL include that field in the Data_Completeness denominator as an unpopulated field.
3. WHEN all required fields are populated, THE Analysis_Page SHALL display Data_Completeness as 100%.
4. WHEN at least one required field is not populated, THE Analysis_Page SHALL display Data_Completeness below 100% and list the unpopulated required fields.
5. THE Analysis_Service SHALL compute Data_Completeness using the formula: (populated required fields ÷ total required fields) × 100, rounded to the nearest whole number.

---

### Requirement 6: Fit Section

**User Story:** As a sales rep, I want to see how the lead matches against the ICP field by field, so that I can quickly judge fit without manually looking up ICP criteria.

#### Acceptance Criteria

1. THE Analysis_Page SHALL display the Fit section with one row per ICP dimension defined in the active Fit_Rule set.
2. FOR EACH ICP dimension, THE Analysis_Service SHALL classify the lead's value as one of: Matched, Partial, Missing, or Unknown, using the active versioned Fit_Rule for that dimension.
3. WHEN a lead field that feeds an ICP dimension is not populated, THE Analysis_Service SHALL classify that dimension as Missing and THE Analysis_Page SHALL flag it visually.
4. THE Analysis_Service SHALL evaluate Fit using a versioned Fit_Rule set; THE Analysis_Page SHALL display the version identifier of the Fit_Rule set used.
5. WHEN the active Fit_Rule set is updated, THE Analysis_Service SHALL recompute Fit for any lead whose cached analysis was computed with an older Fit_Rule version on its next cache refresh.

---

### Requirement 7: Activity Section

**User Story:** As a sales rep, I want to see a timeline of all lead activity and a 30/60/90-day trend by channel, so that I can understand the lead's engagement history at a glance.

#### Acceptance Criteria

1. THE Analysis_Page SHALL display the Activity section with a reverse-chronological timeline of all emails, visits, meetings, and notes associated with the lead.
2. THE Analysis_Page SHALL display a 30/60/90-day activity trend, broken down by channel (email, visit, meeting, note), showing the count of activities per channel in each period.
3. WHEN a lead has no recorded activity, THE Analysis_Page SHALL display "No activity yet" in place of the timeline and trend.
4. THE Analysis_Service SHALL compute the Activity section from PlayClay activity records only; no AI is used.

---

### Requirement 9: AI Summary Section

**User Story:** As a sales rep, I want a plain-language profile of the lead drawn from the analysis, so that I can read a quick summary without scanning all sections.

#### Acceptance Criteria

1. WHEN the Analysis_Page loads for a lead, THE Analysis_Page SHALL display the AI Summary section containing a prose-only (no bullet points, tables, or headings) profile of the lead written by the LLM.
2. THE Analysis_Service SHALL pass only the LLM_Input to the LLM; it SHALL NOT include any lead data beyond what appears in the three computed sections.
3. THE AI Summary SHALL be at most 120 words, as counted by splitting on whitespace.
4. FOR EACH sentence in the AI Summary, THE Analysis_Service SHALL include a Source_Reference identifying the PlayClay record (type and ID) from which the statement was derived; THE Analysis_Page SHALL display each Source_Reference inline immediately after the sentence it supports.
5. IF the LLM is unreachable or does not respond within 30 seconds, THEN THE Analysis_Page SHALL display "Summary unavailable — LLM service unreachable. Computed sections are up to date." in the AI Summary section.
6. THE Analysis_Service SHALL not send any lead personal data to any service outside the approved Bedrock environment.

---

### Requirement 10: Risks and Gaps Section

**User Story:** As a sales rep, I want to see flagged risks and data gaps for this lead, so that I address them before my first contact.

#### Acceptance Criteria

1. WHEN the Analysis_Page loads for a lead, THE Analysis_Page SHALL display the Risks and Gaps section identifying missing required fields and Possible_Duplicate leads, written by the LLM from the LLM_Input.
2. THE Analysis_Service SHALL instruct the LLM via a prompt constraint to produce a Risks and Gaps output of at most 80 words; THE Analysis_Service SHALL reject and discard any LLM response that exceeds 80 words and treat it as an unavailable response.
3. FOR EACH sentence in the Risks and Gaps section, THE Analysis_Service SHALL include a Source_Reference identifying the PlayClay record (type and ID) from which the statement was derived.
4. THE Analysis_Page SHALL display each Source_Reference inline immediately after the sentence it supports.
5. WHEN the Analysis_Service detects a Possible_Duplicate during computation, THE Analysis_Page SHALL list the duplicate lead IDs in the Risks and Gaps section with links to those lead records.
6. IF the LLM is unreachable or does not respond within 30 seconds, THEN THE Analysis_Page SHALL display "Risks and Gaps unavailable — LLM service unreachable. Computed sections are up to date." in this section.
7. THE Analysis_Service SHALL evaluate Possible_Duplicate matches by comparing the email field across all lead records, and separately by comparing the combination of first name, last name, and company name; it SHALL use PlayClay lead records only and no external data sources.

---

### Requirement 11: Next Best Action Section

**User Story:** As a sales rep, I want to see one suggested next step with its rationale, so that I can decide whether to act on it without being forced to.

#### Acceptance Criteria

1. THE Analysis_Page SHALL display the Next Best Action section containing one suggested step and its rationale, written by the LLM from the LLM_Input.
2. THE Next Best Action section SHALL be at most 80 words.
3. FOR EACH statement in the Next Best Action rationale, THE Analysis_Service SHALL include a Source_Reference; THE Analysis_Page SHALL display those Source_References alongside the rationale.
4. THE Analysis_Page SHALL present Accept and Dismiss controls for the Next Best Action.
5. WHEN a Rep selects Accept or Dismiss, THE Analysis_Service SHALL store an NBA_Decision log entry containing: rep ID, lead ID, action text, decision (Accept or Dismiss), and UTC timestamp.
6. WHEN a Rep has already made an NBA_Decision for the current Next Best Action, THE Analysis_Page SHALL display the recorded decision and the timestamp instead of the Accept/Dismiss controls.
7. WHEN the LLM is unavailable, THE Analysis_Page SHALL display "Next Best Action unavailable — LLM service unreachable. Computed sections are up to date." in this section.

---

### Requirement 12: Data Privacy and Security

**User Story:** As a PlayClay administrator, I want all lead analysis to stay within the approved environment, so that lead personal data never reaches an unauthorised service.

#### Acceptance Criteria

1. THE Analysis_Service SHALL not transmit any lead personal data to any service, endpoint, or model outside the approved Amazon Bedrock environment.
2. THE Analysis_Service SHALL pass only the LLM_Input (the structured computed profile) to the LLM; raw lead records SHALL not be included in the prompt.
3. THE Analysis_Service SHALL not log any lead personal data to application logs, error reports, or monitoring systems.
4. THE Analysis_Service SHALL read all API credentials and environment configuration from environment variables; no secrets SHALL appear in source code, prompts, or configuration files committed to the repository.

---

### Requirement 13: Caching and Refresh

**User Story:** As a sales rep, I want the analysis to be current within 15 minutes of any change to the lead, so that I do not act on stale information.

#### Acceptance Criteria

1. WHEN a user navigates to the Analysis_Page and a cached analysis exists, THE Analysis_Page SHALL display the analysis content within 5 seconds of the navigation request.
2. WHEN the lead record or any associated activity record is changed, THE Analysis_Service SHALL invalidate the Cache for that lead.
3. WHEN the Cache for a lead is invalidated, THE Analysis_Service SHALL immediately begin recomputing the analysis so that the new computation completes within 15 minutes of the change.
4. WHEN a user opens the Analysis_Page and the Cache is being recomputed, THE Analysis_Page SHALL display the previously cached analysis with a "Refreshing…" indicator; IF the recomputation does not complete within 60 seconds, THE Analysis_Page SHALL display a "Refresh taking longer than expected — showing last cached analysis" message.
5. WHEN no cached analysis exists for a lead (first open), THE Analysis_Page SHALL trigger an immediate computation and display a loading indicator; IF the computation does not complete within 60 seconds, THE Analysis_Page SHALL display a "Analysis is taking longer than expected — please try again shortly" message.
6. THE Analysis_Page SHALL display the UTC timestamp of the most recent completed computation so the rep knows how current the analysis is.
7. WHEN a recomputation fails due to a system error, THE Analysis_Service SHALL retain the previously cached analysis and THE Analysis_Page SHALL display the previously cached analysis with a "Refresh failed — showing last cached analysis. Retry by reloading the page." message.

---

### Requirement 14: Empty and Incomplete Lead Handling

**User Story:** As a sales rep, I want the page to show useful output even when lead data is sparse, so that I am never shown a blank or misleading page.

#### Acceptance Criteria

1. WHEN a lead has no recorded activity, THE Analysis_Page SHALL display "No activity yet" in the Activity section.
2. WHEN Data_Completeness is below 100%, THE Analysis_Page SHALL list the unpopulated required fields in the Snapshot section.
3. WHEN a lead's data is insufficient for the LLM to produce a grounded AI Summary, THE Analysis_Service SHALL return an empty AI Summary and THE Analysis_Page SHALL display "Insufficient data for summary".
4. IF the LLM produces output that cannot be grounded to at least one Source_Reference per statement, THEN THE Analysis_Service SHALL discard that output and THE Analysis_Page SHALL display the appropriate "unavailable" message for the affected section.
