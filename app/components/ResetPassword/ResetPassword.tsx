"use client";

import { useState } from "react";
import Link from "next/link";
import "./ResetPassword.css";

interface ResetPasswordProps {
  resetKey: string;
  login: string;
}

export default function ResetPassword({
  resetKey,
  login,
}: ResetPasswordProps) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage("");

    if (password.length < 8) {
      setMessage("Password must be at least 8 characters.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("Passwords do not match.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/reset-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            key: resetKey,
            login,
            password,
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(data.message || "Unable to reset password.");
      }

      setSuccess(true);
      setMessage(data.message || "Your password has been reset successfully.");
      setPassword("");
      setConfirmPassword("");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="reset-password-wrapper">
      <div className="reset-password-container">
        {success ? (
          <>
            <h1>Password reset successful</h1>
            <div className="reset-password-notice success">
              {message}
            </div>
            <Link href="/my-account" className="reset-password-login-link">
              Go to Login
            </Link>
          </>
        ) : (
          <>
            <h1>Reset your password</h1>
            <p>Enter your new password below.</p>

            <form onSubmit={handleSubmit}>
              <div className="reset-password-field">
                <label htmlFor="new-password">New password</label>
                <input
                  type="password"
                  id="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter new password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>

              <div className="reset-password-field">
                <label htmlFor="confirm-password">
                  Confirm new password
                </label>
                <input
                  type="password"
                  id="confirm-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                />
              </div>

              {message && (
                <div className="reset-password-notice error">
                  {message}
                </div>
              )}

              <button
                type="submit"
                className="reset-password-submit"
                disabled={loading}
              >
                {loading ? "Resetting..." : "Save new password"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}