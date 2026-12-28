import crypto from "node:crypto";
import { requireAuth } from "./lib/auth.js";
import { listBatches, saveBatches, deleteScans } from "./lib/store.js";
import { json } from "./lib/http.js";

// No 0/O or 1/I, so a code read off a flyer can't be misread
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function newCode(existing) {
  let code;
  do {
    code = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
  } while (existing.some((b) => b.code === code));
  return code;
}

// Which flyer a batch prints: the furniture flyer or the private lessons flyer
const KINDS = ["woodworking", "lessons"];

function num(value) {
  if (value === "" || value === null || value === undefined) return null;
  const n = Number(value);
  return Number.isNaN(n) ? null : n;
}

async function readBody(req) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

function hasSyncKey(req) {
  const expected = process.env.FLYER_SYNC_KEY || "";
  const digest = (s) => crypto.createHash("sha256").update(s).digest();
  return expected.length >= 32 && crypto.timingSafeEqual(digest(req.headers.get("x-sync-key") || ""), digest(expected));
}

export default async (req) => {
  // The laptop's flyer script (sync-runs.mjs) has its own key, which can only read this list
  const unauthorized = req.method === "GET" && hasSyncKey(req) ? null : requireAuth(req);
  if (unauthorized) return unauthorized;

  const batches = await listBatches();

  if (req.method === "GET") return json(batches);

  if (req.method === "POST") {
    const body = await readBody(req);
    if (!body) return json({ error: "Invalid request" }, 400);
    const name = String(body.name || "").trim();
    if (!name) return json({ error: "Give the batch a name" }, 400);

    const batch = {
      code: newCode(batches),
      kind: KINDS.includes(body.kind) ? body.kind : "woodworking",
      name,
      postedOn: String(body.postedOn || ""),
      flyers: num(body.flyers),
      lat: num(body.lat),
      lng: num(body.lng),
      notes: String(body.notes || "").trim(),
      createdAt: new Date().toISOString(),
    };
    batches.unshift(batch);
    await saveBatches(batches);
    return json(batch, 201);
  }

  if (req.method === "PUT") {
    const body = await readBody(req);
    if (!body) return json({ error: "Invalid request" }, 400);
    const batch = batches.find((b) => b.code === body.code);
    if (!batch) return json({ error: "Batch not found" }, 404);
    if (body.name !== undefined) batch.name = String(body.name).trim() || batch.name;
    if (body.postedOn !== undefined) batch.postedOn = String(body.postedOn);
    if (body.flyers !== undefined) batch.flyers = num(body.flyers);
    if (body.lat !== undefined) batch.lat = num(body.lat);
    if (body.lng !== undefined) batch.lng = num(body.lng);
    if (body.notes !== undefined) batch.notes = String(body.notes).trim();
    await saveBatches(batches);
    return json(batch);
  }

  if (req.method === "DELETE") {
    const code = new URL(req.url).searchParams.get("code");
    if (!batches.some((b) => b.code === code)) return json({ error: "Batch not found" }, 404);
    await saveBatches(batches.filter((b) => b.code !== code));
    await deleteScans(code);
    return json({ ok: true });
  }

  return new Response("Method not allowed", { status: 405 });
};
