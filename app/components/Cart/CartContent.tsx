"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { useCart } from "@/app/context/CartContext";
import { cartRequest } from "@/app/lib/cart-api";

interface CartItem {
  key: string;
  id: number;
  name: string;
  permalink: string;
  quantity: number;
  quantity_limits: {
    minimum: number;
    maximum: number;
    editable: boolean;
  };
  images: {
    id: number;
    src: string;
    thumbnail: string;
    alt: string;
  }[];
  prices: {
    price: string;
    currency_code: string;
    currency_minor_unit: number;
    currency_prefix: string;
    currency_suffix: string;
  };
  totals: {
    line_subtotal: string;
  };
}

interface CartCoupon {
  code: string;
  discount_type: string;
  totals: {
    total_discount: string;
    total_discount_tax: string;
    currency_code: string;
    currency_symbol: string;
    currency_minor_unit: number;
    currency_prefix: string;
    currency_suffix: string;
  };
}

interface CartData {
  items: CartItem[];
  items_count: number;
  coupons: CartCoupon[];
  totals: {
    total_items: string;
    total_items_tax: string;
    total_price: string;
    total_tax: string;
    currency_code: string;
    currency_minor_unit: number;
    currency_prefix: string;
    currency_suffix: string;
  };
}

interface CartContentProps {
  pickupMessage: string;
}

