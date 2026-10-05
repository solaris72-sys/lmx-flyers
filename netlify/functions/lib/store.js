import { getStore } from "@netlify/blobs";

const BATCHES_KEY = "batches.json";

// Strong consistency so a batch or scan is readable the moment it's saved
function batchesStore() {
  return getStore({ name: "batches", consistency: "strong" });
}

// One blob per scan, so two scans at the same moment can't overwrite each other
function scansStore() {
  return getStore({ name: "scans", consistency: "strong" });
}

export async function listBatches() {
  const batches = await batchesStore().get(BATCHES_KEY, { type: "json" });
  return Array.isArray(batches) ? batches : [];
}

export async function saveBatches(batches) {
  await batchesStore().setJSON(BATCHES_KEY, batches);
}

export async function recordScan(scan) {
  const rand = Math.random().toString(36).slice(2, 8);
  // Millisecond timestamp rather than the ISO string: colons in keys break local dev on Windows
  await scansStore().setJSON(`${scan.code}/${Date.parse(scan.at)}-${rand}`, scan);
}

// Keys are "<code>/<ms time>-<rand>", so a prefix limits it to one batch
export async function listScans({ code } = {}) {
  const store = scansStore();
  const { blobs } = await store.list(code ? { prefix: `${code}/` } : {});
  const scans = await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })));
  return scans.filter(Boolean).sort((a, b) => b.at.localeCompare(a.at));
}

export async function deleteScans(code) {
  const store = scansStore();
  const { blobs } = await store.list({ prefix: `${code}/` });
  await Promise.all(blobs.map((b) => store.delete(b.key)));
}
