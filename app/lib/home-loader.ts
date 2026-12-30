/**
 * Tells the homepage loader (rendered in the root layout) when a navigation to
 * the homepage has started and when the homepage content is on the page.
 */

interface HomeLoaderState {
    /** A navigation to the homepage has started but its content is not here yet. */
    pending: boolean;
    /** The homepage content is mounted. */
    contentReady: boolean;
}

const INITIAL_STATE: HomeLoaderState = { pending: false, contentReady: false };

let state = INITIAL_STATE;
const listeners = new Set<() => void>();

function update(changes: Partial<HomeLoaderState>) {
    state = { ...state, ...changes };
    listeners.forEach((listener) => listener());
}

export function subscribeHomeLoader(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export const getHomeLoaderState = () => state;
export const getServerHomeLoaderState = () => INITIAL_STATE;

/** Called at the start of every client-side navigation, including Back/Forward. */
export function handleNavigationStart(url: string) {
    const toHome = new URL(url, window.location.href).pathname === "/";

    // Already on the homepage (e.g. a link to /#our-products): nothing to load.
    const pending = toHome && !state.contentReady;

    if (pending !== state.pending) update({ pending });
}

export function setHomeContentReady(contentReady: boolean) {
    update({ pending: false, contentReady });
}
