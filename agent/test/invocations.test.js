import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import { createSession } from "../src/session.js";
import { createHandler } from "../src/server.js";

const NOW = Date.parse("2026-12-17T00:00:00.000Z");

function lead(overrides = {}) {
  return {
    id: "L1",
    firstName: "Ada",
    lastName: "Lovelace",
    email: "ada@example.com",
    companyName: "Analytical",
    jobTitle: "Engineer",
    phone: "555",
    source: "web",
    status: "new",
    industry: "software",
    companySize: "10",
    ownerId: "1",
    ownerName: "Rep",
    assigneeIds: [],
    teamId: "",
    createdAt: "2026-12-01T00:00:00.000Z",
    updatedAt: "2026-12-10T00:00:00.000Z",
    notes: [],
    ...overrides,
  };
}

function playclay() {
  return {
    async login({ userName, password }) {
      if (userName === "rep@example.com" && password === "secret") {
        return { token: "cognito-token", organizationId: "org-1", userId: "7", name: "Ada Rep" };
      }
      const error = new Error("no");
      error.status = 401;
      throw error;
    },
    async lead(id) {
      if (id !== "L1") return { id: "" };
      return lead();
    },
    async leadsPage() {
      return { leads: [lead()], total: 1 };
    },
    async leads() {
      return { leads: [lead(), lead({ id: "L2", email: "ada@example.com" })], complete: true };
    },
    async activities() {
      return [{ id: "a1", channel: "email", occurredAt: "2026-12-16T00:00:00.000Z", summary: "Hello" }];
    },
  };
}

function call(handler, body, path = "/invocations") {
  return new Promise((resolve, reject) => {
    const req = Readable.from([JSON.stringify(body ?? {})]);
    req.method = path === "/ping" ? "GET" : "POST";
    req.url = path;
    req.headers = { "content-type": "application/json" };
    const res = {
      status: 0,
      headers: {},
      writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(payload) { this.body = payload ?? ""; resolve(this); },
    };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

function handler() {
  return createHandler({
    playclay: playclay(),
    llm: async (profile) => ({
      summary: [{ text: "The lead is on file.", sources: [profile.leadId] }],
      risks: [{ text: "No extra risk is recorded.", sources: [profile.leadId] }],
      nextBestAction: { step: "Call the lead.", sources: [profile.leadId], rationale: [{ text: "The record is the source.", sources: [profile.leadId] }] },
    }),
    session: createSession("test-secret"),
    now: () => NOW,
    featureEnabled: () => true,
  });
}

const session = { token: "cognito-token", organizationId: "org-1", userId: "7", name: "Ada Rep" };

test("AgentCore ping stays healthy", async () => {
  const response = await call(handler(), null, "/ping");
  assert.equal(response.status, 200);
  assert.deepEqual(JSON.parse(response.body), { status: "Healthy" });
});

test("invocations login, list, and analysis use the PlayClay session", async () => {
  const app = handler();
  const bad = await call(app, { action: "login", userName: "rep@example.com", password: "wrong" });
  assert.equal(bad.status, 401);

  const signed = await call(app, { action: "login", userName: "rep@example.com", password: "secret" });
  assert.equal(signed.status, 200);
  assert.equal(JSON.parse(signed.body).token, "cognito-token");

  const denied = await call(app, { action: "analysis", leadId: "L1" });
  assert.equal(denied.status, 401);

  const page = await call(app, { action: "analysis", session, leadId: "L1" });
  const body = JSON.parse(page.body);
  assert.equal(page.status, 200);
  assert.equal(body.snapshot.status, "new");
  assert.equal(body.activity.trend["30"].email, 1);
  assert.equal(body.aiSummary.statements[0].text, "The lead is on file.");
  assert.deepEqual(body.duplicateIds, ["L2"]);
});

test("leads returns the first page for a signed-in session", async () => {
  const app = handler();
  const denied = await call(app, { action: "leads" });
  assert.equal(denied.status, 401);

  const page = await call(app, { action: "leads", session, page: 1 });
  const body = JSON.parse(page.body);
  assert.equal(page.status, 200);
  assert.equal(body.page, 1);
  assert.equal(body.total, 1);
  assert.equal(body.leads[0].id, "L1");
  assert.equal(body.leads[0].companyName, "Analytical");
});
