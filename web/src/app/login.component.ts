import { Component } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { ApiService } from "./api.service";

@Component({
  selector: "app-login",
  imports: [FormsModule],
  template: `
    <h1>Sign in</h1>
    <p>Use your PlayClay email and password. The agent signs in to PlayClay and keeps the token for this session.</p>
    @if (error) { <p class="error">{{ error }}</p> }
    <form (ngSubmit)="submit()">
      <p><label>Email <input name="userName" [(ngModel)]="userName" type="email" required></label></p>
      <p><label>Password <input name="password" [(ngModel)]="password" type="password" required></label></p>
      <button type="submit">Sign in</button>
    </form>
  `,
})
export class LoginComponent {
  userName = "";
  password = "";
  error = "";

  constructor(private api: ApiService, private router: Router) {}

  submit() {
    this.error = "";
    this.api.login(this.userName, this.password).subscribe({
      next: () => this.router.navigateByUrl("/leads"),
      error: () => { this.error = "Invalid email or password"; },
    });
  }
}
