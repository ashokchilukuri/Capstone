import { expect, Page, test } from "@playwright/test";

const session = { token: "cognito-token", organizationId: "org-1", userId: "7", name: "Rep A" };

const leads = [
  { id: "L1", firstName: "Ada", lastName: "Lovelace", companyName: "Analytical", status: "new", ownerName: "Rep A", ageDays: 16, email: "ada@example.com", phone: "555", source: "web", jobTitle: "Engineer", industry: "software", companySize: "10", notes: [{ id: "n1", body: "Called once" }] },
  { id: "L2", firstName: "Grace", lastName: "Hopper", companyName: "Acme Corp", status: "working", ownerName: "Rep A", ageDays: 4, email: "grace@example.com", phone: "556", source: "referral", jobTitle: "Owner", industry: "software", companySize: "50", notes: [] },
];

function analysis(extra: Record<string, unknown> = {}) {
  return {
    leadId: "L1",
    computedAt: "2026-12-17T00:00:00.000Z",
    snapshot: { status: "new", source: "web", ownerName: "Rep A", ageDays: 10, completeness: 100, missingFields: [] },
    fit: {
      version: "v1.0",
      available: true,
      rows: [
        { dimension: "Industry", result: "Matched" },
        { dimension: "Buyer role", result: "Partial" },
        { dimension: "Lead source", result: "Matched" },
        { dimension: "Engagement status", result: "Unknown" },
        { dimension: "Lead rating", result: "Missing" },
      ],
    },
    activity: { empty: false, message: null, timeline: [{ id: "a1", channel: "email", occurredAt: "2026-12-16T00:00:00.000Z", summary: "Hello" }], trend: { "30": { email: 1, visit: 0, meeting: 0, note: 0 }, "60": { email: 1, visit: 0, meeting: 0, note: 0 }, "90": { email: 1, visit: 0, meeting: 0, note: 0 } } },
    duplicateIds: ["L2"],
    duplicateCheckComplete: true,
    aiSummary: { available: true, statements: [{ text: "The lead is on file.", sources: ["L1"] }] },
    risks: { available: true, statements: [{ text: "No extra risk is recorded.", sources: ["L1"] }] },
    nextBestAction: { available: true, step: "Call the lead.", rationale: [{ text: "The record is the source.", sources: ["L1"] }] },
    decision: null,
    ...extra,
  };
}

async function installApi(page: Page, mode: "ok" | "denied" | "missing" | "llm-down" | "sparse" = "ok") {
  let decided: { decision: string; at: string } | null = null;
  await page.route("**/api/invocations", async (route) => {
    const body = route.request().postDataJSON() as { action?: string; userName?: string; password?: string; q?: string; leadId?: string; decision?: string };
    if (body.action === "login") {
      const valid = body.userName === "rep@example.com" && body.password === "secret";
      await route.fulfill({
        status: valid ? 200 : 401,
        contentType: "application/json",
        body: JSON.stringify(valid ? session : { message: "Invalid email or password" }),
      });
      return;
    }
    if (body.action === "leads") {
      const q = String(body.q ?? "").trim().toLowerCase();
      const visible = leads.filter((lead) => {
        if (!q) return true;
        return `${lead.firstName} ${lead.lastName}`.toLowerCase().includes(q) || lead.companyName.toLowerCase().includes(q);
      });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ leads: visible, page: 1, pages: 1, total: visible.length }),
      });
      return;
    }
    if (body.action === "lead") {
      const lead = leads.find((item) => item.id === body.leadId);
      if (!lead || mode === "missing") {
        await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ message: "Lead not found" }) });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          lead,
          activities: [
            { id: "a2", channel: "meeting", occurredAt: "2026-12-10T00:00:00.000Z", summary: "Met" },
            { id: "a1", channel: "email", occurredAt: "2026-12-16T00:00:00.000Z", summary: "Hello" },
          ],
        }),
      });
      return;
    }
    if (body.action === "decision") {
      decided = { decision: String(body.decision), at: "2026-12-17T00:00:00.000Z" };
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(decided) });
      return;
    }
    if (mode === "missing") {
      await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ message: "Lead not found" }) });
      return;
    }
    if (mode === "llm-down") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(analysis({
          aiSummary: { available: false, message: "Summary unavailable — LLM service unreachable. Computed sections are up to date." },
          risks: { available: false, message: "Risks and Gaps unavailable — LLM service unreachable. Computed sections are up to date." },
          nextBestAction: { available: false, message: "Next Best Action unavailable — LLM service unreachable. Computed sections are up to date." },
        })),
      });
      return;
    }
    if (mode === "sparse") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(analysis({
          snapshot: { status: "new", source: "", ownerName: "Rep A", ageDays: 0, completeness: 30, missingFields: ["phone", "industry"] },
          activity: { empty: true, message: "No activity yet", timeline: [], trend: null },
          aiSummary: { available: false, message: "Insufficient data for summary" },
          duplicateIds: [],
        })),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(analysis(decided ? { decision: decided } : {})),
    });
  });
}

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill("rep@example.com");
  await page.getByLabel("Password").fill("secret");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/leads$/);
}

