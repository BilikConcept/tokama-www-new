import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { explainUnavailableDiscount, findDiscountCode, normalizeDiscountCode } from "@/lib/tokama/discounts";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const code = normalizeDiscountCode(body?.code);

  if (!code) {
    return NextResponse.json(
      { ok: false, code: "INVALID_DISCOUNT_CODE", message: "Wpisz kod rabatowy." },
      { status: 400 }
    );
  }

  try {
    const discount = await findDiscountCode(getSupabaseAdmin(), code, body?.checkin);

    if (!discount) {
      const reason = await explainUnavailableDiscount(getSupabaseAdmin(), code, body?.checkin, body?.locale === "en" ? "en" : "pl").catch(() => null);
      return NextResponse.json(
        {
          ok: false,
          code: "INVALID_DISCOUNT_CODE",
          message: reason || "Kod jest nieprawidłowy, nieaktywny lub wygasł.",
        },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        discount: {
          code: discount.code,
          discountType: discount.discount_type === "amount" ? "amount" : "percent",
          discountPercent: discount.discount_type === "amount" ? 0 : Number(discount.discount_percent),
          discountAmountCents: discount.discount_type === "amount" ? Number(discount.discount_amount_cents || 0) : 0,
        },
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        message: error instanceof Error ? error.message : "Nie udało się sprawdzić kodu.",
      },
      { status: 500 }
    );
  }
}
