"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useEffectEvent, useState, useTransition } from "react";
import AnimatedDropdown from "../animatedDrop/AnimatedDropdown";
import "./product-home.css";
import Image from "next/image";

export interface FilterValues {
    search: string;
    brand: string;
    type: string;
    size: string;
    sort: string;
}

interface FilterOption {
    id: number;
    name: string;
    slug: string;
    count: number;
}

interface FilterApiResponse {
    status: boolean;
    data: {
        brand: FilterOption[];
        type: FilterOption[];
        packaging: FilterOption[];
    };
}

interface DropdownOption {
    value: string;
    label: string;
}

interface PrdFilterProps {
    values?: FilterValues;
    onChange?: (values: Partial<FilterValues>) => void;
}

// How long the user must stop typing before the search runs.
const SEARCH_DEBOUNCE_MS = 500;

const DEFAULT_FILTERS: FilterValues = {
    search: "",
    brand: "all",
    type: "all",
    size: "all",
    sort: "",
};

export function decodeHtmlEntities(text: string): string {
    if (!text) return text;
    if (typeof document !== "undefined") {
        const textarea = document.createElement("textarea");
        textarea.innerHTML = text;
        return textarea.value;
    }
    return text
        .replace(/&amp;/g, "&")
        .replace(/&#038;/g, "&")
        .replace(/&#8211;/g, "–")
        .replace(/&#8217;/g, "’")
        .replace(/&quot;/g, '"');
}

export const SORT_OPTIONS = [
    { value: "", label: "Select" },
    { value: "price-desc", label: "Price High to Low" },
    { value: "price-asc", label: "Price Low to High" },
    { value: "newest", label: "Newest" },
    { value: "popular", label: "Popular" },
];

export default function PrdFilter({ values, onChange }: PrdFilterProps) {
    const router = useRouter();
    // The applied search term, brand and type. The URL changes only after the debounce,
    // and on Back/Forward, so typing does not trigger requests.
    const searchParams = useSearchParams();
    const searchTerm = searchParams.get("searchname")?.trim() ?? "";
    const appliedBrand = searchParams.get("brand") ?? "";
    const appliedType = searchParams.get("category") ?? "";
    const [isNavigating, startNavigation] = useTransition();

    // Text typed but not yet searched. Null when no search is waiting, so URL
    // or parent updates to `values` never trigger a search by themselves.
    const [pendingSearch, setPendingSearch] = useState<string | null>(null);

    const [localValues, setLocalValues] = useState<FilterValues>(DEFAULT_FILTERS);

    const [brandOptions, setBrandOptions] = useState<DropdownOption[]>([
        { value: "all", label: "All Brands" },
    ]);

    const [typeOptions, setTypeOptions] = useState<DropdownOption[]>([
        { value: "all", label: "All Types" },
    ]);

    const [sizeOptions, setSizeOptions] = useState<DropdownOption[]>([
        { value: "all", label: "All Serving Sizes" },
    ]);

    // Names of every option seen so far, and whether any have loaded yet.
    const [optionLabels, setOptionLabels] = useState<Record<string, string>>({});
    const [optionsLoaded, setOptionsLoaded] = useState(false);

    const currentValues = values || localValues;

    useEffect(() => { if (values) { setLocalValues(values); } }, [values]);

    useEffect(() => {
        // Aborted when the term, brand or type changes, so an older response never wins.
        const controller = new AbortController();

        const fetchFilterOptions = async () => {
            try {
                // This endpoint takes only searchname, brand and type (the shop
                // URL and the products endpoint call the type "category").
                const params = new URLSearchParams();
                if (searchTerm) params.set("searchname", searchTerm);
                if (appliedBrand && appliedBrand !== "all") params.set("brand", appliedBrand);
                if (appliedType && appliedType !== "all") params.set("type", appliedType);
                const query = params.toString();

                const response = await fetch(
                    `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL}/productsfilters${query ? `?${query}` : ""}`,
                    { signal: controller.signal }
                );

                if (!response.ok) {
                    throw new Error("Failed to fetch product filters");
                }

                const result: FilterApiResponse = await response.json();

                if (controller.signal.aborted) return;

                if (result.status && result.data) {
                    const { brand, type, packaging } = result.data;
                    setOptionLabels((previous) => ({
                        ...previous,
                        ...Object.fromEntries(
                            [...brand, ...type, ...packaging].map((item) => [item.slug, decodeHtmlEntities(item.name)])
                        ),
                    }));
                    setOptionsLoaded(true);

                    setBrandOptions([
                        { value: "all", label: "All Brands" },
                        ...result.data.brand.map((item) => ({
                            value: item.slug,
                            label: decodeHtmlEntities(item.name),
                        })),
                    ]);

                    setTypeOptions([
                        { value: "all", label: "All Types" },
                        ...result.data.type.map((item) => ({
                            value: item.slug,
                            label: decodeHtmlEntities(item.name),
                        })),
                    ]);

                    setSizeOptions([
                        { value: "all", label: "All Serving Sizes" },
                        ...result.data.packaging.map((item) => ({
                            value: item.slug,
                            label: decodeHtmlEntities(item.name),
                        })),
                    ]);
                }
            } catch (error) {
                if (controller.signal.aborted) return;
                console.error("Error fetching product filters:", error);
            }
        };

        fetchFilterOptions();

        return () => controller.abort();
    }, [searchTerm, appliedBrand, appliedType]);

    // A search can narrow the lists past an active filter. Keep that choice
    // listed, so the dropdown does not read "All" while it is still applied.
    const withSelected = (options: DropdownOption[], selected: string) =>
        !optionsLoaded || selected === "all" || options.some((option) => option.value === selected)
            ? options
            : [...options, { value: selected, label: optionLabels[selected] ?? selected }];

    const shownBrandOptions = withSelected(brandOptions, currentValues.brand);
    const shownTypeOptions = withSelected(typeOptions, currentValues.type);
    const shownSizeOptions = withSelected(sizeOptions, currentValues.size);

    const buildShopUrl = (filterValues: FilterValues) => {
        const params = new URLSearchParams();

        if (filterValues.search.trim()) {
            params.set("searchname", filterValues.search.trim());
        }

        if (filterValues.brand !== "all") {
            params.set("brand", filterValues.brand);
        }

        if (filterValues.type !== "all") {
            params.set("category", filterValues.type);
        }

        if (filterValues.size !== "all") {
            params.set("packaging", filterValues.size);
        }

        const sortMap: Record<string, string> = {
            popular: "popularity",
            newest: "date",
            "price-asc": "price",
            "price-desc": "price-desc",
        };

        const sortValue = sortMap[filterValues.sort];

        if (sortValue) {
            params.set("sortby", sortValue);
        }

        if (params.toString()) {
            params.set("search", "1");
        }

        return `/shop${params.toString() ? `?${params.toString()}` : ""}`;
    };

    const navigateToShop = (url: string) => {
        startNavigation(() => router.push(url));
    };

    // Reads the latest filters and props without restarting the debounce timer.
    const runSearch = useEffectEvent((search: string) => {
        setPendingSearch(null);

        // The homepage has nothing to filter, so an empty search stays put.
        if (!onChange && !search.trim()) return;

        const url = buildShopUrl({ ...currentValues, search });
        const currentUrl = `${window.location.pathname.replace(/\/$/, "")}${window.location.search}`;

        // Skip if these results are already showing and nothing is loading.
        if (!isNavigating && url === currentUrl) return;

        navigateToShop(url);
    });

    useEffect(() => {
        if (pendingSearch === null) return;

        const timer = window.setTimeout(() => runSearch(pendingSearch), SEARCH_DEBOUNCE_MS);

        return () => window.clearTimeout(timer);
    }, [pendingSearch]);

    const handleUpdate = (field: keyof FilterValues, val: string) => {
        // Brand and type are primary filters: changing one clears all the others.
        const isPrimary = field === "brand" || field === "type";

        // Picking the brand or type that is already active changes nothing.
        if (isPrimary && val === currentValues[field]) return;

        const changes: Partial<FilterValues> = isPrimary
            ? { ...DEFAULT_FILTERS, [field]: val }
            : { [field]: val };
        const updatedValues = { ...currentValues, ...changes };

        if (onChange) {
            onChange(changes);
        } else {
            setLocalValues(updatedValues);
        }

        // Search text is applied by the debounce timer above.
        if (field === "search") {
            setPendingSearch(val);
            return;
        }

        // A filter change already carries the current search text.
        setPendingSearch(null);

        // On the homepage, navigate directly to the shop.
        // On the shop page, ProductsClient handles navigation.
        if (!onChange) {
            navigateToShop(buildShopUrl(updatedValues));
        }
    };

    const hasActiveFilters = (Object.keys(DEFAULT_FILTERS) as (keyof FilterValues)[]).some(
        (field) => currentValues[field] !== DEFAULT_FILTERS[field]
    );

    const handleClear = () => {
        // Cancels a search still waiting on the debounce timer.
        setPendingSearch(null);

        // As above: ProductsClient navigates on the shop page.
        if (onChange) {
            onChange(DEFAULT_FILTERS);
        } else {
            setLocalValues(DEFAULT_FILTERS);
            navigateToShop(buildShopUrl(DEFAULT_FILTERS));
        }
    };

    const clearButton = (
        <button
            type="button"
            className="clear-filters-btn"
            onClick={handleClear}
            disabled={!hasActiveFilters}
        >
            Clear All
        </button>
    );

    const [showFilters, setShowFilters] = useState(false);
    const [activeFilter, setActiveFilter] = useState("brand");

    const searchField = (
        <div className="prft-col1 col-md-2">
            <h3>Search</h3>
            <div className="prd-filter">
                <input
                    type="text"
                    className="prd-filter-select"
                    placeholder="Search products..."
                    aria-label="Search products"
                    value={currentValues.search}
                    onChange={(e) => handleUpdate("search", e.target.value)}
                />
                {/* Decorative: searching happens as the user types. */}
                <button className="search-btn" type="button" tabIndex={-1} aria-hidden="true">
                    <Image
                        src="/images/icons/search-icon.svg"
                        alt=""
                        width={19}
                        height={19}
                        sizes="(max-width: 768px) 80vw, 25vw"
                        style={{ objectFit: "contain" }}
                    />
                </button>
            </div>
        </div>
    );

    return (
        <>
            <div className="prd-filter-row row desk has-clear">
                {/* Search */}
                {searchField}

                {/* Brand */}
                <div className="prft-col1 col-md-2">
                    <h3>Brand</h3>
                    <div className="filter-col">
                        <AnimatedDropdown
                            options={shownBrandOptions}
                            value={currentValues.brand}
                            onChange={(val) => handleUpdate("brand", val)}
                            placeholder="All Brands"
                        />
                    </div>
                </div>

                {/* Type */}
                <div className="prft-col1 col-md-2">
                    <h3>Type</h3>
                    <div className="filter-col">
                        <AnimatedDropdown
                            options={shownTypeOptions}
                            value={currentValues.type}
                            onChange={(val) => handleUpdate("type", val)}
                            placeholder="All Types"
                        />
                    </div>
                </div>

                {/* Serving Size */}
                <div className="prft-col1 col-md-2">
                    <h3>Serving Size</h3>
                    <div className="filter-col">
                        <AnimatedDropdown
                            options={shownSizeOptions}
                            value={currentValues.size}
                            onChange={(val) => handleUpdate("size", val)}
                            placeholder="All Serving Sizes"
                        />
                    </div>
                </div>

                {/* Sort By - Static */}
                <div className="prft-col1 col-md-2">
                    <h3>Sort By</h3>
                    <div className="filter-col">
                        <AnimatedDropdown
                            options={SORT_OPTIONS}
                            value={currentValues.sort}
                            onChange={(val) => handleUpdate("sort", val)}
                            placeholder="Price High to Low"
                        />
                    </div>
                </div>

                {clearButton}
            </div>

            <div className="prd-filter-row row mob has-clear">

                {/* Search */}
                {searchField}

                {/* Filter Button */}
                <div className="filter-main-wrapper">
                    <button
                        className="filter-main-btn"
                        onClick={() => setShowFilters(prev => !prev)}
                        aria-expanded={showFilters}
                    >   <Image
                                src="/images/icons/filter-icon.svg"
                                alt="Search Icon"
                                width={19}
                                height={19}
                                sizes="(max-width: 768px) 80vw, 25vw"
                                style={{ objectFit: "contain" }}
                            />
                        <span>Filter</span>
                        <span>{showFilters ? "−" : "+"}</span>
                    </button>

                    {/* Tab Panel */}
                    {showFilters && (
                        <div className="filter-tab-panel" data-lenis-prevent>

                            {clearButton}

                            {/* Left Side - Tabs */}
                            <div className="filter-tab-buttons">

                                <button
                                    className={activeFilter === "brand" ? "active" : ""}
                                    onClick={() => setActiveFilter("brand")}
                                >
                                    Brand
                                </button>

                                <button
                                    className={activeFilter === "type" ? "active" : ""}
                                    onClick={() => setActiveFilter("type")}
                                >
                                    Type
                                </button>

                                <button
                                    className={activeFilter === "size" ? "active" : ""}
                                    onClick={() => setActiveFilter("size")}
                                >
                                    Serving Size
                                </button>

                                <button
                                    className={activeFilter === "sort" ? "active" : ""}
                                    onClick={() => setActiveFilter("sort")}
                                >
                                    Sort By
                                </button>

                            </div>

                            {/* Right Side - Tab Content */}
                            <div className="filter-tab-content">

                                {activeFilter === "brand" && (
                                    <div>
                                        <h4>Brand</h4>
                                        <div className="filter-options-list">
                                            {shownBrandOptions.map((option) => (
                                                <label key={option.value} className="filter-option">
                                                    <input
                                                        type="radio"
                                                        name="brand"
                                                        checked={currentValues.brand === option.value}
                                                        onChange={() => handleUpdate("brand", option.value)}
                                                    />
                                                    <span>{option.label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {activeFilter === "type" && (
                                    <div>
                                        <h4>Type</h4>
                                        <div className="filter-options-list">
                                            {shownTypeOptions.map((option) => (
                                                <label key={option.value} className="filter-option">
                                                    <input
                                                        type="radio"
                                                        name="type"
                                                        checked={currentValues.type === option.value}
                                                        onChange={() => handleUpdate("type", option.value)}
                                                    />
                                                    <span>{option.label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {activeFilter === "size" && (
                                    <div>
                                        <h4>Serving Size</h4>
                                        <div className="filter-options-list">
                                            {shownSizeOptions.map((option) => (
                                                <label key={option.value} className="filter-option">
                                                    <input
                                                        type="radio"
                                                        name="size"
                                                        checked={currentValues.size === option.value}
                                                        onChange={() => handleUpdate("size", option.value)}
                                                    />
                                                    <span>{option.label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {activeFilter === "sort" && (
                                    <div>
                                        <h4>Sort By</h4>
                                        <div className="filter-options-list">
                                            {SORT_OPTIONS.map((option) => (
                                                <label key={option.value} className="filter-option">
                                                    <input
                                                        type="radio"
                                                        name="sort"
                                                        checked={currentValues.sort === option.value}
                                                        onChange={() => handleUpdate("sort", option.value)}
                                                    />
                                                    <span>{option.label}</span>
                                                </label>
                                            ))}
                                        </div>
                                    </div>
                                )}

                            </div>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
