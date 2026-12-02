import { NextRequest, NextResponse } from "next/server";

const WOOCOMMERCE_API = process.env.WOOCOMMERCE_STORE_API_URL;

const NO_STORE = { "Cache-Control": "no-store" };

function error(status: number, code: string, message: string) {
  return NextResponse.json(
    { code, message, data: { status } },
    { status, headers: NO_STORE }
  );
}

// GET /api/orders/:orderId?key=...&billing_email=...
//
// Thin pass-through to the WooCommerce Store API order endpoint. WooCommerce
// itself decides who may read the order:
//   - registered customer's order -> the Authorization (Bearer) user must own it
//   - guest order                  -> a matching order key AND billing email
// Nothing is cached. Only the Bearer header and allow-listed WordPress
// cookies are forwarded; no order data, keys, emails or tokens are logged.
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ orderId: string }> }
) {
  const { orderId } = await context.params;

  if (!/^\d{1,12}$/.test(orderId)) {
    return error(400, "invalid_order_id", "Invalid order number.");
  }

  if (!WOOCOMMERCE_API) {
    return error(500, "not_configured", "Order service is not configured.");
  }

  const search = new URLSearchParams();
  const key = request.nextUrl.searchParams.get("key");
  const billingEmail = request.nextUrl.searchParams.get("billing_email");

  if (key) {
    if (!/^[\w-]{1,100}$/.test(key)) {
      return error(401, "woocommerce_rest_invalid_order", "Invalid order ID or key provided.");
    }
    search.set("key", key);
  }

  if (billingEmail) {
    if (billingEmail.length > 254) {
      return error(401, "woocommerce_rest_invalid_billing_email", "Invalid billing email provided.");
    }
    search.set("billing_email", billingEmail);
  }

  const headers = new Headers({ Accept: "application/json" });

  // 1) The app's own login: a Bearer token that WooCommerce validates.
  const authorization = request.headers.get("Authorization");
  const hasBearer = !!authorization && /^Bearer\s+\S+$/i.test(authorization);
  if (hasBearer) {
    headers.set("Authorization", authorization as string);
  }

  // 2) WordPress login/session cookies, only if they ever reach this server
  // (they do not unless WordPress shares its cookie domain with this app).
  // Strict allow-list: every other cookie is dropped, and no cookie value is
  // ever logged or sent to the browser.
  const forwardedCookies = request.cookies
    .getAll()
    .filter(({ name }) =>
      /^(wordpress_logged_in_|wp_woocommerce_session_)[\w-]*$/.test(name)
    );
  const hasLoggedInCookie = forwardedCookies.some(({ name }) =>
    name.startsWith("wordpress_logged_in_")
  );
  const hasSessionCookie = forwardedCookies.some(({ name }) =>
    name.startsWith("wp_woocommerce_session_")
  );
  if (forwardedCookies.length > 0) {
    headers.set(
      "Cookie",
      forwardedCookies.map(({ name, value }) => `${name}=${value}`).join("; ")
    );
  }

  const authPath = hasBearer
    ? "bearer"
    : hasLoggedInCookie
    ? "wordpress-cookie"
    : key
    ? "guest-credentials"
    : "none";

  try {
    const query = search.toString();
    const response = await fetch(
      `${WOOCOMMERCE_API}/order/${orderId}${query ? `?${query}` : ""}`,
      { method: "GET", headers, cache: "no-store" }
    );

    const text = await response.text();
    let data: unknown = {};

    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { message: "Unexpected response from the order service." };
      }
    }

    // Structured, non-sensitive debug line (no keys, emails, cookies, tokens).
    console.debug("[orders proxy]", {
      authPath,
      hasLoggedInCookie,
      hasSessionCookie,
      hasKey: !!key,
      hasBillingEmail: !!billingEmail,
      upstreamStatus: response.status,
      errorCode:
        response.ok || typeof data !== "object" || data === null
          ? undefined
          : (data as { code?: string }).code,
    });

    return NextResponse.json(data, { status: response.status, headers: NO_STORE });
  } catch {
    return error(502, "order_service_unavailable", "Unable to reach the order service.");
  }
}
