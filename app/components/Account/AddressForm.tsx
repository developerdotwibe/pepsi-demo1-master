"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AccountApiError,
  CheckoutFieldsConfig,
  countryName,
  fetchCheckoutFields,
  fetchProfile,
  FieldConfig,
  saveAddress,
  WcAddress,
} from "@/app/lib/account-profile";
import AccountLayout from "./AccountLayout";

type Kind = "billing" | "shipping";

interface FieldDef {
  name: keyof WcAddress;
  label: string;
  type: "text" | "email" | "tel" | "country" | "state";
  required: boolean;
  autoComplete: string;
}

// Field order as specified. Labels / required / select options are overridden
// by the checkout-fields API wherever it defines the field.
const BILLING_FIELDS: FieldDef[] = [
  { name: "email", label: "Email address", type: "email", required: true, autoComplete: "email" },
  { name: "first_name", label: "First name", type: "text", required: true, autoComplete: "given-name" },
  { name: "last_name", label: "Last name", type: "text", required: true, autoComplete: "family-name" },
  { name: "company", label: "Company name", type: "text", required: false, autoComplete: "organization" },
  { name: "country", label: "Country / Region", type: "country", required: true, autoComplete: "country" },
  { name: "address_1", label: "Street address", type: "text", required: true, autoComplete: "address-line1" },
  { name: "address_2", label: "Apartment, suite, unit, etc.", type: "text", required: false, autoComplete: "address-line2" },
  { name: "city", label: "Town / City", type: "text", required: true, autoComplete: "address-level2" },
  { name: "state", label: "State", type: "state", required: true, autoComplete: "address-level1" },
  { name: "postcode", label: "ZIP Code", type: "text", required: true, autoComplete: "postal-code" },
  { name: "phone", label: "Phone", type: "tel", required: true, autoComplete: "tel" },
];

// Shipping has no email field.
const SHIPPING_FIELDS: FieldDef[] = BILLING_FIELDS.filter((field) => field.name !== "email");

const REQUIRED_OPTIONAL = ["company", "address_2"];

