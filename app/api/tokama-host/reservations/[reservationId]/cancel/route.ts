import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { sendTokamaEmail } from "@/lib/tokamaNotifications";
import { buildCancellationEmail } from "@/lib/tokama/emails/guestJourney";

type RouteContext = {
  params: Promise<{
    reservationId: string;
  }>;
};

function formatDate(value: string) {
  const [year, month, day] = value.split("-");
  return `${day}.${month}.${year}`;
}


export async function POST(request: Request, context: RouteContext) {
  try {
    const { reservationId } = await context.params;

    const authorization = request.headers.get("authorization") || "";
    const token = authorization.replace(/^Bearer\s+/i, "").trim();

    if (!token) {
      return NextResponse.json(
        { ok: false, message: "Missing authorization token." },
        { status: 401 }
      );
    }

    const supabase = getSupabaseAdmin();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser(token);

    if (userError || !user) {
      return NextResponse.json(
        { ok: false, message: "Unauthorized." },
        { status: 401 }
      );
    }

    const { data: profile, error: profileError } = await supabase
      .from("hostapp_profiles")
      .select("id, is_active, role")
      .eq("id", user.id)
      .single();

    if (profileError || !profile?.is_active || profile?.role === "housekeeper") {
      return NextResponse.json(
        { ok: false, message: "No active HOSTapp profile." },
        { status: 403 }
      );
    }

    const { data: reservation, error: reservationError } = await supabase
      .from("tokama_reservations")
      .select(
        "id, status, locale, checkin, checkout, guest_phone, cancellation_sms_sent_at, guest_email, guest_name, public_code"
      )
      .eq("id", reservationId)
      .single();

    if (reservationError || !reservation) {
      return NextResponse.json(
        { ok: false, message: "Reservation not found." },
        { status: 404 }
      );
    }

    if (reservation.status === "cancelled") {
      return NextResponse.json(
        { ok: false, message: "Reservation is already cancelled." },
        { status: 400 }
      );
    }

    if (reservation.status === "rejected") {
      return NextResponse.json(
        { ok: false, message: "Rejected reservation cannot be cancelled." },
        { status: 400 }
      );
    }

    let cancellationSmsSentAt = reservation.cancellation_sms_sent_at;

    if (!cancellationSmsSentAt) {
      // Redesign 2026-11: SMS removed — the guest is notified by e-mail only (once).
      if (reservation.guest_email) {
        try {
          await sendTokamaEmail({
            to: reservation.guest_email,
            ...buildCancellationEmail({
              locale: reservation.locale === "en" ? "en" : "pl",
              guestName: reservation.guest_name,
              publicCode: reservation.public_code,
              checkin: reservation.checkin,
              checkout: reservation.checkout,
            }),
          });
        } catch (emailError) {
          console.error("[tokama] cancellation e-mail failed", emailError instanceof Error ? emailError.message : emailError);
        }
      }
      cancellationSmsSentAt = new Date().toISOString();
    }

    const { data: updatedReservation, error: updateError } = await supabase
      .from("tokama_reservations")
      .update({
        status: "cancelled",
        gate_code_sms_send_at: null,
        cancellation_sms_sent_at: cancellationSmsSentAt,
      })
      .eq("id", reservationId)
      .select("*")
      .single();

    if (updateError || !updatedReservation) {
      return NextResponse.json(
        { ok: false, message: updateError?.message || "Reservation update failed." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      reservation: updatedReservation,
      smsSent: true,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "Unknown cancel error.",
      },
      { status: 500 }
    );
  }
}
