import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { sendTokamaEmail } from "@/lib/tokamaNotifications";
import { buildArrivalEmail } from "@/lib/tokama/emails/guestJourney";
import { getTokamaGateCodes } from "@/lib/tokama/gateCode";

function formatCheckinTime(value?: string | null) {
  if (!value) return "15:00";

  return value.slice(0, 5);
}


function isAuthorized(request: Request) {
  if (process.env.NODE_ENV !== "production") {
    return true;
  }

  const expectedSecret = process.env.CRON_SECRET || process.env.TOKAMA_CRON_SECRET;

  if (!expectedSecret) {
    return false;
  }

  const headerSecret = request.headers.get("x-tokama-secret");
  const authorization = request.headers.get("authorization") || "";
  const bearerSecret = authorization.replace(/^Bearer\s+/i, "").trim();

  return headerSecret === expectedSecret || bearerSecret === expectedSecret;
}

async function runGateCodeCron(request: Request) {
  try {
    if (!isAuthorized(request)) {
      return NextResponse.json(
        { ok: false, message: "Unauthorized." },
        { status: 401 }
      );
    }

    const supabase = getSupabaseAdmin();
    const now = new Date().toISOString();

    const { data: reservations, error } = await supabase
      .from("tokama_reservations")
      .select(
        "id, public_code, locale, status, guest_phone, gate_code, checkin_time, gate_code_sms_send_at, gate_code_sms_sent_at, guest_email, guest_name, checkin, checkout"
      )
      .in("status", ["approved", "payment_sent", "paid", "confirmed"])
      .not("guest_email", "is", null)
      .not("gate_code", "is", null)
      .is("gate_code_sms_sent_at", null)
      .lte("gate_code_sms_send_at", now)
      .order("gate_code_sms_send_at", { ascending: true })
      .limit(25);

    if (error) {
      return NextResponse.json(
        { ok: false, message: error.message },
        { status: 500 }
      );
    }

    const codes = await getTokamaGateCodes(supabase);
    const sent: string[] = [];
    const failed: { id: string; message: string }[] = [];

    for (const reservation of reservations || []) {
      try {
        // Redesign 2026-11: SMS removed — arrival details and gate code go out by e-mail.
        await sendTokamaEmail({
          to: reservation.guest_email,
          ...buildArrivalEmail({
            locale: reservation.locale === "en" ? "en" : "pl",
            guestName: reservation.guest_name,
            publicCode: reservation.public_code || "—",
            gateCode: codes.gate,
            wicketCode: codes.wicket,
            checkinTime: formatCheckinTime(reservation.checkin_time),
            checkin: reservation.checkin,
            checkout: reservation.checkout,
          }),
        });

        await supabase
          .from("tokama_reservations")
          .update({
            gate_code_sms_sent_at: new Date().toISOString(),
          })
          .eq("id", reservation.id);

        sent.push(reservation.id);
      } catch (smsError) {
        failed.push({
          id: reservation.id,
          message:
            smsError instanceof Error ? smsError.message : "Unknown e-mail error.",
        });
      }
    }

    return NextResponse.json({
      ok: true,
      checkedAt: now,
      found: reservations?.length || 0,
      sent,
      failed,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message:
          error instanceof Error ? error.message : "Unknown gate code cron error.",
      },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  return runGateCodeCron(request);
}

export async function POST(request: Request) {
  return runGateCodeCron(request);
}
