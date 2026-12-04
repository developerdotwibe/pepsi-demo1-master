
"use client";

import { useEffect, useRef, useState } from "react";
import "./ListingRequestModal.css";

interface EverestField {
  id: string;
  type: string;
  label: string;
  required?: string;
  placeholder?: string;
  description?: string;
  default_value?: string;
}

interface FormConfig {
  success: boolean;
  formId: number;
  title: string;
  fields: EverestField[];
}

export default function ListingRequestModal() {
  const [open, setOpen] = useState(false);
  const [fields, setFields] = useState<EverestField[]>([]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);

  const atBottomRef = useRef(false);
  const shownRef = useRef(false);

  // Load Everest Forms configuration.
  useEffect(() => {
    const loadForm = async () => {
      try {
        setLoading(true);

        const response = await fetch("/api/everest-form");
        const data: FormConfig = await response.json();

        if (!response.ok || !data.success) {
          throw new Error("Unable to load the form");
        }

        setFields(data.fields);

        const initialValues: Record<string, string> = {};

        data.fields.forEach((field) => {
          initialValues[field.id] = field.default_value || "";
        });

        setValues(initialValues);
      } catch (error) {
        console.error("Form loading error:", error);
        setMessage("Unable to load the request form. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    loadForm();
  }, []);

  // Open once when the user reaches the bottom of the page.
  useEffect(() => {
    const onScroll = () => {
      const reachedBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 8;

      if (reachedBottom && !shownRef.current) {
        shownRef.current = true;
        setOpen(true);
      }

      atBottomRef.current = reachedBottom;
    };

    window.addEventListener("scroll", onScroll, { passive: true });

    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock page scrolling while open and close with Escape.
  useEffect(() => {
    if (!open) return;

    const html = document.documentElement;
    const body = document.body;

    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };

    window.addEventListener("keydown", onKey);

    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const handleChange = (fieldId: string, value: string) => {
    setValues((prev) => ({
      ...prev,
      [fieldId]: value,
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    setSubmitting(true);
    setMessage("");
    setIsSuccess(false);

    try {
      const response = await fetch("/api/everest-form", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          form_fields: values,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || "Form submission failed");
      }

      setIsSuccess(true);
      setMessage(result.message);

      // Reset the fields after successful submission.
      const resetValues: Record<string, string> = {};

      fields.forEach((field) => {
        resetValues[field.id] = field.default_value || "";
      });

      setValues(resetValues);
    } catch (error) {
      setIsSuccess(false);
      setMessage(
        error instanceof Error
          ? error.message
          : "Something went wrong. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderField = (field: EverestField) => {
    const required = field.required === "1";
    const value = values[field.id] || "";

    return (
      <div className="lrm-field" key={field.id}>
        <label htmlFor={`lrm-${field.id}`}>
          {field.label}
          {required && " *"}
        </label>

        {field.type === "textarea" ? (
          <textarea
            id={`lrm-${field.id}`}
            name={field.id}
            rows={4}
            placeholder={field.placeholder || ""}
            value={value}
            required={required}
            onChange={(e) => handleChange(field.id, e.target.value)}
          />
        ) : (
          <input
            id={`lrm-${field.id}`}
            name={field.id}
            type={
              field.type === "email"
                ? "email"
                : field.type === "phone"
                  ? "tel"
                  : "text"
            }
            placeholder={field.placeholder || ""}
            value={value}
            required={required}
            onChange={(e) => handleChange(field.id, e.target.value)}
          />
        )}

        {field.description && (
          <small>{field.description}</small>
        )}
      </div>
    );
  };

  return (
    <div
      className={`lrm${open ? " is-open" : ""}`}
      onClick={() => setOpen(false)}
      aria-hidden={!open}
    >
      <div
        className="lrm-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Request a product"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="lrm-close"
          onClick={() => setOpen(false)}
          aria-label="Close"
        >
          &times;
        </button>

        <div className="product-form-scroll-div" data-lenis-prevent>
          <h2>We carry a wide selection of products</h2>

          <p>
            <span>
              Keep adding more for free home delivery or curbside pickup.
            </span>
            If you don't see your favorite beverage, please let us know!
          </p>

          {loading ? (
            <p>Loading form...</p>
          ) : (
            <form className="lrm-form" onSubmit={handleSubmit}>
              {fields.length > 0 && (
                <>
                  <div className="lrm-row">
                    {fields
                      .filter((field) => field.type !== "textarea")
                      .map(renderField)}
                  </div>

                  {fields
                    .filter((field) => field.type === "textarea")
                    .map(renderField)}
                </>
              )}

              {message && (
                <p
                  className={`lrm-message ${
                    isSuccess ? "success" : "error"
                  }`}
                  role="status"
                >
                  {message}
                </p>
              )}

              <button
                type="submit"
                className="lrm-submit"
                disabled={submitting || fields.length === 0}
              >
                {submitting ? "Submitting..." : "Send request"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
