const CART_API = "/api/cart";
const CART_TOKEN_KEY = "woocommerce_cart_token";
const AUTH_TOKEN_KEY = "auth_token";

// All cart/checkout calls run one at a time so a stale response can never
// overwrite a newer Cart-Token (e.g. CartProvider refresh vs. checkout).
let requestQueue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = requestQueue.then(task, task);
  requestQueue = run.catch(() => undefined);
  return run;
}

// A WooCommerce customer Cart-Token is a JWT whose user_id is numeric;
// guest tokens use a non-numeric session id. Payload only, never logged.
export function isCustomerCartToken(token: string | null) {
  if (!token) return false;
  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))
    );
    return /^\d+$/.test(String(payload?.user_id ?? ""));
  } catch {
    return false;
  }
}

class WooCommerceApiError extends Error {
  status: number;
  code?: string;
  data: any;

  constructor(message: string, status: number, data: any) {
    super(message);
    this.name = "WooCommerceApiError";
    this.status = status;
    this.code = data?.code;
    this.data = data;
  }
}

async function fetchCartWithToken(
  endpoint: string,
  method: string,
  token?: string,
  body?: object,
  useAuth = true
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers["Cart-Token"] = token;
  }

  // Authenticate the Store API request as the logged-in customer so
  // WooCommerce attaches the order to their customer ID.
  const authToken =
    useAuth && typeof window !== "undefined"
      ? localStorage.getItem(AUTH_TOKEN_KEY)
      : null;

  if (authToken) {
    headers["Authorization"] = `Bearer ${authToken}`;
  }

  console.debug(
    `[cart-api] ${method} ${endpoint} cartToken=${!!token} auth=${!!authToken}`
  );

  const response = await fetch(`${CART_API}/${endpoint}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
  });

  const text = await response.text();

  let data: any = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  const updatedToken = response.headers.get("Cart-Token") || token || null;

  if (!response.ok) {
    throw new WooCommerceApiError(
      data.message || "Unable to process cart request.",
      response.status,
      data
    );
  }

  return {
    data,
    token: updatedToken,
  };
}

// Create a guest cart token if one doesn't exist.
export async function ensureCartToken() {
  let token = localStorage.getItem(CART_TOKEN_KEY);

  if (token) return token;

  const result = await fetchCartWithToken("cart", "GET");

  if (!result.token) {
    throw new Error("Unable to initialize guest cart.");
  }

  localStorage.setItem(CART_TOKEN_KEY, result.token);

  return result.token;
}

// Always obtain the customer cart token after login.
export async function initializeCustomerCart(authToken: string) {
  const response = await fetch(
    `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/cart-session`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${authToken}`,
      },
      cache: "no-store",
    }
  );

  const data = await response.json();

  if (!response.ok || !data.success || !data.cart_token) {
    throw new Error(data.message || "Unable to initialize customer cart.");
  }

  return data.cart_token as string;
}

// Merge guest products into the existing customer cart.
export function mergeGuestCart(guestToken: string, customerToken: string) {
  return enqueue(async () => {
    // The customer token is the active token from now on, even if merging fails.
    localStorage.setItem(CART_TOKEN_KEY, customerToken);

    // Read the guest cart without the customer's Authorization header.
    const guestResult = await fetchCartWithToken(
      "cart",
      "GET",
      guestToken,
      undefined,
      false
    );

    const guestItems = guestResult.data.items || [];

    const customerResult = await fetchCartWithToken(
      "cart",
      "GET",
      customerToken
    );

    let activeToken = customerResult.token || customerToken;
    localStorage.setItem(CART_TOKEN_KEY, activeToken);

    for (const item of guestItems) {
      const result = await fetchCartWithToken(
        "cart/add-item",
        "POST",
        activeToken,
        {
          id: item.id,
          quantity: item.quantity,
          ...(item.variation?.length ? { variation: item.variation } : {}),
        }
      );

      activeToken = result.token || activeToken;
      localStorage.setItem(CART_TOKEN_KEY, activeToken);
    }
  });
}

// Normal cart operations.
// Runs one request with the latest Cart-Token. Must only be called from
// inside the queue (never from another queued task's callee that re-enqueues).
async function runCartRequest(
  endpoint: string,
  method: string,
  body?: object
) {
  const token = await ensureCartToken();

  const result = await fetchCartWithToken(endpoint, method, token, body);

  if (result.token) {
    localStorage.setItem(CART_TOKEN_KEY, result.token);
  }

  await assertCustomerOrder(endpoint, method, result.data);

  return result.data;
}

