"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import ProductSection from "./product-section";
import PrdFilter from "./prd-filter";


export default function ProductListHome() {
    const sectionRef = useRef<HTMLElement>(null);

    // Arriving at /#our-products: the page loader locks scrolling while the
    // homepage loads, so scroll once it has released the lock.
    useEffect(() => {
        if (window.location.hash !== "#our-products") return;

        const timer = window.setInterval(() => {
            if (document.documentElement.style.overflow === "hidden") return;
            window.clearInterval(timer);
            sectionRef.current?.scrollIntoView({ behavior: "smooth" });
        }, 100);

        return () => window.clearInterval(timer);
    }, []);

    return (
        <section ref={sectionRef} id="our-products" className="product-list-wrapp">
            <div className="container">
                <h2>Our Products</h2>
                <PrdFilter />
                <ProductSection/>

            </div>
        </section>
    );
}