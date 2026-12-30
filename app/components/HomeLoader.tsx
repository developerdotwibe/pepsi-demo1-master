"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import PageLoader from "./PageLoader";
import {
    getHomeLoaderState,
    getServerHomeLoaderState,
    setHomeContentReady,
    subscribeHomeLoader,
} from "../lib/home-loader";

/**
 * The homepage's PageLoader. It lives in the root layout so it can cover the
 * header and footer from the start of the navigation (or from the first HTML on
 * a direct visit), instead of appearing only once the homepage has loaded.
 */
export default function HomeLoader() {
    const pathname = usePathname();
    const { pending, contentReady } = useSyncExternalStore(
        subscribeHomeLoader,
        getHomeLoaderState,
        getServerHomeLoaderState
    );

    if (pathname !== "/" && !pending) return null;

    return <PageLoader ready={contentReady} />;
}

/** Rendered with the homepage content, to let the loader finish. */
export function HomeContentReady() {
    useEffect(() => {
        setHomeContentReady(true);
        return () => setHomeContentReady(false);
    }, []);

    return null;
}
