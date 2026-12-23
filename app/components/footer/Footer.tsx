"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import "./footer.css";

interface FooterProps {
    generalSettings?: {
        facebooklink?: string[];
        linkedinlink?: string[];
    };
}

export default function Footer({ generalSettings }: FooterProps) {
    const footerRef = useRef<HTMLElement | null>(null);

    const facebookUrl = generalSettings?.facebooklink?.[0] || "#";
    const linkedinUrl = generalSettings?.linkedinlink?.[0] || "#";

    useEffect(() => {
        const footer = footerRef.current;
        if (!footer || typeof IntersectionObserver === "undefined") return;

        let observer: IntersectionObserver | undefined;

        const ctx = gsap.context(() => {
            const logo = footer.querySelector(".foot-logo");
            const columns = gsap.utils.toArray<HTMLElement>(".nav-item-col1", footer);
            const allLinks = columns.flatMap((col) =>
                Array.from(col.querySelectorAll("li"))
            );

            let revealed = false;

            const reveal = () => {
                if (revealed) return;
                revealed = true;

                ctx.add(() => {
                    const tl = gsap.timeline();

                    if (logo) {
                        tl.to(logo, {
                            y: 0,
                            scale: 1,
                            opacity: 1,
                            duration: 0.9,
                            ease: "power3.out",
                        });
                    }

                    if (columns.length) {
                        tl.to(
                            columns,
                            {
                                y: 0,
                                opacity: 1,
                                duration: 0.8,
                                stagger: 0.2,
                                ease: "power3.out",
                            },
                            "-=0.4"
                        );
                    }

                    columns.forEach((column) => {
                        const links = column.querySelectorAll("li");
                        if (!links.length) return;

                        gsap.to(links, {
                            y: 0,
                            opacity: 1,
                            duration: 0.5,
                            stagger: 0.12,
                            ease: "power2.out",
                        });
                    });
                });
            };

            const rect = footer.getBoundingClientRect();
            if (rect.top < window.innerHeight && rect.bottom > 0) {
                return;
            }

            if (logo) {
                gsap.set(logo, {
                    y: 50,
                    scale: 0.9,
                    opacity: 0,
                });
            }

            if (columns.length) {
                gsap.set(columns, {
                    y: 50,
                    opacity: 0,
                });
            }

            if (allLinks.length) {
                gsap.set(allLinks, {
                    y: 15,
                    opacity: 0,
                });
            }

            observer = new IntersectionObserver(
                (entries) => {
                    if (entries.some((entry) => entry.isIntersecting)) {
                        reveal();
                        observer?.disconnect();
                    }
                },
                { threshold: 0 }
            );

            observer.observe(footer);
        }, footerRef);

        return () => {
            observer?.disconnect();
            ctx.revert();
        };
    }, []);

    return (
        <footer
            ref={footerRef}
            style={{
                width: "100%",
                background: "#000",
                borderTop: "1px solid rgba(255,255,255,0.08)",
            }}
        >
            <div className="container">
                <div className="foot-logo">
                    <Link href="/">
                        <Image
                            src="/images/icons/pepsi-cu-bottling-logo.png"
                            alt="Pepsi Logo"
                            width={114}
                            height={114}
                            sizes="(max-width: 768px) 80vw, 25vw"
                            style={{ objectFit: "contain" }}
                        />
                    </Link>
                </div>

                <div className="nav-items">
                    <div className="nav-item-col1">
                        <h4>Quick Links</h4>
                        <ul>
                            <li><Link href="/">Home</Link></li>
                            <li><Link href="/shop">Products</Link></li>
                            <li>
                                <a
                                    href="#"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        window.dispatchEvent(
                                            new Event("open-contact-popup")
                                        );
                                    }}
                                >
                                    Contact
                                </a>
                            </li>
                            <li><Link href="/about-us">About us</Link></li>
                        </ul>
                    </div>

                    <div className="nav-item-col1">
                        <h4>Policy</h4>
                        <ul>
                            <li><Link href="/privacy">Privacy</Link></li>
                            <li><Link href="/terms-of-use">Terms of use</Link></li>
                            <li><Link href="/privacy/refund_returns">Refund and returns policy</Link></li>
                        </ul>
                    </div>

                    <div className="nav-item-col1">
                        <h4>Social</h4>
                        <ul>
                            <li>
                                <a
                                    href={facebookUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label="Facebook"
                                >
                                    <Image
                                        src="/images/icons/fb-icon.svg"
                                        alt="Facebook"
                                        width={19}
                                        height={19}
                                    />
                                </a>
                            </li>
                            <li>
                                <a
                                    href={linkedinUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label="LinkedIn"
                                >
                                    <Image
                                        src="/images/icons/linkedin-icon.svg"
                                        alt="LinkedIn"
                                        width={19}
                                        height={19}
                                    />
                                </a>
                            </li>
                        </ul>
                    </div>
                </div>
            </div>
        </footer>
    );
}