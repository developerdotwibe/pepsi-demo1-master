// Client-side types and helpers for the My Account orders pages.

export interface AccountAddress {
  first_name?: string;
  last_name?: string;
  company?: string;
  address_1?: string;
  address_2?: string;
  city?: string;
  state?: string;
  postcode?: string;
  country?: string;
  email?: string;
  phone?: string;
}

export interface AccountOrderLine {
  id: number;
  product_id: number;
  name: string;
  quantity: number;
  price?: number | string;
  subtotal?: string;
  total: string;
  image: { src: string } | null;
}

export interface AccountOrder {
  id: number;
  number: string;
  status: string;
  date_created: string;
  currency: string;
  currency_symbol?: string;
  total: string;
  discount_total: string;
  shipping_total: string;
  total_tax: string;
  subtotal: string;
  payment_method_title: string;
  customer_note: string;
  billing: AccountAddress;
  shipping: AccountAddress;
  line_items: AccountOrderLine[];
  fulfilment: { key: string; value: string }[];
}

export interface AccountOrdersPage {
  orders: AccountOrder[];
  page: number;
  per_page: number;
  total: number;
  total_pages: number;
}

export class AccountOrdersError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Calls one of the /api/account/orders routes with the stored login token.
export async function fetchAccountApi<T>(path: string, signal?: AbortSignal): Promise<T> {
  const token = localStorage.getItem("auth_token");
  if (!token) throw new AccountOrdersError("Please log in to view your orders.", 401);

  const response = await fetch(path, {
    cache: "no-store",
    signal,
    headers: { Authorization: `Bearer ${token}` },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new AccountOrdersError(
      data?.message || "We could not load your orders. Please try again.",
      response.status
    );
  }

  return data as T;
}

export function formatMoney(value: string | number | undefined, order: AccountOrder) {
  const amount = Number(value ?? 0);
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: order.currency || "USD",
    }).format(amount);
  } catch {
    return `${order.currency_symbol || "$"}${amount.toFixed(2)}`;
  }
}

export function formatOrderDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

const STATUS_LABELS: Record<string, string> = {
  pending: "Pending payment",
  processing: "Processing",
  "on-hold": "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
  refunded: "Refunded",
  failed: "Failed",
};

export const statusLabel = (status: string) =>
  STATUS_LABELS[status] ||
  status.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

export function formatAddressLines(address: AccountAddress) {
  return [
    [address.first_name, address.last_name].filter(Boolean).join(" "),
    address.company,
    address.address_1,
    address.address_2,
    [address.city, address.state, address.postcode].filter(Boolean).join(", "),
    address.country,
  ].filter(Boolean) as string[];
}
