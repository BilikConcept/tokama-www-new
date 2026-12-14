import { NextResponse, type NextRequest } from "next/server";

// Local "production data, preview only" mode. Off unless TOKAMA_READ_ONLY=1 (never set on Vercel).
const READ_ONLY = process.env.TOKAMA_READ_ONLY === "1";
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
// Paths that change data or notify people even on GET.
const BLOCKED_PREFIXES = ["/api/tokama-cron", "/api/tokama-payments", "/api/tokama-webhooks", "/kanzan/realizacja"];

export function proxy(request: NextRequest) {
  if (!READ_ONLY) return NextResponse.next();
  const { pathname } = request.nextUrl;
  const blockedPath = BLOCKED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
  if (blockedPath || !SAFE_METHODS.has(request.method)) {
    return NextResponse.json(
      { ok: false, message: "Tryb tylko do podglądu — zapis i wysyłka są zablokowane.", code: "READ_ONLY" },
      { status: 403 },
    );
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/api/:path*", "/kanzan/:path*", "/((?!_next/|favicon|.*\\.(?:png|jpg|jpeg|gif|svg|webp|mp4|mov|ico|css|js|woff2?)$).*)"],
};
