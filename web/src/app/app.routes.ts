import { inject } from "@angular/core";
import { CanActivateFn, Router, Routes } from "@angular/router";
import { AnalysisComponent } from "./analysis.component";
import { DetailComponent } from "./detail.component";
import { LeadsComponent } from "./leads.component";
import { LoginComponent } from "./login.component";
import { SessionService } from "./session.service";

const signedIn: CanActivateFn = () => {
  const session = inject(SessionService);
  const router = inject(Router);
  return session.get() ? true : router.createUrlTree(["/login"]);
};

export const routes: Routes = [
  { path: "login", component: LoginComponent },
  { path: "leads", component: LeadsComponent, canActivate: [signedIn] },
  { path: "leads/:id", component: DetailComponent, canActivate: [signedIn] },
  { path: "leads/:id/analysis", component: AnalysisComponent, canActivate: [signedIn] },
  { path: "", pathMatch: "full", redirectTo: "leads" },
];
