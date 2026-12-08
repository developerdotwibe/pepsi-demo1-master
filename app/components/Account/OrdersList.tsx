"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AccountOrdersError,
  AccountOrdersPage,
  fetchAccountApi,
  formatMoney,
  formatOrderDate,
  statusLabel,
} from "@/app/lib/account-orders";
import AccountLayout from "./AccountLayout";

const PER_PAGE = 10;

export default function OrdersList() {
  const [page, setPage] = useState(1);
  const [data, setData] = useState<AccountOrdersPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; needsLogin: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchAccountApi<AccountOrdersPage>(
      `/api/account/orders?page=${page}&per_page=${PER_PAGE}`,
      controller.signal
    )
      .then((result) => {
        setData(result);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        const status = err instanceof AccountOrdersError ? err.status : 0;
        setError({
          message: err instanceof Error ? err.message : "We could not load your orders.",
          needsLogin: status === 401,
        });
        setLoading(false);
      });

    return () => controller.abort();
  }, [page]);

  const totalPages = data?.total_pages ?? 0;

  return (
    <AccountLayout>
      <h2>Orders</h2>

      {loading && (
        <div className="account-skeleton-section">
          <p className="account-loading-note" role="status" aria-live="polite">
            Loading your orders...
          </p>

          <div className="account-skeleton-orders" aria-hidden="true">
            <div className="account-skeleton-table-head">
              <div className="account-skeleton-box account-skeleton-th" />
              <div className="account-skeleton-box account-skeleton-th" />
              <div className="account-skeleton-box account-skeleton-th" />
              <div className="account-skeleton-box account-skeleton-th is-wide" />
              <div className="account-skeleton-box account-skeleton-th" />
              <div className="account-skeleton-box account-skeleton-th" />
            </div>

            {[0, 1, 2].map((idx) => (
              <div className="account-skeleton-order-row" key={idx}>
                <div className="account-skeleton-box account-skeleton-cell is-sm" />
                <div className="account-skeleton-box account-skeleton-cell" />
                <div className="account-skeleton-box account-skeleton-pill-sm" />
                <div className="account-skeleton-box account-skeleton-cell is-lg" />
                <div className="account-skeleton-box account-skeleton-cell is-sm" />
                <div className="account-skeleton-box account-skeleton-btn-sm" />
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

      {!loading && !error && data && data.orders.length === 0 && (
        <div className="orders-status">
          <p>You have not placed any orders yet.</p>
          <Link href="/shop" className="orders-button">
            Browse products
          </Link>
        </div>
      )}

      {!loading && !error && data && data.orders.length > 0 && (
        <>
          <table className="orders-table">
            <thead>
              <tr>
                <th>Order</th>
                <th>Date</th>
                <th>Status</th>
                <th>Products</th>
                <th>Total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {data.orders.map((order) => (
                <tr key={order.id}>
                  <td data-label="Order">#{order.number}</td>
                  <td data-label="Date">{formatOrderDate(order.date_created)}</td>
                  <td data-label="Status">
                    <span className={`order-status order-status-${order.status}`}>
                      {statusLabel(order.status)}
                    </span>
                  </td>
                  <td data-label="Products">
                    <ul className="orders-products">
                      {order.line_items.map((item) => (
                        <li key={item.id}>
                          <span className="orders-product-name">{item.name}</span>
                          <span className="orders-product-qty">× {item.quantity}</span>
                        </li>
                      ))}
                    </ul>
                  </td>
                  <td data-label="Total">{formatMoney(order.total, order)}</td>
                  <td data-label="Action">
                    <Link
                      href={`/my-account/view-order/${order.id}`}
                      className="orders-button"
                    >
                      View
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {totalPages > 1 && (
            <div className="orders-pagination">
              <button
                type="button"
                className="orders-button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
              >
                Previous
              </button>
              <span>
                Page {data.page} of {totalPages}
              </span>
              <button
                type="button"
                className="orders-button"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={page >= totalPages}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </AccountLayout>
  );
}