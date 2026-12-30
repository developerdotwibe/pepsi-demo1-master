"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

// Safety net: never keep visitors stuck on the loader if an asset hangs.
const MAX_WAIT_MS = 10000;

// Two loaders can overlap briefly (e.g. Back to the homepage while the shop is
// still loading), so scrolling is restored only when the last one is finished.
let scrollLocks = 0;

function lockScroll() {
  scrollLocks += 1;
  document.documentElement.style.overflow = "hidden";
  document.body.style.overflow = "hidden";

  let released = false;
  return () => {
    if (released) return;
    released = true;
    scrollLocks -= 1;
    if (scrollLocks > 0) return;
    document.documentElement.style.overflow = "";
    document.body.style.overflow = "";
  };
}

interface PageLoaderProps {
  /** False while the page content is still on its way; the loader stays up. */
  ready?: boolean;
}

export default function PageLoader({ ready = true }: PageLoaderProps) {
  const loaderRef = useRef<HTMLDivElement>(null);
  const markReadyRef = useRef<() => void>(undefined);

  useGSAP(
    () => {
      const loader = loaderRef.current;
      if (!loader) return;

      const logo = loader.querySelector(".pepsi-loader__logo");

      // Lock page scroll while the loader is visible
      const unlockScroll = lockScroll();

      let cancelled = false;

      // 1) Logo intro animation (+ short hold so it never flashes)
      const introDone = new Promise<void>((resolve) => {
        gsap
          .timeline({ delay: 0.2, onComplete: resolve })
          .fromTo(
            logo,
            { opacity: 0, scale: 0.65, rotate: -15 },
            { opacity: 1, scale: 1, rotate: 0, duration: 0.9, ease: "back.out(1.7)" }
          )
          .to({}, { duration: 0.6 });
      });

      // 2) Page fully loaded: all images, CSS, scripts and fonts
      const pageLoaded = new Promise<void>((resolve) => {
        if (document.readyState === "complete") resolve();
        else window.addEventListener("load", () => resolve(), { once: true });
      }).then(() => document.fonts?.ready);

      // Page content mounted (see the `ready` prop)
      const contentReady = new Promise<void>((resolve) => {
        markReadyRef.current = resolve;
      });

      const timeout = new Promise<void>((resolve) => setTimeout(resolve, MAX_WAIT_MS));

      // 3) Hide only when BOTH the intro and the real page load are finished
      Promise.all([introDone, Promise.race([Promise.all([contentReady, pageLoaded]), timeout])]).then(() => {
        if (cancelled) return;
        gsap.to(loader, {
          opacity: 0,
          duration: 0.7,
          ease: "power2.inOut",
          onComplete: () => {
            loader.style.display = "none";
            unlockScroll();
          },
        });
      });

      return () => {
        cancelled = true;
        unlockScroll();
      };
    },
    { scope: loaderRef }
  );

  // Runs after the setup above, which is a layout effect.
  useEffect(() => {
    if (ready) markReadyRef.current?.();
  }, [ready]);

  return (
    <div className="pepsi-loader" ref={loaderRef}>
      <div className="pepsi-loader__liquid pepsi-loader__liquid--red" />
      <div className="pepsi-loader__liquid pepsi-loader__liquid--blue" />
      <div className="pepsi-loader__liquid pepsi-loader__liquid--purple" />

      <div className="pepsi-loader__center">
        <Image
          className="pepsi-loader__logo"
          src="/images/icons/pepsi-cu-bottling-logo.png"
          alt="Pepsi"
          width={110}
          height={110}
          priority
        />
      </div>
    </div>
  );
}
