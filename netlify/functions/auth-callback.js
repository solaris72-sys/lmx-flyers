import { createSessionCookieValue, buildSessionCookie } from "./lib/auth.js";
import { stateFrom, stateCookie, validPass } from "./lib/home-sign-in.js";

// LMX Home sends the browser back here with a pass. home-login.js then returns to the page it left.
export default async (req) => {
  if (!validPass(new URL(req.url).searchParams.get("pass"), stateFrom(req))) {
    return new Response(
      '<!DOCTYPE html><meta name="viewport" content="width=device-width"><title>Sign in</title><p>That sign-in link has expired. <a href="/api/sign-in">Sign in again</a></p>',
      { status: 400, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } },
    );
  }
  const headers = new Headers({ location: "/", "cache-control": "no-store", "referrer-policy": "no-referrer" });
  headers.append("set-cookie", buildSessionCookie(createSessionCookieValue()));
  headers.append("set-cookie", stateCookie(""));
  return new Response(null, { status: 302, headers });
};
