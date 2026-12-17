import { Component, OnInit } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { AnalysisPage, ApiService, Statement } from "./api.service";

@Component({
  selector: "app-analysis",
  imports: [RouterLink],
  template: `
    <p><a routerLink="/leads">Leads</a></p>
    @if (message) { <p>{{ message }}</p> }
    @if (page) {
      @if (page.refreshMessage) { <p>{{ page.refreshMessage }}</p> }
      @if (page.refreshFailed) {
        <p>Refresh failed — showing last cached analysis. Retry by reloading the page.</p>
      }
      <p>Computed {{ page.computedAt }}</p>
      <section>
        <h1>Snapshot</h1>
        <p>Status {{ page.snapshot.status }}. Source {{ page.snapshot.source }}. Owner {{ page.snapshot.ownerName }}. Age {{ page.snapshot.ageDays }} days. Completeness {{ page.snapshot.completeness }}%.</p>
        @if (page.snapshot.missingFields.length) {
          <p class="missing">Missing: {{ page.snapshot.missingFields.join(", ") }}</p>
        }
      </section>
      <section>
        <h1>Fit</h1>
        <p>{{ page.fit.available ? "Rules " + page.fit.version : "PlayClay did not return ICP rules." }}</p>
        <table>
          <tbody>
            @for (row of page.fit.rows; track row.dimension) {
              <tr>
                <td>{{ row.dimension }}</td>
                <td [class.missing]="row.result === 'Missing'">{{ row.result }}</td>
              </tr>
            }
          </tbody>
        </table>
      </section>
      <section>
        <h1>Activity</h1>
        @if (page.activity.empty) { <p>No activity yet</p> }
        @else {
          <ul>
            @for (row of page.activity.timeline; track row.id) {
              <li>{{ row.occurredAt }} {{ row.channel }} {{ row.summary }}</li>
            }
          </ul>
          <table>
            <thead><tr><th>Window</th><th>Email</th><th>Visit</th><th>Meeting</th><th>Note</th></tr></thead>
            <tbody>
              @for (days of windows; track days) {
                <tr>
                  <td>{{ days }} days</td>
                  <td>{{ page.activity.trend?.[days]?.["email"] }}</td>
                  <td>{{ page.activity.trend?.[days]?.["visit"] }}</td>
                  <td>{{ page.activity.trend?.[days]?.["meeting"] }}</td>
                  <td>{{ page.activity.trend?.[days]?.["note"] }}</td>
                </tr>
              }
            </tbody>
          </table>
        }
      </section>
      <section>
        <h1>AI summary</h1>
        @if (!page.aiSummary.available) { <p>{{ page.aiSummary.message }}</p> }
        @for (item of page.aiSummary.statements ?? []; track item.text) {
          <p>{{ item.text }} <small>({{ item.sources.join(", ") }})</small></p>
        }
      </section>
      <section>
        <h1>Risks and gaps</h1>
        @if (!page.risks.available) { <p>{{ page.risks.message }}</p> }
        @for (item of page.risks.statements ?? []; track item.text) {
          <p>{{ item.text }} <small>({{ item.sources.join(", ") }})</small></p>
        }
        @if (page.duplicateIds.length) {
          <p>Possible duplicates:
            @for (id of page.duplicateIds; track id) {
              <a [routerLink]="['/leads', id]">{{ id }}</a>
            }
          </p>
        }
      </section>
      <section>
        <h1>Next best action</h1>
        @if (!page.nextBestAction.available) { <p>{{ page.nextBestAction.message }}</p> }
        @else {
          <p>{{ page.nextBestAction.step }}</p>
          @for (item of page.nextBestAction.rationale ?? []; track item.text) {
            <p>{{ item.text }} <small>({{ item.sources.join(", ") }})</small></p>
          }
          @if (page.decision) {
            <p>Recorded {{ page.decision.decision }} at {{ page.decision.at }}</p>
          } @else {
            <p>
              <button type="button" (click)="decide('Accept')">Accept</button>
              <button class="secondary" type="button" (click)="decide('Dismiss')">Dismiss</button>
            </p>
          }
        }
      </section>
    }
  `,
})
export class AnalysisComponent implements OnInit {
  page: AnalysisPage | null = null;
  message = "";
  windows = ["30", "60", "90"];
  private id = "";

  constructor(private api: ApiService, private route: ActivatedRoute) {}

  ngOnInit() {
    this.id = this.route.snapshot.paramMap.get("id") ?? "";
    this.load(false);
  }

  load(refresh: boolean) {
    this.api.analysis(this.id, refresh).subscribe({
      next: (page) => {
        if (page.message && !page.snapshot) {
          this.message = page.message;
          this.page = null;
          return;
        }
        this.page = page;
        this.message = "";
      },
      error: (err) => { this.message = err.status === 404 ? "Lead not found" : "PlayClay is unavailable"; },
    });
  }

  decide(decision: "Accept" | "Dismiss") {
    this.api.decide(this.id, decision).subscribe({ next: () => this.load(false) });
  }
}
