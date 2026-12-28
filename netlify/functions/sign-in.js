import crypto from "node:crypto";
import { APP_ID, stateCookie } from "./lib/home-sign-in.js";

// Starts a sign-in: marks this browser, then goes to LMX Home, which sends it back to auth-callback
export default async () => {
  const state = crypto.randomBytes(24).toString("base64url");
  return new Response(null, {
    status: 302,
    headers: {
      location: `https://lmxhome.netlify.app/connect.html?app=${APP_ID}&state=${state}`,
      "set-cookie": stateCookie(state),
      "cache-control": "no-store",
    },
  });
};
