import crypto from "node:crypto";

// Sign-in comes from LMX Home. It sends the browser back with a signed pass, checked here with the public
// half of its key, so this app can check a pass but nobody can make one with what's in this file.
export const APP_ID = "flyers";
const LMX_HOME_PUBLIC_KEY = "MCowBQYDK2VwAyEAAqOApkfs5GimqwlLaLJ6j5io629e/r1ySZVJdlaXvdk=";

const same = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

// The random value sign-in.js left in this browser
export function stateFrom(req) {
  const found = (req.headers.get("cookie") || "").split(";").map((p) => p.trim()).find((p) => p.startsWith("sign-in="));
  return found ? found.slice("sign-in=".length) : "";
}

export const stateCookie = (state) => `sign-in=${state}; Path=/api/; HttpOnly; Secure; SameSite=Lax; Max-Age=${state ? 1800 : 0}`;

// True only for a pass LMX Home signed for this app, in the last minute, for this browser
export function validPass(pass, state) {
  try {
    const [body, signature] = String(pass || "").split(".");
    const key = crypto.createPublicKey({ key: Buffer.from(LMX_HOME_PUBLIC_KEY, "base64"), format: "der", type: "spki" });
    if (!crypto.verify(null, Buffer.from(body), key, Buffer.from(signature, "base64url"))) return false;
    const data = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return data.app === APP_ID && data.exp > Date.now() && Boolean(state) && same(data.state, state);
  } catch {
    return false;
  }
}
