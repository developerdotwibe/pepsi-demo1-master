"use client";

import Link from "next/link";
import "../PrivacyPolicy/PrivacyPolicy.css";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

type DynamicTermsSection = {
  heading: string;
  content: string;
};

interface TermsContent {
  terms_head: string;
  terms_introduction: string;
  content_sections: DynamicTermsSection[];
}

interface TermsOfUseProps {
  termsContent: TermsContent;
}

export default function TermsOfUse({ termsContent }: TermsOfUseProps) {
  const termsRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!termsRef.current) return;

    const TAGS =
      "h1, h2, h3, h4, h5, h6, p, li, img, a.btn, button, blockquote, table";

    const getItems = (block: Element | null): HTMLElement[] => {
      if (!block) return [];

      const all = Array.from(block.querySelectorAll<HTMLElement>(TAGS));

      return all.filter(
        (el) =>
          !all.some((other) => other !== el && other.contains(el))
      );
    };

    const ctx = gsap.context(() => {
      const root = termsRef.current!;

      const animate = (
        els: HTMLElement[],
        y = 50,
        onLoad = false
      ) => {
        els.forEach((el, i) => {
          const savedTransition = el.style.transition;
          el.style.transition = "none";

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
                gsap.set(el, {
                  clearProps: "transform,opacity,visibility",
                });
                el.style.transition = savedTransition;
              },
              scrollTrigger: onLoad
                ? undefined
                : {
                    trigger: el,
                    start: "top 92%",
                    once: true,
                  },
            }
          );
        });
      };

      animate(
        [
          ...root.querySelectorAll<HTMLElement>(
            ".delivery-breadcrumb, .terms-top h1, .terms-intro"
          ),
        ],
        50,
        true
      );

      root.querySelectorAll<HTMLElement>(".terms-section").forEach(
        (section) => {
          animate(getItems(section), 40);
        }
      );
    }, termsRef);

    const refresh = () => ScrollTrigger.refresh();

    window.addEventListener("load", refresh);
    const t = setTimeout(refresh, 500);

    return () => {
      window.removeEventListener("load", refresh);
      clearTimeout(t);
      ctx.revert();
    };
  }, [termsContent]);

  return (
    <main className="privacy-page terms-page" ref={termsRef}>
      <section className="privacy-top terms-top">
        <div className="container">
          <nav className="delivery-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link>
            <span>/</span>
            <Link href="#" className="current">
              Terms of Use
            </Link>
          </nav>

          {termsContent.terms_head && (
            <div
              className="privacy-policy-heading"
              dangerouslySetInnerHTML={{
                __html: termsContent.terms_head,
              }}
            />
          )}

          <div className="privacy-body legal-rich-text">
            {termsContent.terms_introduction && (
              <div
                className="privacy-intro terms-intro"
                dangerouslySetInnerHTML={{
                  __html: termsContent.terms_introduction,
                }}
              />
            )}

            {termsContent.content_sections.map((section, index) => (
              <article key={index} className="privacy-section terms-section">
                {section.heading && <h2>{section.heading}</h2>}

                {section.content && (
                  <div
                    className="privacy-section-content"
                    dangerouslySetInnerHTML={{
                      __html: section.content,
                    }}
                  />
                )}
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}