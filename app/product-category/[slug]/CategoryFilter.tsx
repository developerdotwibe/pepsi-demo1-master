"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import AnimatedDropdown from "../../components/animatedDrop/AnimatedDropdown";
import { decodeHtmlEntities, SORT_OPTIONS } from "../../components/pruduct-list/prd-filter";
import type { CategoryFilterOptions, CategoryQuery } from "../../lib/category-api";
import "../../components/pruduct-list/product-home.css";

/**
 * The /shop filter bar (same markup and styles) for a single category.
 * PrdFilter itself cannot be used here: it loads the global filter list and
 * its search button always navigates to /shop.
 */

interface CategoryFilterProps {
    values: CategoryQuery;
    options: CategoryFilterOptions;
    onChange: (values: Partial<CategoryQuery>) => void;
}

// SORT_OPTIONS uses the dropdown's values; URLs use the same values as /shop.
const SORT_TO_URL: Record<string, string> = {
    popular: "popularity",
    newest: "date",
    "price-asc": "price",
    "price-desc": "price-desc",
};

export default function CategoryFilter({ values, options, onChange }: CategoryFilterProps) {
    const [search, setSearch] = useState(values.searchname);
    const [showFilters, setShowFilters] = useState(false);
    const [activeFilter, setActiveFilter] = useState("brand");

    // Follow the URL on Back/Forward and when filters are cleared.
    useEffect(() => {
        setSearch(values.searchname);
    }, [values.searchname]);

    const sortValue =
        Object.keys(SORT_TO_URL).find((key) => SORT_TO_URL[key] === values.sortby) || "";

    const groups = [
        {
            key: "brand",
            title: "Brand",
            placeholder: "All Brands",
            value: values.brand,
            options: [
                { value: "", label: "All Brands" },
                ...options.brand.map((item) => ({ value: item.slug, label: decodeHtmlEntities(item.name) })),
            ],
            select: (value: string) => onChange({ brand: value }),
        },
        {
            key: "size",
            title: "Serving Size",
            placeholder: "All Serving Sizes",
            value: values.packaging,
            options: [
                { value: "", label: "All Serving Sizes" },
                ...options.packaging.map((item) => ({ value: item.slug, label: decodeHtmlEntities(item.name) })),
            ],
            select: (value: string) => onChange({ packaging: value }),
        },
        {
            key: "sort",
            title: "Sort By",
            placeholder: "Price High to Low",
            value: sortValue,
            options: SORT_OPTIONS,
            select: (value: string) => onChange({ sortby: SORT_TO_URL[value] || "" }),
        },
    ];

    const activeGroup = groups.find((group) => group.key === activeFilter) ?? groups[0];

    const submitSearch = () => onChange({ searchname: search.trim() });

    const searchBox = (
        <div className="prft-col1 col-md-2">
            <h3>Search</h3>
            <div className="prd-filter">
                <input
                    type="text"
                    className="prd-filter-select"
                    placeholder="Search products..."
                    aria-label="Search products"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === "Enter") submitSearch();
                    }}
                />
                <button
                    className="search-btn"
                    type="button"
                    aria-label="Search"
                    onClick={submitSearch}
                >
                    <Image
                        src="/images/icons/search-icon.svg"
                        alt=""
                        width={19}
                        height={19}
                        style={{ objectFit: "contain" }}
                    />
                </button>
            </div>
        </div>
    );

    return (
        <>
            <div className="prd-filter-row row desk">
                {searchBox}

                {groups.map((group) => (
                    <div className="prft-col1 col-md-2" key={group.key}>
                        <h3>{group.title}</h3>
                        <div className="filter-col">
                            <AnimatedDropdown
                                options={group.options}
                                value={group.value}
                                onChange={group.select}
                                placeholder={group.placeholder}
                            />
                        </div>
                    </div>
                ))}
            </div>

            <div className="prd-filter-row row mob">
                {searchBox}

                <div className="filter-main-wrapper">
                    <button
                        type="button"
                        className="filter-main-btn"
                        onClick={() => setShowFilters((prev) => !prev)}
                        aria-expanded={showFilters}
                        aria-label="Filter"
                    >
                        <Image
                            src="/images/icons/filter-icon.svg"
                            alt=""
                            width={19}
                            height={19}
                            style={{ objectFit: "contain" }}
                        />
                    </button>

                    {showFilters && (
                        <div className="filter-tab-panel" data-lenis-prevent>
                            <div className="filter-tab-buttons">
                                {groups.map((group) => (
                                    <button
                                        type="button"
                                        key={group.key}
                                        className={activeFilter === group.key ? "active" : ""}
                                        onClick={() => setActiveFilter(group.key)}
                                    >
                                        {group.title}
                                    </button>
                                ))}
                            </div>

                            <div className="filter-tab-content">
                                <div>
                                    <h4>{activeGroup.title}</h4>
                                    <div className="filter-options-list">
                                        {activeGroup.options.map((option) => (
                                            <label key={option.value} className="filter-option">
                                                <input
                                                    type="radio"
                                                    name={`category-${activeGroup.key}`}
                                                    checked={activeGroup.value === option.value}
                                                    onChange={() => activeGroup.select(option.value)}
                                                />
                                                <span>{option.label}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}
