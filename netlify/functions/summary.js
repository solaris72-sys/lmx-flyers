import { hasSummaryToken } from "./lib/summary-token.js";
import { listBatches, listScans } from "./lib/store.js";
import { json } from "./lib/http.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// GET (with x-summary-token): batches and scans for the LMX Home page
export default async (req) => {
  if (!hasSummaryToken(req)) return json({ error: "Unauthorized" }, 401);
  const [batches, scans] = await Promise.all([listBatches(), listScans()]);
  const since = new Date(Date.now() - WEEK_MS).toISOString();
  const week = scans.filter((s) => s.at >= since);
  const byBatch = {};
  for (const s of week) byBatch[s.code] = (byBatch[s.code] || 0) + 1;
  return json({
    batches: batches.length,
    scansTotal: scans.length,
    scansWeek: week.length,
    lastScan: scans[0]?.at || null,
    topThisWeek: Object.entries(byBatch)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([code, n]) => ({ name: batches.find((b) => b.code === code)?.name || code, scans: n })),
  });
};
