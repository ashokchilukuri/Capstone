import { HttpClient, HttpHeaders } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { tap } from "rxjs";
import { environment } from "../environments/environment";
import { PlayClaySession, SessionService } from "./session.service";

export interface LeadRow {
  id: string;
  firstName: string;
  lastName: string;
  companyName: string;
  status: string;
  ownerName: string;
  ageDays: number | null;
  email: string;
  phone: string;
  source: string;
  jobTitle: string;
  industry: string;
  companySize: string;
  notes: { id: string; body: string }[];
}

export interface ActivityRow {
  id: string;
  channel: string;
  occurredAt: string | null;
  summary: string;
}

export interface Statement {
  text: string;
  sources: string[];
}

export interface AnalysisPage {
  leadId: string;
  computedAt: string;
  fromCache?: boolean;
  refreshing?: boolean;
  refreshFailed?: boolean;
  refreshMessage?: string;
  message?: string;
  snapshot: {
    status: string;
    source: string;
    ownerName: string;
    ageDays: number | null;
    completeness: number;
    missingFields: string[];
  };
  fit: { version: string | null; available: boolean; rows: { dimension: string; result: string }[] };
  activity: {
    empty: boolean;
    message: string | null;
    timeline: ActivityRow[];
    trend: Record<string, Record<string, number>> | null;
  };
  duplicateIds: string[];
  duplicateCheckComplete: boolean;
  aiSummary: { available: boolean; message?: string; statements?: Statement[] };
  risks: { available: boolean; message?: string; statements?: Statement[] };
  nextBestAction: {
    available: boolean;
    message?: string;
    step?: string;
    rationale?: Statement[];
  };
  decision: { decision: string; at: string } | null;
}

@Injectable({ providedIn: "root" })
export class ApiService {
  constructor(private http: HttpClient, private session: SessionService) {}

  login(userName: string, password: string) {
    return this.invoke<PlayClaySession>({ action: "login", userName, password }).pipe(
      tap((user) => this.session.set(user)),
    );
  }

  leads(page = 1, q = "") {
    return this.invoke<{ leads: LeadRow[]; page: number; pages: number; total: number }>({
      action: "leads",
      session: this.session.get(),
      page,
      q,
    });
  }

  lead(id: string) {
    return this.invoke<{ lead: LeadRow; activities: ActivityRow[] }>({
      action: "lead",
      session: this.session.get(),
      leadId: id,
    });
  }

  analysis(id: string, refresh = false) {
    return this.invoke<AnalysisPage>({
      action: "analysis",
      session: this.session.get(),
      leadId: id,
      refresh,
    });
  }

  decide(id: string, decision: "Accept" | "Dismiss") {
    return this.invoke({
      action: "decision",
      session: this.session.get(),
      leadId: id,
      decision,
    });
  }

  private invoke<T>(body: object) {
    const current = this.session.get();
    let headers = new HttpHeaders({ "content-type": "application/json" });
    if (environment.runtimeArn && current?.token) {
      headers = headers.set("Authorization", `Bearer ${current.token}`);
      headers = headers.set("X-Amzn-Bedrock-AgentCore-Runtime-Session-Id", this.runtimeSessionId());
    }
    return this.http.post<T>(this.invocationsUrl(), body, { headers });
  }

  private invocationsUrl() {
    if (!environment.runtimeArn) return "/api/invocations";
    const arn = encodeURIComponent(environment.runtimeArn);
    return `https://bedrock-agentcore.${environment.region}.amazonaws.com/runtimes/${arn}/invocations?qualifier=DEFAULT`;
  }

  private runtimeSessionId() {
    const key = "playclay-agentcore-session";
    const existing = sessionStorage.getItem(key);
    if (existing && existing.length >= 33) return existing;
    const created = crypto.randomUUID() + crypto.randomUUID().slice(0, 4);
    sessionStorage.setItem(key, created);
    return created;
  }
}
