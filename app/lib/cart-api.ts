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

  assertCustomerOrder(endpoint, method, result.data);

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
function assertCustomerOrder(endpoint: string, method: string, data: any) {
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

export function selectShippingRate(rateId: string) {
  return cartRequest("cart/select-shipping-rate", "POST", {
    package_id: 0,
    rate_id: rateId,
  });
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
