import { NextRequest, NextResponse } from "next/server";
import {
  filterCookieHeader,
  getPublicOrigin,
  getWordPressOrigin,
  isAllowedPath,
  PROXY_PREFIX,
  rewriteBody,
  rewriteLocation,
  rewriteSetCookie,
} from "@/app/lib/wp-proxy";

// Same-origin reverse proxy to WordPress for the embedded Survey Maker survey:
//   /wp-survey/survey-page/               -> https://<wp>/survey-page/
//   /wp-survey/wp-admin/admin-ajax.php    -> https://<wp>/wp-admin/admin-ajax.php
// WordPress cookies are first-party on this origin, so the survey's AJAX calls
// carry the logged-in session and WordPress can identify the user itself.
export const dynamic = "force-dynamic";

const TEXT_TYPES = /^(text\/html|application\/json|application\/xml|text\/xml)/i;

async function handle(
  request: NextRequest,
  context: { params: Promise<{ path?: string[] }> }
) {
  const wpOrigin = getWordPressOrigin();
  if (!wpOrigin) {
    return new NextResponse("Survey proxy is not configured.", { status: 500 });
  }

  // Use the real request path (not the catch-all params) so WordPress keeps
  // its trailing slash, e.g. /survey-page/.
  await context.params;
  let wpPath = request.nextUrl.pathname.slice(PROXY_PREFIX.length) || "/";
  try {
    wpPath = decodeURI(wpPath);
  } catch {
    return new NextResponse("Bad request.", { status: 400 });
  }

  if (!isAllowedPath(wpPath)) {
    return new NextResponse("Not found.", { status: 404 });
  }

  if (!["GET", "HEAD", "POST"].includes(request.method)) {
    return new NextResponse("Method not allowed.", { status: 405 });
  }

  const headers = new Headers({
    Accept: request.headers.get("accept") || "*/*",
    "Accept-Language": request.headers.get("accept-language") || "en",
    "Accept-Encoding": "identity",
    "User-Agent": request.headers.get("user-agent") || "Mozilla/5.0",
  });

  const cookie = filterCookieHeader(request.headers.get("cookie"));
  if (cookie) headers.set("Cookie", cookie);

  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) headers.set("X-Forwarded-For", forwardedFor);

  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);

  // WordPress sees the request as coming from its own site.
  headers.set("Origin", wpOrigin);
  headers.set("Referer", `${wpOrigin}/survey-page/`);

  const body =
    request.method === "POST" ? await request.arrayBuffer() : undefined;

  let upstream: Response;
  try {
    upstream = await fetch(`${wpOrigin}${wpPath}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      body,
      redirect: "manual",
      cache: "no-store",
    });
  } catch {
    return new NextResponse("Unable to reach the survey service.", {
      status: 502,
    });
  }

  const publicOrigin = getPublicOrigin(request.headers, request.nextUrl.origin);
  const responseHeaders = new Headers();
  const upstreamType = upstream.headers.get("content-type") || "";

  if (upstreamType) responseHeaders.set("Content-Type", upstreamType);

  const location = upstream.headers.get("location");
  if (location) responseHeaders.set("Location", rewriteLocation(location, wpOrigin));

  // Static assets may be cached; HTML and AJAX (user-specific) never are.
  const isAsset = /^\/(wp-content|wp-includes)\//.test(wpPath);
  responseHeaders.set(
    "Cache-Control",
    isAsset
      ? upstream.headers.get("cache-control") || "public, max-age=3600"
      : "no-store"
  );

  upstream.headers.getSetCookie().forEach((setCookie) => {
    responseHeaders.append("Set-Cookie", rewriteSetCookie(setCookie));
  });

  if (request.method === "HEAD" || upstream.status === 204 || upstream.status === 304) {
    return new NextResponse(null, { status: upstream.status, headers: responseHeaders });
  }

  // Redirects have no body worth proxying.
  if (upstream.status >= 300 && upstream.status < 400) {
    return new NextResponse(null, { status: upstream.status, headers: responseHeaders });
  }

  if (TEXT_TYPES.test(upstreamType)) {
    const text = rewriteBody(await upstream.text(), wpOrigin, publicOrigin);
    return new NextResponse(text, { status: upstream.status, headers: responseHeaders });
  }

  return new NextResponse(await upstream.arrayBuffer(), {
    status: upstream.status,
    headers: responseHeaders,
  });
}

export const GET = handle;
export const POST = handle;
export const HEAD = handle;
