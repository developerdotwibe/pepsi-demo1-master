"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  loadOrderSnapshot,
  saveOrderSnapshot,
  type OrderSnapshot,
} from "@/app/lib/order-snapshot";

interface OrderItem {
  key: string;
  id: number;
  name: string;
  permalink?: string;
  quantity: number;
  images?: { src: string; thumbnail?: string; alt?: string }[];
  totals: { line_subtotal: string; line_total: string };
}

interface OrderTotals {
  subtotal: string;
  total_discount: string;
  total_shipping: string | null;
  total_tax: string;
  total_price: string;
  currency_minor_unit?: number;
  currency_decimal_separator?: string;
  currency_thousand_separator?: string;
  currency_prefix?: string;
  currency_suffix?: string;
}

interface OrderAddress {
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

interface OrderCoupon {
  code: string;
  totals?: { total_discount?: string };
}

interface OrderData {
  id: number;
  order_number?: string;
  date_created?: string;
  payment_method?: string;
  payment_method_title?: string;
  status?: string;
  items: OrderItem[];
  coupons?: OrderCoupon[];
  totals: OrderTotals;
  billing_address?: OrderAddress;
  shipping_address?: OrderAddress;
}

type ViewState =
  | { kind: "loading" }
  | { kind: "ready"; order: OrderData }
  | { kind: "email"; wrongEmail: boolean }
  | { kind: "login" }
  | { kind: "unavailable"; status: string }
  | { kind: "error"; title: string; message: string };

const WAREHOUSE_ADDRESS = "Door #2, 1306 W. Anthony Dr., Champaign, IL 61821";

// Statuses that mean an order was really placed.
const PLACED_STATUSES = ["pending", "processing", "on-hold", "completed"];
// The order exists, but it is not something to present as a purchase.
const UNAVAILABLE_STATUSES = ["trash", "auto-draft", "checkout-draft"];

const formatStatus = (status?: string) =>
  status ? status.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) : "";

const formatAddress = (address: OrderAddress) =>
  [
    [address.first_name, address.last_name].filter(Boolean).join(" "),
    address.company,
    address.address_1,
    address.address_2,
    [address.city, address.state, address.postcode].filter(Boolean).join(", "),
    address.country,
  ].filter(Boolean);

const formatIsoDate = (value: string) => {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : value;
};

// Reads the text the checkout stores in customer_note, e.g.
//   Fulfilment: Warehouse Pickup
//   Requested date: 2026-12-11
//   Delivery instructions: ...
function parseFulfilment(note?: string) {
  if (!note) return null;

  const read = (label: string) =>
    note
      .split("\n")
      .find((line) => line.startsWith(`${label}:`))
      ?.slice(label.length + 1)
      .trim();

  const type = read("Fulfilment");
  if (!type) return null;

  const isPickup = /pick\s?up/i.test(type);

  return {
    isPickup,
    label: isPickup ? "Free Warehouse Pick Up" : "Free Home Delivery",
    date: read("Requested date"),
    instructions: read("Delivery instructions"),
  };
}

