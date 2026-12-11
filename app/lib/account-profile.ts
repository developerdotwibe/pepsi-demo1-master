// Shared client helpers for the My Account address pages.
// Same conventions as LoginForm: WordPress custom API + Bearer auth_token.

const WORDPRESS_API = process.env.NEXT_PUBLIC_WORDPRESS_API_URL;

export interface WcAddress {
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

export interface AccountUser {
  id: number;
  username: string;
  email: string;
  name: string;
  first_name?: string;
  last_name?: string;
  display_name?: string;
  billing?: WcAddress;
  shipping?: WcAddress;
}

export interface FieldConfig {
  type?: string;
  label?: string;
  required?: boolean;
  placeholder?: string;
  options?: Record<string, string>;
}

export interface CheckoutFieldsConfig {
  billing?: Record<string, FieldConfig>;
  shipping?: Record<string, FieldConfig>;
  billing_states?: Record<string, string>;
}

export class AccountApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export const getAuthToken = () => localStorage.getItem("auth_token");

// GET /profile (the same call the My Account dashboard makes).
export async function fetchProfile(signal?: AbortSignal): Promise<AccountUser> {
  const token = getAuthToken();
  if (!token) throw new AccountApiError("Please log in to manage your addresses.", 401);

  const response = await fetch(`${WORDPRESS_API}/profile`, {
    method: "GET",
    signal,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || !data?.success || !data.user) {
    throw new AccountApiError(
      "You've been signed out. Please sign in again to continue.",
      response.status === 401 || response.status === 403 ? 401 : response.status || 500
    );
  }

  return data.user as AccountUser;
}

export async function fetchCheckoutFields(signal?: AbortSignal): Promise<CheckoutFieldsConfig> {
  const response = await fetch(`${WORDPRESS_API}/checkout-fields`, {
    signal,
    cache: "no-store",
  });
  const data = await response.json().catch(() => null);

  if (!response.ok || !data) {
    throw new AccountApiError("Unable to load the address form options.", response.status || 500);
  }

  return data as CheckoutFieldsConfig;
}

// POST /edit-billing or /edit-shipping with exactly the prefixed field names.
export async function saveAddress(
  kind: "billing" | "shipping",
  payload: Record<string, string>
) {
  const token = getAuthToken();
  if (!token) throw new AccountApiError("Please log in to save your address.", 401);

  const response = await fetch(`${WORDPRESS_API}/edit-${kind}`, {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);

  // A 2xx without an explicit success:false counts as saved.
  if (!response.ok || data?.success === false) {
    throw new AccountApiError(
      data?.message || "We could not save your address. Please try again.",
      response.status === 401 || response.status === 403 ? 401 : response.status || 500
    );
  }

  return data;
}

// POST /edit-account or /change-password (same Bearer convention as /profile).
export async function postAccountAction(
  endpoint: "edit-account" | "change-password",
  payload: Record<string, string>
) {
  const token = getAuthToken();
  if (!token) throw new AccountApiError("Please log in to update your account.", 401);

  const response = await fetch(`${WORDPRESS_API}/${endpoint}`, {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => null);

  if (!response.ok || data?.success === false) {
    throw new AccountApiError(
      data?.message || "We could not update your account. Please try again.",
      response.status === 401 || response.status === 403 ? 401 : response.status || 500
    );
  }

  return data as { success?: boolean; message?: string } | null;
}

export function countryName(code?: string) {
  if (!code) return "";
  try {
    return new Intl.DisplayNames("en", { type: "region" }).of(code) || code;
  } catch {
    return code;
  }
}

export function stateName(
  code: string | undefined,
  states: Record<string, string> | undefined
) {
  return (code && states?.[code]) || code || "";
}
