import { REQUIRED_FIELDS } from "./playclay.js";

const CHANNELS = ["email", "visit", "meeting", "note"];

export function ageDays(createdAt, asOf) {
  if (!createdAt) return null;
  const start = new Date(createdAt).getTime();
  const end = new Date(asOf).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return null;
  return Math.max(0, Math.floor((end - start) / 86400000));
}

export function snapshot(lead, asOf) {
  const missingFields = REQUIRED_FIELDS.filter(([key]) => !lead[key]).map(([, label]) => label);
  const populatedCount = REQUIRED_FIELDS.length - missingFields.length;
  return {
    status: lead.status,
    source: lead.source,
    ownerName: lead.ownerName,
    ageDays: ageDays(lead.createdAt, asOf),
    completeness: Math.round((populatedCount / REQUIRED_FIELDS.length) * 100),
    missingFields,
  };
}

function matches(rule, value) {
  if (!rule || !value) return false;
  if (Array.isArray(rule.in)) return rule.in.map((item) => String(item).toLowerCase()).includes(value.toLowerCase());
  if (rule.eq != null) return String(rule.eq).toLowerCase() === value.toLowerCase();
  return false;
}

export function fit(lead, icp) {
  const rules = Array.isArray(icp?.rules) ? icp.rules : [];
  return {
    version: icp?.version ?? null,
    available: rules.length > 0,
    rows: rules.map((rule) => {
      const value = lead[rule.field] ?? "";
      let result = "Unknown";
      if (!value) result = "Missing";
      else if (matches(rule.match, value)) result = "Matched";
      else if (matches(rule.partial, value)) result = "Partial";
      return { dimension: rule.dimension ?? rule.field, field: rule.field, result };
    }),
  };
}

function withinDays(occurredAt, asOf, days) {
  const when = new Date(occurredAt).getTime();
  const end = new Date(asOf).getTime();
  if (Number.isNaN(when) || Number.isNaN(end)) return false;
  const age = end - when;
  return age >= 0 && age <= days * 86400000;
}

export function activity(rows, asOf) {
  const timeline = [...rows].sort((a, b) => new Date(b.occurredAt) - new Date(a.occurredAt));
  if (timeline.length === 0) {
    return { empty: true, message: "No activity yet", timeline: [], trend: null };
  }
  const trend = {};
  for (const days of [30, 60, 90]) {
    trend[String(days)] = Object.fromEntries(CHANNELS.map((channel) => [
      channel,
      timeline.filter((row) => row.channel === channel && withinDays(row.occurredAt, asOf, days)).length,
    ]));
  }
  return { empty: false, message: null, timeline, trend };
}

export function duplicates(lead, others) {
  const email = lead.email.toLowerCase();
  const nameReady = Boolean(lead.firstName && lead.lastName && lead.companyName);
  const nameKey = [lead.firstName, lead.lastName, lead.companyName].map((part) => part.toLowerCase()).join("|");
  return others.filter((other) => {
    if (!other.id || other.id === lead.id) return false;
    if (email && other.email.toLowerCase() === email) return true;
    if (!nameReady) return false;
    const otherKey = [other.firstName, other.lastName, other.companyName].map((part) => part.toLowerCase()).join("|");
    return otherKey === nameKey;
  }).map((other) => other.id);
}

export function sourceCatalog(lead, rows, duplicateIds) {
  return [
    { type: "lead", id: lead.id },
    ...rows.filter((row) => row.id && !row.id.startsWith("activity-")).map((row) => ({ type: "activity", id: row.id })),
    ...duplicateIds.map((id) => ({ type: "lead", id })),
  ];
}

export function revisionOf(lead, rows, icpVersion) {
  const latest = rows.map((row) => row.occurredAt ?? "").sort().at(-1) ?? "";
  return [lead.id, lead.updatedAt ?? "", latest, icpVersion ?? "", String(rows.length)].join("|");
}