// Same-origin survey iframe. For a logged-in customer, WordPress first issues
// a session for the existing Bearer login (via /api/survey-session) so that
// Survey Maker records the real user; guests simply load the survey.
// Presentation only: dark Pepsi theme for the Survey Maker form inside the
// same-origin iframe. The plugin scopes its own colours with the container's
// #id, so the same id is used here (read at runtime) to take precedence.
// If the frame cannot be reached, the survey keeps its default look.
const buildSurveyCss = (id: string) => {
  const p = `html #${id}.ays-survey-container`;
  // Extra repeated classes raise specificity above the plugin's long selectors.
  const q = `${p}.ays-survey-container.ays-survey-container`;
  const btn = `${p} .ays-survey-section-buttons .ays-survey-section-button-container`;
  const btnInput = `${btn} .ays-survey-section-button-content .ays-survey-section-button`;
  const qTitle = `${p} .ays-survey-sections .ays-survey-question .ays-survey-question-header .ays-survey-question-header-content .ays-survey-question-title`;
  return [
    "html,body{background:transparent!important;font-family:Inter,sans-serif!important}",
    `${p} .ays-survey-form{counter-reset:survey-q}`,
    `${p} .ays-survey-section-header{background-color:#141524!important;border-radius:12px!important;border-top-color:#0000fe!important}`,
    `${p} .ays-survey-question{background-color:#141524!important;border:1px solid #262a4a!important;border-radius:16px!important;padding:24px!important;margin:0 0 16px 0!important;box-sizing:border-box!important;counter-increment:survey-q}`,
    `${p} .ays-survey-section-header,${p} .ays-survey-section-header *{color:#fff!important}`,
    // Survey header card: subtle gradient, thin blue accent bar, no white outline.
    `${q} .ays-survey-section-header{background:linear-gradient(135deg,#1a1d3d 0%,#141524 65%)!important;border:1px solid #262a4a!important;border-top:4px solid #0000fe!important;border-radius:16px!important;padding:24px 28px!important;margin:0 0 16px 0!important;box-shadow:none!important;box-sizing:border-box!important;overflow:hidden!important}`,
    `${q} .ays-survey-section-header .ays-survey-section-title,${q} .ays-survey-section-header .ays-survey-section-title *{color:#fff!important;font-size:26px!important;font-weight:700!important;line-height:1.25!important;letter-spacing:-0.01em!important;margin:0 0 8px 0!important}`,
    `${q} .ays-survey-section-header .ays-survey-section-desc,${q} .ays-survey-section-header .ays-survey-section-desc *{color:#b8bad0!important;font-size:15px!important;font-weight:400!important;line-height:1.6!important;margin:0!important}`,
    `${qTitle}{display:flex!important;align-items:flex-start!important;gap:12px!important;color:#fff!important;font-size:19px!important;font-weight:600!important;line-height:1.4!important}`,
    `${qTitle} p{color:#fff!important;font-size:19px!important;font-weight:600!important;line-height:1.4!important;margin:0!important}`,
    `${qTitle}::before{content:counter(survey-q)!important;flex:0 0 28px!important;width:28px!important;height:28px!important;border-radius:999px!important;background-color:#0a0f3a!important;border:1px solid #2f3bd6!important;color:#9aa0ff!important;font-size:13px!important;font-weight:600!important;display:inline-flex!important;align-items:center!important;justify-content:center!important;box-sizing:border-box!important}`,
    `${p} .ays-survey-question-text-message{color:#d6d9ec!important}`,
    `${p} .ays-survey-question-answers,${p} .ays-survey-question-answers-grid{margin-bottom:0!important;padding-bottom:0!important}`,
    `${p} .ays-survey-question-answers-grid{display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:12px!important;align-items:stretch!important;justify-items:stretch!important}`,
    `${p} .ays-survey-answer,${p} .ays-survey-answer-grid,${p} .ays-survey-answer-label,${p} .ays-survey-answer-label-grid{width:100%!important;max-width:none!important;margin:0!important;box-sizing:border-box!important}`,
    `${p} .ays-survey-answer{display:flex!important;align-items:center!important;gap:10px!important;min-height:52px!important;height:100%!important;padding:0 16px!important;margin:0!important;background-color:#0d0d17!important;border:1px solid #2a2a40!important;border-radius:12px!important;color:#dcdcec!important;font-size:16px!important;box-sizing:border-box!important;transition:border-color .15s ease,background-color .15s ease!important}`,
    `${p} .ays-survey-answer:hover{border-color:#3b46d8!important}`,
    `${p} .ays-survey-answer:has(input:checked){border-color:#2f3bd6!important;background-color:#0a0f3a!important;color:#fff!important}`,
    `${p} .ays-survey-answer-label{display:flex!important;align-items:center!important;flex:1 1 auto!important;min-height:50px!important;margin:0!important;cursor:pointer!important}`,
    `${p} .ays-survey-answer-label-content>span{color:inherit!important;font-size:16px!important}`,
    `${p} .ays-survey-answer:has(input:checked) .ays-survey-answer-label-content>span{color:#fff!important}`,
    `${p} .ays-survey-answer-label input[type="radio"]~.ays-survey-answer-label-content .ays-survey-answer-icon-content .ays-survey-answer-icon-content-2,${p} .ays-survey-answer-label input[type="checkbox"]~.ays-survey-answer-label-content .ays-survey-answer-icon-content .ays-survey-answer-icon-content-2{border-color:#9fb0ff!important}`,
    `${p} .ays-survey-answer-label input[type="radio"]:checked~.ays-survey-answer-label-content .ays-survey-answer-icon-content .ays-survey-answer-icon-content-2,${p} .ays-survey-answer-label input[type="checkbox"]:checked~.ays-survey-answer-label-content .ays-survey-answer-icon-content .ays-survey-answer-icon-content-2{border-color:#1f35ff!important}`,
    `${p} .ays-survey-answer-label input[type="radio"]~.ays-survey-answer-label-content .ays-survey-answer-icon-content .ays-survey-answer-icon-content-3,${p} .ays-survey-answer-label input[type="checkbox"]~.ays-survey-answer-label-content .ays-survey-answer-icon-content .ays-survey-answer-icon-content-3{background-color:#1f35ff!important;border-color:#1f35ff!important}`,
    `${p} .ays-survey-answer-label:hover .ays-survey-answer-icon-ink{background-color:rgba(31,53,255,.18)!important}`,
    `${p} input.ays-survey-input:not(.ays-survey-answer-other-input),${p} textarea.ays-survey-question-input{color:#fff!important;background-color:#0d0d17!important;border:1px solid #2b389f!important;border-radius:8px!important}`,
    // "Other:" tile: one row (label left, input fills the rest), same size as the other tiles.
    `${q} .ays-survey-answer.ays-survey-other-answer-container{grid-column:auto!important;display:flex!important;flex-direction:row!important;align-items:center!important;justify-content:flex-start!important;gap:12px!important;flex-wrap:nowrap!important;padding:8px 16px!important;min-height:52px!important;height:100%!important;width:100%!important;max-width:none!important;margin:0!important;text-align:left!important;box-sizing:border-box!important}`,
    `${q} .ays-survey-other-answer-container .ays-survey-answer-label-other{display:flex!important;flex:0 0 auto!important;width:auto!important;min-height:0!important;margin:0!important;padding:0!important;justify-content:flex-start!important;text-align:left!important}`,
    `${q} .ays-survey-other-answer-container .ays-survey-answer-label-content{justify-content:flex-start!important;text-align:left!important}`,
    `${q} .ays-survey-other-answer-container .ays-survey-answer-other-text{display:block!important;position:relative!important;flex:1 1 0!important;width:auto!important;min-width:0!important;margin:0!important;padding:0!important}`,
    `${q} .ays-survey-other-answer-container .ays-survey-answer-other-input{display:block!important;width:100%!important;height:36px!important;border-radius:8px!important;background-color:#141524!important;border:1px solid #2a2a40!important;color:#fff!important;padding:0 12px!important;margin:0!important;box-sizing:border-box!important}`,
    `${q} .ays-survey-other-answer-container .ays-survey-answer-other-input:focus{border-color:#1f35ff!important;outline:none!important}`,
    `${p} .ays-survey-input-underline,${p} .ays-survey-input-underline-animation{display:none!important}`,
    `${p} .ays-survey-answer-clear-selection-container.ays-survey-visibility-none{display:none!important}`,
    `${p} .ays-survey-answer-clear-selection-container{grid-column:1/-1!important;justify-self:end!important;margin-top:4px!important;margin-left:0!important;margin-right:0!important;text-align:initial!important}`,
    `${p} .ays-survey-answer-clear-selection-container .ays-survey-simple-button-container{margin-left:0!important;margin-right:0!important;text-align:initial!important}`,
    `${p} .ays-survey-answer-clear-selection-text{display:inline-flex!important;align-items:center!important;justify-content:center!important;color:#9fb0ff!important;background:transparent!important;border:1px solid #2a2a40!important;border-radius:999px!important;padding:8px 16px!important;min-height:36px!important;font-size:13px!important;line-height:1!important;box-sizing:border-box!important;cursor:pointer!important;text-decoration:none!important;transition:color .2s ease,border-color .2s ease,box-shadow .2s ease!important}`,
    `${p} .ays-survey-answer-clear-selection-text::before{content:"✕ "!important;white-space:pre!important}`,
    `${p} .ays-survey-answer-clear-selection-text:hover,${p} .ays-survey-answer-clear-selection-text:focus-visible{color:#ff5a66!important;border-color:#ff5a66!important}`,
    `${p} .ays-survey-answer-clear-selection-text:focus-visible{outline:none!important;box-shadow:0 0 0 3px rgba(255,90,102,.35)!important}`,
    `${p} .ays-survey-section-buttons{display:flex!important;justify-content:space-between!important;align-items:center!important;gap:12px!important;width:100%!important}`,
    `${btn}{background:transparent!important;border:none!important;box-shadow:none!important;border-radius:999px!important}`,
    `${btnInput},${btnInput}.ays-survey-next-button{background-color:#0000fe!important;color:#fff!important;border:1px solid transparent!important;border-radius:999px!important;min-height:48px!important;height:auto!important;padding:0 36px!important;font-size:16px!important;font-weight:600!important;line-height:1!important;box-sizing:border-box!important;cursor:pointer!important;transition:background-color .25s ease,border-color .25s ease,color .25s ease!important}`,
    `${btnInput}:hover,${btnInput}.ays-survey-next-button:hover{background-color:#1f35ff!important}`,
    `${btnInput}.ays-survey-prev-button{background-color:transparent!important;border:1px solid #2f3bd6!important;color:#c9ccff!important}`,
    `${btnInput}.ays-survey-prev-button:hover{background-color:rgba(47,59,214,.15)!important;border-color:#3b46d8!important;color:#fff!important}`,
    `${p} .ays-survey-thank-you-page,${p} .ays-survey-thank-you-page *{color:#fff!important}`,
    `${p} .lds-ellipsis[data-role="loader"] div{background-color:#9fb0ff!important}`,
    `@media (max-width:640px){${q} .ays-survey-section-header{padding:18px 18px!important}${q} .ays-survey-section-header .ays-survey-section-title,${q} .ays-survey-section-header .ays-survey-section-title *{font-size:21px!important}${q} .ays-survey-section-header .ays-survey-section-desc,${q} .ays-survey-section-header .ays-survey-section-desc *{font-size:14px!important}${p} .ays-survey-question{padding:16px!important}${p} .ays-survey-question-answers-grid{grid-template-columns:1fr!important}${p} .ays-survey-answer-clear-selection-container{justify-self:start!important}${btn}{flex:1 1 0!important}${btn} .ays-survey-section-button-content,${btnInput}{width:100%!important;padding-left:16px!important;padding-right:16px!important}}`,
  ].join("");
};

