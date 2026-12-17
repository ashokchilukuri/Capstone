import http from "node:http";
import { pathToFileURL } from "node:url";
import { ageDays } from "./compute.js";
import { createAnalysisService, createCache, createDecisions } from "./analysis.js";
import { createBedrockLlm } from "./llm.js";
import { createPlayClayClient } from "./playclay.js";
import { createSession } from "./session.js";

const PAGE_SIZE = 30;

function enabled() {
  return process.env.FEATURE_FLAG === "true";
}

function corsHeaders(req) {
  const allowed = process.env.WEB_ORIGIN || "http://localhost:4200";
  if (req.headers.origin !== allowed) return {};
  return {
    "access-control-allow-origin": allowed,
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "content-type, accept",
    "access-control-allow-methods": "GET, POST, OPTIONS",
  };
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  const raw = Buffer.concat(chunks).toString("utf8");
  if (!raw) return {};
  return JSON.parse(raw);
}

function send(req, res, status, body, extra = {}) {
  const payload = body == null ? "" : JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
    ...corsHeaders(req),
    ...extra,
  });
  res.end(payload);
}

function cookie(sessionStore, user, now) {
  const secure = process.env.COOKIE_SECURE === "true" ? "; Secure" : "";
  const value = encodeURIComponent(sessionStore.sign(user, now));
  return `session=${value}; HttpOnly; SameSite=Lax; Path=/${secure}`;
}

export function createHandler({
  playclay,
  llm,
  session,
  cache = createCache(15 * 60 * 1000),
  decisions = createDecisions(),
  now = () => Date.now(),
  featureEnabled = enabled,
  slowAfterMs = 60000,
}) {
  const analysis = createAnalysisService({ playclay, llm, cache, slowAfterMs });

  return async function handle(req, res) {
    const url = new URL(req.url ?? "/", "http://localhost");
    const clock = now();
    if (req.method === "OPTIONS") {
      send(req, res, 204, null);
      return;
    }
    if (url.pathname === "/health") {
      send(req, res, 200, { status: featureEnabled() ? "ok" : "disabled" });
      return;
    }
    if (req.method === "GET" && url.pathname === "/ping") {
      send(req, res, 200, { status: "Healthy" });
      return;
    }
    if (!featureEnabled()) {
      send(req, res, 404, { message: "Not found" });
      return;
    }

    try {
      if (req.method === "POST" && url.pathname === "/invocations") {
        const body = await readBody(req);
        if (body.prompt != null && typeof body.prompt !== "string") {
          send(req, res, 400, { message: "prompt must be a string" });
          return;
        }
        await handleInvocation({ req, res, body, playclay, analysis, decisions, clock });
        return;
      }
      if (req.method === "POST" && url.pathname === "/login") {
        const body = await readBody(req);
        try {
          const user = await playclay.login({
            userName: body.userName ?? body.email ?? "",
            password: body.password ?? "",
          });
          send(req, res, 200, { name: user.name, organizationId: user.organizationId }, {
            "set-cookie": cookie(session, user, clock),
          });
        } catch (error) {
          if (error.status === 401) {
            send(req, res, 401, { message: "Invalid email or password" });
            return;
          }
          throw error;
        }
        return;
      }

      const user = session.read(req.headers.cookie, clock);
      if (!user) {
        send(req, res, 401, { message: "Unauthenticated" });
        return;
      }
      if (req.method === "GET" && url.pathname === "/me") {
        send(req, res, 200, { userId: user.userId, name: user.name, organizationId: user.organizationId });
        return;
      }

      const leadMatch = url.pathname.match(/^\/leads\/([^/]+)(?:\/(analysis))?(?:\/(decisions))?$/);
      if (req.method === "GET" && url.pathname === "/leads") {
        const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
        const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
        if (!q) {
          const { leads, total } = await playclay.leadsPage(user, {
            offset: (page - 1) * PAGE_SIZE,
            limit: PAGE_SIZE,
          });
          const count = total ?? leads.length;
          send(req, res, 200, {
            leads: leads.map((lead) => ({ ...lead, ageDays: ageDays(lead.createdAt, clock) })),
            page,
            pages: Math.max(1, Math.ceil(count / PAGE_SIZE)),
            total: count,
          });
          return;
        }
        const { leads, complete } = await playclay.leads(user);
        const visible = leads.filter((lead) => {
          const name = `${lead.firstName} ${lead.lastName}`.toLowerCase();
          return name.includes(q) || lead.companyName.toLowerCase().includes(q);
        }).map((lead) => ({ ...lead, ageDays: ageDays(lead.createdAt, clock) }));
        const pages = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
        send(req, res, 200, {
          leads: visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
          page,
          pages,
          total: visible.length,
          complete,
        });
        return;
      }

      if (leadMatch && req.method === "GET" && !leadMatch[2]) {
        const { lead, rows } = await analysis.openLead(user, decodeURIComponent(leadMatch[1]));
        send(req, res, 200, { lead, activities: rows });
        return;
      }

      if (leadMatch && leadMatch[2] === "analysis" && !leadMatch[3] && req.method === "GET") {
        const page = await analysis.open({
          session: user,
          leadId: decodeURIComponent(leadMatch[1]),
          asOf: clock,
          now: clock,
          refresh: url.searchParams.get("refresh") === "1",
        });
        if (page.pending) {
          send(req, res, 200, { message: page.message });
          return;
        }
        const decision = page.nextBestAction.available
          ? decisions.get(user.userId, page.leadId, page.nextBestAction.step)
          : null;
        send(req, res, 200, { ...page, decision });
        return;
      }

      if (leadMatch && leadMatch[3] === "decisions" && req.method === "POST") {
        const body = await readBody(req);
        if (body.decision !== "Accept" && body.decision !== "Dismiss") {
          send(req, res, 400, { message: "Decision must be Accept or Dismiss" });
          return;
        }
        const page = await analysis.open({
          session: user,
          leadId: decodeURIComponent(leadMatch[1]),
          asOf: clock,
          now: clock,
        });
        if (page.pending || !page.nextBestAction?.available) {
          send(req, res, 409, { message: page.message ?? page.nextBestAction?.message ?? "Next Best Action unavailable" });
          return;
        }
        const existing = decisions.get(user.userId, page.leadId, page.nextBestAction.step);
        const entry = existing ?? decisions.add({
          repId: user.userId,
          leadId: page.leadId,
          actionText: page.nextBestAction.step,
          decision: body.decision,
          at: new Date(clock).toISOString(),
        });
        send(req, res, 200, entry);
        return;
      }

      send(req, res, 404, { message: "Not found" });
    } catch (error) {
      const status = error.status ?? 502;
      const message = status === 401 ? "Unauthenticated" : status === 404 ? "Lead not found" : "PlayClay is unavailable";
      if (status >= 500) console.error(JSON.stringify({ status, path: url.pathname }));
      send(req, res, status, { message });
    }
  };
}

