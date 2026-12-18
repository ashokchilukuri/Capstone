import assert from "node:assert/strict";
import { Readable } from "node:stream";
import test from "node:test";
import { duplicates, snapshot } from "../src/compute.js";
import { interpretModelJson } from "../src/llm.js";
import { createHandler } from "../src/server.js";
import { createSession } from "../src/session.js";

const NOW = Date.parse("2026-12-17T00:00:00.000Z");
const session = { token: "cognito-token", organizationId: "org-1", userId: "7", name: "Rep A" };

function fullLead(overrides = {}) {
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
    ownerName: "Rep A",
    createdAt: "2026-12-07T00:00:00.000Z",
    ...overrides,
  };
}

function call(handler, body) {
  return new Promise((resolve, reject) => {
    const req = Readable.from([JSON.stringify(body)]);
    req.method = "POST";
    req.url = "/invocations";
    req.headers = { "content-type": "application/json" };
    const res = {
      status: 0,
      writeHead(status) { this.status = status; },
      end(payload) { this.body = payload ?? ""; resolve(this); },
    };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

test("UI-R2-04 UI-R2-05 UI-R2-06 UI-R2-13 search matches name or company and is case-insensitive", async () => {
  const handler = createHandler({
    playclay: {
      async leads() {
        return {
          complete: true,
          leads: [
            fullLead(),
            fullLead({ id: "L2", firstName: "Grace", lastName: "Hopper", companyName: "Acme Corp", email: "grace@example.com" }),
          ],
        };
      },
    },
    llm: async () => ({}),
    session: createSession("test-secret"),
    now: () => NOW,
    featureEnabled: () => true,
  });
  const byName = JSON.parse((await call(handler, { action: "leads", session, q: "grace" })).body);
  assert.deepEqual(byName.leads.map((lead) => lead.id), ["L2"]);
  const byCompany = JSON.parse((await call(handler, { action: "leads", session, q: "aCmE" })).body);
  assert.deepEqual(byCompany.leads.map((lead) => lead.id), ["L2"]);
  const none = JSON.parse((await call(handler, { action: "leads", session, q: "qqqqqq" })).body);
  assert.deepEqual(none.leads, []);
});

test("UI-R5-02 UI-R5-03 completeness is 100 or 90 and names the empty field", () => {
  assert.equal(snapshot(fullLead(), NOW).completeness, 100);
  assert.deepEqual(snapshot(fullLead(), NOW).missingFields, []);
  const partial = snapshot(fullLead({ phone: "" }), NOW);
  assert.equal(partial.completeness, 90);
  assert.deepEqual(partial.missingFields, ["phone"]);
  assert.equal(snapshot(fullLead({ createdAt: "2026-12-07T00:00:00.000Z" }), NOW).ageDays, 10);
});

test("UI-R10-04 UI-R10-05 UI-R10-08 UI-R10-09 duplicates match email or name plus company", () => {
  const lead = fullLead();
  const ids = duplicates(lead, [
    lead,
    fullLead({ id: "L2", email: "ada@example.com" }),
    fullLead({ id: "L3", email: "other@example.com" }),
    fullLead({ id: "L4", email: "different@example.com", companyName: "Other Co" }),
  ]);
  assert.deepEqual(ids, ["L2", "L3"]);
});

test("UI-R9-02 a summary over 120 words is discarded", () => {
  const profile = { sources: [{ id: "L1" }] };
  const words = (count) => Array.from({ length: count }, () => "word").join(" ");
  const kept = interpretModelJson(JSON.stringify({
    summary: [{ text: words(120), sources: ["L1"] }],
    risks: [{ text: "No extra risk is recorded.", sources: ["L1"] }],
    nextBestAction: { step: "Call the lead.", sources: ["L1"], rationale: [] },
  }), profile);
  assert.equal(kept.summary.length, 1);
  const dropped = interpretModelJson(JSON.stringify({
    summary: [{ text: words(121), sources: ["L1"] }],
    risks: [{ text: "No extra risk is recorded.", sources: ["L1"] }],
    nextBestAction: { step: "Call the lead.", sources: ["L1"], rationale: [] },
  }), profile);
  assert.equal(dropped.summary, null);
});
