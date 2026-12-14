import { READ_ONLY } from "@/lib/readOnly";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { loadSmtpSettings, smtpFrom, smtpTransport } from "@/lib/tokama/mailSmtp";

type SendTokamaEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};


export const bookingReplyTo = "booking@tokama.pl";

export function bookingEmailFrom() {
  return process.env.TOKAMA_BOOKING_EMAIL_FROM?.trim() || "Rezerwacje | TOKAMA <booking@tokama.pl>";
}

/**
 * Sends a guest e-mail. When the booking mailbox (SMTP) is configured and switched on in the admin panel,
 * the message goes out from that mailbox (booking@tokama.pl); otherwise it falls back to Resend.
 */
export async function sendTokamaEmail(input: SendTokamaEmailInput) {
  if (READ_ONLY) {
    console.warn(`[read-only] e-mail not sent: "${input.subject}" → ${input.to}`);
    return { id: "read-only", via: "none" };
  }
  const smtp = await loadSmtpSettings(getSupabaseAdmin()).catch((error) => {
    console.error("[tokama-mail] SMTP settings unavailable, using Resend.", error instanceof Error ? error.message : error);
    return null;
  });
  if (smtp) {
    try {
      const info = await smtpTransport(smtp).sendMail({
        from: smtpFrom(smtp),
        replyTo: bookingReplyTo,
        to: input.to,
        subject: input.subject,
        html: input.html,
        text: input.text,
      });
      return { id: info.messageId, via: "smtp" };
    } catch (error) {
      console.error("[tokama-mail] SMTP send failed, falling back to Resend.", error instanceof Error ? error.message : error);
      if (!process.env.RESEND_API_KEY) throw error;
    }
  }

  return sendViaResend(input);
}

async function sendViaResend(input: SendTokamaEmailInput) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = bookingEmailFrom();

  if (!apiKey) {
    throw new Error("Missing RESEND_API_KEY.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      reply_to: bookingReplyTo,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    }),
  });

  const result = await response.json().catch(() => null);

  if (!response.ok) {
    throw new Error(`Resend failed: ${response.status} ${JSON.stringify(result)}`);
  }

  return result;
}
