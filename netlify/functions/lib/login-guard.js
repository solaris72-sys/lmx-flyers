import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";

// Limits wrong passwords: 7 from one internet address, or 40 from everywhere together, locks password
// sign-in until the oldest of them is an hour old. Browsers already signed in are not affected.
export const MAX_WRONG = 7;
const MAX_WRONG_ANYWHERE = 40;
const WINDOW_MS = 60 * 60 * 1000;
const PREFIX = "tries/";

const store = () => getStore({ name: "login-guard", consistency: "strong" });

// The address Netlify saw, scrambled so the saved list holds no real addresses. A home connection owns a
// whole block of IPv6 addresses, so those count by block (the first four groups).
function visitor(req, context) {
  let ip = context?.ip || req.headers.get("x-nf-client-connection-ip") || "unknown";
  if (ip.includes(":") && !ip.includes(".")) {
    const [head, tail] = ip.split("::");
    const start = head ? head.split(":") : [];
    const end = tail ? tail.split(":") : [];
    const groups = tail === undefined ? start : [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end];
    ip = groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, "").toLowerCase()).join(":");
  }
  return crypto.createHmac("sha256", process.env.SESSION_SECRET).update("login-guard:" + ip).digest("hex").slice(0, 24);
}

// Every recent try, oldest first; ones past the hour are thrown away
async function recentTries() {
  const now = Date.now();
  const { blobs } = await store().list({ prefix: PREFIX });
  const tries = blobs.map(({ key }) => {
    const [who, at] = key.slice(PREFIX.length).split("/");
    return { key, who, at: Number.parseInt(at, 10) };
  });
  const old = tries.filter((t) => !(now - t.at < WINDOW_MS));
  await Promise.all(old.map((t) => store().delete(t.key).catch(() => {})));
  return tries.filter((t) => now - t.at < WINDOW_MS).sort((a, b) => a.at - b.at);
}

// Writes this try down before the password is checked, then counts. Each try is its own entry because
// Netlify Blobs lets several "save if unchanged" writes through at once, which would lose some of the count.
export async function startTry(req, context) {
  const who = visitor(req, context);
  const key = `${PREFIX}${who}/${Date.now()}-${crypto.randomUUID()}`;
  await store().set(key, "1");
  const others = (await recentTries()).filter((t) => t.key !== key);
  const mine = others.filter((t) => t.who === who);
  const full = mine.length >= MAX_WRONG ? mine.slice(-MAX_WRONG) : others.length >= MAX_WRONG_ANYWHERE ? others.slice(-MAX_WRONG_ANYWHERE) : null;
  if (full) {
    // Turned away without checking the password, so it doesn't count or make the wait longer
    await store().delete(key).catch(() => {});
    return { locked: true, minutes: Math.max(1, Math.ceil((full[0].at + WINDOW_MS - Date.now()) / 60000)) };
  }
  return { locked: false, left: MAX_WRONG - mine.length - 1 };
}

// The password was right: forget this address's wrong tries
export async function clearTries(req, context) {
  const { blobs } = await store().list({ prefix: `${PREFIX}${visitor(req, context)}/` });
  await Promise.all(blobs.map((b) => store().delete(b.key)));
}

// Compares without giving away, through timing, how much of the password was right
export function samePassword(given, expected) {
  const digest = (s) => crypto.createHash("sha256").update(String(s)).digest();
  return typeof given === "string" && crypto.timingSafeEqual(digest(given), digest(expected));
}
