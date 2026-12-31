"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

// Screens at or below this width (phones and tablets) autoplay the video instead of scrubbing it with scroll
const MOBILE_QUERY = "(max-width: 991px)";

type Mode = "pending" | "mobile" | "desktop";

interface PepsiHeroProps {
    bannerText: string;
}

export default function PepsiHero({ bannerText }: PepsiHeroProps) {
  const [mode, setMode] = useState<Mode>("pending");
  const sectionRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const indicatorRef = useRef<HTMLDivElement>(null);
  const heroContentRef = useRef<HTMLDivElement>(null);

  // Detect mobile / desktop (and react when the screen is resized or rotated)
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const update = () => setMode(mq.matches ? "mobile" : "desktop");
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // MOBILE: autoplay the video in a loop, no scroll scrubbing
  useEffect(() => {
    if (mode !== "mobile") return;
    const video = videoRef.current;
    const heroContent = heroContentRef.current;
    const indicator = indicatorRef.current;
    if (!video) return;

    // Hero text is always visible on mobile
    if (heroContent) {
      heroContent.style.opacity = "1";
      heroContent.style.transform = "translateY(-50%)";
      heroContent.style.visibility = "visible";
      heroContent.style.pointerEvents = "auto";
    }
    if (indicator) indicator.style.opacity = "0";

    video.muted = true; // required for autoplay (React does not always set the DOM property)
    video.loop = true;
    video.playsInline = true;

    const tryPlay = () => video.play().catch(() => {
      // Autoplay blocked (e.g. iOS Low Power Mode): start on the first touch instead
      const startOnTouch = () => video.play().catch(() => {});
      window.addEventListener("touchstart", startOnTouch, { once: true, passive: true });
    });

    video.currentTime = 0;
    tryPlay();

    // Pause while the tab is hidden to save battery
    const onVisibility = () => (document.hidden ? video.pause() : tryPlay());
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      video.pause();
      video.loop = false;
    };
  }, [mode]);

  // DESKTOP: scrub the video with the page scroll (original behaviour)
  useEffect(() => {
    if (mode !== "desktop") return;
    const section = sectionRef.current;
    const video = videoRef.current;
    const indicator = indicatorRef.current;
    const heroContent = heroContentRef.current;

    if (!section || !video) return;

    // Scroll-to-video smoothing. Increase slightly for more responsiveness;
    // decrease for a softer glide (too low can make the video feel delayed).
    const DAMPING = 0.18;
    const SEEK_THRESHOLD = 0.012;
    const SETTLE_THRESHOLD = 0.008;
    // The full source video is used; duration is read from video metadata.
    const HERO_SHOW_START = 0.78;
    const HERO_SHOW_END = 0.92;

    let sectionTop = 0;
    let scrollDistance = 0;
    let targetTime = 0;
    let currentTime = 0;
    let rafId = 0;
    let isRunning = false;
    let lastFrameTime = 0;
    let isDisposed = false;

    const clamp = (value: number, min: number, max: number) =>
      Math.min(Math.max(value, min), max);

    const updateGeometry = () => {
      const rect = section.getBoundingClientRect();
      sectionTop = rect.top + window.scrollY;
      scrollDistance = Math.max(0, section.offsetHeight - window.innerHeight);
    };

    const updateHeroContent = (progress: number) => {
      if (!heroContent) return;

      const rawRatio = clamp(
        (progress - HERO_SHOW_START) / (HERO_SHOW_END - HERO_SHOW_START),
        0,
        1
      );
      const ease = 1 - Math.pow(1 - rawRatio, 3);
      const yOffset = (1 - ease) * 36;

      heroContent.style.opacity = ease.toFixed(3);
      heroContent.style.transform = `translateY(calc(-50% + ${yOffset.toFixed(1)}px))`;
      heroContent.style.pointerEvents = ease >= 0.85 ? "auto" : "none";
      heroContent.style.visibility = ease <= 0.001 ? "hidden" : "visible";
    };

    const updateScrollTarget = () => {
      if (scrollDistance <= 0) {
        targetTime = 0;
        return;
      }

      const scrollY = window.scrollY || window.pageYOffset;
      const scrolled = clamp(scrollY - sectionTop, 0, scrollDistance);
      const progress = scrolled / scrollDistance;
      const duration = Number.isFinite(video.duration) ? video.duration : 0;

      if (duration > 0) {
        // Stay just before the final frame to avoid the ended state.
        targetTime = clamp(progress * duration, 0, Math.max(0, duration - 0.04));
      }

      if (indicator) {
        const opacity = Math.max(0, 1 - progress * 5);
        indicator.style.opacity = opacity.toFixed(3);
        indicator.style.pointerEvents = opacity <= 0.01 ? "none" : "auto";
      }

      updateHeroContent(progress);
      startAnimation();
    };

    const animate = (now: number) => {
      if (isDisposed) return;

      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      if (!duration || video.readyState < HTMLMediaElement.HAVE_METADATA) {
        isRunning = false;
        lastFrameTime = 0;
        return;
      }

      // Frame-rate-independent easing, so the feel is consistent across displays.
      const deltaFrames = lastFrameTime ? Math.min((now - lastFrameTime) / (1000 / 60), 3) : 1;
      lastFrameTime = now;
      const factor = 1 - Math.pow(1 - DAMPING, Math.max(deltaFrames, 0.1));
      currentTime += (targetTime - currentTime) * factor;

      if (Math.abs(targetTime - currentTime) < SETTLE_THRESHOLD) {
        currentTime = targetTime;
      }

      if (!video.seeking && Math.abs(video.currentTime - currentTime) > SEEK_THRESHOLD) {
        try {
          video.currentTime = currentTime;
        } catch {
          // Ignore transient seek errors while metadata/data is being prepared.
        }
      }

      const stillEasing = Math.abs(targetTime - currentTime) >= SETTLE_THRESHOLD;
      const needsFinalSeek = Math.abs(video.currentTime - targetTime) > SEEK_THRESHOLD;

      if (stillEasing || needsFinalSeek || video.seeking) {
        rafId = requestAnimationFrame(animate);
      } else {
        isRunning = false;
        lastFrameTime = 0;
      }
    };

    function startAnimation() {
      if (isRunning || isDisposed) return;
      isRunning = true;
      lastFrameTime = 0;
      rafId = requestAnimationFrame(animate);
    }

    const onMetadataLoaded = () => {
      video.pause();
      updateGeometry();
      updateScrollTarget();
      currentTime = targetTime;
      if (!video.seeking && Math.abs(video.currentTime - currentTime) > SEEK_THRESHOLD) {
        video.currentTime = currentTime;
      }
      startAnimation();
    };

    const onSeeked = () => {
      if (isDisposed) return;
      // A new scroll target may have arrived while the previous seek was decoding.
      if (
        Math.abs(video.currentTime - targetTime) > SEEK_THRESHOLD ||
        Math.abs(currentTime - targetTime) >= SETTLE_THRESHOLD
      ) {
        startAnimation();
      }
    };

    const onResize = () => {
      updateGeometry();
      updateScrollTarget();
    };

    const onScroll = () => updateScrollTarget();

    updateGeometry();

    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      onMetadataLoaded();
    }

    video.addEventListener("loadedmetadata", onMetadataLoaded);
    video.addEventListener("seeked", onSeeked);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);

    // Support an existing Lenis smooth-scroll instance, if the project uses it.
    const lenis = (window as Window & { __lenis?: any }).__lenis;
    if (lenis && typeof lenis.on === "function") {
      lenis.on("scroll", onScroll);
    }

    return () => {
      isDisposed = true;
      cancelAnimationFrame(rafId);
      video.removeEventListener("loadedmetadata", onMetadataLoaded);
      video.removeEventListener("seeked", onSeeked);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      if (lenis && typeof lenis.off === "function") {
        lenis.off("scroll", onScroll);
      }
    };
  }, [mode]);

  return (
    <section ref={sectionRef} className={`pepsi-scroll-section is-${mode}`}>
      <div className="pepsi-sticky-hero">
        <video
          ref={videoRef}
          className="pepsi-hero-video"
          src="/videos/hero-banner.mp4"
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          aria-label="Pepsi product scroll animation"
        />

        <div ref={heroContentRef} className="hero-content-outer">
          <div className="pepsi-hero-content">
            <div dangerouslySetInnerHTML={{ __html: bannerText, }} />
            <Link href="/shop" className="banner-btn"> Shop now</Link>
          </div>
        </div>

        <div className="scroll-indicator" ref={indicatorRef}>
          <span>SCROLL TO EXPLORE</span>
          <span className="scroll-arrow">↓</span>
        </div>
      </div>
    </section>
  );
}