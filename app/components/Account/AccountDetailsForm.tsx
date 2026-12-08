"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import {
  AccountApiError,
  AccountUser,
  fetchProfile,
  postAccountAction,
} from "@/app/lib/account-profile";
import AccountLayout from "./AccountLayout";

type Message = { type: "success" | "error"; text: string } | null;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AccountDetailsForm() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<{ message: string; needsLogin: boolean } | null>(null);
  // Section 1: account information
  const [info, setInfo] = useState({ first_name: "", last_name: "", display_name: "", email: "" });
  const [infoErrors, setInfoErrors] = useState<Record<string, string>>({});
  const [infoMessage, setInfoMessage] = useState<Message>(null);
  const [savingInfo, setSavingInfo] = useState(false);

  // Section 2: password change
  const emptyPasswords = { current_password: "", new_password: "", confirm_password: "" };
  const [passwords, setPasswords] = useState(emptyPasswords);
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [passwordMessage, setPasswordMessage] = useState<Message>(null);
  const [savingPassword, setSavingPassword] = useState(false);

  const applyProfile = (user: AccountUser) => {
    setInfo({
      first_name: user.first_name || "",
      last_name: user.last_name || "",
      // The profile API exposes the display name as "name".
      display_name: user.display_name || user.name || "",
      email: user.email || "",
    });
  };

  useEffect(() => {
    const controller = new AbortController();

    fetchProfile(controller.signal)
      .then((user) => {
        applyProfile(user);
        setLoading(false);
      })
      .catch((err) => {
        if ((err as Error).name === "AbortError") return;
        setLoadError({
          message: err instanceof Error ? err.message : "Unable to load your account details.",
          needsLogin: err instanceof AccountApiError && err.status === 401,
        });
        setLoading(false);
      });

    return () => controller.abort();
  }, []);

  const submitInfo = async (event: FormEvent) => {
    event.preventDefault();
    if (savingInfo) return;

    setInfoMessage(null);

    const values = {
      first_name: info.first_name.trim(),
      last_name: info.last_name.trim(),
      display_name: info.display_name.trim(),
      email: info.email.trim(),
    };

    const errors: Record<string, string> = {};
    if (!values.first_name) errors.first_name = "First name is required.";
    if (!values.last_name) errors.last_name = "Last name is required.";
    if (!values.display_name) errors.display_name = "Display name is required.";
    if (!values.email) errors.email = "Email address is required.";
    else if (!EMAIL_PATTERN.test(values.email)) errors.email = "Enter a valid email address.";

    setInfoErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSavingInfo(true);
    try {
      // Only the four account fields; no password data in this request.
      const result = await postAccountAction("edit-account", values);
      // Re-read the profile so the form shows what WordPress actually saved.
      try {
        applyProfile(await fetchProfile());
      } catch {
        setInfo(values);
      }
      setInfoMessage({ type: "success", text: result?.message || "Account details updated successfully." });
    } catch (err) {
      setInfoMessage({
        type: "error",
        text: err instanceof Error ? err.message : "We could not update your account.",
      });
    } finally {
      setSavingInfo(false);
    }
  };

  const submitPassword = async (event: FormEvent) => {
    event.preventDefault();
    if (savingPassword) return;

    setPasswordMessage(null);

    const errors: Record<string, string> = {};
    if (!passwords.current_password) errors.current_password = "Enter your current password.";
    if (!passwords.new_password) errors.new_password = "Enter a new password.";
    if (!passwords.confirm_password) errors.confirm_password = "Confirm your new password.";
    if (
      passwords.new_password &&
      passwords.confirm_password &&
      passwords.new_password !== passwords.confirm_password
    ) {
      errors.confirm_password = "The new passwords do not match.";
    }

    setPasswordErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSavingPassword(true);
    try {
      const result = await postAccountAction("change-password", {
        current_password: passwords.current_password,
        new_password: passwords.new_password,
        confirm_password: passwords.confirm_password,
      });
      setPasswords(emptyPasswords);
      setPasswordMessage({ type: "success", text: result?.message || "Password changed successfully." });
    } catch (err) {
      setPasswordMessage({
        type: "error",
        text: err instanceof Error ? err.message : "We could not change your password.",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  const infoField = (
    name: keyof typeof info,
    label: string,
    type: string,
    autoComplete: string,
    wide = false
  ) => (
    <div className={`account-form-field${wide ? " wide" : ""}`}>
      <label htmlFor={`account_${name}`}>
        {label} <span aria-hidden="true">*</span>
      </label>
      <input
        id={`account_${name}`}
        name={`account_${name}`}
        type={type}
        value={info[name]}
        onChange={(e) => {
          setInfo((previous) => ({ ...previous, [name]: e.target.value }));
          setInfoErrors((previous) => ({ ...previous, [name]: "" }));
          setInfoMessage(null);
        }}
        autoComplete={autoComplete}
        aria-describedby={name === "display_name" ? "account_display_name_description" : undefined}
        aria-invalid={!!infoErrors[name]}
        disabled={savingInfo}
        required
      />
      {infoErrors[name] && (
        <p className="account-form-error" role="alert">
          {infoErrors[name]}
        </p>
      )}
    </div>
  );

  const passwordField = (
    name: keyof typeof passwords,
    inputName: string,
    label: string,
    autoComplete: string
  ) => (
    <div className="account-form-field wide">
      <label htmlFor={inputName}>{label}</label>
      <div className="account-password-wrap">
        <input
          id={inputName}
          name={inputName}
          type={visible[name] ? "text" : "password"}
          value={passwords[name]}
          onChange={(e) => {
            setPasswords((previous) => ({ ...previous, [name]: e.target.value }));
            setPasswordErrors((previous) => ({ ...previous, [name]: "" }));
            setPasswordMessage(null);
          }}
          autoComplete={autoComplete}
          aria-invalid={!!passwordErrors[name]}
          disabled={savingPassword}
        />
        <button
          type="button"
          className="account-show-password"
          onClick={() => setVisible((previous) => ({ ...previous, [name]: !previous[name] }))}
          aria-label={visible[name] ? "Hide password" : "Show password"}
          aria-pressed={!!visible[name]}
          disabled={savingPassword}
        >
          {visible[name] ? "Hide" : "Show"}
        </button>
      </div>
      {passwordErrors[name] && (
        <p className="account-form-error" role="alert">
          {passwordErrors[name]}
        </p>
      )}
    </div>
  );

  return (
    <AccountLayout>
      <h2>Account details</h2>

      {loading && (
        <div className="account-skeleton-section">
          <p className="account-loading-note" role="status" aria-live="polite">
            Loading your account...
          </p>

          <div className="account-details-sections" aria-hidden="true">
            <div className="account-details-card">
              <div className="account-skeleton-box account-skeleton-subheading" />
              <div className="account-form-grid">
                <div className="account-form-field">
                  <div className="account-skeleton-box account-skeleton-label" />
                  <div className="account-skeleton-box account-skeleton-input" />
                </div>
                <div className="account-form-field">
                  <div className="account-skeleton-box account-skeleton-label" />
                  <div className="account-skeleton-box account-skeleton-input" />
                </div>
                <div className="account-form-field wide">
                  <div className="account-skeleton-box account-skeleton-label" />
                  <div className="account-skeleton-box account-skeleton-input" />
                </div>
                <div className="account-form-field wide">
                  <div className="account-skeleton-box account-skeleton-label" />
                  <div className="account-skeleton-box account-skeleton-input" />
                </div>
              </div>
              <div className="account-skeleton-box account-skeleton-save-btn" />
            </div>

            <div className="account-details-card">
              <div className="account-skeleton-box account-skeleton-subheading" />
              <div className="account-form-grid">
                {[0, 1, 2].map((idx) => (
                  <div className="account-form-field wide" key={idx}>
                    <div className="account-skeleton-box account-skeleton-label" />
                    <div className="account-skeleton-box account-skeleton-input" />
                  </div>
                ))}
              </div>
              <div className="account-skeleton-box account-skeleton-save-btn" />
            </div>
          </div>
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
        <div className="account-details-sections">
          <form className="account-details-card account-form" onSubmit={submitInfo} noValidate>
            <h3>Account information</h3>

            <div className="account-form-grid">
              {infoField("first_name", "First name", "text", "given-name")}
              {infoField("last_name", "Last name", "text", "family-name")}
              {infoField("display_name", "Display name", "text", "nickname", true)}
              <p className="account-form-hint wide" id="account_display_name_description">
                This will be how your name will be displayed in the account section and in reviews
              </p>
              {infoField("email", "Email address", "email", "email", true)}
            </div>

            {infoMessage && (
              <p
                className={`account-form-banner ${
                  infoMessage.type === "success" ? "account-form-success" : "account-form-error"
                }`}
                role={infoMessage.type === "success" ? "status" : "alert"}
              >
                {infoMessage.text}
              </p>
            )}

            <button type="submit" className="orders-button account-form-submit" disabled={savingInfo}>
              {savingInfo ? "Saving..." : "Save changes"}
            </button>
          </form>

          <form className="account-details-card account-form" onSubmit={submitPassword} noValidate>
            <fieldset className="account-fieldset" disabled={savingPassword}>
              <legend>Password change</legend>

              <div className="account-form-grid">
                {passwordField(
                  "current_password",
                  "password_current",
                  "Current password (leave blank to leave unchanged)",
                  "current-password"
                )}
                {passwordField(
                  "new_password",
                  "password_1",
                  "New password (leave blank to leave unchanged)",
                  "new-password"
                )}
                {passwordField(
                  "confirm_password",
                  "password_2",
                  "Confirm new password",
                  "new-password"
                )}
              </div>
            </fieldset>

            {passwordMessage && (
              <p
                className={`account-form-banner ${
                  passwordMessage.type === "success" ? "account-form-success" : "account-form-error"
                }`}
                role={passwordMessage.type === "success" ? "status" : "alert"}
              >
                {passwordMessage.text}
              </p>
            )}

            <button type="submit" className="orders-button account-form-submit" disabled={savingPassword}>
              {savingPassword ? "Saving..." : "Save changes"}
            </button>
          </form>
        </div>
      )}
    </AccountLayout>
  );
}
