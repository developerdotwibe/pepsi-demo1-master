// Shared helpers for the same-origin WordPress survey proxy.
//
// The survey page is served through this app at /wp-survey/... so that the
// WordPress session cookies live on THIS origin (first-party) and are sent with
// every Survey Maker AJAX request made by the page inside the iframe.

export const PROXY_PREFIX = "/wp-survey";

// Only these WordPress paths are reachable through the proxy. Everything else
// (wp-login.php, the rest of wp-admin, xmlrpc.php, ...) is refused, so the
// proxy cannot be used to reach the WordPress admin area.
const ALLOWED_PATHS = [
  /^\/survey-page(\/|$)/,
  /^\/wp-admin\/admin-ajax\.php$/,
  /^\/wp-content\/(plugins|themes|uploads)\//,
  /^\/wp-includes\//,
];

export const isAllowedPath = (path: string) =>
  !path.includes("..") && ALLOWED_PATHS.some((pattern) => pattern.test(path));

export function getWordPressOrigin(): string | null {
  const configured =
    process.env.WORDPRESS_SITE_URL || process.env.WOOCOMMERCE_STORE_API_URL;
  if (!configured) return null;
  try {
    return new URL(configured).origin;
  } catch {
    return null;
  }
}

// Only WordPress/WooCommerce/Survey Maker cookies are sent upstream; any other
// cookie on this origin never reaches WordPress.
const FORWARDED_COOKIE = /^(wordpress_|wp-|wp_|woocommerce_|ays|PHPSESSID)/i;

export function filterCookieHeader(cookieHeader: string | null): string {
  if (!cookieHeader) return "";
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter((part) => FORWARDED_COOKIE.test(part))
    .join("; ");
}

// Public origin of this app as the browser sees it.
export function getPublicOrigin(headers: Headers, fallback: string): string {
  const host = headers.get("x-forwarded-host") || headers.get("host");
  if (!host) return fallback;
  const proto =
    headers.get("x-forwarded-proto")?.split(",")[0].trim() ||
    (/^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https");
  return `${proto}://${host}`;
}

// Rewrites absolute WordPress URLs in text responses to the proxy, including
// the JSON-escaped (https:\/\/host) form used in inline script data such as
// the Survey Maker AJAX URL.
export function rewriteBody(
  body: string,
  wpOrigin: string,
  publicOrigin: string
): string {
  const wpHost = new URL(wpOrigin).host;
  const target = `${publicOrigin}${PROXY_PREFIX}`;
  const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const host = escapeRe(wpHost);

  return body
    .replace(new RegExp(`https?:\\\\/\\\\/${host}`, "gi"), () =>
      target.replace(/\//g, "\\/")
    )
    .replace(new RegExp(`(https?:)?//${host}`, "gi"), () => target);
}

export function rewriteLocation(location: string, wpOrigin: string): string {
  try {
    const url = new URL(location, wpOrigin);
    if (url.origin !== wpOrigin) return location;
    return `${PROXY_PREFIX}${url.pathname}${url.search}`;
  } catch {
    return location;
  }
}

// Turns a WordPress Set-Cookie into a first-party cookie for this app:
//   - Domain is dropped (host-only on this origin)
//   - Path is moved under the proxy prefix, e.g. /wp-admin -> /wp-survey/wp-admin,
//     so the browser still sends the wp-admin-scoped auth cookie to
//     /wp-survey/wp-admin/admin-ajax.php and nothing leaks to the rest of the app.
export function rewriteSetCookie(cookie: string): string {
  const [pair, ...attributes] = cookie.split(";").map((part) => part.trim());
  const kept: string[] = [pair];
  let hasPath = false;

  for (const attribute of attributes) {
    const lower = attribute.toLowerCase();
    if (lower.startsWith("domain=")) continue;
    if (lower.startsWith("path=")) {
      const path = attribute.slice(5) || "/";
      kept.push(`Path=${PROXY_PREFIX}${path === "/" ? "/" : path}`);
      hasPath = true;
      continue;
    }
    kept.push(attribute);
  }

  if (!hasPath) kept.push(`Path=${PROXY_PREFIX}/`);
  return kept.join("; ");
}
