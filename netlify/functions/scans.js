import { requireAuth } from "./lib/auth.js";
import { listScans } from "./lib/store.js";
import { json } from "./lib/http.js";

export default async (req) => {
  const unauthorized = requireAuth(req);
  if (unauthorized) return unauthorized;
  return json(await listScans());
};
