import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { sendTokamaEmail } from "@/lib/tokamaNotifications";
import { buildRejectionEmail, type RejectionReason } from "@/lib/tokama/emails/rejection";

type RouteContext = {
  params: Promise<{
    reservationId: string;
  }>;
};



function isRejectionReason(value: unknown): value is RejectionReason {
  return (
    value === "dates_unavailable" ||
    value === "capacity_unavailable" ||
    value === "minimum_stay" ||
    value === "private_event" ||
    value === "other"
  );
}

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

    const body = await request.json().catch(() => null);
    const reason: RejectionReason = isRejectionReason(body?.reason)
      ? body.reason
      : "other";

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
        "id, status, locale, checkin, checkout, guest_name, guest_phone, guest_email, rejection_sms_sent_at"
      )
      .eq("id", reservationId)
      .single();

    if (reservationError || !reservation) {
      return NextResponse.json(
        { ok: false, message: "Reservation not found." },
        { status: 404 }
      );
    }

    if (reservation.status !== "requested") {
      return NextResponse.json(
        { ok: false, message: "Only requested reservations can be rejected." },
        { status: 400 }
      );
    }

    if (!reservation.guest_email) {
      return NextResponse.json(
        { ok: false, message: "Brak adresu e-mail gościa." },
        { status: 400 }
      );
    }

    let rejectionSmsSentAt = reservation.rejection_sms_sent_at;
    const notificationChannel = "email" as const;

    if (!rejectionSmsSentAt) {
      // Redesign 2026-11: SMS removed — the guest is told by e-mail.
      const email=buildRejectionEmail({locale:reservation.locale||"pl",guestName:reservation.guest_name||"",checkin:reservation.checkin,checkout:reservation.checkout,reason});
      await sendTokamaEmail({to:reservation.guest_email,...email});

      rejectionSmsSentAt = new Date().toISOString();
    }

    const { data: updatedReservation, error: updateError } = await supabase
      .from("tokama_reservations")
      .update({
        status: "rejected",
        rejection_reason: reason,
        rejection_sms_sent_at: rejectionSmsSentAt,
      })
      .eq("id", reservationId)
      .select("*")
      .single();

    if (updateError || !updatedReservation) {
      return NextResponse.json(
        {
          ok: false,
          message: updateError?.message || "Reservation update failed.",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      reservation: updatedReservation,
      notificationChannel,
      reason,
    });
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "Unknown reject error.",
      },
      { status: 500 }
    );
  }
}
