import { sendSummary } from "./lib/summary.js";

// Runs Monday mornings; emails the week's scans for all flyers, and stays quiet on weeks with none
export default async () => {
  const result = await sendSummary();
  console.log("daily-summary:", result.reason);
};

// Mondays, 15:00 UTC = 8 AM Pacific in summer, 7 AM in winter
export const config = { schedule: "0 15 * * 1" };
