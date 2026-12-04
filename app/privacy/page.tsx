import PrivacyPolicy from "@/app/components/PrivacyPolicy/PrivacyPolicy";

interface PrivacyApiData {
    "wck-meta"?: {
        [key: string]: string[] | undefined;
    };
}

type DynamicPolicySection = {
    heading: string;
    content: string;
};

export default async function PrivacyPage() {
    let privacyContent = {
        privacy_head: "",
        privacy_introduction: "",
        content_title: "",
        content_block: "",
        content_sections: [] as DynamicPolicySection[],
    };

    try {
        const response = await fetch(
            `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/page/privacy`,
            { cache: "no-store" }
        );

        if (!response.ok) {
            throw new Error(`API failed: ${response.status}`);
        }

        const data: PrivacyApiData = await response.json();
        const meta = data["wck-meta"];

        const contentSections: DynamicPolicySection[] = Array.from(
            { length: 13 },
            (_, index) => {
                const sectionNumber = index + 1;

                return {
                    heading: meta?.[`content-title_${sectionNumber}`]?.[0] || "",
                    content: meta?.[`content-block_${sectionNumber}`]?.[0] || "",
                };
            }
        ).filter(section => section.heading || section.content);

        privacyContent = {
            privacy_head: meta?.["privacy-head"]?.[0] || "",
            privacy_introduction: meta?.["privacy-introduction"]?.[0] || "",
            content_title: meta?.["content-title"]?.[0] || "",
            content_block: meta?.["content-block"]?.[0] || "",
            content_sections: contentSections,
        };
    } catch (error) {
        console.error("Privacy policy API error:", error);
    }

    return <PrivacyPolicy privacyContent={privacyContent} />;
}