async function openPath(page: Page, path: string) {
  await page.evaluate((next) => {
    history.pushState(null, "", next);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
  await expect(page).toHaveURL(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`));
}

test("UI-R1-01 unauthenticated visits show the login page", async ({ page }) => {
  for (const path of ["/leads", "/leads/L1", "/leads/L1/analysis"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  }
});

test("UI-R1-02 valid login opens the leads list", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await expect(page.getByRole("heading", { name: "Leads" })).toBeVisible();
});

test("UI-R1-03 wrong password stays on login and keeps the email", async ({ page }) => {
  await installApi(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill("rep@example.com");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Invalid email or password")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByLabel("Email")).toHaveValue("rep@example.com");
  await expect(page.getByLabel("Password")).toHaveAttribute("type", "password");
});

test("UI-R1-04 unknown email shows the same message", async ({ page }) => {
  await installApi(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("secret");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Invalid email or password")).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("nobody@example.com");
});

test("UI-R1-05 an empty form does not leave login", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/login/);
  const missing = await page.getByLabel("Email").evaluate((input: HTMLInputElement) => input.validity.valueMissing);
  expect(missing).toBe(true);
});

test("UI-R1-06 a failed login does not open the leads list", async ({ page }) => {
  await installApi(page);
  await page.goto("/login");
  await page.getByLabel("Email").fill("rep@example.com");
  await page.getByLabel("Password").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.goto("/leads");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("UI-R2-02 each row shows name, company, status, owner, and age", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  const row = page.getByRole("row", { name: /Ada Lovelace/ });
  await expect(row).toContainText("Analytical");
  await expect(row).toContainText("new");
  await expect(row).toContainText("Rep A");
  await expect(row).toContainText("16");
});

test("UI-R2-04 UI-R2-05 UI-R2-06 search filters by name or company", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await page.getByPlaceholder("Name or company").fill("aCmE");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("row", { name: /Grace Hopper/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Ada Lovelace/ })).toHaveCount(0);
});

test("UI-R2-07 clearing search restores the list", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await page.getByPlaceholder("Name or company").fill("Acme");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByPlaceholder("Name or company").fill("");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("row", { name: /Ada Lovelace/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Grace Hopper/ })).toBeVisible();
});

test("UI-R2-11 a lead name opens the detail page", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await page.getByRole("link", { name: "Ada Lovelace" }).click();
  await expect(page).toHaveURL(/\/leads\/L1$/);
  await expect(page.getByRole("heading", { name: "Ada Lovelace" })).toBeVisible();
});

test("UI-R2-12 Analyse lead opens the analysis page", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await page.getByRole("row", { name: /Ada Lovelace/ }).getByRole("link", { name: "Analyse lead" }).click();
  await expect(page).toHaveURL(/\/leads\/L1\/analysis$/);
});

test("UI-R2-13 no match shows No leads found", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await page.getByPlaceholder("Name or company").fill("qqqqqq");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByText("No leads found")).toBeVisible();
});

test("UI-R3-01 detail shows fields, notes, and newest activity first", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await openPath(page, "/leads/L1");
  await expect(page.getByText("ada@example.com")).toBeVisible();
  await expect(page.getByText("Called once")).toBeVisible();
  const items = page.locator("h2:text('Activity') + ul li, h2:text-is('Activity') ~ ul li");
  await expect(items.first()).toContainText("2026-12-16");
});

test("UI-R3-06 an unknown lead shows Lead not found", async ({ page }) => {
  await installApi(page, "missing");
  await signIn(page);
  await openPath(page, "/leads/999999");
  await expect(page.getByText("Lead not found")).toBeVisible();
});

test("UI-R3-08 and UI-R4-02 Analyse lead on detail opens analysis", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await openPath(page, "/leads/L1");
  await page.getByRole("link", { name: "Analyse lead" }).click();
  await expect(page).toHaveURL(/\/leads\/L1\/analysis$/);
});

test("UI-R4-03 and UI-R6-01 the six sections and five fit rows are visible", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await openPath(page, "/leads/L1/analysis");
  for (const name of ["Snapshot", "Fit", "Activity", "AI summary", "Risks and gaps", "Next best action"]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
  await expect(page.getByRole("cell", { name: "Industry" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Buyer role" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Lead source" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Engagement status" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Lead rating" })).toBeVisible();
  await expect(page.getByText("Rules v1.0")).toBeVisible();
  await expect(page.getByRole("cell", { name: "Missing" })).toBeVisible();
});

test("UI-R4-04 analysis of an unknown lead shows Lead not found", async ({ page }) => {
  await installApi(page, "missing");
  await signIn(page);
  await openPath(page, "/leads/999999/analysis");
  await expect(page.getByText("Lead not found")).toBeVisible();
});

test("UI-R4-06 an analysis URL without a session shows login", async ({ page }) => {
  await page.goto("/leads/L1/analysis");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("UI-R4-08 UI-R9-04 UI-R10-10 UI-R11-12 computed sections stay up when the model is down", async ({ page }) => {
  await installApi(page, "llm-down");
  await signIn(page);
  await openPath(page, "/leads/L1/analysis");
  await expect(page.getByRole("heading", { name: "Snapshot" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Fit" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Activity" })).toBeVisible();
  await expect(page.getByText("Summary unavailable — LLM service unreachable. Computed sections are up to date.")).toBeVisible();
  await expect(page.getByText("Risks and Gaps unavailable — LLM service unreachable. Computed sections are up to date.")).toBeVisible();
  await expect(page.getByText("Next Best Action unavailable — LLM service unreachable. Computed sections are up to date.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);
});

test("UI-R5-01 snapshot shows status, source, owner, age, and completeness", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await openPath(page, "/leads/L1/analysis");
  await expect(page.getByText("Status new. Source web. Owner Rep A. Age 10 days. Completeness 100%.")).toBeVisible();
});

test("UI-R7-06 and UI-R9-07 a sparse lead shows the empty and insufficient messages", async ({ page }) => {
  await installApi(page, "sparse");
  await signIn(page);
  await openPath(page, "/leads/L1/analysis");
  await expect(page.getByText("No activity yet")).toBeVisible();
  await expect(page.getByText("Insufficient data for summary")).toBeVisible();
  await expect(page.getByText("Missing: phone, industry")).toBeVisible();
});

test("UI-R10-04 duplicate ids link to the other lead", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await openPath(page, "/leads/L1/analysis");
  await page.getByRole("link", { name: "L2" }).click();
  await expect(page).toHaveURL(/\/leads\/L2$/);
});

test("UI-R11-04 and UI-R11-05 Accept replaces the buttons with the recorded decision", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await openPath(page, "/leads/L1/analysis");
  await expect(page.getByRole("button", { name: "Accept" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dismiss" })).toBeVisible();
  await page.getByRole("button", { name: "Accept" }).click();
  await expect(page.getByText("Recorded Accept at 2026-12-17T00:00:00.000Z")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);
});

test("UI-X-02 page URLs contain only the lead id", async ({ page }) => {
  await installApi(page);
  await signIn(page);
  await openPath(page, "/leads/L1");
  await expect(page).toHaveURL(/\/leads\/L1$/);
  await openPath(page, "/leads/L1/analysis");
  await expect(page).toHaveURL(/\/leads\/L1\/analysis$/);
});
