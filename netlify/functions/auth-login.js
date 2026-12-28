import { createSessionCookieValue, buildSessionCookie } from "./lib/auth.js";
import { startTry, clearTries, samePassword } from "./lib/login-guard.js";

const reply = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

const lockedMessage = (minutes) => `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.`;

export default async (req, context) => {
  if (req.method !== "POST") {
    return new Response("Method not allowed", { status: 405 });
  }

  // Sign-in goes through LMX Home now. If LMX Home is ever down for long, setting PASSWORD_SIGN_IN to "on"
  // in Netlify and redeploying lets this app's own password work again.
  if (process.env.PASSWORD_SIGN_IN !== "on") return reply(410, { error: "Sign in through LMX Home." });

  const appPassword = process.env.APP_PASSWORD;
  if (!appPassword) return reply(500, { error: "Server is not configured (APP_PASSWORD missing)" });

  let body;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Invalid request" });
  }
  if (typeof body?.password !== "string") return reply(400, { error: "Invalid request" });

  // If the count can't be read, nobody gets to guess
  let attempt;
  try {
    attempt = await startTry(req, context);
  } catch (err) {
    console.error("login guard:", err);
    return reply(503, { error: "Sign-in isn't available right now. Try again in a minute." });
  }
  if (attempt.locked) return reply(429, { error: lockedMessage(attempt.minutes) }, { "retry-after": String(attempt.minutes * 60) });

  if (!samePassword(body.password, appPassword)) {
    if (attempt.left === 0) return reply(429, { error: lockedMessage(60) }, { "retry-after": "3600" });
    return reply(401, { error: "Incorrect password", left: attempt.left });
  }

  await clearTries(req, context).catch((err) => console.error("login guard:", err));
  return reply(200, { ok: true }, { "set-cookie": buildSessionCookie(createSessionCookieValue()) });
};
