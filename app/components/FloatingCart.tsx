"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useCart } from "@/app/context/CartContext";
import "./floating-cart.css";

export default function FloatingCart() {
    const { cartCount } = useCart();
    const pathname = usePathname() || "";
    const [yieldToAddToCart, setYieldToAddToCart] = useState(false);

    const isHiddenRoute =
        pathname === "/cart" ||
        pathname.startsWith("/cart/") ||
        pathname === "/checkout" ||
        pathname.startsWith("/checkout/");

    useEffect(() => {
        if (isHiddenRoute) {
            setYieldToAddToCart(false);
            return;
        }

        const checkOverlap = () => {
            if (window.innerWidth > 767) {
                setYieldToAddToCart(false);
                return;
            }

            const addToCartRow = document.querySelector<HTMLElement>(".product-page .product-cart");
            if (!addToCartRow) {
                setYieldToAddToCart(false);
                return;
            }

            const rect = addToCartRow.getBoundingClientRect();
            const buttonTop = window.innerHeight - 96;
            const overlaps = rect.bottom > buttonTop && rect.top < window.innerHeight;
            setYieldToAddToCart(overlaps);
        };

        checkOverlap();
        window.addEventListener("scroll", checkOverlap, { passive: true });
        window.addEventListener("resize", checkOverlap);

        return () => {
            window.removeEventListener("scroll", checkOverlap);
            window.removeEventListener("resize", checkOverlap);
        };
    }, [pathname, isHiddenRoute]);

    if (isHiddenRoute) {
        return null;
    }

    const displayCount = cartCount > 99 ? "99+" : cartCount;
    const ariaLabel =
        cartCount > 0
            ? `Cart, ${cartCount} ${cartCount === 1 ? "item" : "items"}`
            : "Cart";

    return (
        <aside aria-label="Shopping Cart">
            <Link
                href="/cart"
                className={`pepsi-floating-cart${yieldToAddToCart ? " is-yielding" : ""}`}
                aria-label={ariaLabel}
                aria-hidden={yieldToAddToCart || undefined}
                tabIndex={yieldToAddToCart ? -1 : undefined}
            >
                <div className="cart-icon-wrapper">
                    <Image
                        src="/images/icons/cart-icon.svg"
                        alt="Shopping Cart"
                        width={24}
                        height={24}
                        style={{ objectFit: "contain" }}
                    />
                </div>

                {cartCount > 0 && (
                    <span className="cart-badge-count">{displayCount}</span>
                )}
            </Link>
        </aside>
    );
}
