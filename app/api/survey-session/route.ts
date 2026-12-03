import { NextRequest, NextResponse } from "next/server";
import {
  getPublicOrigin,
  getWordPressOrigin,
  rewriteSetCookie,
} from "@/app/lib/wp-proxy";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const UPSTREAM_TIMEOUT_MS = 10000;

function fail(status: number, code: string, message: string) {
  return NextResponse.json(
    { ok: false, code, message },
    { status, headers: NO_STORE }
  );
}

// POST /api/survey-session
//
// Turns the customer's existing Bearer login into a first-party WordPress
// session for the embedded survey. The Bearer token is validated by WordPress
// itself (same check as the Store API); WordPress then issues its own auth
// cookies, which are returned to the browser scoped to /wp-survey/.
// No user id or email is ever accepted from the client, and no token or cookie
// value is logged.
export async function POST(request: NextRequest) {
  const wpOrigin = getWordPressOrigin();
  if (!wpOrigin) {
    console.error("[survey session] WordPress URL is not configured");
    return fail(500, "not_configured", "WordPress URL is not configured.");
  }

  // CSRF: a browser always sends Origin on cross-site POSTs. If present it must
  // be this app. (The Bearer header is also something a cross-site form cannot
  // set, so both checks apply.)
  const origin = request.headers.get("origin");
  if (
    origin &&
    origin !== getPublicOrigin(request.headers, request.nextUrl.origin)
  ) {
    return fail(403, "bad_origin", "Cross-site request refused.");
  }

  const authorization = request.headers.get("Authorization");
  if (!authorization || !/^Bearer\s+\S+$/i.test(authorization)) {
    return fail(401, "missing_token", "Login required.");
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${wpOrigin}/wp-json/custom/v1/survey-session`, {
      method: "POST",
      headers: { Authorization: authorization, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    console.error("[survey session] WordPress unreachable", {
      reason: timedOut ? "timeout" : error instanceof Error ? error.name : "unknown",
    });
    return timedOut
      ? fail(504, "wordpress_timeout", "WordPress did not respond in time.")
      : fail(502, "wordpress_unreachable", "Unable to reach WordPress.");
  }

  const text = await upstream.text();
  let body: { code?: string } = {};
  try {
    body = JSON.parse(text);
  } catch {
    // Non-JSON (e.g. an HTML page from ModSecurity or a cache layer).
  }

  const cookiesIssued = upstream.headers.getSetCookie().length;
  console.debug("[survey session]", {
    upstreamStatus: upstream.status,
    upstreamCode: body.code,
    cookiesIssued,
  });

  if (upstream.ok) {
    if (cookiesIssued === 0) {
      console.error("[survey session] WordPress returned 200 but set no cookies");
      return fail(502, "no_session_cookie", "WordPress did not issue a session.");
    }

    const response = NextResponse.json(
      { ok: true },
      { status: 200, headers: NO_STORE }
    );
    upstream.headers.getSetCookie().forEach((cookie) => {
      response.headers.append("Set-Cookie", rewriteSetCookie(cookie));
    });
    return response;
  }

  if (upstream.status === 401) {
    return fail(401, body.code || "invalid_token", "Your login has expired.");
  }

  if (upstream.status === 403) {
    return fail(403, body.code || "forbidden", "This account cannot open the survey session.");
  }

  if (upstream.status === 404 && body.code === "rest_no_route") {
    console.error(
      "[survey session] WordPress has no /custom/v1/survey-session route: install wordpress/survey-session-snippet.php"
    );
    return fail(
      501,
      "bridge_not_installed",
      "The WordPress survey session endpoint is not installed."
    );
  }

  if (upstream.status === 406) {
    console.error("[survey session] request blocked by a firewall (ModSecurity?)");
    return fail(502, "blocked_by_firewall", "WordPress rejected the request.");
  }

  console.error("[survey session] unexpected WordPress response", {
    status: upstream.status,
  });
  return fail(502, "unexpected_wordpress_response", "Unexpected response from WordPress.");
}