export default function AddressForm({ kind }: { kind: Kind }) {
  const router = useRouter();
  const fields = kind === "billing" ? BILLING_FIELDS : SHIPPING_FIELDS;

  const [config, setConfig] = useState<CheckoutFieldsConfig | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ message: string; needsLogin: boolean } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    Promise.all([fetchProfile(controller.signal), fetchCheckoutFields(controller.signal)])
      .then(([profile, fieldConfig]) => {
        const address = (kind === "billing" ? profile.billing : profile.shipping) || {};
        const initial: Record<string, string> = {};
        fields.forEach((field) => {
          initial[field.name] = String(address[field.name] ?? "");
        });
        setValues(initial);
        setConfig(fieldConfig);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setLoadError({
          message: err instanceof Error ? err.message : "Unable to load this form.",
          needsLogin: err instanceof AccountApiError && err.status === 401,
        });
        setLoading(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const fieldConfig = (name: string): FieldConfig | undefined =>
    (config?.[kind] as Record<string, FieldConfig> | undefined)?.[`${kind}_${name}`];

  const labelFor = (field: FieldDef) => {
    const label = fieldConfig(field.name)?.label || field.label;
    // The API labels carry hints like "(We currently only deliver to ...)".
    return label;
  };

  const isRequired = (field: FieldDef) => {
    const cfg = fieldConfig(field.name);
    if (REQUIRED_OPTIONAL.includes(field.name)) return false;
    return typeof cfg?.required === "boolean" ? cfg.required : field.required;
  };

  // Options for a select: from the API (city / postcode / ...), the states list
  // for the state field, or United States (+ the saved country) for country.
  const optionsFor = (field: FieldDef): [string, string][] | null => {
    const current = values[field.name];
    let options: [string, string][] | null = null;

    if (field.type === "state") {
      options = Object.entries(config?.billing_states || {});
    } else if (field.type === "country") {
      const countries = new Set(["US"]);
      if (current) countries.add(current);
      options = [...countries].map((code) => [code, countryName(code)]);
    } else {
      const apiOptions = fieldConfig(field.name)?.options;
      if (apiOptions && fieldConfig(field.name)?.type === "select") {
        options = Object.entries(apiOptions).filter(([value]) => value !== "");
      }
    }

    // Never silently drop a saved value that is not in the list.
    if (options && current && !options.some(([value]) => value === current)) {
      options = [...options, [current, current]];
    }
    return options;
  };

  const update = (name: string, value: string) => {
    setValues((previous) => ({ ...previous, [name]: value }));
    setFieldErrors((previous) => ({ ...previous, [name]: "" }));
    setSaved(false);
  };

  const validate = () => {
    const errors: Record<string, string> = {};
    fields.forEach((field) => {
      const value = (values[field.name] || "").trim();
      if (isRequired(field) && !value) {
        errors[field.name] = `${labelFor(field).replace(/\s*\(.*\)$/, "")} is required.`;
      } else if (field.type === "email" && value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
        errors[field.name] = "Enter a valid email address.";
      }
    });
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving) return; // no duplicate submissions

    setFormError("");
    setSaved(false);
    if (!validate()) return;

    // Exactly the prefixed field names for this address type, nothing else.
    const payload: Record<string, string> = {};
    fields.forEach((field) => {
      payload[`${kind}_${field.name}`] = (values[field.name] || "").trim();
    });

    setSaving(true);
    try {
      await saveAddress(kind, payload);
      setSaved(true);
      // The Addresses page re-fetches the profile, so it shows the new values.
      setTimeout(() => router.push("/my-account/edit-address"), 1200);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "We could not save your address.");
      setSaving(false);
    }
  };

  const title = kind === "billing" ? "Billing address" : "Shipping address";

  return (
    <AccountLayout>
      <Link href="/my-account/edit-address" className="orders-back">
        ← Back to addresses
      </Link>
      <h2>{title}</h2>

      {loading && (
        <div className="account-skeleton-section">
          <p className="account-loading-note" role="status" aria-live="polite">
            Loading your address...
          </p>

          <div className="account-form-grid" aria-hidden="true">
            <div className="account-form-field wide">
              <div className="account-skeleton-box account-skeleton-label" />
              <div className="account-skeleton-box account-skeleton-input" />
            </div>
            {[0, 1].map((idx) => (
              <div className="account-form-field" key={`pair-a-${idx}`}>
                <div className="account-skeleton-box account-skeleton-label" />
                <div className="account-skeleton-box account-skeleton-input" />
              </div>
            ))}
            <div className="account-form-field wide">
              <div className="account-skeleton-box account-skeleton-label" />
              <div className="account-skeleton-box account-skeleton-input" />
            </div>
            {[0, 1].map((idx) => (
              <div className="account-form-field" key={`pair-b-${idx}`}>
                <div className="account-skeleton-box account-skeleton-label" />
                <div className="account-skeleton-box account-skeleton-input" />
              </div>
            ))}
          </div>

          <div className="account-skeleton-box account-skeleton-save-btn" aria-hidden="true" />
        </div>
      )}

      {!loading && loadError && (
        <div className="orders-status orders-error" role="alert">
          <p>{loadError.message}</p>
          {loadError.needsLogin && (
            <Link href="/my-account" className="orders-button">
              Log in
            </Link>
          )}
        </div>
      )}

      {!loading && !loadError && (
        <form className="account-form" onSubmit={handleSubmit} noValidate>
          <div className="account-form-grid">
            {fields.map((field) => {
              const id = `${kind}_${field.name}`;
              const options = optionsFor(field);
              const required = isRequired(field);
              const error = fieldErrors[field.name];
              const wide = ["email", "country", "address_1", "address_2", "company"].includes(field.name);

              return (
                <div key={id} className={`account-form-field${wide ? " wide" : ""}`}>
                  <label htmlFor={id}>
                    {labelFor(field)}
                    {required && <span aria-hidden="true"> *</span>}
                  </label>

                  {options ? (
                    <select
                      id={id}
                      name={id}
                      value={values[field.name] || ""}
                      onChange={(e) => update(field.name, e.target.value)}
                      required={required}
                      aria-invalid={!!error}
                      autoComplete={field.autoComplete}
                      disabled={saving}
                    >
                      <option value="">Please choose one</option>
                      {options.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={id}
                      name={id}
                      type={field.type === "email" || field.type === "tel" ? field.type : "text"}
                      value={values[field.name] || ""}
                      onChange={(e) => update(field.name, e.target.value)}
                      required={required}
                      aria-invalid={!!error}
                      autoComplete={field.autoComplete}
                      disabled={saving}
                    />
                  )}

                  {error && (
                    <p className="account-form-error" role="alert">
                      {error}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {formError && (
            <p className="account-form-banner account-form-error" role="alert">
              {formError}
            </p>
          )}
          {saved && (
            <p className="account-form-banner account-form-success" role="status">
              Address saved. Returning to your addresses...
            </p>
          )}

          <button type="submit" className="orders-button account-form-submit" disabled={saving || saved}>
            {saving ? "Saving..." : "Save address"}
          </button>
        </form>
      )}
    </AccountLayout>
  );
}
