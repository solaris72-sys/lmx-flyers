import { requireAuth } from "./lib/auth.js";
import { sendSummary } from "./lib/summary.js";
import { json } from "./lib/http.js";

// Dashboard button: send the daily summary email right now
export default async (req) => {
  const unauthorized = requireAuth(req);
  if (unauthorized) return unauthorized;
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 });

  const result = await sendSummary({ force: true });
  return json(result, result.sent ? 200 : 502);
};
