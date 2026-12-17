import { Injectable } from "@angular/core";

export interface PlayClaySession {
  token: string;
  organizationId: string;
  userId: string;
  name: string;
}

@Injectable({ providedIn: "root" })
export class SessionService {
  private current: PlayClaySession | null = null;

  set(session: PlayClaySession) {
    this.current = session;
  }

  get() {
    return this.current;
  }
}