function SurveyFrame() {
  const [src, setSrc] = useState<string | null>(null);
  const observerRef = useRef<ResizeObserver | null>(null);

  useEffect(() => {
    let cancelled = false;
    const authToken = localStorage.getItem("auth_token");

    const start = async () => {
      if (authToken) {
        try {
          await fetch("/api/survey-session", {
            method: "POST",
            cache: "no-store",
            headers: { Authorization: `Bearer ${authToken}` },
          });
        } catch {
          // The survey still works as a guest if the session bridge fails.
        }
      }
      if (!cancelled) setSrc("/wp-survey/survey-page/");
    };

    start();
    return () => {
      cancelled = true;
      observerRef.current?.disconnect();
      observerRef.current = null;
    };
  }, []);

  if (!src) return <p>Loading survey...</p>;

  return (
    <iframe
      src={src}
      width="100%"
      height="750"
      scrolling="no"
      style={{ border: "none", overflow: "hidden" }}
      title="Customer Feedback Survey"
      onLoad={(event) => {
        try {
          const iframe = event.currentTarget;
          const doc = iframe.contentDocument;
          const win = iframe.contentWindow;
          const container = doc?.querySelector<HTMLElement>(".ays-survey-container");
          if (!doc || !win || !container?.id) return;
          if (!doc.getElementById("order-received-survey-style")) {
            const style = doc.createElement("style");
            style.id = "order-received-survey-style";
            style.textContent = buildSurveyCss(container.id);
            doc.body.appendChild(style);
          }
          // Measure the survey container itself (not documentElement.scrollHeight,
          // which never shrinks below the iframe's current height), so the frame
          // also gets shorter when the layout becomes more compact.
          const measure = () => {
            const rect = container.getBoundingClientRect();
            const bodyStyle = win.getComputedStyle(doc.body);
            const extra =
              (parseFloat(bodyStyle.paddingBottom) || 0) +
              (parseFloat(bodyStyle.marginBottom) || 0) +
              (parseFloat(win.getComputedStyle(container).marginBottom) || 0);
            return Math.ceil(rect.bottom + win.scrollY + extra);
          };
          const syncHeight = () => {
            const next = measure();
            const current = iframe.getBoundingClientRect().height;
            if (next > 0 && Math.abs(next - current) > 1) {
              iframe.style.height = `${next}px`;
            }
          };
          syncHeight();
          observerRef.current?.disconnect();
          if (typeof ResizeObserver !== "undefined") {
            const observer = new ResizeObserver(syncHeight);
            observer.observe(container);
            observer.observe(doc.body);
            observerRef.current = observer;
          }
        } catch {
          // Cross-origin or blocked: keep the survey's default styling.
        }
      }}
    />
  );
}

