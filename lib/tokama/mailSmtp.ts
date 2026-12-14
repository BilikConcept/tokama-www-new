import nodemailer from "nodemailer";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptMailSecret } from "./mailCrypto";

export type SmtpSettings = {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
  fromName: string;
};

export const MAIL_SETTINGS_COLUMNS =
  "id,mail_smtp_enabled,mail_smtp_host,mail_smtp_port,mail_smtp_secure,mail_smtp_user,mail_smtp_password_enc,mail_from_name,mail_smtp_verified_at";

/** Reads the mailbox from tokama_booking_settings. Returns null when it is not configured or switched off. */
export async function loadSmtpSettings(supabase: SupabaseClient, { includeDisabled = false } = {}): Promise<SmtpSettings | null> {
  const { data, error } = await supabase.from("tokama_booking_settings").select(MAIL_SETTINGS_COLUMNS).limit(1).maybeSingle();
  if (error || !data) return null;
  if (!data.mail_smtp_host || !data.mail_smtp_user || !data.mail_smtp_password_enc) return null;
  if (!data.mail_smtp_enabled && !includeDisabled) return null;
  return {
    enabled: Boolean(data.mail_smtp_enabled),
    host: data.mail_smtp_host,
    port: Number(data.mail_smtp_port) || 465,
    secure: data.mail_smtp_secure !== false,
    user: data.mail_smtp_user,
    password: decryptMailSecret(data.mail_smtp_password_enc),
    fromName: data.mail_from_name || "Rezerwacje | TOKAMA",
  };
}

export function smtpTransport(settings: Pick<SmtpSettings, "host" | "port" | "secure" | "user" | "password">) {
  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
}

export function smtpFrom(settings: Pick<SmtpSettings, "fromName" | "user">) {
  const name = settings.fromName.replace(/["<>]/g, "").trim();
  return name ? `"${name}" <${settings.user}>` : settings.user;
}
