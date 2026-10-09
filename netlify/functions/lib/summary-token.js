import crypto from "node:crypto";

// Read-only numbers for the LMX Home page, which sends the shared SUMMARY_TOKEN
export function hasSummaryToken(req) {
  const expected = process.env.SUMMARY_TOKEN || "";
  const given = req.headers.get("x-summary-token") || "";
  if (!expected || given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}
