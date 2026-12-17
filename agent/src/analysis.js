import { activity, duplicates, fit, revisionOf, snapshot, sourceCatalog } from "./compute.js";
import { INSUFFICIENT_SUMMARY, UNAVAILABLE } from "./llm.js";

const SLOW_MESSAGE = "Analysis is taking longer than expected — please try again shortly";
const REFRESH_SLOW = "Refresh taking longer than expected — showing last cached analysis";

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function section(statements, fallback) {
  if (statements) return { available: true, statements };
  return { available: false, message: fallback };
}

async function narrative(profile, llm) {
  try {
    const result = await llm(profile);
    const summaryFallback = profile.sparse ? INSUFFICIENT_SUMMARY : UNAVAILABLE.summary;
    return {
      aiSummary: section(result?.summary, summaryFallback),
      risks: section(result?.risks, UNAVAILABLE.risks),
      nextBestAction: result?.nextBestAction
        ? { available: true, ...result.nextBestAction }
        : { available: false, message: UNAVAILABLE.nextBestAction },
    };
  } catch {
    return {
      aiSummary: { available: false, message: profile.sparse ? INSUFFICIENT_SUMMARY : UNAVAILABLE.summary },
      risks: { available: false, message: UNAVAILABLE.risks },
      nextBestAction: { available: false, message: UNAVAILABLE.nextBestAction },
    };
  }
}

async function loadLead(playclay, session, leadId) {
  let lead;
  try {
    lead = await playclay.lead(leadId, session);
  } catch (error) {
    if (error.status === 404) throw httpError(404, "Lead not found");
    throw error;
  }
  if (!lead.id) throw httpError(404, "Lead not found");
  let rows;
  try {
    rows = await playclay.activities(lead.id, session);
  } catch (error) {
    if (error.status === 404) throw httpError(502, "PlayClay is unavailable");
    throw error;
  }
  return { lead, rows };
}

async function computePage({ lead, rows, leads, complete, llm, asOf, now }) {
  const snap = snapshot(lead, asOf);
  const fitSection = fit(lead, null);
  const activitySection = activity(rows, asOf);
  const duplicateIds = duplicates(lead, leads);
  const profile = {
    leadId: lead.id,
    sparse: snap.completeness === 0 && activitySection.empty,
    snapshot: {
      completeness: snap.completeness,
      missingFields: snap.missingFields,
      ageDays: snap.ageDays,
      status: snap.status,
      source: snap.source,
    },
    fit: fitSection,
    activity: activitySection.empty
      ? { message: activitySection.message }
      : {
          timeline: activitySection.timeline.map((row) => ({
            id: row.id,
            channel: row.channel,
            occurredAt: row.occurredAt,
          })),
          trend: activitySection.trend,
        },
    duplicateIds,
    duplicateCheckComplete: complete,
    sources: sourceCatalog(lead, rows, duplicateIds),
  };
  const written = await narrative(profile, llm);
  return {
    leadId: lead.id,
    computedAt: new Date(now).toISOString(),
    snapshot: snap,
    fit: fitSection,
    activity: activitySection,
    duplicateIds,
    duplicateCheckComplete: complete,
    ...written,
    refreshFailed: false,
    refreshing: false,
    refreshSlow: false,
  };
}

export function createCache(ttlMs) {
  const store = new Map();
  return {
    get(key, revision, now) {
      const hit = store.get(key);
      if (!hit) return null;
      if (hit.revision !== revision || now - hit.storedAt > ttlMs) return { stale: hit.value };
      return { fresh: hit.value };
    },
    set(key, revision, value, now) {
      store.set(key, { revision, value, storedAt: now });
    },
  };
}

export function createDecisions() {
  const store = new Map();
  return {
    key(repId, leadId, actionText) {
      return `${repId}|${leadId}|${actionText}`;
    },
    get(repId, leadId, actionText) {
      return store.get(this.key(repId, leadId, actionText)) ?? null;
    },
    add(entry) {
      store.set(this.key(entry.repId, entry.leadId, entry.actionText), entry);
      return entry;
    },
  };
}

function delay(ms) {
  let timer;
  const promise = new Promise((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  return { promise, cancel() { clearTimeout(timer); } };
}

export function createAnalysisService({
  playclay,
  llm,
  cache = createCache(15 * 60 * 1000),
  slowAfterMs = 60000,
}) {
  const jobs = new Map();

  function track(key, work, now) {
    const existing = jobs.get(key);
    if (existing && !existing.settled) return existing;
    const job = { startedAt: now, settled: false, error: null, value: null, promise: null };
    job.promise = work()
      .then((value) => { job.value = value; })
      .catch((error) => { job.error = error; })
      .finally(() => { job.settled = true; });
    jobs.set(key, job);
    return job;
  }

  return {
    async openLead(session, leadId) {
      return loadLead(playclay, session, leadId);
    },
    async open({ session, leadId, asOf, now, refresh = false }) {
      const { lead, rows } = await loadLead(playclay, session, leadId);
      const { leads, complete } = await playclay.leads(session);
      const revision = revisionOf(lead, rows, "");
      const hit = cache.get(lead.id, revision, now);
      if (hit?.fresh && !refresh) return { ...hit.fresh, fromCache: true };

      const jobKey = refresh ? `${revision}|refresh|${now}` : revision;
      const previous = hit?.stale ?? (refresh ? hit?.fresh : null);
      const existing = jobs.get(jobKey);
      if (previous && existing?.settled && existing.error) {
        jobs.delete(jobKey);
        return { ...previous, fromCache: true, refreshFailed: true, refreshing: false, refreshSlow: false };
      }
      const job = track(jobKey, () => computePage({
        lead, rows, leads, complete, llm, asOf, now,
      }).then((page) => {
        cache.set(lead.id, revision, page, now);
        return page;
      }), now);

      if (job.settled && job.value) return { ...job.value, fromCache: false };
      if (!previous) {
        const timer = delay(slowAfterMs);
        await Promise.race([job.promise, timer.promise]);
        timer.cancel();
        if (job.value) return { ...job.value, fromCache: false };
        if (job.error) throw job.error;
        return { pending: true, message: SLOW_MESSAGE };
      }
      if (job.error) {
        return { ...previous, fromCache: true, refreshFailed: true, refreshing: false, refreshSlow: false };
      }
      if (now - job.startedAt >= slowAfterMs) {
        return { ...previous, fromCache: true, refreshing: false, refreshSlow: true, refreshMessage: REFRESH_SLOW };
      }
      return { ...previous, fromCache: true, refreshing: true, refreshSlow: false, refreshMessage: "Refreshing…" };
    },
  };
}
