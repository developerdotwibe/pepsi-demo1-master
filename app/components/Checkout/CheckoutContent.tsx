"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/app/context/CartContext";
import { saveOrderSnapshot } from "@/app/lib/order-snapshot";
import LoginForm from "@/app/components/Account/LoginForm";
import "@/app/my-account/my-account.css";
import StripeCardForm,{ STRIPE_ENABLED, type StripeCardHandle } from "./StripeCardForm";
import { buildStripePaymentData, parseStripeNextAction, waitForPaidOrder, STRIPE_GATEWAY_ID } from "@/app/lib/stripe-checkout";
import { cartRequest, updateCheckout, selectShippingRate, processCheckout, assertAddressesApplied, selectShippingRateByMethod, updateCustomerAddresses } from "@/app/lib/cart-api";

interface CartItem {
  key: string;
  id: number;
  name: string;
  quantity: number;
  images: {
    id: number;
    src: string;
    thumbnail: string;
    alt: string;
  }[];
  totals: {
    line_total: string;
    line_subtotal: string;
  };
}

interface CartTotals {
  total_items: string;
  total_tax: string;
  total_price: string;
  currency_code: string;
  currency_minor_unit: number;
  currency_prefix: string;
  currency_suffix: string;
}

interface CartCoupon {
  code: string;
  discount_type: string;
  totals: {
    total_discount: string;
    total_discount_tax: string;
  };
}

interface CartData {
  items: CartItem[];
  items_count: number;
  totals: CartTotals;
  coupons?: CartCoupon[];
}

interface Address {
  first_name: string;
  last_name: string;
  country: string;
  address_1: string;
  address_2: string;
  city: string;
  state: string;
  postcode: string;
  phone: string;
}

interface CheckoutMeta {
  [key: string]: unknown;
}

interface GeneralSettings {
  "wck-meta"?: CheckoutMeta;
}

interface CheckoutPageData {
  "wck-meta"?: CheckoutMeta;
}

interface CheckoutField {
  label: string;
  required: boolean;
  type: string;
  placeholder?: string;
  options?: Record<string, string>;
  country?: string;
}

interface CheckoutFields {
  billing: Record<string, CheckoutField>;
  shipping: Record<string, CheckoutField>;
  billing_states: Record<string, string>;
}

interface WooCheckoutResponse {
  billing_address: Address & {
    email: string;
  };
  shipping_address: Address;
  payment_methods?: string[];
  __experimentalCart?: { payment_methods?: string[] };
}

type CheckoutPageResponse = {
  "wck-meta"?: {
    "free-home-delivery-content"?: string[];
    "warehouse-pick-up-content"?: string[];
  };
};

const decodeHtmlEntities = (text: string) => {
  if (typeof document === "undefined") return text;
  const textarea = document.createElement("textarea");
  textarea.innerHTML = text;
  return textarea.value;
};

const WORDPRESS_API = process.env.NEXT_PUBLIC_WORDPRESS_API_URL || "https://pepsihomedelivery.com/wp-json/custom/v1";

const emptyAddress: Address = {
  first_name: "",
  last_name: "",
  country: "US",
  address_1: "",
  address_2: "",
  city: "",
  state: "IL",
  postcode: "",
  phone: "",
};

const getMetaValue = (
  meta: CheckoutMeta | undefined,
  key: string
): string => {
  const value = meta?.[key];

  if (Array.isArray(value)) {
    return typeof value[0] === "string" ? value[0] : "";
  }

  return typeof value === "string" ? value : "";
};

// Supports the current repeater response [{ hdate: "YYYY-MM-DD" }],
// the older serialized value, and the legacy individual hdate fields.
const getHolidayDates = (meta?: CheckoutMeta): string[] => {
  if (!meta) return [];

  const dates = new Set<string>();
  const repeater = meta.holydaydatenew;

  if (Array.isArray(repeater)) {
    repeater.forEach((entry) => {
      if (entry && typeof entry === "object" && "hdate" in entry) {
        const date = (entry as { hdate?: unknown }).hdate;
        if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
          dates.add(date);
        }
      } else if (typeof entry === "string") {
        const match = entry.match(/\d{4}-\d{2}-\d{2}/);
        if (match) dates.add(match[0]);
      }
    });
  } else if (typeof repeater === "string") {
    (repeater.match(/\d{4}-\d{2}-\d{2}/g) || []).forEach((date) => dates.add(date));
  }

  Object.entries(meta).forEach(([key, value]) => {
    if (key === "holydaydatenew" || key.startsWith("_")) return;
    if (key !== "hdate" && !/^hdate_\d+$/.test(key)) return;

    const date = Array.isArray(value) ? value[0] : value;
    if (typeof date !== "string") return;

    const normalized = date.replace(/^(\d{4})(\d{2})(\d{2})$/, "$1-$2-$3");
    if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) dates.add(normalized);
  });

  return [...dates];
};

const formatLocalDate = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const parseLocalDate = (value: string): Date => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};

const addCalendarDays = (date: Date, days: number): Date => {
  const result = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  result.setDate(result.getDate() + days);
  return result;
};

const getDateBounds = (now: Date) => {
  const weekday = now.getDay();
  const hour = now.getHours();
  let minimumOffset: number;

  if (weekday === 5) {
    minimumOffset = hour >= 14 ? 6 : 5;
  } else if (weekday === 4 && hour >= 14) {
    minimumOffset = 5;
  } else {
    minimumOffset = hour >= 14 ? 3 : 2;
  }

  return {
    minDate: addCalendarDays(now, minimumOffset),
    maxDate: addCalendarDays(now, 13),
  };
};

