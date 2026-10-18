import { listBatches, listScans } from "./store.js";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const KIND_LABELS = { woodworking: "Woodworking", lessons: "Private Lessons" };
const DASHBOARD_URL = "https://lmxflyers.netlify.app/";

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
}

function place(scan) {
  return [scan.city, scan.region].filter(Boolean).join(", ") || "Unknown location";
}

function timeLabel(iso) {
  return new Date(iso).toLocaleString("en-US", {
    timeZone: "America/Los_Angeles",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

// Emails the last week's scans for every flyer, each batch labeled with its tab. Skips weeks with none unless `force` is set (the dashboard's
// "email me now" button), in which case it sends a short "no scans" note instead.
// Returns { sent, reason } so callers can report what happened.
export async function sendSummary({ force = false } = {}) {
  const { RESEND_API_KEY, FROM_EMAIL, SUMMARY_EMAIL } = process.env;
  if (!RESEND_API_KEY || !FROM_EMAIL || !SUMMARY_EMAIL) {
    return { sent: false, reason: "Email isn't set up (RESEND_API_KEY, FROM_EMAIL or SUMMARY_EMAIL missing)" };
  }

  const since = new Date(Date.now() - WEEK_MS).toISOString();
  const [batches, allScans] = await Promise.all([listBatches(), listScans()]);
  const recent = allScans.filter((s) => s.at >= since);
  if (!recent.length && !force) {
    return { sent: false, reason: "No scans in the last 7 days" };
  }

  const byCode = new Map();
  for (const scan of recent) {
    if (!byCode.has(scan.code)) byCode.set(scan.code, []);
    byCode.get(scan.code).push(scan);
  }

  const sections = [...byCode.entries()].map(([code, scans]) => {
    const batch = batches.find((b) => b.code === code);
    const total = allScans.filter((s) => s.code === code).length;
    const tab = batch ? KIND_LABELS[batch.kind] || KIND_LABELS.woodworking : "";
    const title = `${tab ? tab + ": " : ""}${batch ? batch.name : "Deleted batch"} (${code})`;
    return {
      text:
        `${title}: ${scans.length} new, ${total} all time\n` +
        scans.map((s) => `  ${timeLabel(s.at)}  ${place(s)}  ${s.device}`).join("\n"),
      html:
        `<h3 style="margin:18px 0 4px;font-weight:normal;color:#3D2009">${escapeHtml(title)}</h3>` +
        `<p style="margin:0 0 6px;color:#7B4F2E">${scans.length} new, ${total} all time</p>` +
        `<ul style="margin:0;padding-left:18px;color:#3D2009">` +
        scans.map((s) => `<li>${escapeHtml(timeLabel(s.at))}: ${escapeHtml(place(s))} (${escapeHtml(s.device)})</li>`).join("") +
        `</ul>`,
    };
  });

  const subject = recent.length
    ? `Flyer scans: ${recent.length} this week`
    : "Flyer scans: none this week";
  if (!sections.length) {
    sections.push({
      text: `${allScans.length} scans all time across ${batches.length} batches.`,
      html: `<p style="color:#7B4F2E">${allScans.length} scans all time across ${batches.length} batches.</p>`,
    });
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: FROM_EMAIL,
      to: SUMMARY_EMAIL,
      subject,
      text: `${subject}\n\n${sections.map((s) => s.text).join("\n\n")}\n\nDashboard: ${DASHBOARD_URL}`,
      html:
        `<div style="font-family:Georgia,serif;font-size:15px">` +
        `<h2 style="font-weight:normal;color:#3D2009">${escapeHtml(subject)}</h2>` +
        sections.map((s) => s.html).join("") +
        `<p style="margin-top:22px"><a href="${DASHBOARD_URL}" style="color:#A0673A">Open the dashboard</a></p></div>`,
    }),
  });
  if (!res.ok) {
    const detail = await res.text();
    console.error("summary: Resend error", res.status, detail);
    return { sent: false, reason: `Resend error ${res.status}: ${detail}` };
  }
  return { sent: true, reason: subject };
}

