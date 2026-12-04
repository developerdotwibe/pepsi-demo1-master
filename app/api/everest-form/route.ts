
import { NextRequest, NextResponse } from "next/server";

const API_BASE = process.env.NEXT_PUBLIC_WORDPRESS_API_URL?.replace(/\/$/, "");
const WORDPRESS_SITE_URL = API_BASE?.replace(/\/wp-json\/custom\/v1$/, "");
const FORM_ID = 5224;

interface EverestField {
  id: string;
  type: string;
  label: string;
  required?: string;
  placeholder?: string;
  description?: string;
  default_value?: string;
}

interface EverestFormConfig {
  form_fields?: Record<string, EverestField>;
  structure?: Record<string, Record<string, string[]>>;
}

export async function GET() {
  try {
    if (!API_BASE) {
      throw new Error("WordPress API URL is not configured");
    }

    const response = await fetch(
      `${API_BASE}/everest-form/${FORM_ID}`,
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error(`WordPress API error: ${response.status}`);
    }

    const data = await response.json();
    const postContent = data?.debug?.post_content;

    if (!postContent) {
      throw new Error("Everest Forms configuration not found");
    }

    const config: EverestFormConfig = JSON.parse(postContent);
    const fields = config.form_fields || {};

    const orderedIds = Object.values(config.structure || {})
      .flatMap((row) => Object.values(row).flat());

    const orderedFields = orderedIds
      .map((id) => fields[id])
      .filter(Boolean);

    return NextResponse.json({
      success: true,
      formId: FORM_ID,
      title: data?.form?.title || "Contact Form",
      fields: orderedFields,
    });
  } catch (error) {
    console.error("Everest Forms GET error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to load the form" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const apiKey = process.env.EVEREST_FORMS_API_KEY;

    if (!WORDPRESS_SITE_URL || !apiKey) {
      throw new Error("WordPress URL or Everest Forms API key is missing");
    }

    const body = await request.json();

    if (
      !body.form_fields ||
      typeof body.form_fields !== "object" ||
      Array.isArray(body.form_fields)
    ) {
      return NextResponse.json(
        { success: false, message: "Invalid form data" },
        { status: 400 }
      );
    }

    const response = await fetch(
      `${WORDPRESS_SITE_URL}/wp-json/everest-forms/v1/entry/save`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": apiKey,
        },
        body: JSON.stringify({
          id: FORM_ID,
          form_fields: body.form_fields,
        }),
        cache: "no-store",
      }
    );

    const responseText = await response.text();

    let result;

    try {
      result = JSON.parse(responseText);
    } catch {
      result = { message: responseText };
    }

    if (!response.ok || result?.success === false) {
      return NextResponse.json(
        {
          success: false,
          message: result?.message || "Form submission failed",
          details: result,
        },
        { status: response.status || 400 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        result?.message ||
        "Thanks for contacting us! We will be in touch with you shortly.",
    });
  } catch (error) {
    console.error("Everest Forms POST error:", error);

    return NextResponse.json(
      { success: false, message: "Unable to submit the form" },
      { status: 500 }
    );
  }
}
