import { requireContentAdmin } from "@/lib/content-studio/auth";

export async function GET(request: Request) {
  const auth = await requireContentAdmin(request);
  if (!auth.ok) return auth.response;
  if (auth.role !== "owner" && auth.role !== "admin") {
    return Response.json({ message: "Lista subskrybentów jest dostępna dla administratorów." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const purpose = params.get("purpose");
  const page = Number(params.get("page") || 1);
  if ((purpose !== "newsletter" && purpose !== "christmas_launch") || !Number.isSafeInteger(page) || page < 1 || page > 100000) {
    return Response.json({ message: "Nieprawidłowy filtr listy." }, { status: 400 });
  }

  const offset = (page - 1) * 25;
  const { data, count, error } = await auth.supabase
    .from("tokama_subscriptions")
    .select("email,locale,subscribed_at", { count: "exact" })
    .eq("purpose", purpose)
    .order("subscribed_at", { ascending: false })
    .order("email")
    .range(offset, offset + 24);

  if (error) {
    console.error("TOKAMA subscription list:", error.code);
    return Response.json({ message: "Nie udało się wczytać zapisów." }, { status: 503 });
  }

  return Response.json({ data, total: count ?? 0 }, { headers: { "Cache-Control": "private, no-store" } });
}
