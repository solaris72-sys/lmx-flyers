import { sendSummary } from "./lib/summary.js";

// Runs every morning; emails the last day's scans, and stays quiet on days with none
export default async () => {
  const result = await sendSummary();
  console.log("daily-summary:", result.reason);
};

// 15:00 UTC = 8 AM Pacific in summer, 7 AM in winter
export const config = { schedule: "0 15 * * *" };
