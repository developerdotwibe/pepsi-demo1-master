import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
    SITE_URL,
    Category,
    getCategory,
    getCategoryFilters,
    parseCategoryQuery,
    toQueryString,
} from "../../lib/category-api";
import { decodeEntities } from "../../lib/decode-entities";
import { mapFilteredProducts, FilteredProductsResponse } from "../../data/products";
import CategoryClient from "./CategoryClient";

interface CategoryPageProps {
    params: Promise<{ slug: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

const nameFromSlug = (slug: string) =>
    slug.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

const canonicalFor = (slug: string, category?: Category) =>
    category?.seo?.canonical ||
    (category?.yoast_head_json ?? category?.seo?.yoast_head_json)?.canonical ||
    `${SITE_URL}/product-category/${slug}/`;

export async function generateMetadata({
    params,
    searchParams,
}: CategoryPageProps): Promise<Metadata> {
    const { slug } = await params;
    const query = parseCategoryQuery(await searchParams);
    const result = await getCategory(slug, toQueryString(query));

    if (result.status === "not-found") notFound();

    const category = result.status === "ok" ? result.category : undefined;
    const seo = category?.seo;
    const yoast = category?.yoast_head_json ?? seo?.yoast_head_json;
    const name = category ? decodeEntities(category.name) : nameFromSlug(slug);

    const title = decodeEntities(
        seo?.title || yoast?.title || `${name} - Pepsi Home Delivery`
    );
    const description = decodeEntities(
        seo?.meta_description ||
            yoast?.description ||
            `Shop ${name} from Pepsi Home Delivery.`
    );
    // Filtered URLs keep the canonical of the unfiltered category.
    const canonical = canonicalFor(slug, category);

    const ogTitle = decodeEntities(seo?.og_title || yoast?.og_title || title);
    const ogDescription = decodeEntities(
        seo?.og_description || yoast?.og_description || description
    );
    const ogImages =
        seo?.og_image ||
        (typeof yoast?.og_image === "string"
            ? yoast.og_image
            : yoast?.og_image?.map((image) => ({
                  url: image.url,
                  width: image.width,
                  height: image.height,
              })));
    const twitterImage = seo?.twitter_image || yoast?.twitter_image || ogImages;

    const metadata: Metadata = {
        title,
        description,
        alternates: { canonical },
        openGraph: {
            title: ogTitle,
            description: ogDescription,
            url: canonical,
            siteName: yoast?.og_site_name || "Pepsi Home Delivery",
            locale: yoast?.og_locale || "en_US",
            type: yoast?.og_type === "article" ? "article" : "website",
            ...(ogImages ? { images: ogImages } : {}),
        },
        twitter: {
            card:
                yoast?.twitter_card === "summary" ? "summary" : "summary_large_image",
            title: decodeEntities(seo?.twitter_title || yoast?.twitter_title || ogTitle),
            description: decodeEntities(
                seo?.twitter_description || yoast?.twitter_description || ogDescription
            ),
            ...(twitterImage ? { images: twitterImage } : {}),
        },
    };

    if (category) {
        // The site-wide switch in app/layout.tsx still wins, so staging stays unindexed.
        const indexingEnabled = process.env.ROBOTS_INDEXING_ENABLED === "true";
        const index = indexingEnabled && seo?.robots_noindex !== "noindex";
        const follow = indexingEnabled && seo?.robots_nofollow !== "nofollow";

        metadata.robots = {
            index,
            follow,
            googleBot: {
                index,
                follow,
                noimageindex: !indexingEnabled,
                "max-snippet": -1,
                "max-image-preview": "large",
                "max-video-preview": -1,
            },
        };
    }

    return metadata;
}

function breadcrumbJsonLd(slug: string, category: Category) {
    const yoast = category.yoast_head_json ?? category.seo?.yoast_head_json;
    const fromApi = yoast?.schema?.["@graph"]?.find(
        (node) => node["@type"] === "BreadcrumbList"
    );

    const breadcrumb = fromApi ?? {
        "@type": "BreadcrumbList",
        itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
            {
                "@type": "ListItem",
                position: 2,
                name: decodeEntities(category.name),
                item: canonicalFor(slug, category),
            },
        ],
    };

    // Escape "<" so API text cannot close the script tag.
    return JSON.stringify({ "@context": "https://schema.org", ...breadcrumb }).replace(
        /</g,
        "\\u003c"
    );
}

export default async function ProductCategoryPage({
    params,
    searchParams,
}: CategoryPageProps) {
    const { slug } = await params;
    const query = parseCategoryQuery(await searchParams);

    const [result, filterOptions] = await Promise.all([
        getCategory(slug, toQueryString(query)),
        getCategoryFilters(slug),
    ]);

    if (result.status === "not-found") notFound();

    const category = result.status === "ok" ? result.category : undefined;

    const products = category
        ? mapFilteredProducts({
              products: category.product_data,
          } as FilteredProductsResponse)[0].products
        : [];

    return (
        <>
            {category && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: breadcrumbJsonLd(slug, category) }}
                />
            )}

            <CategoryClient
                key={slug}
                slug={slug}
                title={category ? decodeEntities(category.name) : nameFromSlug(slug)}
                description={decodeEntities(
                    (category?.description || "").replace(/<[^>]*>/g, "")
                ).trim()}
                products={products}
                filterOptions={filterOptions}
                query={query}
                hasError={result.status === "error"}
            />
        </>
    );
}