export function cartRequest(
  endpoint = "cart",
  method = "GET",
  body?: object
) {
  return enqueue(() => runCartRequest(endpoint, method, body));
}

const LOGIN_NOT_VERIFIED_MESSAGE =
  "Your login could not be verified for checkout. Please log out and sign in again.";

// A logged-in customer must never silently fall back to a guest checkout.
// The check uses the customer_id WooCommerce itself reports for the draft
// order (backend-confirmed), not anything decoded on the frontend.
async function assertCustomerOrder(endpoint: string, method: string, data: any) {
  if (!endpoint.startsWith("checkout")) return;
  if (!localStorage.getItem(AUTH_TOKEN_KEY)) return;

  const customerId = data?.customer_id;
  // GET/PUT must positively confirm a customer; POST only needs "not guest".
  const verified =
    method === "POST"
      ? !(typeof customerId === "number" && customerId === 0)
      : typeof customerId === "number" && customerId > 0;

  if (verified) return;

  console.error(
    `[cart-api] ${method} ${endpoint}: backend did not confirm the logged-in customer (customer_id=${customerId})`
  );

  // Find out WHY: is the stored token still valid on WordPress itself?
  // (The profile endpoint validates the same Bearer token.)
  const profileUrl = process.env.NEXT_PUBLIC_WORDPRESS_API_URL
    ? `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/profile`
    : "";
  if (profileUrl) {
    try {
      const profile = await fetch(profileUrl, {
        headers: { Authorization: `Bearer ${localStorage.getItem(AUTH_TOKEN_KEY)}` },
        cache: "no-store",
      });

      if (profile.status === 401 || profile.status === 403) {
        // Expired, replaced by a newer login elsewhere, or revoked.
        console.error("[cart-api] diagnosis: the login token is no longer valid on WordPress (expired or replaced).");
        localStorage.removeItem(AUTH_TOKEN_KEY);
        throw new Error("Your login has expired. Please sign in again.");
      }

      if (profile.ok) {
        console.error(
          "[cart-api] diagnosis: the token IS valid on WordPress, but the Store API did not apply it. The determine_current_user hook for /wc/store/* is missing or not matching this request."
        );
      }
    } catch (diagnosisError) {
      if (diagnosisError instanceof Error && diagnosisError.message.startsWith("Your login has expired")) {
        throw diagnosisError;
      }
      // Network problem while diagnosing: fall through to the generic message.
    }
  }

  throw new Error(LOGIN_NOT_VERIFIED_MESSAGE);
}

export interface WooCommerceCheckoutRequest {
  billing_address: {
    first_name: string;
    last_name: string;
    company?: string;
    address_1: string;
    address_2?: string;
    city: string;
    state: string;
    postcode: string;
    country: string;
    email: string;
    phone: string;
  };

  shipping_address: {
    first_name: string;
    last_name: string;
    company?: string;
    address_1: string;
    address_2?: string;
    city: string;
    state: string;
    postcode: string;
    country: string;
    phone?: string;
  };

  customer_note?: string;
  extensions?: Record<string, Record<string, string>>;
  payment_method: string;
  payment_data: Array<{
    key: string;
    value: string;
  }>;
  expected_total?: string;
}

export interface WooCommerceCheckoutUpdateRequest {
  payment_method?: string;
  order_notes?: string;
  billing_address?: WooCommerceCheckoutRequest["billing_address"];
  shipping_address?: WooCommerceCheckoutRequest["shipping_address"];
  extensions?: Record<string, Record<string, string>>;
  additional_fields?: Record<string, string | boolean | number>;
}

// Update checkout details before placing the order.
export async function updateCheckout(
  checkoutData: WooCommerceCheckoutUpdateRequest
) {
  return cartRequest(
    "checkout?__experimental_calc_totals=true",
    "PUT",
    checkoutData
  );
}

export function selectShippingRate(rateId: string, packageId = 0) {
  return cartRequest("cart/select-shipping-rate", "POST", {
    package_id: packageId,
    rate_id: rateId,
  });
}

// ---- Guest checkout helpers (the logged-in flow does not call these) ----

type AddressLike = Record<string, string | undefined> | undefined;

const norm = (value?: string) => (value || "").trim().toLowerCase();

