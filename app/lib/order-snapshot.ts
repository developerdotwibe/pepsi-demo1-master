// WooCommerce's Store API order endpoint does not return the order date,
// payment method, customer note or billing email for a guest that only has the
// order key, so the details known at checkout time are kept for this tab only
// (sessionStorage: survives refresh, cleared when the tab closes, never in the
// URL). The order page works without it and just hides what it cannot show.
export interface OrderSnapshot {
  email?: string;
  customerNote?: string;
  paymentMethod?: string;
  placedAt?: string;
}

const storageKey = (orderId: number | string) => `order_confirmation_${orderId}`;

export function saveOrderSnapshot(orderId: number | string, snapshot: OrderSnapshot) {
  try {
    sessionStorage.setItem(storageKey(orderId), JSON.stringify(snapshot));
  } catch {
    // Storage can be unavailable (private mode); the page still works.
  }
}

export function loadOrderSnapshot(orderId: number | string): OrderSnapshot {
  try {
    const raw = sessionStorage.getItem(storageKey(orderId));
    return raw ? (JSON.parse(raw) as OrderSnapshot) : {};
  } catch {
    return {};
  }
}
