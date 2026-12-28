// Saves a print-ready PDF for every batch in the flyer tracker:
//   Flyer Runs/<batch name>/<batch name>.pdf          (regular)
//   Flyer Runs/<batch name>/<batch name> (tabs).pdf   (pull tabs)
// Private lessons batches go in Flyer Runs/Private Lessons/<batch name>/, with no tabs version.
// Batches that already have a folder are skipped. Run by hand with `node sync-runs.mjs`,
// or every few minutes by the "LMX Flyer Runs" scheduled task (see install-sync-task.ps1).
// Needs FLYER_SYNC_KEY in .env, the same as in the tracker's Netlify settings. It can only read the batch list.
import { readFileSync, writeFileSync, existsSync, mkdirSync, appendFileSync, statSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";

const SITE = "https://lmxflyers.netlify.app";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const ROOT = dirname(fileURLToPath(import.meta.url));
const RUNS_DIR = join(ROOT, "Flyer Runs");
const LOG_FILE = join(RUNS_DIR, "sync-log.txt");

function log(message) {
  const line = `${new Date().toLocaleString("en-US")}  ${message}`;
  console.log(line);
  mkdirSync(RUNS_DIR, { recursive: true });
  appendFileSync(LOG_FILE, line + "\n");
}

function readEnv() {
  const env = {};
  const path = join(ROOT, ".env");
  if (!existsSync(path)) return env;
  for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}

// Windows doesn't allow these characters in folder or file names
function safeName(name) {
  return name.replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").replace(/[. ]+$/, "").trim() || "Untitled";
}

async function getBatches(key) {
  const res = await fetch(`${SITE}/api/batches`, { headers: { "x-sync-key": key } });
  if (res.status === 401) throw new Error("The tracker didn't accept FLYER_SYNC_KEY in .env");
  if (!res.ok) throw new Error(`Couldn't load batches (${res.status})`);
  return res.json();
}

function renderPdf(code, tabs, outFile, lessons) {
  const url = `${SITE}/${lessons ? "lessons-flyer" : "flyer"}/?u=${encodeURIComponent(`${SITE}/s/${code}`)}&c=${code}${tabs ? "&tabs=1" : ""}`;
  const started = Date.now();
  spawnSync(EDGE, [
    "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
    `--user-data-dir=${join(tmpdir(), "edge-flyer-runs")}`,
    "--virtual-time-budget=15000",
    `--print-to-pdf=${outFile}`,
    url,
  ], { stdio: "ignore", timeout: 120000 });
  if (!existsSync(outFile) || statSync(outFile).mtimeMs < started - 1000) {
    throw new Error(`Edge didn't write ${outFile}`);
  }
}

async function main() {
  const key = readEnv().FLYER_SYNC_KEY;
  if (!key) throw new Error("Add FLYER_SYNC_KEY to .env");

  const batches = await getBatches(key);
  const names = new Map();
  for (const b of batches) names.set(safeName(b.name), (names.get(safeName(b.name)) || 0) + 1);

  for (const batch of batches) {
    let name = safeName(batch.name);
    // Two batches with the same name get their code added so neither overwrites the other
    if (names.get(name) > 1) name = `${name} (${batch.code})`;
    const lessons = batch.kind === "lessons";
    const sub = lessons ? join("Private Lessons", name) : name;
    const folder = join(RUNS_DIR, sub);
    const regular = join(folder, `${name}.pdf`);
    const withTabs = join(folder, `${name} (tabs).pdf`);
    if (existsSync(regular) && (lessons || existsSync(withTabs))) continue;

    mkdirSync(folder, { recursive: true });
    if (!existsSync(regular)) renderPdf(batch.code, false, regular, lessons);
    if (!lessons && !existsSync(withTabs)) renderPdf(batch.code, true, withTabs, false);
    log(`Saved flyers for "${batch.name}" (${batch.code}) in Flyer Runs\\${sub}`);
  }
}

main().catch((err) => {
  log(`Error: ${err.message}`);
  process.exit(1);
});
