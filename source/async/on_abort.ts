// Not re-exported from the entry point (used by the async helpers and 'Preload').

/**
 * Calls `callback` with the abort reason once the `signal` aborts (right away if it's aborted already).
 * Returns a function that stops listening.
 */
export function onAbort(
    signal: AbortSignal | undefined,
    callback: (reason: unknown) => void
): () => void {
    if (!signal) {
        return () => {};
    }

    if (signal.aborted) {
        callback(signal.reason);
        return () => {};
    }

    const listener = () => callback(signal.reason);
    signal.addEventListener("abort", listener, { once: true });

    return () => signal.removeEventListener("abort", listener);
}
