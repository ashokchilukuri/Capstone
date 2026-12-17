import { createHmac, timingSafeEqual } from "node:crypto";

export function createSession(secret, ttlMs = 8 * 60 * 60 * 1000) {
  if (!secret) throw new Error("SESSION_SECRET is required");

  function sign(session, now = Date.now()) {
    const body = Buffer.from(JSON.stringify({ ...session, exp: now + ttlMs })).toString("base64url");
    const mac = createHmac("sha256", secret).update(body).digest("base64url");
    return `${body}.${mac}`;
  }

  function read(cookieHeader, now = Date.now()) {
    const pair = String(cookieHeader ?? "")
      .split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith("session="));
    if (!pair) return null;
    const value = decodeURIComponent(pair.slice("session=".length));
    const dot = value.lastIndexOf(".");
    if (dot <= 0) return null;
    const body = value.slice(0, dot);
    const mac = value.slice(dot + 1);
    const expected = createHmac("sha256", secret).update(body).digest("base64url");
    const left = Buffer.from(mac);
    const right = Buffer.from(expected);
    if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload?.token || !payload.organizationId || payload.exp < now) return null;
    return {
      token: payload.token,
      organizationId: payload.organizationId,
      userId: payload.userId ?? "",
      name: payload.name ?? "",
    };
  }

  return { sign, read };
}
