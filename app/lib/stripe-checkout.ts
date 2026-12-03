// Helpers for paying with the WooCommerce Stripe gateway through the existing
// Store API checkout (processCheckout in cart-api.ts).

// The plugin's gateway id, and the PaymentMethod field it reads on the server.
export const STRIPE_GATEWAY_ID = "stripe";

export function buildStripePaymentData(paymentMethodId: string) {
  return [
    { key: "payment_method", value: STRIPE_GATEWAY_ID },
    { key: "wc-stripe-payment-method", value: paymentMethodId },
  ];
}

// When authentication (3D Secure) is needed the plugin returns a redirect_url
// ending in  #wc-stripe-confirm-pi:ORDER_ID:CLIENT_SECRET:NONCE  (pi = payment
// intent, si = setup intent).
export function parseStripeNextAction(redirectUrl?: string) {
  const match = redirectUrl?.match(
    /#wc-stripe-confirm-(pi|si):(\d+):([^:]+):([^:]+)$/
  );
  return match
    ? { kind: match[1] as "pi" | "si", orderId: Number(match[2]), clientSecret: match[3] }
    : null;
}

// Only WooCommerce's own order status counts as "paid".
const PAID_STATUSES = ["processing", "completed"];

export async function waitForPaidOrder(
  orderId: number,
  orderKey: string,
  billingEmail: string,
  attempts = 8,
  delayMs = 1500
): Promise<"paid" | "failed" | "unconfirmed"> {
  const authToken = localStorage.getItem("auth_token");
  const query = new URLSearchParams({ key: orderKey });
  if (billingEmail) query.set("billing_email", billingEmail);

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(`/api/orders/${orderId}?${query}`, {
        cache: "no-store",
        headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
      });
      const order = await response.json().catch(() => null);

      if (response.ok && order?.status) {
        if (PAID_STATUSES.includes(order.status)) return "paid";
        if (["failed", "cancelled"].includes(order.status)) return "failed";
      }
    } catch {
      // Network blip: try again.
    }

    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }

  return "unconfirmed";
}
