// Server-only helpers for the My Account orders API routes.
// WooCommerce REST credentials live in server environment variables and are
// never sent to the browser.

import { NextResponse } from "next/server";

// WooCommerce REST base: WORDPRESS_SITE_URL (+ /wp-json/wc/v3) or, if that is
// not set, the existing WOOCOMMERCE_V3_API_URL.
function getV3Url() {
  const siteUrl = process.env.WORDPRESS_SITE_URL?.trim();
  if (siteUrl) return `${siteUrl.replace(/\/$/, "")}/wp-json/wc/v3`;
  return (process.env.WOOCOMMERCE_V3_API_URL || "").trim().replace(/\/$/, "");
}

// Which required settings are absent (names only, never values).
function missingConfig() {
  const missing: string[] = [];
  if (!getV3Url()) missing.push("WORDPRESS_SITE_URL (or WOOCOMMERCE_V3_API_URL)");
  if (!process.env.WOOCOMMERCE_CONSUMER_KEY?.trim()) missing.push("WOOCOMMERCE_CONSUMER_KEY");
  if (!process.env.WOOCOMMERCE_CONSUMER_SECRET?.trim()) missing.push("WOOCOMMERCE_CONSUMER_SECRET");
  return missing;
}

const PROFILE_URL = process.env.NEXT_PUBLIC_WORDPRESS_API_URL
  ? `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL.replace(/\/$/, "")}/profile`
  : "";

export class AccountApiError extends Error {
  status: number;
  code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

// Statuses a customer should see. Draft/trash orders are never requested.
export const VISIBLE_STATUSES = [
  "pending",
  "processing",
  "on-hold",
  "completed",
  "cancelled",
  "refunded",
  "failed",
];

// Verifies the Bearer token with WordPress and returns the customer id.
// The id comes ONLY from this verified response, never from the browser.
export async function getVerifiedCustomerId(
  authorization: string | null
): Promise<number> {
  if (!authorization || !/^Bearer\s+\S+$/i.test(authorization)) {
    throw new AccountApiError(401, "not_authenticated", "Please log in.");
  }

  if (!PROFILE_URL) {
    throw new AccountApiError(500, "not_configured", "Account service is not configured.");
  }

  let response: Response;
  try {
    response = await fetch(PROFILE_URL, {
      headers: { Authorization: authorization, Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new AccountApiError(502, "profile_unreachable", "Unable to verify your login.");
  }

  const data = await response.json().catch(() => null);

  if (response.status === 401 || response.status === 403) {
    throw new AccountApiError(401, "invalid_token", "Your login has expired. Please sign in again.");
  }

  const id = Number(data?.user?.id);
  console.debug("[account orders] profile", {
    status: response.status,
    verified: response.ok && !!data?.success,
    hasCustomerId: Number.isInteger(id) && id > 0,
  });
  if (!response.ok || !data?.success || !Number.isInteger(id) || id <= 0) {
    throw new AccountApiError(502, "profile_failed", "Unable to verify your login.");
  }

  return id;
}

// Authenticated GET against the WooCommerce REST API (consumer key/secret).
export async function wooGet(
  path: string,
  params?: URLSearchParams
): Promise<{ data: unknown; headers: Headers }> {
  const missing = missingConfig();

  if (missing.length > 0) {
    console.error("[account orders] WooCommerce REST API is not configured; missing:", missing.join(", "));
    throw new AccountApiError(
      500,
      "not_configured",
      process.env.NODE_ENV === "production"
        ? "Orders are not available right now."
        : `Missing server environment variable(s): ${missing.join(", ")}. Add them to .env.local and restart the dev server.`
    );
  }

  const V3_URL = getV3Url();
  const key = process.env.WOOCOMMERCE_CONSUMER_KEY!.trim();
  const secret = process.env.WOOCOMMERCE_CONSUMER_SECRET!.trim();

  const query = params?.toString();
  let response: Response;
  try {
    response = await fetch(`${V3_URL}${path}${query ? `?${query}` : ""}`, {
      headers: {
        Accept: "application/json",
        Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new AccountApiError(502, "orders_unreachable", "Unable to reach the orders service.");
  }

  const wooBody = await response.text();
  let parsed: unknown = null;
  try {
    parsed = wooBody ? JSON.parse(wooBody) : null;
  } catch {
    // Non-JSON (for example an HTML page from a firewall).
  }

  // Safe diagnostics: statuses and error codes only, never credentials.
  console.debug("[account orders] WooCommerce", {
    path: path.replace(/\d+/g, ":id"),
    status: response.status,
    wooCode: !response.ok ? (parsed as { code?: string } | null)?.code : undefined,
    total: response.headers.get("x-wp-total"),
  });

  if (response.status === 404) {
    throw new AccountApiError(404, "order_not_found", "Order not found.");
  }

  if (response.status === 401 || response.status === 403) {
    throw new AccountApiError(
      502,
      "woocommerce_credentials_rejected",
      "WooCommerce rejected the API consumer key/secret (check they are correct and have Read permission)."
    );
  }

  if (!response.ok) {
    throw new AccountApiError(502, "woocommerce_error", "WooCommerce returned an error while loading orders.");
  }

  if (parsed === null) {
    throw new AccountApiError(502, "woocommerce_bad_response", "WooCommerce returned an unreadable response.");
  }

  return { data: parsed, headers: response.headers };
}

/* eslint-disable @typescript-eslint/no-explicit-any */

// Only the fields the account pages need; internal meta, IPs, tokens etc. from
// the raw WooCommerce order are not passed on.
const FULFILMENT_META = [
  "Delivery or Pickup",
  "Delivery Day",
  "Curbside Pickup Day",
  "Delivery Window",
  "Delivery Note",
];

export function toAccountOrder(order: any) {
  const lineItems = Array.isArray(order.line_items) ? order.line_items : [];

  return {
    id: order.id,
    number: String(order.number ?? order.id),
    status: order.status,
    date_created: order.date_created,
    currency: order.currency,
    currency_symbol: order.currency_symbol,
    total: order.total,
    discount_total: order.discount_total,
    shipping_total: order.shipping_total,
    total_tax: order.total_tax,
    // WooCommerce's order object has no subtotal field; it is the sum of the
    // line items' own pre-discount subtotals.
    subtotal: lineItems
      .reduce((sum: number, item: any) => sum + Number(item.subtotal || 0), 0)
      .toFixed(2),
    payment_method_title: order.payment_method_title || "",
    customer_note: order.customer_note || "",
    billing: order.billing || {},
    shipping: order.shipping || {},
    line_items: lineItems.map((item: any) => ({
      id: item.id,
      product_id: item.product_id,
      name: item.name,
      quantity: item.quantity,
      price: item.price,
      subtotal: item.subtotal,
      total: item.total,
      image: item.image?.src ? { src: item.image.src } : null,
    })),
    fulfilment: (Array.isArray(order.meta_data) ? order.meta_data : [])
      .filter((meta: any) => FULFILMENT_META.includes(meta?.key) && meta?.value)
      .map((meta: any) => ({ key: meta.key, value: String(meta.value) })),
  };
}

const NO_STORE = { "Cache-Control": "no-store" };

export function errorResponse(error: unknown) {
  if (error instanceof AccountApiError) {
    return NextResponse.json(
      { code: error.code, message: error.message },
      { status: error.status, headers: NO_STORE }
    );
  }
  console.error("[account orders] unexpected error");
  return NextResponse.json(
    { code: "server_error", message: "Something went wrong." },
    { status: 500, headers: NO_STORE }
  );
}
