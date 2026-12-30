import { handleNavigationStart } from "./app/lib/home-loader";

// Next.js calls this as soon as a client-side navigation begins.
export function onRouterTransitionStart(url: string) {
    handleNavigationStart(url);
}
