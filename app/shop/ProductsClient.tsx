"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import PrdFilter, { FilterValues, } from "../components/pruduct-list/prd-filter";
import { ProductCategory } from "../data/products";
import { decodeEntities } from "../lib/decode-entities";
import SmoothScroll from "../components/SmoothScroll";
import "./products.css";
import PageLoader from "../components/PageLoader";
import ListingRequestModal from "../components/ListingRequestModal/ListingRequestModal";

interface ProductsClientProps {
    initialCategories: ProductCategory[];
    initialError: string;
    initialFilters: FilterValues;
    initialIsFiltered: boolean;
}

export default function ProductsClient({
    initialCategories,
    initialError,
    initialFilters,
    initialIsFiltered,
}: ProductsClientProps) {
    const [categories, setCategories] = useState<ProductCategory[]>(initialCategories);
    const [error, setError] = useState(initialError);
    const [isFiltered, setIsFiltered] = useState(initialIsFiltered);
    const [filters, setFilters] = useState<FilterValues>(initialFilters);
    const router = useRouter();
    const searchParams = useSearchParams();
    // True while the search box holds text that is not in the URL yet.
    const hasUnappliedSearch = useRef(false);

    const hasProducts = categories.some( (category) => category.products && category.products.length > 0 );

    // Update product data whenever the server provides new data.
    useEffect(() => {
        setCategories(initialCategories);
        setError(initialError);
        setIsFiltered(initialIsFiltered);
    }, [initialCategories, initialError, initialIsFiltered]);

    // Keep the filter controls in step with the URL: on load, Back/Forward and
    // links to /shop. Text the user is still typing is never overwritten.
    useEffect(() => {
        const sortMap: Record<string, string> = {
            popularity: "popular",
            date: "newest",
            price: "price-asc",
            "price-desc": "price-desc",
        };

        const urlSearch = searchParams.get("searchname") || "";
        const keepTypedSearch = hasUnappliedSearch.current;

        setFilters((current) => ({
            search:
                keepTypedSearch || current.search.trim() === urlSearch
                    ? current.search
                    : urlSearch,
            brand: searchParams.get("brand") || "all",
            type: searchParams.get("category") || "all",
            size: searchParams.get("packaging") || "all",
            sort: sortMap[searchParams.get("sortby") || ""] || "",
        }));
    }, [searchParams]);

    // Once the typed text has reached the URL, the URL is in charge again.
    useEffect(() => {
        if (filters.search.trim() === (searchParams.get("searchname") || "")) {
            hasUnappliedSearch.current = false;
        }
    }, [filters.search, searchParams]);

    // Scroll smoothly to category hash when arriving from another page or on hash change.
    useEffect(() => {
        const scrollToHash = () => {
            const rawHash = window.location.hash;
            if (!rawHash) return;

            const targetId = decodeURIComponent(rawHash.slice(1));
            const target = document.getElementById(targetId);
            if (!target) return;

            const header = document.querySelector<HTMLElement>("header.header");
            const headerHeight = header ? Math.ceil(header.getBoundingClientRect().height) : 0;
            const lenis = (window as { __lenis?: { scrollTo: (el: HTMLElement, opts?: { offset?: number }) => void } }).__lenis;

            if (lenis) {
                lenis.scrollTo(target, { offset: -headerHeight });
            } else {
                const top = target.getBoundingClientRect().top + window.scrollY - headerHeight;
                window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
            }
        };

        const timer = window.setTimeout(() => {
            requestAnimationFrame(scrollToHash);
        }, 120);

        window.addEventListener("hashchange", scrollToHash);

        return () => {
            window.clearTimeout(timer);
            window.removeEventListener("hashchange", scrollToHash);
        };
    }, [categories]);

    // Handle filter changes.
    const handleFilterChange = (updated: Partial<FilterValues>) => {
        const updatedFilters = {
            ...filters,
            ...updated,
        };

        setFilters(updatedFilters);

        // Do not navigate while the user is typing in the search field.
        if ("search" in updated && Object.keys(updated).length === 1) {
            hasUnappliedSearch.current = true;
            return;
        }

        hasUnappliedSearch.current = false;

        const params = new URLSearchParams();

        if (updatedFilters.search.trim()) {
            params.set("searchname", updatedFilters.search.trim());
        }

        if (updatedFilters.brand !== "all") {
            params.set("brand", updatedFilters.brand);
        }

        if (updatedFilters.type !== "all") {
            params.set("category", updatedFilters.type);
        }

        if (updatedFilters.size !== "all") {
            params.set("packaging", updatedFilters.size);
        }

        const sortMap: Record<string, string> = {
            popular: "popularity",
            newest: "date",
            "price-asc": "price",
            "price-desc": "price-desc",
        };

        const sortValue = sortMap[updatedFilters.sort];

        if (sortValue) {
            params.set("sortby", sortValue);
        }

        if (params.toString()) {
            params.set("search", "1");
        }

        router.push(`/shop${params.toString() ? `?${params.toString()}` : ""}`);
    };

    const resetFilters = () => {
        const defaultFilters: FilterValues = {
            search: "",
            brand: "all",
            type: "all",
            size: "all",
            sort: "",
        };
        setFilters(defaultFilters);
        setCategories(initialCategories);
        setError("");
        setIsFiltered(false);
        router.push("/shop");
    };

    return (
        <>
            <SmoothScroll />
            <PageLoader />

            <div className="products-page">
                <main className="products-page-main">
                    <div className="products-container product-list-wrapp">
                        <h2>Our Products</h2>

                        <PrdFilter
                            values={filters}
                            onChange={handleFilterChange}
                        />

                        {error ? (
                            <div className="products-empty-state">
                                <h3>{error}</h3>

                                <button
                                    type="button"
                                    onClick={() => window.location.reload()}
                                >
                                    Try Again
                                </button>
                            </div>
                        ) : hasProducts ? (
                            <div className="products-category-list">
                                {categories.map((category) => {
                                    // Do not render categories without products.
                                    if (!category.products || category.products.length === 0) {
                                        return null;
                                    }

                                    return (
                                        <section
                                            className="products-category-section"
                                            key={category.id}
                                            id={category.slug}
                                        >
                                            {!isFiltered && (
                                                <h2 className="products-category-title">
                                                    {decodeEntities(category.name)}
                                                </h2>
                                            )}

                                            <div className="products-grid">
                                                {category.products.map((product, idx) => (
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
                                                                {product.type === "variable" &&
                                                                product.priceRange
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
                                        </section>
                                    );
                                })}
                            </div>
                        ) : (
                            <div className="products-empty-state">
                                <h3>No Products Found</h3>

                                <p>
                                    We couldn't find any products matching your selected filters.
                                    Try adjusting your search or removing some filters.
                                </p>

                                <button type="button" onClick={resetFilters}>
                                    Clear All Filters
                                </button>
                            </div>
                        )}
                    </div>
                </main>

                <ListingRequestModal />
            </div>
        </>
    );
}