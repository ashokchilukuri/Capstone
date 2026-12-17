const REQUIRED = [
  ["firstName", "first name"],
  ["lastName", "last name"],
  ["email", "email"],
  ["companyName", "company name"],
  ["jobTitle", "job title"],
  ["phone", "phone"],
  ["source", "lead source"],
  ["status", "lead status"],
  ["industry", "industry"],
  ["companySize", "company size"],
];

export const REQUIRED_FIELDS = REQUIRED;

function text(value) {
  if (value == null) return "";
  return String(value).trim();
}

export function normalizeLead(raw) {
  const lead = raw?.lead ?? raw ?? {};
  const owners = Array.isArray(lead.owner) ? lead.owner : [];
  const owner = owners[0] ?? {};
  const notes = [lead.lead_description, lead.cf_comments, lead.cf_comment2]
    .map((item) => text(item))
    .filter(Boolean)
    .map((body, index) => ({ id: `note-${index + 1}`, body }));
  return {
    id: text(lead._id ?? lead.id ?? lead.lead_id),
    firstName: text(lead.first_name ?? lead.firstName),
    lastName: text(lead.last_name ?? lead.lastName),
    email: text(lead.email),
    companyName: text(lead.company ?? lead.company_name ?? lead.companyName),
    jobTitle: text(lead.title ?? lead.designation ?? lead.job_title ?? lead.jobTitle ?? lead.cf_title),
    phone: text(lead.phone ?? lead.mobile_phone),
    source: text(lead.lead_source ?? lead.enquiry_source ?? lead.source),
    status: text(lead.lead_status ?? lead.status),
    industry: text(lead.industry),
    companySize: text(lead.company_size ?? lead.companySize ?? lead.no_of_employees ?? lead.employee_count),
    ownerId: text(owner.owner_id ?? lead.owner_id ?? lead.ownerId),
    ownerName: text(owner.owner_name ?? lead.ownerName ?? owner.owner_username),
    assigneeIds: [],
    teamId: text(lead.team_id ?? lead.teamId),
    createdAt: lead.created_date ?? lead.created_at ?? lead.createdAt ?? null,
    updatedAt: lead.lastModified ?? lead.updated_at ?? lead.updatedAt ?? null,
    notes,
  };
}

const CHANNELS = new Map([
  ["email", "email"],
  ["mail", "email"],
  ["visit", "visit"],
  ["web", "visit"],
  ["meeting", "meeting"],
  ["note", "note"],
  ["task", "note"],
  ["comment", "note"],
]);

export function normalizeActivity(raw, index = 0) {
  const row = raw?.activity ?? raw ?? {};
  const channelName = text(row.channel ?? row.type ?? row.activity_type ?? row.activityType).toLowerCase();
  return {
    id: text(row._id ?? row.id ?? row.activity_id) || `activity-${index + 1}`,
    channel: CHANNELS.get(channelName) ?? "note",
    occurredAt: row.created_date ?? row.activity_date ?? row.occurred_at ?? row.occurredAt ?? row.date ?? null,
    summary: text(row.summary ?? row.subject ?? row.description ?? row.comments ?? row.activity_name ?? row.note ?? row.title),
  };
}

function businessError(data) {
  if (data?.statusCode == null || data.statusCode === 1000) return null;
  const error = new Error(data.statusDescription || "PlayClay request failed");
  error.status = 502;
  error.code = data.statusCode;
  return error;
}