export default function OrderReceived({ orderId }: { orderId: string }) {
  const searchParams = useSearchParams();
  const orderKey = searchParams.get("key") || "";

  const [state, setState] = useState<ViewState>({ kind: "loading" });
  const [snapshot, setSnapshot] = useState<OrderSnapshot>({});
  const [emailInput, setEmailInput] = useState("");
  const [metaFields, setMetaFields] = useState<{
    createdDate: string;
    paymentMethod: string;
    deliveryOrPickup: string;
    checkDeliveryOrPickup: string;
  } | null>(null);

  // Extra order details (created date, payment method, delivery/pickup).
  // Failures are ignored so the rest of the page keeps working.
  useEffect(() => {
    if (!/^\d+$/.test(orderId)) return;
    const controller = new AbortController();
    const text = (value: unknown) =>
      typeof value === "string" ? value.trim() : "";

    (async () => {
      try {
        const response = await fetch(
          `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/order-metafields?orderid=${encodeURIComponent(orderId)}`,
          { cache: "no-store", signal: controller.signal }
        );
        if (!response.ok) return;
        const data = await response.json();
        const entry = Array.isArray(data) ? data[0] : data;
        if (!entry || typeof entry !== "object") return;
        const payment = entry.all_meta?._payment_method_title;
        setMetaFields({
          createdDate: text(entry.created_date),
          paymentMethod: text(Array.isArray(payment) ? payment[0] : payment),
          deliveryOrPickup: text(entry.delivery_or_pickup),
          checkDeliveryOrPickup: text(entry.check_delivery_or_pickup).toLowerCase(),
        });
      } catch {
        // Optional details; ignore errors and aborts.
      }
    })();

    return () => controller.abort();
  }, [orderId]);

  const loadOrder = useCallback(
    async (billingEmail: string, signal?: AbortSignal) => {
      if (!/^\d+$/.test(orderId) || !orderKey) {
        setState({
          kind: "error",
          title: "Invalid order",
          message: "This order link is not valid.",
        });
        return;
      }

      setState({ kind: "loading" });

      const authToken = localStorage.getItem("auth_token");
      const query = new URLSearchParams({ key: orderKey });
      if (billingEmail) query.set("billing_email", billingEmail);

      try {
        const response = await fetch(`/api/orders/${orderId}?${query}`, {
          cache: "no-store",
          signal,
          headers: authToken ? { Authorization: `Bearer ${authToken}` } : {},
        });

        // Distinguish an unreadable body from a missing order.
        let data: (Partial<OrderData> & { code?: string }) | null = null;
        let parseFailed = false;
        try {
          data = await response.json();
        } catch {
          parseFailed = true;
        }

        if (response.ok) {
          // 1) Is this really an order object for the requested ID?
          if (parseFailed || !data || typeof data !== "object") {
            setState({
              kind: "error",
              title: "Something went wrong",
              message: "We received an unreadable response. Please try again.",
            });
            return;
          }
          if (Number(data.id) !== Number(orderId)) {
            setState({
              kind: "error",
              title: "Order not found",
              message: "The response did not match the requested order.",
            });
            return;
          }
          // 2) The order exists; is it presentable? (status is not existence)
          if (UNAVAILABLE_STATUSES.includes(data.status || "")) {
            setState({ kind: "unavailable", status: data.status || "" });
            return;
          }
          setState({
            kind: "ready",
            order: { ...(data as OrderData), items: data.items || [] },
          });
          return;
        }

        const code: string = data?.code || "";

        if (code === "woocommerce_rest_invalid_billing_email") {
          setState({ kind: "email", wrongEmail: !!billingEmail });
        } else if (code === "woocommerce_rest_invalid_user") {
          // Belongs to a registered customer: only that customer may view it.
          setState(
            authToken
              ? {
                kind: "error",
                title: "Access denied",
                message: "This order belongs to a different customer.",
              }
              : { kind: "login" }
          );
        } else if (response.status === 404 || code === "woocommerce_rest_invalid_order") {
          setState({
            kind: "error",
            title: "Order not found",
            message: "We could not find this order. Please check your link.",
          });
        } else if (response.status === 400 || code === "invalid_order_id") {
          setState({
            kind: "error",
            title: "Invalid order",
            message: "This order link is not valid.",
          });
        } else if (response.status === 401 || response.status === 403) {
          setState({
            kind: "error",
            title: "Access denied",
            message: "You are not allowed to view this order.",
          });
        } else {
          setState({
            kind: "error",
            title: "Something went wrong",
            message: "We could not load your order. Please try again.",
          });
        }
      } catch (error) {
        if ((error as Error).name === "AbortError") return;
        setState({
          kind: "error",
          title: "Something went wrong",
          message: "We could not load your order. Please try again.",
        });
      }
    },
    [orderId, orderKey]
  );

  useEffect(() => {
    const saved = loadOrderSnapshot(orderId);
    setSnapshot(saved);

    const controller = new AbortController();
    loadOrder(saved.email || "", controller.signal);

    return () => controller.abort();
  }, [orderId, loadOrder]);

  const submitEmail = (event: FormEvent) => {
    event.preventDefault();
    const email = emailInput.trim();
    if (!email) return;

    const next = { ...snapshot, email };
    setSnapshot(next);
    saveOrderSnapshot(orderId, next);
    loadOrder(email);
  };

  if (state.kind === "loading") {
    return (
      <div className="order-received" aria-busy="true">
        <p className="order-received-sr-only" role="status" aria-live="polite">
          Loading your order...
        </p>

        <div className="order-received-hero">
          <div className="order-received-skeleton-head">
            <div className="order-received-skeleton-box os-circle" />
            <div className="order-received-skeleton-stack">
              <div className="order-received-skeleton-box os-title" />
              <div className="order-received-skeleton-box os-text" />
            </div>
          </div>
          <div className="order-received-skeleton-chips">
            <div className="order-received-skeleton-box os-chip" />
            <div className="order-received-skeleton-box os-chip" />
            <div className="order-received-skeleton-box os-chip" />
            <div className="order-received-skeleton-box os-chip" />
          </div>
        </div>

        <div className="order-received-columns">
          <div className="order-received-col-main">
            <div className="order-received-section">
              <div className="order-received-skeleton-box os-heading" />
              <div className="order-received-skeleton-box os-item" />
              <div className="order-received-skeleton-box os-item" />
              <div className="order-received-skeleton-box os-item" />
              <div className="order-received-skeleton-box os-line" />
              <div className="order-received-skeleton-box os-line" />
            </div>
          </div>
          <div className="order-received-col-side">
            <div className="order-received-section">
              <div className="order-received-skeleton-box os-heading-sm" />
              <div className="order-received-skeleton-box os-line" />
              <div className="order-received-skeleton-box os-line" />
              <div className="order-received-skeleton-box os-line" />
            </div>
            <div className="order-received-section">
              <div className="order-received-skeleton-box os-heading-sm" />
              <div className="order-received-skeleton-box os-line" />
              <div className="order-received-skeleton-box os-line" />
              <div className="order-received-skeleton-box os-line" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (state.kind === "error") {
    return (
      <div className="order-received-status order-received-error" role="alert">
        <h1>{state.title}</h1>
        <p>{state.message}</p>
        <Link href="/shop" className="order-received-button">
          Continue shopping
        </Link>
      </div>
    );
  }

  if (state.kind === "unavailable") {
    return (
      <div className="order-received-status order-received-error" role="alert">
        <h1>Order unavailable</h1>
        <p>
          This order exists but is not available to view (status:{" "}
          {formatStatus(state.status)}). It is not a completed purchase. Please
          contact us if you think this is a mistake.
        </p>
        <Link href="/shop" className="order-received-button">
          Continue shopping
        </Link>
      </div>
    );
  }

  if (state.kind === "login") {
    return (
      <div className="order-received-status" role="alert">
        <h1>Please log in</h1>
        <p>This order belongs to a customer account. Log in to view it.</p>
        <Link href="/my-account" className="order-received-button">
          Log in
        </Link>
      </div>
    );
  }

  if (state.kind === "email") {
    return (
      <div className="order-received-status">
        <h1>Confirm your email</h1>
        <p>Enter the billing email used for this order to view it.</p>
        <form onSubmit={submitEmail} className="order-received-email-form">
          <input
            type="email"
            required
            value={emailInput}
            onChange={(e) => setEmailInput(e.target.value)}
            placeholder="Billing email address"
            aria-label="Billing email address"
          />
          <button type="submit" className="order-received-button">
            View order
          </button>
        </form>
        {state.wrongEmail && (
          <p className="order-received-error-text" role="alert">
            That email does not match this order.
          </p>
        )}
      </div>
    );
  }

  const { order } = state;
  const totals = order.totals;
  const minorUnit = totals.currency_minor_unit ?? 2;

  const formatPrice = (value: string | null | undefined) => {
    // Store API amounts are integers in the currency's minor unit.
    const amount = Number(value ?? 0) / Math.pow(10, minorUnit);
    const [whole, fraction] = amount.toFixed(minorUnit).split(".");
    const thousands = totals.currency_thousand_separator ?? ",";
    const decimal = totals.currency_decimal_separator ?? ".";
    const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
    return `${totals.currency_prefix ?? "$"}${grouped}${fraction ? decimal + fraction : ""
      }${totals.currency_suffix ?? ""}`;
  };

  const billing = order.billing_address || {};
  const email = billing.email || snapshot.email || "";
  const fulfilment = parseFulfilment(snapshot.customerNote);
  const discount = Number(totals.total_discount || 0);
  const shipping = totals.total_shipping;

  const placed = PLACED_STATUSES.includes(order.status || "");
  const orderNumber = order.order_number || String(order.id);
  const paymentLabel =
    metaFields?.paymentMethod ||
    order.payment_method_title ||
    snapshot.paymentMethod ||
    "";
  const dateSource = order.date_created || snapshot.placedAt;
  const placedAt = dateSource ? new Date(dateSource) : null;
  const placedAtLabel =
    placedAt && !Number.isNaN(placedAt.getTime())
      ? placedAt.toLocaleDateString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
      : "";

  const addressLines = formatAddress(billing);
  const shipping_ = order.shipping_address || {};
  const shippingLines = shipping_.address_1 ? formatAddress(shipping_) : [];
  const statusLabel = formatStatus(order.status);
  const coupons = order.coupons || [];

  return (
    <div className="order-received">
      <div className="order-received-hero">
        <div className="order-received-heading">
          <h1>Thank you!</h1>
          <p className="order-received-thanks">
            Your order has been received.
          </p>
        </div>

        <ul className="order-received-summary">
          <li>
            <span>Order number</span>
            <strong>{orderNumber}</strong>
          </li>
          {/* {statusLabel && (
            <li>
              <span>Status</span>
              <strong>{statusLabel}</strong>
            </li>
          )} */}
          {metaFields?.createdDate && (
            <li>
              <span>Created Date</span>
              <strong>{metaFields.createdDate}</strong>
            </li>
          )}
          {placedAtLabel && (
            <li>
              <span>Date</span>
              <strong>{placedAtLabel}</strong>
            </li>
          )}
          {email && (
            <li className="order-received-summary-email">
              <span>Email</span>
              <strong>{email}</strong>
            </li>
          )}
          <li>
            <span>Total</span>
            <strong>{formatPrice(totals.total_price)}</strong>
          </li>
          {paymentLabel && (
            <li>
              <span>Payment method</span>
              <strong>{paymentLabel}</strong>
            </li>
          )}
        </ul>
      </div>

      {metaFields?.checkDeliveryOrPickup === "pickup" && (
        <div className="order-received-notice" role="note">
          <span className="order-received-notice-icon" aria-hidden="true">!</span>
          <p>
            For Warehouse Pick Up, you must come to the office first and sign
            for your order. Pick up is available 8 AM - 12 PM and 1 PM to 4 PM
            weekdays. Thanks!
          </p>
        </div>
      )}

      <div className="order-received-columns">
        <div className="order-received-col-main">
          <section className="order-received-section">
            <h2>Order details</h2>

            <table className="order-received-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item) => {
                  const image = item.images?.[0];
                  const unit = item.quantity
                    ? Math.round(Number(item.totals.line_subtotal) / item.quantity)
                    : 0;

                  return (
                    <tr key={item.key || item.id}>
                      <td data-label="Product">
                        <div className="order-received-product">
                          {image?.src && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={image.thumbnail || image.src}
                              alt={image.alt || item.name}
                              width={64}
                              height={64}
                            />
                          )}
                          <a href={item.permalink}>{item.name}</a>
                        </div>
                      </td>
                      <td data-label="Qty">{item.quantity}</td>
                      <td data-label="Price">{formatPrice(String(unit))}</td>
                      <td data-label="Total">{formatPrice(item.totals.line_subtotal)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr>
                  <th colSpan={3}>Subtotal</th>
                  <td>{formatPrice(totals.subtotal)}</td>
                </tr>
                {coupons.map((coupon) => (
                  <tr key={coupon.code}>
                    <th colSpan={3}>Coupon ({coupon.code})</th>
                    <td>-{formatPrice(coupon.totals?.total_discount)}</td>
                  </tr>
                ))}
                {discount > 0 && coupons.length === 0 && (
                  <tr>
                    <th colSpan={3}>Discount</th>
                    <td>-{formatPrice(totals.total_discount)}</td>
                  </tr>
                )}
                <tr>
                  <th colSpan={3}>Shipping</th>
                  <td>
                    {shipping === null || shipping === undefined
                      ? "—"
                      : Number(shipping) === 0
                        ? "Free"
                        : formatPrice(shipping)}
                  </td>
                </tr>
                <tr>
                  <th colSpan={3}>Tax</th>
                  <td>{formatPrice(totals.total_tax)}</td>
                </tr>
                <tr className="order-received-grand-total">
                  <th colSpan={3}>Total</th>
                  <td>{formatPrice(totals.total_price)}</td>
                </tr>
              </tfoot>
            </table>
          </section>
        </div>

        <div className="order-received-col-side">
          <section className="order-received-section">
            <h2>Billing address</h2>
            <address>
              {addressLines.map((line, index) => (
                <span key={index}>
                  {line}
                  <br />
                </span>
              ))}
              {billing.phone && <span>Phone: {billing.phone}<br /></span>}
              {email && <span>Email: {email}</span>}
            </address>
          </section>

          {metaFields?.deliveryOrPickup && (
            <section className="order-received-section order-received-delivery-card">
              <h2>Delivery method</h2>
              <p className="order-received-delivery-value">
                {metaFields.deliveryOrPickup}
              </p>
            </section>
          )}

          {fulfilment && (
            <section className="order-received-section order-received-fulfilment">
              <h2>{fulfilment.isPickup ? "Pickup details" : "Delivery details"}</h2>
              <p>
                <strong>{fulfilment.label}</strong>
              </p>
              {fulfilment.date && (
                <p>
                  {fulfilment.isPickup ? "Pickup date" : "Delivery date"}:{" "}
                  <strong>{formatIsoDate(fulfilment.date)}</strong>
                </p>
              )}
              {fulfilment.isPickup && <p>Pick up at: {WAREHOUSE_ADDRESS}</p>}
              {!fulfilment.isPickup && fulfilment.instructions && (
                <p>Delivery instructions: {fulfilment.instructions}</p>
              )}
            </section>
          )}

          {metaFields?.checkDeliveryOrPickup !== "pickup" &&
            shippingLines.length > 0 && (
              <section className="order-received-section">
                <h2>Shipping details</h2>
                <address>
                  {shippingLines.map((line, index) => (
                    <span key={index}>
                      {line}
                      <br />
                    </span>
                  ))}
                  {shipping_.phone && <span>Phone: {shipping_.phone}</span>}
                </address>
              </section>
            )}
        </div>
      </div>

      <section className="order-received-section order-received-survey">
        <h2>Share Your Feedback</h2>
        <SurveyFrame />
      </section>

      <Link href="/shop" className="order-received-button">
        Continue shopping
      </Link>
    </div>
  );
}