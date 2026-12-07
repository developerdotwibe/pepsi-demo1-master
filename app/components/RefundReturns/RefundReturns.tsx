"use client";

import Link from "next/link";
import "../PrivacyPolicy/PrivacyPolicy.css";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

interface RefundReturnsProps {
  title: string;
  content: string;
}

export default function RefundReturns({
  title,
  content,
}: RefundReturnsProps) {
  const pageRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!pageRef.current) return;

    const ctx = gsap.context(() => {
      const root = pageRef.current!;

      const elements = root.querySelectorAll<HTMLElement>(
        ".delivery-breadcrumb, .refund-returns-top h1, .refund-returns-content p"
      );

      elements.forEach((el, index) => {
        gsap.fromTo(
          el,
          { y: 40, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.8,
            delay: index * 0.12,
            ease: "power3.out",
            scrollTrigger: {
              trigger: el,
              start: "top 92%",
              once: true,
            },
          }
        );
      });
    }, pageRef);

    const refresh = () => ScrollTrigger.refresh();

    window.addEventListener("load", refresh);
    const timer = setTimeout(refresh, 500);

    return () => {
      window.removeEventListener("load", refresh);
      clearTimeout(timer);
      ctx.revert();
    };
  }, [content, title]);

  return (
    <main className="privacy-page refund-returns-page" ref={pageRef}>
      <section className="privacy-top refund-returns-top">
        <div className="container">
          <nav className="delivery-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span>/</span>
            <span className="current">Refund and Returns Policy</span>
          </nav>

          <div className="privacy-policy-heading">
            <h1>{title}</h1>
          </div>

          <div className="privacy-body legal-rich-text">
            <div
              className="privacy-section-content refund-returns-content"
              dangerouslySetInnerHTML={{ __html: content }}
            />
          </div>
        </div>
      </section>
    </main>
  );
}