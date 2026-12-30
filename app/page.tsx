
import { Suspense, cache } from "react";
import type { Metadata } from "next";
// import Footer from "./components/footer/Footer";
// import Header from "./components/header/Header";
import { HomeCont2 } from "./components/home-contn2/HomeCont2";
import HomeCont1 from "./components/home-contnt1/HomeCont1";
import { HomeContentReady } from "./components/HomeLoader";
import PepsiHero from "./components/PepsiHero";
import ProductListHome from "./components/pruduct-list/product-home-list";
import SmoothScroll from "./components/SmoothScroll";
import type { HomePageData } from "./types/home";

const getHomeData = cache(async () => {
    try {
        const response = await fetch(
            `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/page/home`,
            { cache: "no-store" }
        );

        if (!response.ok) return null;

        return await response.json();
    } catch (error) {
        console.error("Error fetching homepage data:", error);
        return null;
    }
});

export async function generateMetadata(): Promise<Metadata> {
    const indexingEnabled = process.env.ROBOTS_INDEXING_ENABLED === "true";

    // Disable search engine indexing on staging.
    if (!indexingEnabled) {
        return {
            title: "Pepsi Home Delivery - Staging",
            robots: {
                index: false,
                follow: false,
                googleBot: {
                    index: false,
                    follow: false,
                    noimageindex: true,
                },
            },
        };
    }

    // Fetch production SEO data from WordPress.
    const data = await getHomeData();
    const seo = data?.yoast_head_json;

    if (!seo) {
        return {
            title: "Pepsi Home Delivery",
            robots: {
                index: true,
                follow: true,
            },
        };
    }

    const ogImages = seo.og_image?.map((image: any) => ({
        url: image.url,
    })) || [];

    const twitterImages = seo.twitter_image
        ? [seo.twitter_image]
        : ogImages.map((image: any) => image.url);

    return {
        title: seo.title || "Pepsi Home Delivery",
        description: seo.description || "",

        alternates: {
            canonical: seo.canonical || undefined,
        },

        robots: {
            index: seo.robots?.index !== "noindex",
            follow: seo.robots?.follow !== "nofollow",
        },

        openGraph: {
            title: seo.og_title || seo.title,
            description: seo.og_description || seo.description,
            url: seo.og_url || seo.canonical,
            siteName: seo.og_site_name || "Pepsi Home Delivery",
            locale: seo.og_locale || "en_US",
            type: seo.og_type === "article" ? "article" : "website",
            images: ogImages,
        },

        twitter: {
            card: seo.twitter_card || "summary_large_image",
            title: seo.twitter_title || seo.title,
            description: seo.twitter_description || seo.description,
            images: twitterImages,
        },
    };
}

async function HomeContent() {
    let data: HomePageData | null = null;
    let generalSettings: any = null;

    try {
        const [homeResponse, settingsResponse] = await Promise.all([
            getHomeData(),

            fetch(
                `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/page/general-settings`,
                { cache: "no-store" }
            ),
        ]);

        data = homeResponse;

        if (settingsResponse.ok) {
            generalSettings = await settingsResponse.json();
        }
    } catch (error) {
        console.error("Error fetching homepage data:", error);
    }

    const meta = data?.["wck-meta"] || {};
    const settingsMeta = generalSettings?.["wck-meta"] || {};

    return (
        <>
            <SmoothScroll />
            <HomeContentReady />

            <main>
                <PepsiHero
                    bannerText={meta.banner_text_new?.[0] || ""}
                />

                <ProductListHome />

                <HomeCont1
                    description={meta.hmdescription?.[0] || ""}
                    videoUrl={meta.description_backgroundurl?.[0] || ""}
                />

                <HomeCont2
                    aboutContent={meta.home_about_content?.[0] || ""}
                    backgroundImage={meta.home_about_backgroundimg?.[0] || ""}
                />
            </main>
        </>
    );
}

export default function Home() {
    return (
        <Suspense fallback={<main />}>
            <HomeContent />
        </Suspense>
    );
}