export function createPlayClayClient({
  loginUrl,
  leadsUrl,
  activityUrl,
  orgId,
  fetchImpl = fetch,
  pageCap = 30,
} = {}) {
  if (!loginUrl || !leadsUrl || !activityUrl) {
    throw new Error("PlayClay login, leads, and activity URLs are required");
  }

  async function request(url, { token, method = "GET", body } = {}) {
    const response = await fetchImpl(url, {
      method,
      headers: {
        accept: "application/json",
        "content-type": "application/json",
        ...(token ? { authorization: token } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const raw = await response.text();
    let data = null;
    if (raw) {
      try {
        data = JSON.parse(raw);
      } catch {
        data = { statusDescription: raw.slice(0, 200) };
      }
    }
    if (!response.ok) {
      const error = new Error(data?.statusDescription || `PlayClay returned ${response.status}`);
      error.status = response.status;
      throw error;
    }
    const failed = businessError(data);
    if (failed) throw failed;
    return data ?? {};
  }

  function detailQuery(orgId, leadId) {
    const url = new URL(leadsUrl);
    url.searchParams.set("orgId", orgId);
    url.searchParams.set("offset", "0");
    url.searchParams.set("limit", "1");
    url.searchParams.set("leadId", leadId);
    return url;
  }

  function listQuery(orgId, { offset, limit }) {
    const url = new URL(leadsUrl);
    url.searchParams.set("orgId", orgId);
    url.searchParams.set("offset", String(offset));
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("includeTotal", "true");
    for (const key of ["leadStage", "enquiryCategory", "enquirySource", "leadStatus", "startDate", "endDate"]) {
      url.searchParams.set(key, "");
    }
    return url;
  }

  function readPage(data) {
    const records = Array.isArray(data.records) ? data.records : [];
    const total = Number(data.total);
    return {
      leads: records.map(normalizeLead).filter((row) => row.id),
      total: Number.isFinite(total) ? total : null,
    };
  }

  function orgOf(session) {
    return orgId || session.organizationId;
  }

  async function pageLeads(session, { offset, limit }) {
    const data = await request(listQuery(orgOf(session), { offset, limit }), {
      token: session.token,
    });
    return readPage(data);
  }

  return {
    async login({ userName, password }) {
      let data;
      try {
        data = await request(loginUrl, {
          method: "POST",
          body: {
            userName,
            password,
            isEncrypted: false,
            appName: "PlayClay",
            channel: "Web",
          },
        });
      } catch (error) {
        if (error.status === 401 || error.status === 403 || error.code) {
          const denied = new Error("Invalid email or password");
          denied.status = 401;
          throw denied;
        }
        throw error;
      }
      if (!data.cognitoToken || !data.organizationId) {
        const denied = new Error("Invalid email or password");
        denied.status = 401;
        throw denied;
      }
      const name = [data.firstName, data.lastName].map((part) => text(part)).filter(Boolean).join(" ");
      return {
        token: data.cognitoToken,
        organizationId: String(data.organizationId),
        userId: text(data.userId),
        name: name || text(data.userName),
      };
    },

    async lead(id, session) {
      const data = await request(detailQuery(orgOf(session), id), { token: session.token });
      const { leads } = readPage(data);
      return leads[0] ?? { id: "" };
    },

    async leadsPage(session, { offset = 0, limit = 20 } = {}) {
      return pageLeads(session, { offset, limit });
    },

    async leads(session) {
      const leads = [];
      let offset = 0;
      const limit = 100;
      let total = Infinity;
      let pages = 0;
      while (offset < total && pages < pageCap) {
        const page = await pageLeads(session, { offset, limit });
        leads.push(...page.leads);
        total = page.total ?? offset + page.leads.length;
        pages += 1;
        if (page.leads.length < limit) break;
        offset += page.leads.length;
      }
      return { leads, complete: offset >= total || leads.length >= total };
    },

    async activities(id, session) {
      const rows = [];
      let offset = 0;
      const limit = 100;
      let total = Infinity;
      let pages = 0;
      while (offset < total && pages < pageCap) {
        const url = new URL(activityUrl);
        url.searchParams.set("orgId", orgOf(session));
        url.searchParams.set("leadId", id);
        url.searchParams.set("offset", String(offset));
        url.searchParams.set("limit", String(limit));
        url.searchParams.set("includeTotal", "true");
        const data = await request(url, { token: session.token });
        const records = Array.isArray(data.records) ? data.records : [];
        rows.push(...records.map((row, index) => normalizeActivity(row, offset + index)));
        total = Number.isFinite(data.total) ? data.total : offset + records.length;
        pages += 1;
        if (records.length < limit) break;
        offset += records.length;
      }
      return rows.filter((row) => row.id);
    },
  };
}