// WooCommerce only applies a customer's address to the cart session through
// POST /cart/update-customer. PUT /checkout without a draft order returns the
// order's (empty) address and does NOT update the session, which is why guest
// shipping rates were calculated for an empty destination.
export function updateCustomerAddresses(
  billing: object,
  shipping: object
) {
  return cartRequest("cart/update-customer", "POST", {
    billing_address: billing,
    shipping_address: shipping,
  });
}

// Compare only the fields that decide shipping and are normalised the same
// way by WooCommerce (case-insensitive; postcode first 5 digits). Fields the
// customer left empty are not compared.
function addressMatches(applied: AddressLike, sent: AddressLike) {
  if (!applied || !sent) return false;

  const same = (key: string, length?: number) => {
    const wanted = norm(sent[key]);
    if (!wanted) return true;
    const got = norm(applied[key]);
    return length
      ? got.slice(0, length) === wanted.slice(0, length)
      : got === wanted;
  };

  return (
    same("address_1") && same("city") && same("state") && same("postcode", 5)
  );
}

// Authoritative source: the CART object (WC()->customer) returned by
// /cart/update-customer (or __experimentalCart). Top-level billing_address /
// shipping_address on a /checkout response come from the order and are empty
// until a draft order exists, so they are not used.
export function assertAddressesApplied(
  cartResponse: any,
  sentBilling: AddressLike,
  sentShipping: AddressLike
) {
  const cart = cartResponse?.__experimentalCart ?? cartResponse;
  const destination = cart?.shipping_rates?.[0]?.destination;

  const billingOk = addressMatches(cart?.billing_address, sentBilling);
  const shippingOk = addressMatches(cart?.shipping_address, sentShipping);
  // A missing destination is not a mismatch; an empty/different one is.
  const destinationOk = destination
    ? addressMatches(destination, sentShipping)
    : true;

  console.debug("[cart-api] guest address check", {
    billingApplied: billingOk,
    shippingApplied: shippingOk,
    destinationApplied: destinationOk,
    hasDestination: !!destination,
    sentState: sentShipping?.state,
    appliedState: cart?.shipping_address?.state || "",
  });

  if (!billingOk || !shippingOk || !destinationOk) {
    throw new Error(
      "WooCommerce did not apply your address. Please check it and try again."
    );
  }
}

// Guest: read the shipping rates WooCommerce really returned, pick the one
// with the required method_id (and its package), select it, then re-read the
// cart to confirm it is selected. Never invents or substitutes a rate.
export async function selectShippingRateByMethod(
  methodId: string,
  unavailableMessage: string
) {
  const cart = await cartRequest("cart");

  const packages: any[] = cart?.shipping_rates || [];

  console.debug(
    "[cart-api] guest shipping rates returned",
    packages.map((pkg) => ({
      package_id: pkg.package_id,
      rates: (pkg.shipping_rates || []).map((rate: any) => ({
        rate_id: rate.rate_id,
        method_id: rate.method_id,
        selected: rate.selected,
      })),
    }))
  );

  let packageId = 0;
  let rateId = "";

  for (const pkg of packages) {
    const found = (pkg.shipping_rates || []).find(
      (rate: any) => rate.method_id === methodId
    );
    if (found) {
      packageId = pkg.package_id ?? 0;
      rateId = found.rate_id;
      break;
    }
  }

  if (!rateId) {
    throw new Error(unavailableMessage);
  }

  console.debug("[cart-api] guest selecting shipping rate", { rateId, packageId });

  await selectShippingRate(rateId, packageId);

  const verify = await cartRequest("cart");
  const selected = (verify?.shipping_rates || [])
    .find((pkg: any) => pkg.package_id === packageId)
    ?.shipping_rates?.find((rate: any) => rate.rate_id === rateId)?.selected;

  if (!selected) {
    throw new Error("Shipping method could not be selected. Please try again.");
  }

  return { rateId, packageId };
}

export function processCheckout(checkoutData: WooCommerceCheckoutRequest) {
  return enqueue(async () => {
    // Logged in: ask WooCommerce who the draft order belongs to BEFORE the
    // order is placed. Throws (and the POST is never sent) unless the backend
    // reports a real customer_id. Same queue slot, so the Cart-Token cannot
    // change between this check and the POST.
    if (localStorage.getItem(AUTH_TOKEN_KEY)) {
      await runCartRequest("checkout", "GET");
    }

    return runCartRequest("checkout", "POST", checkoutData);
  });
}
