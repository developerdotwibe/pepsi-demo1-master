"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCart } from "@/app/context/CartContext";
import "./header.css";

const SOCIALS = [
    { icon: "cart-icon.svg", label: "Cart" },
    { icon: "fb-icon.svg", label: "Facebook" },
    { icon: "linkedin-icon.svg", label: "LinkedIn" },
    { icon: "account-icon.svg", label: "Login" },
];

interface ApiMenuItem {
    id: number;
    title: string;
    url: string;
    slug: string | null;
    parent: string;
    order: number;
    image_id: number | null;
    image: string | null;
}

interface HeaderProps {
    generalSettings?: {
        site_logo_new?: string[];
        mobile_logo_new?: string[];
        header_text_new?: string[];
        facebooklink?: string[];
        linkedinlink?: string[];
    };
    menuItems: ApiMenuItem[];
}

export default function Header({ generalSettings, menuItems }: HeaderProps) {
    const [open, setOpen] = useState(false);
    const pathname = usePathname();
    const { cartCount } = useCart();
    const formattedCartCount = cartCount > 99 ? "99+" : String(cartCount);
    const cartAriaLabel =
        cartCount > 0
            ? `Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`
            : "Cart";
    const headerText = generalSettings?.header_text_new?.[0] || "";
    const logoId = generalSettings?.site_logo_new?.[0];
    const facebookUrl = generalSettings?.facebooklink?.[0] || "#";
    const linkedinUrl = generalSettings?.linkedinlink?.[0] || "#";
    const logoUrl = logoId
        ? `${process.env.NEXT_PUBLIC_WORDPRESS_API_URL?.replace("/wp-json/custom/v1", "")}/wp-content/uploads/`
        : "/images/icons/header-logo.svg";

    const getProductCategorySlug = (item: ApiMenuItem) => {
        if (item.slug) return item.slug;
        const match = item.url.match(/\/product-category\/([^/]+)/);
        return match?.[1] || "";
    };

    // Close the menu and search bar when the page changes
    useEffect(() => {
        setOpen(false);
    }, [pathname]);

    // Lock page scroll and allow Esc to close while the menu is open
    useEffect(() => {
        document.body.style.overflow = open ? "hidden" : "";
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setOpen(false);
            }
        };
        // Reset if the screen is resized back to desktop
        const onResize = () => {
            if (window.innerWidth > 991) setOpen(false);
        };
        window.addEventListener("keydown", onKey);
        window.addEventListener("resize", onResize);
        return () => {
            document.body.style.overflow = "";
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("resize", onResize);
        };
    }, [open]);

    const mainMenu = menuItems
        .filter((item) => item.parent === "0")
        .sort((a, b) => a.order - b.order);

    const productMenu = menuItems
        .filter((item) => item.parent === "107")
        .sort((a, b) => a.order - b.order);

    return (
        <header className="header">
            <div className="top-header">
                <div className="container">
                    <ul>
                        <li>Pepsi home delivery</li>
                        <li>Champaign - Urbana - Savoy</li>
                    </ul>
                </div>
            </div>
            <div className="main-header">
                <div className="container">
                    <div className="head-logo">
                        <Link href="/">
                            <Image
                                src={"/images/icons/header-logo.svg"}
                                alt={"Pepsi Logo"}
                                width={70}
                                height={70}
                                sizes="(max-width: 768px) 80vw, 25vw"
                                style={{ objectFit: "contain" }}
                            />
                        </Link>
                    </div>

                    {/* Hamburger button (mobile only) */}
                    <button
                        type="button"
                        className={`menu-toggle${open ? " is-open" : ""}`}
                        aria-label={open ? "Close menu" : "Open menu"}
                        aria-expanded={open}
                        aria-controls="mobile-nav"
                        onClick={() => setOpen((v) => !v)}
                    >
                        <span />
                        <span />
                        <span />
                    </button>

                    <div className="social-icons mob">
                        <ul>
                            {SOCIALS.map((s, i) => (
                                <li key={s.icon} style={{ [ "--i" as string]: mainMenu.length + i, } as React.CSSProperties}>
                                    <Link
                                        href={
                                            s.label === "Login"
                                                ? "/my-account"
                                                : s.label === "Cart"
                                                ? "/cart"
                                                : s.label === "Facebook"
                                                ? facebookUrl
                                                : s.label === "LinkedIn"
                                                ? linkedinUrl
                                                : "#"
                                        }
                                        aria-label={s.label === "Cart" ? cartAriaLabel : s.label}
                                        className={s.label === "Cart" ? "header-cart-link" : undefined}
                                        target={
                                            s.label === "Facebook" || s.label === "LinkedIn"
                                                ? "_blank"
                                                : undefined
                                        }
                                        rel={
                                            s.label === "Facebook" || s.label === "LinkedIn"
                                                ? "noopener noreferrer"
                                                : undefined
                                        }
                                    >
                                        <Image
                                            src={`/images/icons/${s.icon}`}
                                            alt={s.label}
                                            width={19}
                                            height={19}
                                            sizes="(max-width: 768px) 80vw, 25vw"
                                            style={{ objectFit: "contain" }}
                                        />
                                        {s.label === "Cart" && cartCount > 0 && (
                                            <span className="header-cart-badge" aria-hidden="true">
                                                {formattedCartCount}
                                            </span>
                                        )}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </div>

                    {/* Dark overlay behind the drawer (mobile only) */}
                    <div
                        className={`nav-overlay${open ? " is-open" : ""}`}
                        onClick={() => setOpen(false)}
                        aria-hidden="true"
                    />

                    {/* On desktop this wrapper is invisible to layout; on mobile it is the slide-in drawer */}
                    <div id="mobile-nav" className={`nav-drawer${open ? " is-open" : ""}`}>
                        <button
                            type="button"
                            className="drawer-close"
                            aria-label="Close menu"
                            onClick={() => setOpen(false)}
                        >
                            <span />
                            <span />
                        </button>

                        <div className="menu-items">
                            <ul>
                                {mainMenu.map((item, i) => {
                                    const href =
                                        item.id === 107
                                            ? "/shop"
                                            : item.url.replace(/\/$/, "") || "/";

                                    const isProducts = item.id === 107;
                                    const isContact = item.id === 105;

                                    return (
                                        <li
                                            key={item.id}
                                            className={isProducts ? "has-dropdown" : undefined}
                                            style={{ ["--i" as string]: i } as React.CSSProperties}
                                        >
                                            <div className="dd-trigger">
                                                <Link
                                                    href={href}
                                                    className={pathname === href ? "active" : ""}
                                                    onClick={(e) => {
                                                        if (isContact) {
                                                            e.preventDefault();
                                                            window.dispatchEvent(
                                                                new Event("open-contact-popup")
                                                            );
                                                        }

                                                        setOpen(false);
                                                    }}
                                                >
                                                    {item.title.replace(/&amp;/g, "&")}
                                                </Link>
                                            </div>

                                            {isProducts && (
                                                <div className="products-dropdown">
                                                    <div className="container">
                                                        <ul className="products-list">
                                                            {productMenu.map((product) => {
                                                                const productHref =
                                                                    product.url.replace(/\/$/, "") || "/shop";

                                                                return (
                                                                    <li key={product.id}>
                                                                        <Link
                                                                            href={`/shop#${getProductCategorySlug(product)}`}
                                                                            onClick={(e) => {
                                                                                const slug = getProductCategorySlug(product);

                                                                                if (!slug) return;

                                                                                if (pathname === "/shop") {
                                                                                e.preventDefault();

                                                                                window.history.pushState(null, "", `/shop#${slug}`);

                                                                                document.getElementById(slug)?.scrollIntoView({
                                                                                    behavior: "smooth",
                                                                                    block: "start",
                                                                                });
                                                                                }

                                                                                setOpen(false);
                                                                            }}
                                                                            >
                                                                            <span className="product-thumb">
                                                                                {product.image && (
                                                                                    <Image
                                                                                        src={product.image}
                                                                                        alt={product.title}
                                                                                        width={56}
                                                                                        height={56}
                                                                                        style={{
                                                                                            objectFit: "contain",
                                                                                        }}
                                                                                    />
                                                                                )}
                                                                            </span>

                                                                            <span className="product-name">
                                                                                {product.title.replace(
                                                                                    /&amp;/g,
                                                                                    "&"
                                                                                )}
                                                                            </span>
                                                                        </Link>
                                                                    </li>
                                                                );
                                                            })}
                                                        </ul>
                                                    </div>
                                                </div>
                                            )}
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>

                        <div className="social-icons">
                            <ul>
                                {SOCIALS.map((s, i) => (
                                    <li key={s.icon} style={{ [ "--i" as string]: mainMenu.length + i, } as React.CSSProperties}>
                                        <Link
                                            href={
                                                s.label === "Login"
                                                    ? "/my-account"
                                                    : s.label === "Cart"
                                                    ? "/cart"
                                                    : s.label === "Facebook"
                                                    ? facebookUrl
                                                    : s.label === "LinkedIn"
                                                    ? linkedinUrl
                                                    : "#"
                                            }
                                            aria-label={s.label === "Cart" ? cartAriaLabel : s.label}
                                            className={s.label === "Cart" ? "header-cart-link" : undefined}
                                            target={
                                                s.label === "Facebook" || s.label === "LinkedIn"
                                                    ? "_blank"
                                                    : undefined
                                            }
                                            rel={
                                                s.label === "Facebook" || s.label === "LinkedIn"
                                                    ? "noopener noreferrer"
                                                    : undefined
                                            }
                                        >
                                            <Image
                                                src={`/images/icons/${s.icon}`}
                                                alt={s.label}
                                                width={19}
                                                height={19}
                                                sizes="(max-width: 768px) 80vw, 25vw"
                                                style={{ objectFit: "contain" }}
                                            />
                                            {s.label === "Cart" && cartCount > 0 && (
                                                <span className="header-cart-badge" aria-hidden="true">
                                                    {formattedCartCount}
                                                </span>
                                            )}
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </header>
    );
}
