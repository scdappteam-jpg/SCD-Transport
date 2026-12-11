// The system moved from Render (scd-transport.onrender.com) to the VPS at
// scd-transport.co.th.  Render still runs the same code against the same
// shared database, and its saves are often refused as out of date, so people
// who kept the old link see "save failed".  Send them to the live address.
export const LIVE_ORIGIN = "https://scd-transport.co.th";

export type OldHostDecision =
  | { kind: "pass" }
  | { kind: "redirect"; location: string; status: 301 | 308 }
  | { kind: "moved"; status: 410; body: { error: string; code: string; location: string } };

export function isOldHost(host: string | null | undefined): boolean {
  const name = String(host || "").split(",")[0].trim().toLowerCase().replace(/:\d+$/, "");
  return name === "onrender.com" || name.endsWith(".onrender.com");
}

export function decideOldHost(input: {
  host: string | null | undefined;
  method: string;
  pathAndQuery: string;
  fromBrowser: boolean;
}): OldHostDecision {
  if (!isOldHost(input.host)) return { kind: "pass" };
  const path = input.pathAndQuery.startsWith("/") ? input.pathAndQuery : `/${input.pathAndQuery}`;
  const location = LIVE_ORIGIN + path;
  const method = input.method.toUpperCase();
  if (method === "GET" || method === "HEAD") return { kind: "redirect", location, status: 301 };
  // A page left open on the old address: say where to go instead of a
  // cross-site redirect the browser would block with no message.
  if (input.fromBrowser) {
    return {
      kind: "moved",
      status: 410,
      body: {
        error: "ระบบย้ายไปที่ scd-transport.co.th แล้ว กรุณาเปิดจากลิงก์ใหม่แล้วทำรายการอีกครั้ง",
        code: "MOVED_TO_LIVE_HOST",
        location: LIVE_ORIGIN,
      },
    };
  }
  // Webhooks and other servers: keep the method and body on the live host.
  return { kind: "redirect", location, status: 308 };
}
