import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { decideOldHost } from "./server/old-host";

export function proxy(request: NextRequest) {
  const decision = decideOldHost({
    host: request.headers.get("x-forwarded-host") || request.headers.get("host"),
    method: request.method,
    pathAndQuery: request.nextUrl.pathname + request.nextUrl.search,
    fromBrowser: request.headers.has("sec-fetch-mode"),
  });
  if (decision.kind === "redirect") return NextResponse.redirect(decision.location, decision.status);
  if (decision.kind === "moved") return NextResponse.json(decision.body, { status: decision.status });
  return NextResponse.next();
}
