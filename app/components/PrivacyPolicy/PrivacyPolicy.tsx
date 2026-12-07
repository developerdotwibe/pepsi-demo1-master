"use client";
import Link from "next/link";
import "./PrivacyPolicy.css";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

interface PrivacyApiData {
    "wck-meta"?: {
        [key: string]: string[] | undefined;
    };
}

type DynamicPolicySection = {
    heading: string;
    content: string;
};

interface PrivacyContent {
    privacy_head: string;
    privacy_introduction: string;
    content_title: string;
    content_block: string;
    content_sections: DynamicPolicySection[];
}

interface PrivacyPolicyProps {
    privacyContent: PrivacyContent;
}

export default function PrivacyPolicy({ privacyContent }: PrivacyPolicyProps) {
    
    const privacyRef = useRef<HTMLElement>(null);

    useEffect(() => {
        if (!privacyRef.current) return;

        // Tags to animate
        const TAGS = "h1, h2, h3, h4, h5, h6, p, li, img, a.btn, button, blockquote, table";

        // Find animatable elements in a block, skipping ones whose ancestor is already selected
        const getItems = (block: Element | null): HTMLElement[] => {
            if (!block) return [];
            const all = Array.from(block.querySelectorAll<HTMLElement>(TAGS));
            return all.filter((el) => !all.some((other) => other !== el && other.contains(el)));
        };

        const ctx = gsap.context(() => {
            const root = privacyRef.current!;

            // One shared animation for every element
            const animate = (els: HTMLElement[], y = 50, onLoad = false) => {
                els.forEach((el, i) => {
                    const savedTransition = el.style.transition;
                    el.style.transition = "none"; // stop CSS transitions fighting GSAP

                    gsap.fromTo(
                        el,
                        { y, autoAlpha: 0 },
                        {
                            y: 0,
                            autoAlpha: 1,
                            duration: 0.8,
                            ease: "power3.out",
                            delay: onLoad ? i * 0.15 : 0,
                            overwrite: "auto",
                            immediateRender: onLoad,
                            onComplete: () => {
                                gsap.set(el, { clearProps: "transform,opacity,visibility" });
                                el.style.transition = savedTransition;
                            },
                            scrollTrigger: onLoad
                                ? undefined
                                : { trigger: el, start: "top 92%", once: true },
                        }
                    );
                });
            };

            // Breadcrumb + heading + intro: play on page load
            animate(
                [
                    ...root.querySelectorAll<HTMLElement>(".delivery-breadcrumb, .privacy-top h1, .privacy-intro"),
                ],
                50,
                true
            );

            // Each privacy section: h2 + paragraphs on scroll
            root.querySelectorAll<HTMLElement>(".privacy-section").forEach((section) => {
                animate(getItems(section), 40);
            });
        }, privacyRef);

        // Recalculate trigger positions once fonts/images finish loading
        const refresh = () => ScrollTrigger.refresh();
        window.addEventListener("load", refresh);
        const t = setTimeout(refresh, 500);

        return () => {
            window.removeEventListener("load", refresh);
            clearTimeout(t);
            ctx.revert();
        };
    }, [privacyContent]);


    return (
        <main className="privacy-page" ref={privacyRef}>
            <section className="privacy-top">
                <div className="container">

                    <nav className="delivery-breadcrumb " aria-label="Breadcrumb">
                        <Link href="/">Home</Link>
                        <span>/</span>
                        <Link href="#" className="current">Privacy</Link>


                    </nav>


                    {privacyContent.privacy_head && (
                        <div
                            className="privacy-policy-heading"
                            dangerouslySetInnerHTML={{
                                __html: privacyContent.privacy_head,
                            }}
                        />
                    )}

                    <div className="privacy-body legal-rich-text">
                        {privacyContent.privacy_introduction && (
                            <div
                                className="privacy-intro"
                                dangerouslySetInnerHTML={{
                                    __html: privacyContent.privacy_introduction,
                                }}
                            />
                        )}

                        {privacyContent.content_title && (
                            <h2 className="privacy-content-title">
                                {privacyContent.content_title}
                            </h2>
                        )}

                        {privacyContent.content_block && (
                            <div
                                className="privacy-content-block"
                                dangerouslySetInnerHTML={{
                                    __html: privacyContent.content_block,
                                }}
                            />
                        )}

                        {privacyContent.content_sections.map((section, index) => (
                            <article key={index} className="privacy-section">

                                {section.heading && (
                                <h2>{section.heading}</h2> )} {section.content && (
                                <div className="privacy-section-content" dangerouslySetInnerHTML={{ __html: section.content, }} /> )}

                            </article>
                        ))}
                    </div>
                </div>
            </section>
        </main>
    );
}