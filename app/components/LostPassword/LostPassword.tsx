
"use client";

import { useState } from "react";
import Link from "next/link";
import "./LostPassword.css";

export default function LostPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">(
    "error"
  );

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setLoading(true);
    setMessage("");

    try {
      const response = await fetch(
        `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/forgot-password`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            username_or_email: email.trim(),
          }),
        }
      );

      const data = await response.json();

      if (!response.ok || data.success === false) {
        throw new Error(
          data.message || "Unable to process your request. Please try again."
        );
      }

      setMessage(
        "A password reset email has been sent to the email address on file for your account, but may take several minutes to show up in your inbox. Please wait at least 10 minutes before attempting another reset."
      );

      setMessageType("success");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );

      setMessageType("error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="lost-password-wrapper">
      <div className="lost-password-container">
        <h1>Lost your password?</h1>

        <p className="lost-password-description">
          Lost your password? Please enter your username or email address.
          You will receive a link to create a new password via email.
        </p>

        <form onSubmit={handleSubmit} className="lost-password-form">
          <div className="form-group">
            <label htmlFor="lost-password-email">
              Username or email
            </label>

            <input
              type="text"
              id="lost-password-email"
              name="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter username or email address"
              required
            />
          </div>

          <button
            type="submit"
            className="lost-password-submit"
            disabled={loading}
          >
            {loading ? "Submitting..." : "Reset password"}
          </button>

          {message && (
            <div
                className={`lost-password-notice ${
                messageType === "success" ? "success" : "error"
                }`}
                role="status"
            >
                {messageType === "success" && (
                <div className="notice-title">
                    <span className="notice-icon">✓</span>
                    <span>Password reset email has been sent.</span>
                </div>
                )}

                {messageType === "success" ? (
                <p>
                    A password reset email has been sent to the email address on file for
                    your account, but may take several minutes to show up in your inbox.
                    Please wait at least 10 minutes before attempting another reset.
                </p>
                ) : (
                <p>{message}</p>
                )}
            </div>
          )}

          <div className="back-to-login">
            <Link href="/my-account">
              Back to Login
            </Link>
          </div>
        </form>
      </div>
    </div>
  );
}
