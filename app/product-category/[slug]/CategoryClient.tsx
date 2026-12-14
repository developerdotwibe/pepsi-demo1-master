"use client";

import { useOptimistic, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import type { Product } from "../../data/products";
import type { CategoryFilterOptions, CategoryQuery } from "../../lib/category-api";
import SmoothScroll from "../../components/SmoothScroll";
import PageLoader from "../../components/PageLoader";
import ListingRequestModal from "../../components/ListingRequestModal/ListingRequestModal";
import CategoryFilter from "./CategoryFilter";
// Same stylesheet as /shop, so cards and layout match.
import "../../shop/products.css";
import "./category.css";

interface CategoryClientProps {
    slug: string;
    title: string;
    description: string;
    products: Product[];
    filterOptions: CategoryFilterOptions;
    query: CategoryQuery;
    hasError: boolean;
}

const buildUrl = (slug: string, query: CategoryQuery) => {
    const params = new URLSearchParams();

    for (const [key, value] of Object.entries(query)) {
        if (value) params.set(key, value);
    }

    const queryString = params.toString();

    return `/product-category/${slug}/${queryString ? `?${queryString}` : ""}`;
};

export default function CategoryClient({
    slug,
    title,
    description,
    products,
    filterOptions,
    query,
    hasError,
}: CategoryClientProps) {
    const router = useRouter();
    const [isPending, startTransition] = useTransition();
    // Shows the new selection at once, while the server is still fetching.
    const [selected, setSelected] = useOptimistic(query);

    const isFiltered = Object.values(selected).some(Boolean);

    const applyFilters = (updated: Partial<CategoryQuery>) => {
        const next = { ...selected, ...updated };
        const url = buildUrl(slug, next);

        // Re-selecting the current value must not request the API again.
        if (url === buildUrl(slug, selected)) return;

        startTransition(() => {
            setSelected(next);
            router.push(url, { scroll: false });
        });
    };

    return (
        <>
            <SmoothScroll />
            <PageLoader />

            <div className="products-page category-page">
                <main className="products-page-main">
                    <div className="products-container product-list-wrapp">
                        <h1 className="category-title">{title}</h1>

                        {description && (
                            <p className="category-description">{description}</p>
                        )}

                        <CategoryFilter
                            values={selected}
                            options={filterOptions}
                            onChange={applyFilters}
                        />

                        <div className={isPending ? "category-results is-loading" : "category-results"}>
                            {hasError ? (
                                <div className="products-empty-state">
                                    <h3>Unable to load products. Please try again.</h3>

                                    <button type="button" onClick={() => window.location.reload()}>
                                        Try Again
                                    </button>
                                </div>
                            ) : products.length > 0 ? (
                                <div className="products-grid">
                                    {products.map((product, idx) => (
                                        <div className="products-card" key={product.id}>
                                            <div className="product-card-img-wrap">
                                                <div className="product-card-glow" />

                                                <Image
                                                    src={product.image}
                                                    alt={product.name}
                                                    width={340}
                                                    height={340}
                                                    className="product-card-can"
                                                    priority={idx < 3}
                                                />
                                            </div>

                                            <div className="product-card-info">
                                                <h3>{product.name}</h3>
                                                <p>{product.desc}</p>

                                                <p>
                                                    {product.type === "variable" && product.priceRange
                                                        ? `$${product.priceRange.min.toFixed(2)} - $${product.priceRange.max.toFixed(2)}`
                                                        : `$${product.price.toFixed(2)}`}
                                                </p>

                                                <Link
                                                    href={`/product/${product.slug}`}
                                                    className="products-card-btn"
                                                >
                                                    FIND OUT MORE
                                                </Link>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="products-empty-state">
                                    <h3>No Products Found</h3>

                                    {isFiltered ? (
                                        <p>
                                            We couldn&apos;t find any products matching your selected
                                            filters. Try adjusting your search or removing some filters.
                                        </p>
                                    ) : (
                                        <p>There are no products in this category yet.</p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </main>

                <ListingRequestModal />
            </div>
        </>
    );
}
