const CART_API = "/api/cart";
const CART_TOKEN_KEY = "woocommerce_cart_token";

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
  body?: object
) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers["Cart-Token"] = token;
  }

  console.log(`[${endpoint}] Request Cart-Token:`, token);

  const response = await fetch(`${CART_API}/${endpoint}`, {
    method,
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
    cache: "no-store",
  });

  console.log(`[${endpoint}] Response Cart-Token:`,
  response.headers.get("Cart-Token")
);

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
export async function mergeGuestCart(
  guestToken: string,
  customerToken: string
) {
  const guestResult = await fetchCartWithToken(
    "cart",
    "GET",
    guestToken
  );

  const guestItems = guestResult.data.items || [];

  const customerResult = await fetchCartWithToken(
    "cart",
    "GET",
    customerToken
  );

  let activeToken = customerResult.token || customerToken;

  for (const item of guestItems) {
    const result = await fetchCartWithToken(
      "cart/add-item",
      "POST",
      activeToken,
      {
        id: item.id,
        quantity: item.quantity,
        ...(item.variation?.length
          ? { variation: item.variation }
          : {}),
      }
    );

    activeToken = result.token || activeToken;
  }

  localStorage.setItem(CART_TOKEN_KEY, activeToken);
}

// Normal cart operations.
export async function cartRequest(
  endpoint = "cart",
  method = "GET",
  body?: object
) {
  const token = await ensureCartToken();

  const result = await fetchCartWithToken(
    endpoint,
    method,
    token,
    body
  );

  if (result.token) {
    localStorage.setItem(CART_TOKEN_KEY, result.token);
  }

  return result.data;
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

export async function processCheckout(
  checkoutData: WooCommerceCheckoutRequest
) {
  return cartRequest("checkout", "POST", checkoutData);
}
