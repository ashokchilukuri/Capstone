import { Component, OnInit } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { ApiService, LeadRow } from "./api.service";

@Component({
  selector: "app-leads",
  imports: [FormsModule, RouterLink],
  template: `
    <h1>Leads</h1>
    <form class="toolbar" (ngSubmit)="load(1)">
      <input name="q" [(ngModel)]="q" placeholder="Name or company">
      <button type="submit">Search</button>
    </form>
    @if (error) { <p class="error">{{ error }}</p> }
    <table>
      <thead>
        <tr><th>Name</th><th>Company</th><th>Status</th><th>Owner</th><th>Age (days)</th><th></th></tr>
      </thead>
      <tbody>
        @if (leads.length === 0) {
          <tr><td colspan="6">No leads found</td></tr>
        }
        @for (lead of leads; track lead.id) {
          <tr>
            <td><a [routerLink]="['/leads', lead.id]">{{ lead.firstName }} {{ lead.lastName }}</a></td>
            <td>{{ lead.companyName }}</td>
            <td>{{ lead.status }}</td>
            <td>{{ lead.ownerName }}</td>
            <td>{{ lead.ageDays }}</td>
            <td><a [routerLink]="['/leads', lead.id, 'analysis']">Analyse lead</a></td>
          </tr>
        }
      </tbody>
    </table>
    @if (pages > 1) {
      <p>
        <button type="button" (click)="load(page - 1)" [disabled]="page <= 1">Previous</button>
        Page {{ page }} of {{ pages }}
        <button type="button" (click)="load(page + 1)" [disabled]="page >= pages">Next</button>
      </p>
    }
  `,
})
export class LeadsComponent implements OnInit {
  leads: LeadRow[] = [];
  q = "";
  page = 1;
  pages = 1;
  error = "";

  constructor(private api: ApiService) {}

  ngOnInit() { this.load(1); }

  load(page: number) {
    this.api.leads(page, this.q).subscribe({
      next: (result) => {
        this.leads = result.leads;
        this.page = result.page;
        this.pages = result.pages;
        this.error = "";
      },
      error: () => { this.error = "PlayClay is unavailable"; },
    });
  }
}
