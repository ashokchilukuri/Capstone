import { Component, OnInit } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { ActivityRow, ApiService, LeadRow } from "./api.service";

@Component({
  selector: "app-detail",
  imports: [RouterLink],
  template: `
    <p><a routerLink="/leads">Leads</a></p>
    @if (error) { <p class="error">{{ error }}</p> }
    @if (lead) {
      <h1>{{ lead.firstName }} {{ lead.lastName }}</h1>
      <table>
        <tbody>
          <tr><th>Email</th><td>{{ lead.email }}</td></tr>
          <tr><th>Phone</th><td>{{ lead.phone }}</td></tr>
          <tr><th>Company</th><td>{{ lead.companyName }}</td></tr>
          <tr><th>Job title</th><td>{{ lead.jobTitle }}</td></tr>
          <tr><th>Source</th><td>{{ lead.source }}</td></tr>
          <tr><th>Status</th><td>{{ lead.status }}</td></tr>
          <tr><th>Industry</th><td>{{ lead.industry }}</td></tr>
          <tr><th>Company size</th><td>{{ lead.companySize }}</td></tr>
          <tr><th>Owner</th><td>{{ lead.ownerName }}</td></tr>
        </tbody>
      </table>
      <h2>Notes</h2>
      @if (lead.notes.length === 0) { <p>No notes</p> }
      <ul>
        @for (note of lead.notes; track note.id) { <li>{{ note.body }}</li> }
      </ul>
      <h2>Activity</h2>
      @if (activities.length === 0) { <p>No activity yet</p> }
      <ul>
        @for (row of activities; track row.id) {
          <li>{{ row.occurredAt }} {{ row.channel }} {{ row.summary }}</li>
        }
      </ul>
      <p><a [routerLink]="['/leads', lead.id, 'analysis']">Analyse lead</a></p>
    }
  `,
})
export class DetailComponent implements OnInit {
  lead: LeadRow | null = null;
  activities: ActivityRow[] = [];
  error = "";

  constructor(private api: ApiService, private route: ActivatedRoute) {}

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get("id") ?? "";
    this.api.lead(id).subscribe({
      next: (result) => {
        this.lead = result.lead;
        this.activities = [...result.activities].sort((a, b) => String(b.occurredAt).localeCompare(String(a.occurredAt)));
      },
      error: (err) => { this.error = err.status === 404 ? "Lead not found" : "PlayClay is unavailable"; },
    });
  }
}