export default function CartContent({ pickupMessage }: CartContentProps) {
  const router = useRouter();
  const { setCartCount } = useCart();
  const [cart, setCart] = useState<CartData | null>(null);
  const [deliveryOption, setDeliveryOption] = useState("delivery");
  const [couponCode, setCouponCode] = useState("");
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponMessage, setCouponMessage] = useState("");
  const [couponMessageType, setCouponMessageType] = useState<"success" | "error">("success");
  const [loading, setLoading] = useState(true);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [checkoutError, setCheckoutError] = useState("");

  const decodeHtmlEntities = (text: string) => {
    if (typeof document === "undefined") return text;
    const textarea = document.createElement("textarea");
    textarea.innerHTML = text;
    return textarea.value;
  };

  const loadCart = async () => {
    try {
      setLoading(true);
      setError("");

      const data = await cartRequest("cart");
      setCart(data);
      setCartCount(data?.items_count || 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to load cart."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCart();
  }, []);

  useEffect(() => {
    const savedOption = localStorage.getItem("delivery_or_pickup");
    if (savedOption === "delivery" || savedOption === "pickup") {
      setDeliveryOption(savedOption);
    }
  }, []);

  const formatPrice = (value: string, minorUnit: number, prefix: string, suffix: string) => {
    const amount = Number(value) / Math.pow(10, minorUnit);

    return `${prefix}${amount.toFixed(minorUnit)}${suffix}`;
  };

  const updateQuantity = async (key: string, quantity: number) => {
    try {
      setUpdatingKey(key);
      setError("");

      const updatedCart = await cartRequest("cart/update-item", "POST", {
        key,
        quantity,
      });

      setCart(updatedCart);
      setCartCount(updatedCart?.items_count || 0);
      if ((updatedCart?.items_count || 0) >= 3) {
        setCheckoutError("");
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to update quantity."
      );
    } finally {
      setUpdatingKey(null);
    }
  };

  const removeItem = async (key: string) => {
    try {
      setUpdatingKey(key);
      setError("");

      const updatedCart = await cartRequest("cart/remove-item", "POST", {
        key,
      });

      setCart(updatedCart);
      setCartCount(updatedCart?.items_count || 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to remove product."
      );
    } finally {
      setUpdatingKey(null);
    }
  };

  const applyCoupon = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    const code = couponCode.trim();

    if (!code) {
      setCouponMessage("Please enter a coupon code.");
      setCouponMessageType("error");
      return;
    }

    try {
      setCouponLoading(true);
      setCouponMessage("");
      setError("");

      const updatedCart = await cartRequest(
        "cart/apply-coupon",
        "POST",
        { code }
      );

      setCart(updatedCart);
      setCartCount(updatedCart?.items_count || 0);
      setCouponCode("");
      setCouponMessage("Coupon applied successfully!");
      setCouponMessageType("success");
    } catch (err) {
      setCouponMessage(
        err instanceof Error ? err.message : "Unable to apply coupon."
      );
      setCouponMessageType("error");
    } finally {
      setCouponLoading(false);
    }
  };

  const removeCoupon = async (code: string) => {
    try {
      setCouponLoading(true);
      setCouponMessage("");
      setError("");

      await cartRequest(
        `cart/coupons/${encodeURIComponent(code)}`,
        "DELETE"
      );

      const updatedCart = await cartRequest("cart");

      setCart(updatedCart);
      setCartCount(updatedCart?.items_count || 0);
      setCouponMessage(`Coupon "${code}" removed successfully.`);
      setCouponMessageType("success");
    } catch (err) {
      setCouponMessage(
        err instanceof Error ? err.message : "Unable to remove coupon."
      );
      setCouponMessageType("error");
    } finally {
      setCouponLoading(false);
    }
  };

  const handleProceedToCheckout = () => {
    if (deliveryOption === "delivery" && (cart?.items_count || 0) < 3) {
      setCheckoutError(
        "Free home delivery requires a minimum purchase of 3 items. Please add more items to your cart."
      );
      return;
    }

    setCheckoutError("");
    router.push("/checkout");
  };

  const renderBreadcrumb = () => (
    <nav className="cart-breadcrumb" aria-label="Breadcrumb">
      <Link href="/">Home</Link>
      <span>/</span>
      <Link href="/shop">Products</Link>
      <span>/</span>
      <span className="current" aria-current="page">Cart</span>
    </nav>
  );

  if (loading) {
    return (
      <div className="cart-content cart-loading-state">
        {renderBreadcrumb()}

        <div className="cart-heading">
          <div className="cart-heading-title">
            <h1>Shopping Cart</h1>
            <p className="cart-loading-note" role="status" aria-live="polite">
              Loading cart...
            </p>
          </div>

          <div
            className="cart-skeleton-box cart-skeleton-badge"
            aria-hidden="true"
          />
        </div>

        <div className="cart-layout" aria-hidden="true">
          <div className="cart-left">
            <div className="cart-products">
              {[0, 1].map((idx) => (
                <article className="cart-item cart-skeleton-card" key={idx}>
                  <div className="cart-item-image cart-skeleton-box cart-skeleton-image" />

                  <div className="cart-item-details">
                    <div className="cart-item-header">
                      <div className="cart-skeleton-box cart-skeleton-title" />
                      <div className="cart-skeleton-box cart-skeleton-price" />
                    </div>

                    <div className="cart-item-actions">
                      <div className="cart-skeleton-box cart-skeleton-stepper" />
                    </div>
                  </div>

                  <div className="cart-item-total">
                    <div className="cart-skeleton-box cart-skeleton-total-label" />
                    <div className="cart-skeleton-box cart-skeleton-total-value" />
                  </div>
                </article>
              ))}
            </div>

            <div className="delivery-options cart-skeleton-card">
              <div className="cart-skeleton-box cart-skeleton-section-title" />

              <div className="delivery-option-list">
                {[0, 1].map((idx) => (
                  <div
                    className="delivery-option-card cart-skeleton-option"
                    key={idx}
                  >
                    <div className="cart-skeleton-box cart-skeleton-radio" />
                    <div className="delivery-option-text cart-skeleton-option-text">
                      <div className="cart-skeleton-box cart-skeleton-option-title" />
                      <div className="cart-skeleton-box cart-skeleton-option-sub" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="cart-summary cart-skeleton-card">
            <div className="cart-skeleton-summary-heading">
              <div className="cart-skeleton-box cart-skeleton-summary-title" />
            </div>

            <div className="cart-coupon-form cart-skeleton-coupon">
              <div className="cart-skeleton-box cart-skeleton-coupon-label" />
              <div className="cart-coupon-input">
                <div className="cart-skeleton-box cart-skeleton-coupon-input" />
                <div className="cart-skeleton-box cart-skeleton-coupon-btn" />
              </div>
            </div>

            <div className="cart-summary-rows">
              <div className="cart-summary-row">
                <div className="cart-skeleton-box cart-skeleton-row-label" />
                <div className="cart-skeleton-box cart-skeleton-row-value" />
              </div>

              <div className="cart-summary-row">
                <div className="cart-skeleton-box cart-skeleton-row-label-sm" />
                <div className="cart-skeleton-box cart-skeleton-row-value-sm" />
              </div>

              <div className="cart-summary-row cart-grand-total">
                <div className="cart-skeleton-box cart-skeleton-total-key" />
                <div className="cart-skeleton-box cart-skeleton-total-amount" />
              </div>
            </div>

            <div className="cart-skeleton-box cart-skeleton-shipping-note" />
            <div className="cart-skeleton-box cart-skeleton-checkout-btn" />
          </aside>
        </div>
      </div>
    );
  }

  if (error && !cart) {
    return (
      <div className="cart-content">
        {renderBreadcrumb()}
        <div className="cart-status cart-status-error">
          <h2>Unable to load cart</h2>
          <p>{error}</p>
          <button type="button" className="cart-pill-btn" onClick={loadCart}>
            Try Again
          </button>
        </div>
      </div>
    );
  }

  if (!cart || !Array.isArray(cart.items) || cart.items.length === 0) {
    return (
      <div className="cart-content">
        {renderBreadcrumb()}
        <div className="cart-empty">
          <div className="cart-empty-icon" aria-hidden="true">
            <svg
              width="36"
              height="36"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </svg>
          </div>
          <h2>Your cart is empty</h2>
          <p>You haven&apos;t added any products to your cart yet.</p>
          <Link href="/shop" className="cart-pill-btn">
            Continue Shopping
          </Link>
        </div>
      </div>
    );
  }

  const currency = cart.totals;
  const itemsRemainingForDelivery = Math.max(0, 3 - cart.items_count);

  return (
    <div className="cart-content">
      {renderBreadcrumb()}

      <div className="cart-heading">
        <div className="cart-heading-title">
          <h1>Shopping Cart</h1>
          <p>
            {cart.items_count} {cart.items_count === 1 ? "item" : "items"} in your cart
          </p>
        </div>

        <div
          className={`cart-fulfillment-badge ${
            deliveryOption === "pickup"
              ? "is-pickup"
              : itemsRemainingForDelivery === 0
              ? "is-ready"
              : "is-pending"
          }`}
        >
          {deliveryOption === "pickup"
            ? "Warehouse pickup selected"
            : itemsRemainingForDelivery === 0
            ? "Free home delivery unlocked"
            : `Add ${itemsRemainingForDelivery} more item${itemsRemainingForDelivery === 1 ? "" : "s"} for free home delivery`}
        </div>
      </div>

      {error && (
        <div className="cart-error" role="alert">
          {error}
        </div>
      )}

      <div className="cart-layout">
        <div className="cart-left">
          <div className="cart-products">
            {cart.items.map((item) => {
              const isUpdating = updatingKey === item.key;
              const decodedName = decodeHtmlEntities(item.name);

              return (
                <article
                  className={`cart-item${isUpdating ? " is-updating" : ""}`}
                  key={item.key}
                >
                  <Link
                    href={item.permalink}
                    className="cart-item-image"
                    aria-label={decodedName}
                  >
                    {item.images[0]?.src ? (
                      <Image
                        src={item.images[0].src}
                        alt={item.images[0].alt || decodedName}
                        width={110}
                        height={110}
                      />
                    ) : (
                      <span className="cart-item-placeholder" aria-hidden="true">
                        No Image
                      </span>
                    )}
                  </Link>

                  <div className="cart-item-details">
                    <div className="cart-item-header">
                      <h3>
                        <Link href={item.permalink}>{decodedName}</Link>
                      </h3>

                      <p className="cart-item-price">
                        {formatPrice(
                          item.prices.price,
                          currency.currency_minor_unit,
                          currency.currency_prefix,
                          currency.currency_suffix
                        )}{" "}
                        <span>each</span>
                      </p>
                    </div>

                    <div className="cart-item-actions">
                      <div
                        className="cart-quantity"
                        role="group"
                        aria-label={`Quantity for ${decodedName}`}
                      >
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${decodedName}`}
                          disabled={
                            isUpdating ||
                            !item.quantity_limits.editable ||
                            item.quantity <= item.quantity_limits.minimum
                          }
                          onClick={() =>
                            updateQuantity(item.key, item.quantity - 1)
                          }
                        >
                          &minus;
                        </button>

                        <span aria-live="polite">{item.quantity}</span>

                        <button
                          type="button"
                          aria-label={`Increase quantity of ${decodedName}`}
                          disabled={
                            isUpdating ||
                            !item.quantity_limits.editable ||
                            item.quantity >= item.quantity_limits.maximum
                          }
                          onClick={() =>
                            updateQuantity(item.key, item.quantity + 1)
                          }
                        >
                          +
                        </button>
                      </div>

                      <button
                        type="button"
                        className="cart-remove"
                        aria-label={`Remove ${decodedName}`}
                        disabled={isUpdating}
                        onClick={() => removeItem(item.key)}
                      >
                        <svg
                          width="15"
                          height="15"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          aria-hidden="true"
                        >
                          <polyline points="3 6 5 6 21 6" />
                          <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                          <path d="M10 11v6" />
                          <path d="M14 11v6" />
                          <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                        </svg>
                        <span className="cart-remove-label">
                          {isUpdating ? "Updating..." : "Remove"}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="cart-item-total">
                    <span className="cart-item-total-label">Subtotal</span>
                    <strong>
                      {formatPrice(
                        item.totals.line_subtotal,
                        currency.currency_minor_unit,
                        currency.currency_prefix,
                        currency.currency_suffix
                      )}
                    </strong>
                  </div>
                </article>
              );
            })}
          </div>

          <section className="delivery-options" aria-labelledby="delivery-options-heading">
            <h3 id="delivery-options-heading">How would you like to get your order?</h3>

            <div className="delivery-option-list">
              <label
                className={`delivery-option-card${
                  deliveryOption === "delivery" ? " is-selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="delivery_or_pickup"
                  value="delivery"
                  checked={deliveryOption === "delivery"}
                  onChange={() => {
                    setDeliveryOption("delivery");
                    localStorage.setItem("delivery_or_pickup", "delivery");
                    setCheckoutError("");
                  }}
                />
                <span className="delivery-radio-indicator" aria-hidden="true" />
                <span className="delivery-option-text">
                  <strong>Free Home Delivery</strong>
                  <span>Free delivery to my door with a 3 item minimum purchase.</span>
                </span>
              </label>

              <label
                className={`delivery-option-card${
                  deliveryOption === "pickup" ? " is-selected" : ""
                }`}
              >
                <input
                  type="radio"
                  name="delivery_or_pickup"
                  value="pickup"
                  checked={deliveryOption === "pickup"}
                  onChange={() => {
                    setDeliveryOption("pickup");
                    localStorage.setItem("delivery_or_pickup", "pickup");
                    setCheckoutError("");
                  }}
                />
                <span className="delivery-radio-indicator" aria-hidden="true" />
                <span className="delivery-option-text">
                  <strong>Warehouse Pick Up</strong>
                  <span>Warehouse pick up at Pepsi Cola CU Bottling Co. in Champaign.</span>
                </span>
              </label>
            </div>

            {deliveryOption === "pickup" && pickupMessage && (
              <div className="cart-pickup-banner">
                <span className="cart-pickup-banner-icon" aria-hidden="true">
                  <svg
                    width="16"
                    height="16"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="16" x2="12" y2="12" />
                    <line x1="12" y1="8" x2="12.01" y2="8" />
                  </svg>
                </span>
                <span className="cart-pickup-banner-text">
                  {decodeHtmlEntities(pickupMessage)}
                </span>
              </div>
            )}
          </section>
        </div>

        <aside className="cart-summary" aria-label="Order summary">
          <h2>Cart Summary</h2>

          <form className="cart-coupon-form" onSubmit={applyCoupon}>
            <label htmlFor="cart-coupon-code">Have a coupon?</label>

            <div className="cart-coupon-input">
              <input
                id="cart-coupon-code"
                type="text"
                placeholder="Enter coupon code"
                value={couponCode}
                onChange={(e) => {
                  setCouponCode(e.target.value);
                  setCouponMessage("");
                }}
                disabled={couponLoading}
              />

              <button type="submit" disabled={couponLoading}>
                {couponLoading ? "Applying..." : "Apply"}
              </button>
            </div>

            {couponMessage && (
              <p className={`cart-coupon-message ${couponMessageType}`} role="status">
                {decodeHtmlEntities(couponMessage)}
              </p>
            )}
          </form>

          <div className="cart-summary-rows">
            <div className="cart-summary-row">
              <span>Subtotal</span>
              <span className="cart-summary-amount">
                {formatPrice(
                  currency.total_items,
                  currency.currency_minor_unit,
                  currency.currency_prefix,
                  currency.currency_suffix
                )}
              </span>
            </div>

            {cart.coupons?.map((coupon) => (
              <div
                className="cart-summary-row cart-coupon-discount"
                key={coupon.code}
              >
                <div className="cart-applied-coupon">
                  <div className="cart-applied-coupon-top">
                    <span>Coupon ({coupon.code})</span>
                    <span className="cart-coupon-applied-label">Applied</span>
                  </div>

                  <button
                    type="button"
                    className="cart-remove-coupon"
                    onClick={() => removeCoupon(coupon.code)}
                    disabled={couponLoading}
                  >
                    Remove
                  </button>
                </div>

                <strong className="cart-summary-amount">
                  -
                  {formatPrice(
                    coupon.totals.total_discount,
                    coupon.totals.currency_minor_unit,
                    coupon.totals.currency_prefix,
                    coupon.totals.currency_suffix
                  )}
                </strong>
              </div>
            ))}

            <div className="cart-summary-row">
              <span>Tax</span>
              <span className="cart-summary-amount">
                {formatPrice(
                  currency.total_tax,
                  currency.currency_minor_unit,
                  currency.currency_prefix,
                  currency.currency_suffix
                )}
              </span>
            </div>

            <div className="cart-summary-row cart-grand-total">
              <strong>Total</strong>
              <strong className="cart-summary-amount">
                {formatPrice(
                  currency.total_price,
                  currency.currency_minor_unit,
                  currency.currency_prefix,
                  currency.currency_suffix
                )}
              </strong>
            </div>
          </div>

          <p className="cart-shipping-note">
            Shipping charges are calculated during checkout.
          </p>

          <button
            type="button"
            className="cart-checkout-btn"
            onClick={handleProceedToCheckout}
          >
            Proceed to Checkout
          </button>

          {checkoutError && (
            <p className="cart-checkout-error" role="alert">
              {checkoutError}
            </p>
          )}

          <Link href="/shop" className="continue-shopping">
            &larr; Continue Shopping
          </Link>
        </aside>
      </div>
    </div>
  );
}
