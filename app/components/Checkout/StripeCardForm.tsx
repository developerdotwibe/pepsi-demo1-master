"use client";

import { Ref, useImperativeHandle, useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import {
  CardElement,
  Elements,
  useElements,
  useStripe,
} from "@stripe/react-stripe-js";

const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "";

// Stripe is only offered when explicitly enabled AND a publishable key exists.
export const STRIPE_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_STRIPE === "true" &&
  publishableKey.startsWith("pk_");

// Created once at module level so Stripe.js is loaded a single time.
const stripePromise = STRIPE_ENABLED ? loadStripe(publishableKey) : null;

export interface StripeBillingDetails {
  name: string;
  email: string;
  phone: string;
  address: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    postal_code: string;
    country: string;
  };
}

export interface StripeCardHandle {
  // Creates a Stripe PaymentMethod from the card fields and returns only its id.
  createPaymentMethod: (billing: StripeBillingDetails) => Promise<string>;
  // Runs 3D Secure / next-action for a PaymentIntent client secret.
  confirmNextAction: (clientSecret: string) => Promise<void>;
}

function CardFields({
  handleRef,
  disabled,
}: {
  handleRef: Ref<StripeCardHandle>;
  disabled: boolean;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [cardError, setCardError] = useState("");
  const [complete, setComplete] = useState(false);

  useImperativeHandle(
    handleRef,
    () => ({
      async createPaymentMethod(billing) {
        if (!stripe || !elements) {
          throw new Error("Card payments are still loading. Please try again.");
        }

        const card = elements.getElement(CardElement);
        if (!card) throw new Error("The card form is not ready.");

        if (!complete) {
          throw new Error("Please enter your complete card details.");
        }

        const result = await stripe.createPaymentMethod({
          type: "card",
          card,
          billing_details: billing,
        });

        if (result.error || !result.paymentMethod) {
          throw new Error(
            result.error?.message || "We could not read your card details."
          );
        }

        return result.paymentMethod.id;
      },

      async confirmNextAction(clientSecret) {
        if (!stripe) throw new Error("Card payments are still loading.");

        const result = await stripe.handleNextAction({ clientSecret });

        if (result.error) {
          throw new Error(
            result.error.message || "Card authentication was not completed."
          );
        }
      },
    }),
    [stripe, elements, complete]
  );

  return (
    <div className="checkout-stripe-card" aria-busy={disabled}>
      <label className="checkout-stripe-label">Card details</label>
      <div className={`checkout-stripe-element${disabled ? " is-disabled" : ""}`}>
        <CardElement
          options={{
            hidePostalCode: true, // the billing postcode is already collected
            disabled,
            style: {
              base: {
                fontSize: "15px",
                fontFamily: "Inter, sans-serif",
                color: "#ffffff",
                iconColor: "#9fb0ff",
                "::placeholder": { color: "#7f849c" },
              },
              invalid: {
                color: "#ff5a66",
                iconColor: "#ff5a66",
              },
            },
          }}
          onChange={(event) => {
            setComplete(event.complete);
            setCardError(event.error?.message || "");
          }}
        />
      </div>
      {cardError && (
        <p className="checkout-stripe-error" role="alert">
          {cardError}
        </p>
      )}
    </div>
  );
}

export default function StripeCardForm({
  handleRef,
  disabled = false,
}: {
  handleRef: Ref<StripeCardHandle>;
  disabled?: boolean;
}) {
  if (!stripePromise) return null;

  return (
    <Elements stripe={stripePromise}>
      <CardFields handleRef={handleRef} disabled={disabled} />
    </Elements>
  );
}
