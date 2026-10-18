import { listBatches, recordScan } from "./lib/store.js";
import { sendScanAlert } from "./lib/summary.js";

const DESTINATIONS = {
  woodworking: "https://lmxfurniture.com/",
  lessons: "https://lmxfurniture.com/lessons.html",
};

// Link-preview bots and crawlers shouldn't count as people scanning a flyer
const BOT_PATTERN = /bot|crawl|spider|preview|facebookexternalhit|slurp|curl|wget|python|headless/i;

function deviceOf(ua) {
  if (/iphone|ipad|ipod/i.test(ua)) return "iPhone";
  if (/android/i.test(ua)) return "Android";
  if (/windows|macintosh|linux/i.test(ua)) return "Computer";
  return "Other";
}

// QR codes point here: /s/<batch code>. Logs the scan, then sends the visitor to the site.
export default async (req, context) => {
  const code = (context.params.code || "").toUpperCase();
  const ua = req.headers.get("user-agent") || "";
  let destination = DESTINATIONS.woodworking;
  try {
    const batches = await listBatches();
    const batch = code ? batches.find((b) => b.code === code) : null;
    if (batch) destination = DESTINATIONS[batch.kind] || destination;
    if (batch && !BOT_PATTERN.test(ua)) {
      // Approximate location from Netlify's IP geolocation; the IP itself is never stored
      const geo = context.geo || {};
      // 0,0 means the lookup failed, not a scan in the Gulf of Guinea
      const located = typeof geo.latitude === "number" && typeof geo.longitude === "number" &&
        !(geo.latitude === 0 && geo.longitude === 0);
      const scan = {
        code,
        at: new Date().toISOString(),
        city: geo.city || "",
        region: geo.subdivision?.name || geo.subdivision?.code || "",
        country: geo.country?.code || "",
        lat: located ? geo.latitude : null,
        lng: located ? geo.longitude : null,
        device: deviceOf(ua),
      };
      await recordScan(scan);
      // Email right away; finishes after the visitor has been redirected
      const alert = sendScanAlert(batch, scan).catch((err) => console.error("scan alert failed", err));
      if (context.waitUntil) context.waitUntil(alert);
      else await alert;
    }
  } catch (err) {
    // Never let a logging problem stop the redirect
    console.error("scan logging failed", err);
  }

  const target = new URL(destination);
  target.searchParams.set("utm_source", "flyer");
  target.searchParams.set("utm_medium", "qr");
  if (code) target.searchParams.set("utm_campaign", code);

  return new Response(null, {
    status: 302,
    headers: { location: target.toString(), "cache-control": "no-store" },
  });
};

export const config = { path: "/s/:code" };
