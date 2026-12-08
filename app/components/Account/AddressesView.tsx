"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AccountApiError,
  AccountUser,
  countryName,
  fetchCheckoutFields,
  fetchProfile,
  stateName,
  WcAddress,
} from "@/app/lib/account-profile";
import AccountLayout from "./AccountLayout";

function AddressCard({
  title,
  editHref,
  address,
  states,
  showEmail,
}: {
  title: string;
  editHref: string;
  address?: WcAddress;
  states?: Record<string, string>;
  showEmail: boolean;
}) {
  const configured = !!(address && (address.address_1 || address.city || address.first_name));
  const name = [address?.first_name, address?.last_name].filter(Boolean).join(" ");
  const cityLine = [address?.city, stateName(address?.state, states), address?.postcode]
    .filter(Boolean)
    .join(", ");

  return (
    <section className="address-card">
      <div className="address-card-head">
        <h3>{title}</h3>
        <Link href={editHref} className="orders-button">
          {configured ? "Edit" : "Add"}
        </Link>
      </div>

      {configured ? (
        <address>
          {name && <span>{name}</span>}
          {address?.company && <span>{address.company}</span>}
          {address?.address_1 && <span>{address.address_1}</span>}
          {address?.address_2 && <span>{address.address_2}</span>}
          {cityLine && <span>{cityLine}</span>}
          {address?.country && <span>{countryName(address.country)}</span>}
          {address?.phone && <span className="address-meta">Phone: {address.phone}</span>}
          {showEmail && address?.email && (
            <span className="address-meta">Email: {address.email}</span>
          )}
        </address>
      ) : (
        <p className="orders-muted">You have not set up this address yet.</p>
      )}
    </section>
  );
}

export default function AddressesView() {
  const [user, setUser] = useState<AccountUser | null>(null);
  const [states, setStates] = useState<Record<string, string>>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; needsLogin: boolean } | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([
      fetchProfile(controller.signal),
      // State names are only a nicety; the page still works without them.
      fetchCheckoutFields(controller.signal).catch(() => null),
    ])
      .then(([profile, fields]) => {
        setUser(profile);
        setStates(fields?.billing_states);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setError({
          message: err instanceof Error ? err.message : "Unable to load your addresses.",
          needsLogin: err instanceof AccountApiError && err.status === 401,
        });
        setLoading(false);
      });

    return () => controller.abort();
  }, []);

  return (
    <AccountLayout>
      <h2>Addresses</h2>

      {loading && (
        <div className="account-skeleton-section">
          <p className="account-loading-note" role="status" aria-live="polite">
            Loading your addresses...
          </p>
          <div className="account-skeleton-box account-skeleton-line is-intro" aria-hidden="true" />

          <div className="address-grid" aria-hidden="true">
            {[0, 1].map((idx) => (
              <div className="address-card" key={idx}>
                <div className="address-card-head">
                  <div className="account-skeleton-box account-skeleton-subheading" />
                  <div className="account-skeleton-box account-skeleton-btn-sm" />
                </div>
                <div className="account-skeleton-stack">
                  <div className="account-skeleton-box account-skeleton-line is-short" />
                  <div className="account-skeleton-box account-skeleton-line" />
                  <div className="account-skeleton-box account-skeleton-line" />
                  <div className="account-skeleton-box account-skeleton-line is-short" />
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

      {!loading && user && (
        <>
          <p className="orders-muted address-intro">
            The following addresses are used on the checkout page by default.
          </p>
          <div className="address-grid">
            <AddressCard
              title="Billing address"
              editHref="/my-account/edit-address/billing"
              address={user.billing}
              states={states}
              showEmail
            />
            <AddressCard
              title="Shipping address"
              editHref="/my-account/edit-address/shipping"
              address={user.shipping}
              states={states}
              showEmail={false}
            />
          </div>
        </>
      )}
    </AccountLayout>
  );
}
