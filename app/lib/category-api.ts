import { cache } from "react";
import type { FilteredProduct } from "../data/products";

/** Server-side access to the WordPress category APIs used by /product-category/[slug]/. */

export const SITE_URL = "https://pepsihomedelivery.com";

export interface CategorySeo {
    title?: string;
    meta_description?: string;
    canonical?: string;
    robots_noindex?: string;
    robots_nofollow?: string;
    og_title?: string;
    og_description?: string;
    og_image?: string;
    twitter_title?: string;
    twitter_description?: string;
    twitter_image?: string;
    yoast_head_json?: YoastHead;
}

export interface YoastHead {
    title?: string;
    description?: string;
    robots?: Record<string, string>;
    canonical?: string;
    og_locale?: string;
    og_type?: string;
    og_title?: string;
    og_description?: string;
    og_url?: string;
    og_site_name?: string;
    og_image?: { url: string; width?: number; height?: number }[] | string;
    twitter_card?: string;
    twitter_title?: string;
    twitter_description?: string;
    twitter_image?: string;
    schema?: { "@graph"?: { "@type"?: string | string[] }[] };
}

export interface Category {
    id: number;
    name: string;
    slug: string;
    description?: string;
    seo?: CategorySeo;
    yoast_head_json?: YoastHead;
    product_data: FilteredProduct[];
}

export interface FilterOption {
    id: number;
    name: string;
    slug: string;
    count: number;
}

export interface CategoryFilterOptions {
    brand: FilterOption[];
    packaging: FilterOption[];
}

/** Frontend query parameters. The names match the ones /shop uses. */
export interface CategoryQuery {
    searchname: string;
    brand: string;
    packaging: string;
    sortby: string;
}

const SORT_VALUES = ["popularity", "date", "price", "price-desc"];

export function parseCategoryQuery(
    params: Record<string, string | string[] | undefined>
): CategoryQuery {
    const read = (key: string) => {
        const value = params[key];
        return typeof value === "string" ? value.trim() : "";
    };

    const sortby = read("sortby");

    return {
        searchname: read("searchname"),
        brand: read("brand"),
        packaging: read("packaging"),
        sortby: SORT_VALUES.includes(sortby) ? sortby : "",
    };
}

export function toQueryString(query: CategoryQuery): string {
    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(query)) {
        if (value) params.set(key, value);
    }

    return params.toString();
}

export function isValidCategorySlug(slug: string): boolean {
    return /^[a-z0-9_%-]+$/i.test(slug);
}

export type CategoryResult =
    | { status: "ok"; category: Category }
    | { status: "not-found" }
    | { status: "error" };

// cache() takes the query as a string so generateMetadata and the page share one request.
export const getCategory = cache(
    async (slug: string, queryString: string): Promise<CategoryResult> => {
        if (!isValidCategorySlug(slug)) return { status: "not-found" };

        // The API ignores every filter unless search=1 is sent with it.
        const apiQuery = queryString ? `?search=1&${queryString}` : "";

        try {
            const response = await fetch(
                `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/product-categories/${slug}${apiQuery}`,
                { cache: "no-store" }
            );

            if (response.status === 404) return { status: "not-found" };
            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            const data = await response.json();

            // An unknown slug is answered with 200 and an empty array.
            if (Array.isArray(data) && data.length === 0) {
                return { status: "not-found" };
            }

            if (!data?.id || !Array.isArray(data.product_data)) {
                throw new Error("Invalid category response");
            }

            return { status: "ok", category: data as Category };
        } catch (error) {
            console.error("Category API error:", error);
            return { status: "error" };
        }
    }
);

export async function getCategoryFilters(
    slug: string
): Promise<CategoryFilterOptions> {
    const empty: CategoryFilterOptions = { brand: [], packaging: [] };

    if (!isValidCategorySlug(slug)) return empty;

    try {
        const response = await fetch(
            `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/productsfilters-category/${slug}`,
            { cache: "no-store" }
        );

        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const result = await response.json();

        return {
            brand: result?.data?.brand ?? [],
            packaging: result?.data?.packaging ?? [],
        };
    } catch (error) {
        console.error("Category filters API error:", error);
        return empty;
    }
}
