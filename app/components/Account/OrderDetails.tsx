"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AccountOrder,
  AccountOrdersError,
  fetchAccountApi,
  formatAddressLines,
  formatMoney,
  formatOrderDate,
  statusLabel,
} from "@/app/lib/account-orders";
import AccountLayout from "./AccountLayout";

export default function OrderDetails({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<AccountOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; needsLogin: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchAccountApi<AccountOrder>(`/api/account/orders/${orderId}`, controller.signal)
      .then((result) => {
        setOrder(result);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        const status = err instanceof AccountOrdersError ? err.status : 0;
        setError({
          message:
            status === 404
              ? "We could not find this order on your account."
              : err instanceof Error
              ? err.message
              : "We could not load this order.",
          needsLogin: status === 401,
        });
        setLoading(false);
      });

    return () => controller.abort();
  }, [orderId]);

  const billingLines = order ? formatAddressLines(order.billing) : [];
  const shippingLines = order ? formatAddressLines(order.shipping) : [];

  return (
    <AccountLayout>
      <Link href="/my-account/orders" className="orders-back">
        ← Back to orders
      </Link>

      {loading && (
        <div className="account-skeleton-section">
          <div className="account-skeleton-box account-skeleton-heading" aria-hidden="true" />
          <p className="account-loading-note" role="status" aria-live="polite">
            Loading order...
          </p>

          <div className="orders-summary account-skeleton-summary" aria-hidden="true">
            {[0, 1, 2, 3].map((idx) => (
              <div className="account-skeleton-summary-item" key={idx}>
                <div className="account-skeleton-box account-skeleton-label" />
                <div className="account-skeleton-box account-skeleton-value" />
              </div>
            ))}
          </div>

          <div className="orders-section" aria-hidden="true">
            <div className="account-skeleton-box account-skeleton-subheading" />
            {[0, 1].map((idx) => (
              <div className="account-skeleton-item-row" key={idx}>
                <div className="account-skeleton-box account-skeleton-thumb" />
                <div className="account-skeleton-box account-skeleton-line" />
                <div className="account-skeleton-box account-skeleton-cell is-sm" />
              </div>
            ))}
          </div>

          <div className="orders-addresses" aria-hidden="true">
            {[0, 1].map((idx) => (
              <div className="orders-section" key={idx}>
                <div className="account-skeleton-box account-skeleton-subheading" />
                <div className="account-skeleton-stack">
                  <div className="account-skeleton-box account-skeleton-line" />
                  <div className="account-skeleton-box account-skeleton-line is-short" />
                  <div className="account-skeleton-box account-skeleton-line" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && error && (
        <div className="orders-status orders-error" role="alert">
          <p>{error.message}</p>
          {error.needsLogin && (
            <Link href="/my-account" className="orders-button">
              Log in
            </Link>
          )}
        </div>
      )}

      {!loading && order && (
        <>
          <h2>Order #{order.number}</h2>

          <ul className="orders-summary">
            <li>
              <span>Date</span>
              <strong>{formatOrderDate(order.date_created)}</strong>
            </li>
            <li>
              <span>Status</span>
              <strong>
                <span className={`order-status order-status-${order.status}`}>
                  {statusLabel(order.status)}
                </span>
              </strong>
            </li>
            {order.payment_method_title && (
              <li>
                <span>Payment method</span>
                <strong>{order.payment_method_title}</strong>
              </li>
            )}
            <li>
              <span>Total</span>
              <strong>{formatMoney(order.total, order)}</strong>
            </li>
          </ul>

          {order.fulfilment.length > 0 && (
            <section className="orders-section">
              <h3>Delivery / pickup</h3>
              {order.fulfilment.map((item) => (
                <p key={item.key}>
                  <span className="orders-muted">{item.key}:</span> {item.value}
                </p>
              ))}
            </section>
          )}

          <section className="orders-section">
            <h3>Products</h3>
            <table className="orders-table orders-items">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Qty</th>
                  <th>Price</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {order.line_items.map((item) => (
                  <tr key={item.id}>
                    <td data-label="Product">
                      <div className="orders-product">
                        {item.image?.src && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={item.image.src} alt={item.name} width={56} height={56} />
                        )}
                        <span>{item.name}</span>
                      </div>
                    </td>
                    <td data-label="Qty">{item.quantity}</td>
                    <td data-label="Price">
                      {item.price !== undefined && item.price !== ""
                        ? formatMoney(item.price, order)
                        : "—"}
                    </td>
                    <td data-label="Total">{formatMoney(item.total, order)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="orders-section">
            <h3>Order summary</h3>
            <dl className="orders-totals">
              <div>
                <dt>Subtotal</dt>
                <dd>{formatMoney(order.subtotal, order)}</dd>
              </div>
              {Number(order.discount_total) > 0 && (
                <div>
                  <dt>Discount</dt>
                  <dd>-{formatMoney(order.discount_total, order)}</dd>
                </div>
              )}
              <div>
                <dt>Shipping</dt>
                <dd>
                  {Number(order.shipping_total) === 0
                    ? "Free"
                    : formatMoney(order.shipping_total, order)}
                </dd>
              </div>
              <div>
                <dt>Tax</dt>
                <dd>{formatMoney(order.total_tax, order)}</dd>
              </div>
              <div className="orders-grand-total">
                <dt>Total</dt>
                <dd>{formatMoney(order.total, order)}</dd>
              </div>
            </dl>
          </section>

          <div className="orders-addresses">
            {billingLines.length > 0 && (
              <section className="orders-section">
                <h3>Billing address</h3>
                <address>
                  {billingLines.map((line, index) => (
                    <span key={index}>
                      {line}
                      <br />
                    </span>
                  ))}
                  {order.billing.phone && <span>Phone: {order.billing.phone}<br /></span>}
                  {order.billing.email && <span>Email: {order.billing.email}</span>}
                </address>
              </section>
            )}

            {shippingLines.length > 0 && (
              <section className="orders-section">
                <h3>Delivery address</h3>
                <address>
                  {shippingLines.map((line, index) => (
                    <span key={index}>
                      {line}
                      <br />
                    </span>
                  ))}
                  {order.shipping.phone && <span>Phone: {order.shipping.phone}</span>}
                </address>
              </section>
            )}
          </div>
        </>
      )}
    </AccountLayout>
  );
}
