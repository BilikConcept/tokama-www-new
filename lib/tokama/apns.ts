import http2 from "node:http2";
import { createPrivateKey, sign } from "node:crypto";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { READ_ONLY } from "@/lib/readOnly";

/**
 * Apple Push Notifications for the TOKAMA iPhone app (2026-11-18). Same mechanism as MM Hair Shop.
 * Vercel env: APNS_KEY_ID, APNS_PRIVATE_KEY (contents of the .p8 — the MM Hair Shop key works, same Apple team),
 * optional APNS_TEAM_ID (default 82U3VHX4ZV) and TOKAMA_APNS_BUNDLE_ID (default pl.tokama.host).
 * Without the key (or before the migration) every call is a silent no-op.
 */
export type PushAudience = "admin" | "housekeeper";
export type PushTarget = { type: "reservation" | "cleaning" | "notifications"; id?: string | null; code?: string | null; href?: string | null; kind?: string | null };

let cachedJwt: { token: string; at: number } | null = null;

function config() {
  const keyId = process.env.APNS_KEY_ID, raw = process.env.APNS_PRIVATE_KEY;
  if (!keyId || !raw) return null;
  return {
    keyId,
    teamId: process.env.APNS_TEAM_ID || "82U3VHX4ZV",
    bundleId: process.env.TOKAMA_APNS_BUNDLE_ID || "pl.tokama.host",
    key: raw.includes("BEGIN") ? raw.replace(/\\n/g, "\n") : `-----BEGIN PRIVATE KEY-----\n${raw}\n-----END PRIVATE KEY-----`,
  };
}

const b64url = (input: Buffer | string) => Buffer.from(input).toString("base64").replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");

function jwt(c: NonNullable<ReturnType<typeof config>>) {
  if (cachedJwt && Date.now() - cachedJwt.at < 45 * 60 * 1000) return cachedJwt.token;
  const head = b64url(JSON.stringify({ alg: "ES256", kid: c.keyId }));
  const body = b64url(JSON.stringify({ iss: c.teamId, iat: Math.floor(Date.now() / 1000) }));
  const signature = sign("sha256", Buffer.from(`${head}.${body}`), { key: createPrivateKey(c.key), dsaEncoding: "ieee-p1363" });
  cachedJwt = { token: `${head}.${body}.${b64url(signature)}`, at: Date.now() };
  return cachedJwt.token;
}

function sendOne(c: NonNullable<ReturnType<typeof config>>, environment: string, token: string, payload: object) {
  return new Promise<{ status: number; reason?: string }>((resolve) => {
    const client = http2.connect(environment === "sandbox" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com");
    client.on("error", (error) => resolve({ status: 0, reason: error.message }));
    const req = client.request({
      ":method": "POST", ":path": `/3/device/${token}`,
      authorization: `bearer ${jwt(c)}`, "apns-topic": c.bundleId, "apns-push-type": "alert", "apns-priority": "10",
      "content-type": "application/json",
    });
    let status = 0, data = "";
    req.on("response", (headers) => { status = Number(headers[":status"] || 0); });
    req.setEncoding("utf8");
    req.on("data", (chunk) => { data += chunk; });
    req.on("end", () => { client.close(); let reason: string | undefined; try { reason = JSON.parse(data || "{}").reason; } catch { /* empty */ } resolve({ status, reason }); });
    req.on("error", (error) => { client.close(); resolve({ status: 0, reason: error.message }); });
    req.setTimeout(8000, () => { req.close(); client.close(); resolve({ status: 0, reason: "timeout" }); });
    req.end(JSON.stringify(payload));
  });
}

/** Push to every active iPhone of the given audience. Never throws. Returns how many devices accepted it. */
export async function pushToIos(audience: PushAudience, title: string, body: string, target: PushTarget = { type: "notifications" }, threadId = "tokama") {
  if (READ_ONLY) return 0;
  try {
    const c = config();
    if (!c) return 0;
    const db = getSupabaseAdmin();
    const { data: profiles } = await db.from("hostapp_profiles").select("id, role, is_active");
    const housekeepers = new Set((profiles || []).filter((p) => p.role === "housekeeper").map((p) => p.id));
    const inactive = new Set((profiles || []).filter((p) => p.is_active === false).map((p) => p.id));
    const { data: devices, error } = await db.from("hostapp_ios_devices").select("id, user_id, token, environment").is("disabled_at", null).limit(100);
    if (error || !devices?.length) return 0;
    const wanted = devices.filter((d) => !inactive.has(d.user_id) && (audience === "housekeeper" ? housekeepers.has(d.user_id) : !housekeepers.has(d.user_id)));
    const payload = { aps: { alert: { title, body }, sound: "default", "thread-id": threadId, "interruption-level": "time-sensitive" }, target };
    let accepted = 0;
    await Promise.all(wanted.map(async (d) => {
      const r = await sendOne(c, d.environment, d.token, payload);
      const gone = r.status === 410 || r.reason === "BadDeviceToken" || r.reason === "Unregistered" || r.reason === "DeviceTokenNotForTopic";
      if (r.status === 200) accepted += 1;
      await db.from("hostapp_ios_devices").update(r.status === 200
        ? { last_sent_at: new Date().toISOString(), last_error: null }
        : { last_error: `${r.status} ${r.reason || ""}`.trim(), ...(gone ? { disabled_at: new Date().toISOString() } : {}) }).eq("id", d.id);
    }));
    return accepted;
  } catch (error) {
    console.error("[TOKAMA APNS]", error instanceof Error ? error.message : error);
    return 0;
  }
}
