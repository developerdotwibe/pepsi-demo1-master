
import TermsOfUse from "@/app/components/TermsOfUse/TermsOfUse";

interface TermsApiData {
  "wck-meta"?: {
    [key: string]: string[] | undefined;
  };
}

type DynamicTermsSection = {
  heading: string;
  content: string;
};

export default async function TermsOfUsePage() {
    let termsContent = {
    terms_head: "",
    terms_introduction: "",
    content_sections: [] as DynamicTermsSection[],
    };

  try {
    const response = await fetch(
      `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/page/terms-of-use`,
      { cache: "no-store" }
    );

    if (!response.ok) {
      throw new Error(`API failed: ${response.status}`);
    }

    const data: TermsApiData = await response.json();
    const meta = data["wck-meta"];

    const contentSections: DynamicTermsSection[] = [
    {
        heading: meta?.["content-title"]?.[0] || "",
        content: meta?.["content-block"]?.[0] || "",
    },
    ...Array.from({ length: 11 }, (_, index) => {
        const sectionNumber = index + 1;

        return {
        heading: meta?.[`content-title_${sectionNumber}`]?.[0] || "",
        content: meta?.[`content-block_${sectionNumber}`]?.[0] || "",
        };
    }),
    ].filter((section) => section.heading || section.content);

    termsContent = {
    terms_head: meta?.["privacy-head"]?.[0] || "",
    terms_introduction: meta?.["privacy-introduction"]?.[0] || "",
    content_sections: contentSections,
    };
  } catch (error) {
    console.error("Terms of Use API error:", error);
  }

  return <TermsOfUse termsContent={termsContent} />;
}