const isDateSelectable = (
  date: Date,
  minDate: Date,
  maxDate: Date,
  holidays: string[]
): boolean => {
  const dateKey = formatLocalDate(date);
  const weekday = date.getDay();

  return (
    dateKey >= formatLocalDate(minDate) &&
    dateKey <= formatLocalDate(maxDate) &&
    weekday !== 0 &&
    weekday !== 1 &&
    weekday !== 6 &&
    !holidays.includes(dateKey)
  );
};

const formatDateForDisplay = (value: string): string => {
  if (!value) return "";
  const [year, month, day] = value.split("-");
  return `${month}/${day}/${year}`;
};

function CheckoutDatePicker({
  label,
  value,
  onChange,
  minDate,
  maxDate,
  holidays,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  minDate: Date;
  maxDate: Date;
  holidays: string[];
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const initial = value ? parseLocalDate(value) : minDate;
    return new Date(initial.getFullYear(), initial.getMonth(), 1);
  });

  const monthStart = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
  const firstWeekday = monthStart.getDay();
  const daysInMonth = new Date(
    visibleMonth.getFullYear(),
    visibleMonth.getMonth() + 1,
    0
  ).getDate();
  const calendarCells = Array.from({ length: 42 }, (_, index) => {
    const dayNumber = index - firstWeekday + 1;
    return dayNumber >= 1 && dayNumber <= daysInMonth
      ? new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), dayNumber)
      : null;
  });

  const changeMonth = (amount: number) => {
    setVisibleMonth((current) =>
      new Date(current.getFullYear(), current.getMonth() + amount, 1)
    );
  };

  return (
    <div className="checkout-date-picker">
      <label>{label}</label>
      <div className="checkout-date-picker-control">
        <input
          type="text"
          value={formatDateForDisplay(value)}
          placeholder="MM/DD/YYYY"
          readOnly
          onClick={() => setIsOpen((open) => !open)}
          aria-label={label}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
        />
        <button
          type="button"
          onClick={() => setIsOpen((open) => !open)}
          aria-label={`Open ${label} calendar`}
        >
          Calendar
        </button>
      </div>

      {isOpen && (
        <div
          className="checkout-calendar"
          role="dialog"
          aria-label={label}
        >
          <div className="checkout-calendar-header">
            <button type="button" onClick={() => changeMonth(-1)} aria-label="Previous month">
              ‹
            </button>
            <strong>
              {visibleMonth.toLocaleString("en-US", { month: "long" })} {visibleMonth.getFullYear()}
            </strong>
            <button type="button" onClick={() => changeMonth(1)} aria-label="Next month">
              ›
            </button>
          </div>
          <div className="checkout-calendar-grid">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <span className="checkout-calendar-weekday" key={day}>{day}</span>
            ))}
            {calendarCells.map((date, index) => {
              if (!date) return <span className="checkout-calendar-empty" key={`empty-${index}`} />;

              const selectable = isDateSelectable(date, minDate, maxDate, holidays);
              const dateKey = formatLocalDate(date);
              const selected = value === dateKey;

              return (
                <button
                  type="button"
                  key={dateKey}
                  className={`checkout-calendar-day${selected ? " is-selected" : ""}${!selectable ? " is-unavailable" : ""}`}
                  disabled={!selectable}
                  aria-pressed={selected}
                  onClick={() => {
                    onChange(dateKey);
                    setIsOpen(false);
                  }}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

function CheckoutFieldInput({ field, value, onChange, }: { field: CheckoutField; value: string; onChange: (value: string) => void; }) {
  if (field.type === "select" || field.type === "country") {
    return (
      <select value={value} onChange={(e) => onChange(e.target.value)} required={field.required} >
        <option value="">
          {field.options?.[""] || `Select ${field.label}`}
        </option>

        {Object.entries(field.options || {}).filter(([key]) => key !== "").map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    );
  } return (
    <input type={field.type === "email" || field.type === "tel" ? field.type : "text"} placeholder={field.placeholder || ""} value={value} onChange={(e) => onChange(e.target.value)} required={field.required} />);
}

export default function CheckoutContent() {
  const router = useRouter();
  const { refreshCartCount } = useCart();
  const [cart, setCart] = useState<CartData | null>(null);
  const [deliveryOption, setDeliveryOption] = useState<"delivery" | "pickup">("delivery");
  const [deliveryAddress, setDeliveryAddress] = useState<Address>(emptyAddress);
  const [billingAddress, setBillingAddress] = useState<Address>(emptyAddress);
  const [email, setEmail] = useState("");
  const [sameAsDelivery, setSameAsDelivery] = useState(false);
  const [deliveryDay, setDeliveryDay] = useState("");
  const [pickupDay, setPickupDay] = useState("");
  const [deliveryNote, setDeliveryNote] = useState("");
  const [holidays, setHolidays] = useState<string[]>([]);
  const [pickupMessage, setPickupMessage] = useState("");
  const [freeDeliveryContent, setFreeDeliveryContent] = useState("");
  const [warehousePickupContent, setWarehousePickupContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [formError, setFormError] = useState("");
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [paymentChoice, setPaymentChoice] = useState<"cod" | "stripe">("cod");
  const [paymentMethods, setPaymentMethods] = useState<string[]>([]);
  const stripeCardRef = useRef<StripeCardHandle>(null);
  const [orderSuccess, setOrderSuccess] = useState<{ orderId: number; status: string; orderKey: string } | null>(null);
  const dateBounds = useMemo(() => getDateBounds(new Date()), []);
  const [checkoutFields, setCheckoutFields] = useState<CheckoutFields | null>(null);
  const [enlargedWarehouseImage, setEnlargedWarehouseImage] = useState<string | null>(null);
  // null until the stored login state has been read on the client.
  const [isLoggedIn, setIsLoggedIn] = useState<boolean | null>(null);
  const [isLoginOpen, setIsLoginOpen] = useState(false);

  // Only methods listed in the checkout response are offered. The card form
  // also needs the Stripe front-end configuration to work.
  const codAvailable = paymentMethods.includes("cod");
  const stripeAvailable = STRIPE_ENABLED && paymentMethods.includes(STRIPE_GATEWAY_ID);
  // Keep the customer's choice while it is available, otherwise fall back.
  let selectedPayment: "cod" | "stripe" | null = null;
  if (paymentChoice === "stripe" && stripeAvailable) selectedPayment = "stripe";
  else if (codAvailable) selectedPayment = "cod";
  else if (stripeAvailable) selectedPayment = "stripe";

  useEffect(() => {
    setIsLoggedIn(!!localStorage.getItem("auth_token"));
  }, []);

  // After an inline login the customer cart token may have changed (guest cart
  // merged), so refresh only the cart. Addresses and other entries stay untouched.
  const handleCheckoutLogin = async () => {
    setIsLoggedIn(true);
    setIsLoginOpen(false);
    try {
      const refreshed = await cartRequest("cart");
      if (refreshed?.items?.length) setCart(refreshed as CartData);
    } catch {
      // Keep the existing cart on screen if the refresh fails.
    }
  };

  const handleWarehouseClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const link = target.closest("a");
    const img = target.closest("img") ?? link?.querySelector("img") ?? null;
    if (!img) return;

    e.preventDefault();
    const linkHref = link?.getAttribute("href") || "";
    const isImageHref = /\.(png|jpe?g|webp|gif|svg|avif)(\?.*)?$/i.test(linkHref);
    const src = isImageHref ? link!.href : img.currentSrc || img.src;
    if (src) {
      setEnlargedWarehouseImage(src);
    }
  };

  useEffect(() => {
    const loadCheckout = async () => {
      try {
        setLoading(true);
        const fieldsResponse = await fetch(`${WORDPRESS_API}/checkout-fields`, { cache: "no-store" });
        if (!fieldsResponse.ok) { throw new Error("Unable to load checkout fields."); }
        const fieldsData: CheckoutFields = await fieldsResponse.json();
        setCheckoutFields(fieldsData);

        const savedOption = localStorage.getItem(
          "delivery_or_pickup"
        );

        if (savedOption === "delivery" || savedOption === "pickup") {
          setDeliveryOption(savedOption);
        }

        setDeliveryDay(
          localStorage.getItem("delivery_day") || ""
        );

        setPickupDay(
          localStorage.getItem("deliverypickup_day") || ""
        );

        setDeliveryNote(
          localStorage.getItem("delivery_note") || ""
        );

        const savedEmail = localStorage.getItem("checkout_email");
        if (savedEmail) setEmail(savedEmail);

        const savedDelivery = localStorage.getItem(
          "checkout_delivery_address"
        );

        const savedBilling = localStorage.getItem(
          "checkout_billing_address"
        );

        if (savedDelivery) {
          try {
            setDeliveryAddress({
              ...emptyAddress,
              ...JSON.parse(savedDelivery),
            });
          } catch {
            // Ignore invalid saved address data.
          }
        }

        if (savedBilling) {
          try {
            setBillingAddress({
              ...emptyAddress,
              ...JSON.parse(savedBilling),
            });
          } catch {
            // Ignore invalid saved address data.
          }
        }

        const cartResponse = await cartRequest("cart");

        if (!cartResponse?.items?.length) {
          router.replace("/cart");
          return;
        }

        const wooCheckoutResponse = await cartRequest("checkout");

        setCart(cartResponse as CartData);

        const checkoutData = wooCheckoutResponse as WooCheckoutResponse;

        // The Store API nests the list under __experimentalCart.
        setPaymentMethods(
          checkoutData.payment_methods ??
            checkoutData.__experimentalCart?.payment_methods ??
            []
        );

        setBillingAddress((previous) => ({
          ...previous,
          ...checkoutData.billing_address,
        }));

        setEmail(checkoutData.billing_address.email || "");

        setDeliveryAddress((previous) => ({
          ...previous,
          ...checkoutData.shipping_address,
        }));

        // Load checkout holiday dates and dynamic checkout content.
        const checkoutResponse = await fetch(`${WORDPRESS_API}/page/checkout`, {
          cache: "no-store"
        });
        if (checkoutResponse.ok) {
          const checkoutData: CheckoutPageData = await checkoutResponse.json();
          const meta = checkoutData["wck-meta"];
          setHolidays(getHolidayDates(meta));
          setFreeDeliveryContent(getMetaValue(meta, "free-home-delivery-content"));
          setWarehousePickupContent(getMetaValue(meta, "warehouse-pick-up-content"));
        }

        // Load warehouse pickup message from General Settings.
        const settingsResponse = await fetch(
          `${WORDPRESS_API}/page/general-settings`,
          { cache: "no-store" }
        );

        if (settingsResponse.ok) {
          const settingsData: GeneralSettings =
            await settingsResponse.json();

          setPickupMessage(
            getMetaValue(
              settingsData["wck-meta"],
              "cart_pickup_red_banner_content_new"
            ) ||
            getMetaValue(
              settingsData["wck-meta"],
              "cart_pickup_red_banner_content"
            )
          );
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load checkout."
        );
      } finally {
        setLoading(false);
      }
    };

    loadCheckout();
  }, [router]);

  const formatPrice = (value: string) => {
    if (!cart) return "";
    const amount = Number(value) / Math.pow(10, cart.totals.currency_minor_unit);
    return `${cart.totals.currency_prefix}${amount.toFixed(
      cart.totals.currency_minor_unit
    )}${cart.totals.currency_suffix}`;
  };

  const updateDeliveryAddress = (
    field: keyof Address,
    value: string
  ) => {
    setDeliveryAddress((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const updateBillingAddress = (
    field: keyof Address,
    value: string
  ) => {
    setBillingAddress((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  const handleSameAsDelivery = (checked: boolean) => {
    setSameAsDelivery(checked);

    if (checked) {
      setBillingAddress({ ...deliveryAddress });
    }
  };

  const handleDeliveryAddressChange = (
    field: keyof Address,
    value: string
  ) => {
    updateDeliveryAddress(field, value);

    if (sameAsDelivery) {
      setBillingAddress((previous) => ({
        ...previous,
        [field]: value,
      }));
    }
  };

  const handleDeliveryOptionChange = (
    option: "delivery" | "pickup"
  ) => {
    setDeliveryOption(option);
    localStorage.setItem("delivery_or_pickup", option);
    setFormError("");
  };

  const validateAddress = (address: Address) => {
    return (
      address.first_name.trim() &&
      address.last_name.trim() &&
      address.address_1.trim() &&
      address.city.trim() &&
      address.state.trim() &&
      address.postcode.trim() &&
      address.phone.trim()
    );
  };

  const handleContinue = async () => {
    if (placingOrder) return;

    setFormError("");
    setOrderSuccess(null);

    if (!termsAccepted) {
      setFormError("Please agree to the terms and conditions before placing your order.");
      return;
    }

    if (deliveryOption === "delivery") {
      if (cart && cart.items_count < 3) {
        setFormError("Free home delivery requires a minimum purchase of 3 items.");
        return;
      }

      if (!validateAddress(deliveryAddress)) {
        setFormError("Please complete all required delivery address fields.");
        return;
      }

      if (!deliveryDay || !isDateSelectable(
        parseLocalDate(deliveryDay),
        dateBounds.minDate,
        dateBounds.maxDate,
        holidays
      )) {
        setFormError("Please select an available delivery date.");
        return;
      }
    } else {
      if (!pickupDay || !isDateSelectable(
        parseLocalDate(pickupDay),
        dateBounds.minDate,
        dateBounds.maxDate,
        holidays
      )) {
        setFormError("Please select an available pickup date.");
        return;
      }
    }

    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setFormError("Please enter a valid billing email address.");
      return;
    }

    if (!validateAddress(billingAddress)) {
      setFormError("Please complete all required billing address fields.");
      return;
    }

    const selectedDate = deliveryOption === "delivery" ? deliveryDay : pickupDay;
    const fulfilmentNote = [
      `Fulfilment: ${deliveryOption === "delivery" ? "Free Home Delivery" : "Warehouse Pickup"}`,
      `Requested date: ${selectedDate}`,
      deliveryOption === "delivery" && deliveryNote.trim()
        ? `Delivery instructions: ${deliveryNote.trim()}`
        : "",
    ].filter(Boolean).join("\n");

    const checkoutPayload = {
      billing_address: {
        first_name: billingAddress.first_name,
        last_name: billingAddress.last_name,
        company: "",
        address_1: billingAddress.address_1,
        address_2: billingAddress.address_2 || "",
        city: billingAddress.city,
        state: billingAddress.state,
        postcode: billingAddress.postcode,
        country: "US",
        email: email.trim(),
        phone: billingAddress.phone,
      },
      shipping_address: {
        first_name: deliveryOption === "delivery" ? deliveryAddress.first_name : billingAddress.first_name,
        last_name: deliveryOption === "delivery" ? deliveryAddress.last_name : billingAddress.last_name,
        company: "",
        address_1: deliveryOption === "delivery" ? deliveryAddress.address_1 : billingAddress.address_1,
        address_2: deliveryOption === "delivery" ? deliveryAddress.address_2 || "" : billingAddress.address_2 || "",
        city: deliveryOption === "delivery" ? deliveryAddress.city : billingAddress.city,
        state: deliveryOption === "delivery" ? deliveryAddress.state : billingAddress.state,
        postcode: deliveryOption === "delivery" ? deliveryAddress.postcode : billingAddress.postcode,
        country: "US",
        phone: deliveryOption === "delivery" ? deliveryAddress.phone : billingAddress.phone,
      },
      customer_note: fulfilmentNote,
      // Structured fulfilment data; the WordPress backend validates it and
      // saves delivery_or_pickup / delivery_day / delivery_note /
      // deliverypickup_day on the order. customer_note above is unchanged.
      extensions: {
        next_checkout: {
          ...(deliveryOption === "delivery"
            ? {
              delivery_or_pickup: "Free home delivery to my door",
              delivery_day: (() => { const [year, month, day] = selectedDate.split("-"); return `${day}/${month}/${year}`; })(),
              ...(deliveryNote.trim()
                ? { delivery_note: deliveryNote.trim() }
                : {}),
            }
            : {
              delivery_or_pickup:
                "Free Warehouse Pick Up at door #2 at 1306 W. Anthony Dr. Champaign, IL 61821",
              deliverypickup_day: (() => { const [year, month, day] = selectedDate.split("-"); return `${day}/${month}/${year}`; })(),
            }),
        },
      },
      payment_method: "cod",
      payment_data: [] as { key: string; value: string }[],
      expected_total: cart?.totals.total_price,
    };

    try {
      setPlacingOrder(true);

      // Card payments: create the Stripe PaymentMethod FIRST. Nothing is sent
      // to WooCommerce unless this succeeds. Only the pm_ id is kept.
      const useStripe = selectedPayment === "stripe";
      if (useStripe) {
        if (!stripeCardRef.current) {
          throw new Error("The card form is not ready. Please try again.");
        }
        const paymentMethodId = await stripeCardRef.current.createPaymentMethod({
          name: `${billingAddress.first_name} ${billingAddress.last_name}`.trim(),
          email: email.trim(),
          phone: billingAddress.phone,
          address: {
            line1: billingAddress.address_1,
            line2: billingAddress.address_2 || undefined,
            city: billingAddress.city,
            state: billingAddress.state,
            postal_code: billingAddress.postcode,
            country: "US",
          },
        });
        checkoutPayload.payment_method = STRIPE_GATEWAY_ID;
        checkoutPayload.payment_data = buildStripePaymentData(paymentMethodId);
      }

      if (!localStorage.getItem("auth_token")) {
        // Guest checkout (separate path; logged-in customers use the else branch).
        // 1) Apply the addresses to the cart session, 2) verify, 3) pick the
        // rate WooCommerce actually returned for that destination, 4) update
        // the checkout (COD is only offered once a rate is selected).
        const customerCart = await updateCustomerAddresses(
          checkoutPayload.billing_address,
          checkoutPayload.shipping_address
        );
        assertAddressesApplied(
          customerCart,
          checkoutPayload.billing_address,
          checkoutPayload.shipping_address
        );
        await selectShippingRateByMethod(
          deliveryOption === "delivery" ? "free_shipping" : "local_pickup",
          deliveryOption === "delivery"
            ? "Free home delivery is not available for this address."
            : "Warehouse pickup is not available."
        );
        const guestUpdate = {
          billing_address: checkoutPayload.billing_address,
          shipping_address: checkoutPayload.shipping_address,
          payment_method: checkoutPayload.payment_method,
          order_notes: fulfilmentNote,
          extensions: checkoutPayload.extensions,
        };
        console.debug("[checkout] guest PUT fields", Object.keys(guestUpdate));
        await updateCheckout(guestUpdate);
      } else {
        await updateCheckout({ payment_method: checkoutPayload.payment_method, order_notes: fulfilmentNote });
        await selectShippingRate(deliveryOption === "delivery" ? "free_shipping:1" : "local_pickup:2");
      }
      const result = await processCheckout(checkoutPayload) as {
        order_id?: number;
        status?: string;
        order_key?: string;
        billing_address?: { email?: string };
        payment_result?: {
          payment_status?: string;
          redirect_url?: string;
          payment_details?: { key: string; value: string }[];
        };
      };

      if (!result?.order_id) {
        throw new Error("WooCommerce did not return a valid order confirmation.");
      }

      if (useStripe) {
        // WooCommerce decides the outcome; the browser only completes any
        // authentication step and then checks the real order status.
        const paymentResult = result.payment_result;
        const nextAction = parseStripeNextAction(paymentResult?.redirect_url);

        if (nextAction) {
          if (nextAction.kind !== "pi") {
            throw new Error("This card requires an authentication step we do not support.");
          }
          await stripeCardRef.current!.confirmNextAction(nextAction.clientSecret);
        } else if (paymentResult?.payment_status !== "success") {
          const detail = paymentResult?.payment_details?.find(
            (item) => item.key === "errorMessage"
          )?.value;
          throw new Error(
            detail || "Your card payment was not completed. You have not been charged."
          );
        }

        if (!result.order_key) {
          throw new Error("WooCommerce did not return an order key.");
        }

        const outcome = await waitForPaidOrder(
          result.order_id,
          result.order_key,
          result.billing_address?.email || email.trim()
        );

        if (outcome === "failed") {
          throw new Error("Your payment failed. Please try another card.");
        }
        if (outcome === "unconfirmed") {
          throw new Error(
            `We could not confirm your payment yet for order #${result.order_id}. Please do not pay again; contact us to check the order.`
          );
        }
      }

      console.debug("[checkout] order created", {
        orderId: result.order_id,
        customerId: (result as { customer_id?: number }).customer_id,
        guest: !localStorage.getItem("auth_token"),
      });

      setOrderSuccess({
        orderId: result.order_id,
        status: result.status || "pending",
        orderKey: result.order_key || "",
      });

      // Keep checkout details available for reference, but remove the selected cart data.
      localStorage.removeItem("delivery_day");
      localStorage.removeItem("deliverypickup_day");
      localStorage.removeItem("delivery_note");
      localStorage.removeItem("delivery_or_pickup");

      // Send the customer to our own confirmation page (never WooCommerce's
      // WordPress redirect_url). The key comes from the order response; the
      // billing email stays in this tab's sessionStorage, not in the URL.
      if (result.order_key) {
        saveOrderSnapshot(result.order_id, {
          email: result.billing_address?.email || email.trim(),
          customerNote: fulfilmentNote,
          paymentMethod: useStripe ? "Credit card (Stripe)" : "Cash on Delivery",
          placedAt: new Date().toISOString(),
        });
        refreshCartCount();
        router.push(
          `/checkout/order-received/${result.order_id}/?key=${encodeURIComponent(result.order_key)}&utm_nooverride=1`
        );
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to place your order. Please try again.");
    } finally {
      setPlacingOrder(false);
    }
  };

  if (loading) {
    return (
      <div className="checkout-content" aria-busy="true">
        <div className="checkout-heading">
          <h1>Checkout</h1>
          <p className="checkout-loading-note" role="status" aria-live="polite">
            Loading checkout...
          </p>
        </div>

        <div className="checkout-layout">
          <div className="checkout-main">
            <section className="checkout-section checkout-skeleton-card">
              <div className="checkout-skeleton-box checkout-skeleton-title" />
              <div className="checkout-skeleton-row">
                <div className="checkout-skeleton-box checkout-skeleton-input" />
                <div className="checkout-skeleton-box checkout-skeleton-input" />
              </div>
              <div className="checkout-skeleton-box checkout-skeleton-label" />
              <div className="checkout-skeleton-row">
                <div className="checkout-skeleton-box checkout-skeleton-input" />
                <div className="checkout-skeleton-box checkout-skeleton-btn" />
              </div>
              <div className="checkout-skeleton-box checkout-skeleton-block" />
            </section>

            <section className="checkout-section checkout-skeleton-card">
              <div className="checkout-skeleton-box checkout-skeleton-title" />
              <div className="checkout-skeleton-box checkout-skeleton-input" />
              <div className="checkout-skeleton-row">
                <div className="checkout-skeleton-box checkout-skeleton-input" />
                <div className="checkout-skeleton-box checkout-skeleton-input" />
              </div>
              <div className="checkout-skeleton-box checkout-skeleton-input" />
              <div className="checkout-skeleton-row">
                <div className="checkout-skeleton-box checkout-skeleton-input" />
                <div className="checkout-skeleton-box checkout-skeleton-input" />
              </div>
            </section>
          </div>

          <aside className="checkout-order checkout-skeleton-card">
            <div className="checkout-skeleton-box checkout-skeleton-title" />
            <div className="checkout-skeleton-box checkout-skeleton-item" />
            <div className="checkout-skeleton-box checkout-skeleton-item" />
            <div className="checkout-skeleton-line">
              <div className="checkout-skeleton-box checkout-skeleton-text" />
              <div className="checkout-skeleton-box checkout-skeleton-text-sm" />
            </div>
            <div className="checkout-skeleton-line">
              <div className="checkout-skeleton-box checkout-skeleton-text" />
              <div className="checkout-skeleton-box checkout-skeleton-text-sm" />
            </div>
            <div className="checkout-skeleton-line checkout-skeleton-total">
              <div className="checkout-skeleton-box checkout-skeleton-text" />
              <div className="checkout-skeleton-box checkout-skeleton-text-lg" />
            </div>
            <div className="checkout-skeleton-box checkout-skeleton-input" />
            <div className="checkout-skeleton-box checkout-skeleton-pill" />
          </aside>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="checkout-status checkout-error">
        <p>{error}</p>
        <button onClick={() => window.location.reload()}>
          Try Again
        </button>
      </div>
    );
  }

  if (!cart) return null;

  return (
    <div className="checkout-content">
      <div className="checkout-heading">
        <h1>Checkout</h1>
      </div>

      {/* <div className="checkout-coupon">
        <span>Have a coupon?</span>{" "}
        <button
          type="button"
          onClick={() =>
            setFormError(
              "Coupon application will be connected to WooCommerce."
            )
          }
        >
          Click here to enter your code
        </button>
      </div> */}

      <div className="checkout-layout">
        {isLoggedIn === false && (
          <div className="checkout-login-card">
            <button
              type="button"
              className="checkout-login-toggle"
              aria-expanded={isLoginOpen}
              aria-controls="checkout-login-panel"
              onClick={() => setIsLoginOpen((prev) => !prev)}
            >
              <span className="checkout-login-toggle-left">Returning customer?</span>
              <span className="checkout-login-toggle-right">
                <span>Log in</span>
                <svg
                  className={`checkout-login-chevron${isLoginOpen ? " is-open" : ""}`}
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </span>
            </button>

            {isLoginOpen && (
              <div id="checkout-login-panel" className="checkout-login">
                <p className="checkout-login-message">
                  If you have shopped with us before, please enter your details below. If you are a new customer, please proceed to the Billing section.
                </p>
                <div className="my-account-page checkout-login-form">
                  <LoginForm embedded onLoginSuccess={handleCheckoutLogin} />
                </div>
              </div>
            )}
          </div>
        )}
        <div className="checkout-main">
          {/* Delivery / Pickup selection */}
          <section className="checkout-section checkout-fulfilment">
            <div className="checkout-section-heading">
              <h2>
                {deliveryOption === "delivery"
                  ? "You Chose Free Home Delivery"
                  : "You Chose Warehouse Pick Up"}
              </h2>

              {/* <button
                type="button"
                className="checkout-change-btn"
                onClick={() => router.push("/cart")}
              >
                Change
              </button> */}
            </div>

            <div className="checkout-option-switch">
              <label>
                <input
                  type="radio"
                  name="deliveryOption"
                  checked={deliveryOption === "delivery"}
                  onChange={() =>
                    handleDeliveryOptionChange("delivery")
                  }
                />
                Free Home Delivery
              </label>

              <label>
                <input
                  type="radio"
                  name="deliveryOption"
                  checked={deliveryOption === "pickup"}
                  onChange={() =>
                    handleDeliveryOptionChange("pickup")
                  }
                />
                Warehouse Pick Up
              </label>
            </div>

            {deliveryOption === "delivery" ? (
              <>
                {freeDeliveryContent && (
                  <div
                    className="checkout-info-text"
                    dangerouslySetInnerHTML={{
                      __html: freeDeliveryContent,
                    }}
                  />
                )}

                {cart.items_count < 3 && (
                  <p className="checkout-warning">
                    Free home delivery requires a minimum purchase
                    of 3 items. Your cart currently has{" "}
                    {cart.items_count} items.
                  </p>
                )}

                <h3>Delivery Address</h3>

                <div className="checkout-form-grid">
                  <div className="checkout-form-grid">
                    {checkoutFields &&
                      Object.entries(checkoutFields.shipping).map(([key, field]) => {
                        const addressKey = key.replace(
                          "shipping_",
                          ""
                        ) as keyof Address;

                        const isStateField = addressKey === "state";
                        const value = isStateField
                          ? "IL"
                          : deliveryAddress[addressKey] || "";

                        return (
                          <div
                            className={`checkout-field ${addressKey === "address_1" ||
                                addressKey === "country"
                                ? "checkout-full"
                                : ""
                              }`}
                            key={key}
                          >
                            <label>
                              {field.label}
                              {field.required && " *"}
                            </label>

                            {isStateField ? (
                              <select value="IL" disabled>
                                <option value="IL">Illinois</option>
                              </select>
                            ) : (
                              <CheckoutFieldInput
                                field={field}
                                value={value}
                                onChange={(newValue) =>
                                  handleDeliveryAddressChange(addressKey, newValue)
                                }
                              />
                            )}
                          </div>
                        );
                      })}
                  </div>

                  <div className="checkout-field">
                    <CheckoutDatePicker
                      label="Choose Your Delivery Day *"
                      value={deliveryDay}
                      onChange={(date) => {
                        setDeliveryDay(date);
                        setFormError("");
                      }}
                      minDate={dateBounds.minDate}
                      maxDate={dateBounds.maxDate}
                      holidays={holidays}
                    />
                    {deliveryDay && !isDateSelectable(
                      parseLocalDate(deliveryDay),
                      dateBounds.minDate,
                      dateBounds.maxDate,
                      holidays
                    ) && (
                        <small className="checkout-field-error">
                          This delivery date is unavailable. Please choose an available date.
                        </small>
                      )}
                  </div>

                  <div className="checkout-field checkout-full">
                    <label>
                      Your delivery will be left at your doorstep.
                      If there is anything else we should know, like
                      beware of your dog, tell us here (optional)
                    </label>

                    <textarea
                      rows={5}
                      value={deliveryNote}
                      onChange={(e) =>
                        setDeliveryNote(e.target.value)
                      }
                    />

                    <small className="checkout-message">
                      We will text you when your delivery is complete
                    </small>
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="checkout-field checkout-pickup-date">
                  <CheckoutDatePicker
                    label="Choose Your Pick Up Day *"
                    value={pickupDay}
                    onChange={(date) => {
                      setPickupDay(date);
                      setFormError("");
                    }}
                    minDate={dateBounds.minDate}
                    maxDate={dateBounds.maxDate}
                    holidays={holidays}
                  />
                  {pickupDay && !isDateSelectable(
                    parseLocalDate(pickupDay),
                    dateBounds.minDate,
                    dateBounds.maxDate,
                    holidays
                  ) && (
                      <small className="checkout-field-error">
                        This pickup date is unavailable. Please choose an available date.
                      </small>
                    )}
                </div>

                <div
                  className="checkout-warehouse"
                  onClick={handleWarehouseClick}
                  dangerouslySetInnerHTML={{
                    __html: warehousePickupContent,
                  }}
                />

                {pickupMessage && (
                  <div className="checkout-pickup-notice">
                    {pickupMessage}
                  </div>
                )}
              </>
            )}
          </section>

          {/* Billing address */}
          <section className="checkout-section checkout-billing">
            <h2>Your Billing Address</h2>

            <label className="checkout-checkbox">
              <input
                type="checkbox"
                checked={sameAsDelivery}
                onChange={(e) =>
                  handleSameAsDelivery(e.target.checked)
                }
                disabled={deliveryOption !== "delivery"}
              />
              Same as Delivery
            </label>

            <div className="checkout-form-grid">
              {checkoutFields && (
                <>
                  {/* Billing Email */}
                  {Object.entries(checkoutFields.billing)
                    .filter(([key]) => key === "billing_email")
                    .map(([key, field]) => (
                      <div className="checkout-field checkout-full" key={key}>
                        <label>
                          {field.label}
                          {field.required && " *"}
                        </label>

                        <CheckoutFieldInput
                          field={field}
                          value={email}
                          onChange={setEmail}
                        />
                      </div>
                    ))}

                  {/* Remaining Billing Fields */}
                  {Object.entries(checkoutFields.billing)
                    .filter(([key]) => key !== "billing_email")
                    .map(([key, field]) => {
                      const addressKey = key.replace(
                        "billing_",
                        ""
                      ) as keyof Address;

                      const value = billingAddress[addressKey] || "";

                      return (
                        <div
                          className={`checkout-field ${addressKey === "address_1" ||
                              addressKey === "country"
                              ? "checkout-full"
                              : ""
                            }`}
                          key={key}
                        >
                          <label>
                            {field.label}
                            {field.required && " *"}
                          </label>

                          {addressKey === "country" ? (
                            <select value="US" disabled>
                              <option value="US">United States (US)</option>
                            </select>
                          ) : addressKey === "state" ? (
                            <select
                              value={value}
                              required={field.required}
                              onChange={(e) =>
                                updateBillingAddress("state", e.target.value)
                              }
                            >
                              <option value="">Select State</option>
                              {Object.entries(checkoutFields.billing_states || {}).map(
                                ([stateCode, stateName]) => (
                                  <option key={stateCode} value={stateCode}>
                                    {stateName}
                                  </option>
                                )
                              )}
                            </select>
                          ) : (
                            <CheckoutFieldInput
                              field={field}
                              value={value}
                              onChange={(newValue) =>
                                updateBillingAddress(addressKey, newValue)
                              }
                            />
                          )}
                        </div>
                      );
                    })}
                </>
              )}
            </div>
          </section>
        </div>

        {/* Order summary */}
        <aside className="checkout-order">
          <h2>Your Order</h2>

          <div className="checkout-order-table">
            <div className="checkout-table-heading">
              <span>Product</span>
              <span>Subtotal</span>
            </div>

            {cart.items.map((item) => {
              const decodedName = decodeHtmlEntities(item.name);

              return (
                <div className="checkout-order-item" key={item.key}>
                  <div className="checkout-product-image">
                    {item.images[0]?.src && (
                      <Image
                        src={item.images[0].src}
                        alt={item.images[0].alt || decodedName}
                        width={65}
                        height={65}
                      />
                    )}
                  </div>

                  <div className="checkout-product-details">
                    <p>{decodedName}</p>
                    <span>× {item.quantity}</span>
                  </div>

                  <strong>
                    {formatPrice(item.totals.line_subtotal)}
                  </strong>
                </div>
              );
            })}
          </div>

          <div className="checkout-total-row">
            <span>Subtotal</span>
            <span>{formatPrice(cart.totals.total_items)}</span>
          </div>

          {cart.coupons?.map((coupon) => (
            <div className="checkout-total-row" key={coupon.code}>
              <span>
                Coupon Discount ({coupon.code})
              </span>
              <span>
                -{formatPrice(coupon.totals.total_discount)}
              </span>
            </div>
          ))}

          <div className="checkout-total-row">
            <span>Tax</span>
            <span>{formatPrice(cart.totals.total_tax)}</span>
          </div>

          <div className="checkout-total-row checkout-grand-total">
            <strong>Total</strong>
            <strong>{formatPrice(cart.totals.total_price)}</strong>
          </div>

          <p className="checkout-selected-option">
            Delivery method:{" "}
            <strong>
              {deliveryOption === "delivery"
                ? "Free Home Delivery"
                : "Warehouse Pickup"}
            </strong>
          </p>

          <div className="checkout-payment">
            <h3>Payment options</h3>
            {codAvailable && (
              <label className="checkout-checkbox">
                <input
                  type="radio"
                  name="payment-choice"
                  checked={selectedPayment === "cod"}
                  onChange={() => setPaymentChoice("cod")}
                  disabled={placingOrder}
                />
                <span>Cash on Delivery</span>
              </label>
            )}
            {stripeAvailable && (
              <label className="checkout-checkbox">
                <input
                  type="radio"
                  name="payment-choice"
                  checked={selectedPayment === "stripe"}
                  onChange={() => setPaymentChoice("stripe")}
                  disabled={placingOrder}
                />
                <span>Credit / debit card</span>
              </label>
            )}
            {selectedPayment === "stripe" && (
              <StripeCardForm handleRef={stripeCardRef} disabled={placingOrder} />
            )}

            <p className="checkout-payment-security">
              Your personal data will be used to process your order,
              support your experience throughout this website, and
              for other purposes described in our{" "}
              <a href="/privacy" target="_blank" rel="noopener noreferrer">
                privacy policy
              </a>.
            </p>

            <p className="checkout-payment-security">
              PepsiHomeDelivery.com is for consumer sales only and not for resellers.
              For reseller inquiries, please visit{" "}
              <a href="https://pepsicolacu.com" target="_blank" rel="noopener noreferrer">
                pepsicolacu.com
              </a>.
            </p>

            <label className="checkout-checkbox checkout-terms">
              <input
                type="checkbox"
                id="checkout-terms"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
              />
              <span>
                I have read and agree to the website{" "}
                <Link href="/terms-of-use">
                  terms and conditions
                </Link>
                .
              </span>
            </label>

            <button
              type="button"
              className="checkout-place-order"
              onClick={handleContinue}
              disabled={placingOrder || !selectedPayment}
            >
              {placingOrder
                ? selectedPayment === "stripe"
                  ? "Processing payment..."
                  : "Placing Order..."
                : "Place Order"}
            </button>

            {orderSuccess && (
              <div className="checkout-success" role="status">
                <h3>Order placed successfully!</h3>
                <p>Order number: <strong>#{orderSuccess.orderId}</strong></p>
                <p>Order status: {orderSuccess.status}</p>
                <p>Payment method: {selectedPayment === "stripe" ? "Credit card (Stripe)" : "Cash on Delivery"}</p>
              </div>
            )}
          </div>
        </aside>
      </div>

      {formError && (
        <div className="checkout-form-error" role="alert">
          {formError}
        </div>
      )}

      <Link href="/cart" className="checkout-back-link">
        Return to Cart
      </Link>

      {enlargedWarehouseImage && (
        <div
          className="checkout-lightbox-overlay"
          onClick={() => setEnlargedWarehouseImage(null)}
        >
          <div
            className="checkout-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="Warehouse pick up location"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="checkout-lightbox-close"
              onClick={() => setEnlargedWarehouseImage(null)}
              aria-label="Close enlarged warehouse image"
            >
              &times;
            </button>

            <img
              src={enlargedWarehouseImage}
              alt="Warehouse Pick Up Location"
              className="checkout-lightbox-image"
            />
          </div>
        </div>
      )}
    </div>
  );
}