function userFrom(body) {
  const session = body?.session;
  if (!session?.token || !session?.organizationId) {
    const error = new Error("Unauthenticated");
    error.status = 401;
    throw error;
  }
  return {
    token: String(session.token),
    organizationId: String(session.organizationId),
    userId: String(session.userId ?? ""),
    name: String(session.name ?? ""),
  };
}

async function handleInvocation({ req, res, body, playclay, analysis, decisions, clock }) {
  if (body.action === "login") {
    try {
      const user = await playclay.login({
        userName: body.userName ?? body.email ?? "",
        password: body.password ?? "",
      });
      send(req, res, 200, user);
    } catch (error) {
      if (error.status === 401) {
        send(req, res, 401, { message: "Invalid email or password" });
        return;
      }
      throw error;
    }
    return;
  }

  const user = userFrom(body);
  if (body.action === "leads") {
    const q = String(body.q ?? "").trim().toLowerCase();
    const page = Math.max(1, Number(body.page ?? 1) || 1);
    if (!q) {
      const { leads, total } = await playclay.leadsPage(user, {
        offset: (page - 1) * PAGE_SIZE,
        limit: PAGE_SIZE,
      });
      const count = total ?? leads.length;
      send(req, res, 200, {
        leads: leads.map((lead) => ({ ...lead, ageDays: ageDays(lead.createdAt, clock) })),
        page,
        pages: Math.max(1, Math.ceil(count / PAGE_SIZE)),
        total: count,
      });
      return;
    }
    const { leads, complete } = await playclay.leads(user);
    const visible = leads.filter((lead) => {
      const name = `${lead.firstName} ${lead.lastName}`.toLowerCase();
      return name.includes(q) || lead.companyName.toLowerCase().includes(q);
    }).map((lead) => ({ ...lead, ageDays: ageDays(lead.createdAt, clock) }));
    send(req, res, 200, {
      leads: visible.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
      page,
      pages: Math.max(1, Math.ceil(visible.length / PAGE_SIZE)),
      total: visible.length,
      complete,
    });
    return;
  }

  if (body.action === "lead") {
    const { lead, rows } = await analysis.openLead(user, String(body.leadId ?? ""));
    send(req, res, 200, { lead, activities: rows });
    return;
  }

  if (body.action === "analysis") {
    const page = await analysis.open({
      session: user,
      leadId: String(body.leadId ?? ""),
      asOf: clock,
      now: clock,
      refresh: body.refresh === true,
    });
    if (page.pending) {
      send(req, res, 200, { message: page.message });
      return;
    }
    const decision = page.nextBestAction.available
      ? decisions.get(user.userId, page.leadId, page.nextBestAction.step)
      : null;
    send(req, res, 200, { ...page, decision });
    return;
  }

  if (body.action === "decision") {
    if (body.decision !== "Accept" && body.decision !== "Dismiss") {
      send(req, res, 400, { message: "Decision must be Accept or Dismiss" });
      return;
    }
    const page = await analysis.open({
      session: user,
      leadId: String(body.leadId ?? ""),
      asOf: clock,
      now: clock,
    });
    if (page.pending || !page.nextBestAction?.available) {
      send(req, res, 409, { message: page.message ?? page.nextBestAction?.message ?? "Next Best Action unavailable" });
      return;
    }
    const existing = decisions.get(user.userId, page.leadId, page.nextBestAction.step);
    const entry = existing ?? decisions.add({
      repId: user.userId,
      leadId: page.leadId,
      actionText: page.nextBestAction.step,
      decision: body.decision,
      at: new Date(clock).toISOString(),
    });
    send(req, res, 200, entry);
    return;
  }

  send(req, res, 400, { message: "Unknown action" });
}

export function depsFromEnv() {
  return {
    playclay: createPlayClayClient({
      loginUrl: process.env.PLAYCLAY_LOGIN_URL,
      leadsUrl: process.env.PLAYCLAY_LEADS_URL,
      activityUrl: process.env.PLAYCLAY_ACTIVITY_URL,
      orgId: process.env.PLAYCLAY_ORG_ID,
    }),
    llm: createBedrockLlm({}),
    session: process.env.SESSION_SECRET
      ? createSession(process.env.SESSION_SECRET)
      : { sign() { return ""; }, read() { return null; } },
  };
}

export function start(deps) {
  const server = http.createServer(createHandler(deps));
  const port = Number(process.env.PORT || 8080);
  return new Promise((resolve) => server.listen(port, "0.0.0.0", () => resolve(server)));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  start(depsFromEnv());
}
