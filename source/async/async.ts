import { longTimeout } from "./long_timeout.js";
import { onAbort } from "./on_abort.js";

// ---------- Async / Control Flow Utilities ---------- //

/**
 * Error thrown by `withTimeout`, `pollUntil`, and other helpers when a deadline is missed.
 */
export class TimeoutError extends Error {
    constructor(message = "Operation timed out") {
        super(message);
        this.name = "TimeoutError";
    }
}

export interface SleepOptions {
    /** Stops waiting: the promise rejects with the signal's reason (an `AbortError` `DOMException` by default). */
    signal?: AbortSignal;
}

/**
 * Returns a promise that resolves after `ms` milliseconds (an `Infinity` delay never resolves).
 * It can be canceled with an `AbortSignal`.
 */
export function sleep(ms: number, options: SleepOptions = {}): Promise<void> {
    const { signal } = options;

    return new Promise((resolve, reject) => {
        if (signal?.aborted) {
            reject(signal.reason);
            return;
        }

        const cancel = longTimeout(() => {
            stopListening();
            resolve();
        }, ms);
        const stopListening = onAbort(signal, (reason) => {
            cancel();
            reject(reason);
        });
    });
}

export interface WithTimeoutOptions {
    /** The message of the `TimeoutError`. */
    message?: string;
    /** Stops waiting: the promise rejects with the signal's reason (an `AbortError` `DOMException` by default), and the signal given to `task` aborts. */
    signal?: AbortSignal;
}

/**
 * Resolves with the value of `task` if it settles before `ms` elapses,
 * otherwise rejects with a `TimeoutError`. An `Infinity` timeout never rejects.
 *
 * `task` is either a promise, or a function that returns one (or a value). The function gets an `AbortSignal`
 * that aborts when the time runs out (with the `TimeoutError` as the reason) or `options.signal` aborts,
 * so what it does can be canceled as well (a `fetch()` request, for example):
 *
 *     const response = await withTimeout((signal) => fetch(url, { signal }), 5000);
 */
export function withTimeout<T>(
    task: PromiseLike<T> | ((signal: AbortSignal) => PromiseLike<T> | T),
    ms: number,
    options?: WithTimeoutOptions
): Promise<T>;
/**
 * The third argument can also be just the `TimeoutError` message.
 *
 * @deprecated Give the message in the options instead (`withTimeout(task, ms, { message })`), like the options of the other async functions. A string is no longer accepted in v10.
 */
export function withTimeout<T>(
    task: PromiseLike<T> | ((signal: AbortSignal) => PromiseLike<T> | T),
    ms: number,
    options: string | WithTimeoutOptions
): Promise<T>;
export function withTimeout<T>(
    task: PromiseLike<T> | ((signal: AbortSignal) => PromiseLike<T> | T),
    ms: number,
    options: string | WithTimeoutOptions = {}
): Promise<T> {
    const { message, signal } =
        typeof options === "string" ? { message: options } : options;

    return new Promise<T>((resolve, reject) => {
        // without calling the task, since it's canceled already
        if (signal?.aborted) {
            reject(signal.reason);
            return;
        }

        // for the task, it aborts when the time runs out or the caller's signal aborts
        const controller = new AbortController();

        const settle = (callback: () => void) => {
            cancelTimeout();
            stopListening();
            callback();
        };
        const giveUp = (reason: unknown) => {
            settle(() => reject(reason));
            controller.abort(reason);
        };

        const cancelTimeout = longTimeout(() => {
            giveUp(new TimeoutError(message));
        }, ms);
        const stopListening = onAbort(signal, giveUp);

        let promise: PromiseLike<T> | T;
        try {
            promise =
                typeof task === "function" ? task(controller.signal) : task;
        } catch (error) {
            settle(() => reject(error));
            return;
        }

        Promise.resolve(promise).then(
            (value) => settle(() => resolve(value)),
            (error) => settle(() => reject(error))
        );
    });
}

export interface Deferred<T> {
    promise: Promise<T>;
    resolve: (value: T | PromiseLike<T>) => void;
    reject: (reason?: unknown) => void;
}

/**
 * Returns an externally-controllable promise — the resolve/reject functions
 * are exposed alongside the promise itself.
 */
export function deferred<T = void>(): Deferred<T> {
    let resolve!: Deferred<T>["resolve"];
    let reject!: Deferred<T>["reject"];

    const promise = new Promise<T>((res, rej) => {
        resolve = res;
        reject = rej;
    });

    return { promise, resolve, reject };
}

export interface RetryOptions {
    /** Total number of attempts (including the first one). Must be >= 1 (a fraction is rounded down). */
    attempts: number;
    /** Milliseconds to wait between attempts. Defaults to 0 (immediate retry). */
    delay?: number;
    /** Multiplier applied to `delay` after each failed attempt. Defaults to 1 (constant delay). */
    backoff?: number;
    /** The longest wait between attempts (in milliseconds), however much `backoff` grows the delay. No limit by default. */
    maxDelay?: number;
    /** How much of each wait is random, from `0` (none, the default) to `1` (anywhere from no wait to the whole delay). With `0.5`, a delay of 1000 waits between 500 and 1000 milliseconds. So the clients that failed at the same time (when a server went down, for example) don't all try again at the same time. */
    jitter?: number;
    /** Whether to try again after this error (with the 1-indexed attempt number). All errors are retried by default: return `false` for one that another attempt won't fix (like a "not found" response), and it's thrown right away. */
    shouldRetry?: (error: unknown, attempt: number) => boolean;
    /** Called with the error and the (1-indexed) attempt number after each failure. */
    onError?: (error: unknown, attempt: number) => void;
    /** Stops retrying: the promise rejects with the signal's reason (an `AbortError` `DOMException` by default), right away (without waiting for an attempt that is still running, give the signal to `fn` as well to cancel it). */
    signal?: AbortSignal;
}

/**
 * Runs `fn`, retrying on rejection up to `attempts` times. Returns the first
 * successful result. If every attempt fails (or `shouldRetry` returns `false`), the last error is re-thrown.
 * It can be canceled with an `AbortSignal` (`options.signal`).
 *
 *     // waits 100, 200, 400, ... milliseconds (up to 5 seconds), a random part of it, and doesn't retry a 404
 *     const data = await retry(() => request(url), {
 *         attempts: 10,
 *         delay: 100,
 *         backoff: 2,
 *         maxDelay: 5000,
 *         jitter: 0.5,
 *         shouldRetry: (error) => !(error instanceof NotFoundError),
 *     });
 *
 * Rejects with a `RangeError` if `attempts` is less than 1, or `jitter` isn't between 0 and 1.
 */
export async function retry<T>(
    fn: () => Promise<T> | T,
    options: RetryOptions
): Promise<T> {
    const {
        delay = 0,
        backoff = 1,
        maxDelay = Infinity,
        jitter = 0,
        shouldRetry,
        onError,
        signal,
    } = options;
    const attempts = Math.floor(options.attempts);

    // written this way so 'NaN' fails the check as well (regression: it threw 'undefined' without calling 'fn')
    if (!(attempts >= 1)) {
        throw new RangeError("retry: 'attempts' must be >= 1.");
    }
    if (!(jitter >= 0 && jitter <= 1)) {
        throw new RangeError("retry: 'jitter' must be between 0 and 1.");
    }
    let currentDelay = delay;
    let lastError: unknown;

    for (let i = 1; i <= attempts; i++) {
        try {
            // stops waiting for the attempt when the signal aborts (the arrow function, so 'fn' isn't given the internal signal, which could change what it does)
            return await withTimeout(() => fn(), Infinity, { signal });
        } catch (err) {
            // it was canceled, that's not a failed attempt
            if (signal?.aborted) {
                throw signal.reason;
            }

            lastError = err;
            onError?.(err, i);

            if (i >= attempts || (shouldRetry && !shouldRetry(err, i))) {
                break;
            }

            const wait =
                Math.min(currentDelay, maxDelay) * (1 - jitter * Math.random());
            if (wait > 0) {
                await sleep(wait, { signal });
            }
            currentDelay *= backoff;
        }
    }

    throw lastError;
}

export interface PollOptions {
    /** Milliseconds between checks. */
    interval: number;
    /** Total milliseconds before giving up and rejecting with a `TimeoutError` (including a check that is still running). The last check is at the deadline. Use `Infinity` to never give up. */
    timeout: number;
    /** Stops polling: the promise rejects with the signal's reason (an `AbortError` `DOMException` by default), and the signal given to the running `check` aborts. */
    signal?: AbortSignal;
}

/**
 * Calls `check` repeatedly until it returns a truthy value (which is then returned),
 * or until `timeout` is exceeded (rejects with `TimeoutError`). A `check` that rejects/throws stops the polling, with its error.
 *
 * `check` gets an `AbortSignal` that aborts when `pollUntil` gives up on it (when the time runs out, with the `TimeoutError` as the reason,
 * or `options.signal` aborts), so what it does can be canceled as well (a `fetch()` request, for example):
 *
 *     const job = await pollUntil(
 *         (signal) => fetch(url, { signal }).then((response) => response.json()).then((job) => job.done && job),
 *         { interval: 1000, timeout: 60000 }
 *     );
 */
export async function pollUntil<T>(
    check: (
        signal: AbortSignal
    ) => Promise<T | false | null | undefined> | T | false | null | undefined,
    options: PollOptions
): Promise<T> {
    const { interval, timeout, signal } = options;
    // 'performance.now()' instead of 'Date.now()', so a change to the system clock doesn't move the deadline
    const deadline = performance.now() + timeout;

    while (true) {
        // a check that never settles (a hung request, for example) still times out, and its signal aborts
        const result = await withTimeout(
            check,
            Math.max(deadline - performance.now(), 0),
            { message: "pollUntil timed out", signal }
        );
        if (result) {
            return result as T;
        }

        const remaining = deadline - performance.now();
        if (remaining <= 0) {
            throw new TimeoutError("pollUntil timed out");
        }

        // without sleeping past the deadline, so the last check is right at it (a check that settles right away still counts there)
        await sleep(Math.min(interval, remaining), { signal });
    }
}

export interface MapConcurrentOptions {
    /** How many items are mapped at the same time (at least 1, a fraction is rounded down). `Infinity` maps all of them at once. */
    concurrency: number;
    /** Stops mapping: the promise rejects with the signal's reason (an `AbortError` `DOMException` by default) right away, the items that are left aren't started, and the signal given to the running `fn` calls aborts. */
    signal?: AbortSignal;
}

/**
 * Maps the items with an async function, with at most `concurrency` of the calls running at the same time (to not send a hundred requests at once, for example).
 * Resolves with the results in the same order as the items.
 *
 * When a call fails, it rejects with its error right away: the items that are left aren't started, and the signal given to the calls that are still running aborts (with that error as the reason), so they can be canceled as well.
 *
 *     const pages = await mapConcurrent(
 *         urls,
 *         (url, index, signal) => fetch(url, { signal }).then((response) => response.text()),
 *         { concurrency: 4 }
 *     );
 *
 * Rejects with a `RangeError` if `concurrency` is less than 1.
 */
export function mapConcurrent<T, R>(
    items: Iterable<T>,
    fn: (item: T, index: number, signal: AbortSignal) => PromiseLike<R> | R,
    options: MapConcurrentOptions
): Promise<R[]> {
    const { signal } = options;
    const concurrency = Math.floor(options.concurrency);

    return new Promise<R[]>((resolve, reject) => {
        // written this way so 'NaN' fails the check as well
        if (!(concurrency >= 1)) {
            reject(
                new RangeError("mapConcurrent: 'concurrency' must be >= 1.")
            );
            return;
        }
        if (signal?.aborted) {
            reject(signal.reason);
            return;
        }

        // in here, where a throw rejects the promise: when the items aren't iterable, or their iterator throws (regression: the call itself threw)
        const list = Array.from(items);

        const results = new Array<R>(list.length);
        // for the calls, it aborts when one of them fails or the caller's signal aborts
        const controller = new AbortController();
        let next = 0; // the index of the next item to start
        let running = 0;
        let settled = false;

        const fail = (reason: unknown) => {
            if (settled) {
                return;
            }

            settled = true;
            stopListening();
            reject(reason);
            controller.abort(reason);
        };

        const startNext = () => {
            while (!settled && running < concurrency && next < list.length) {
                const index = next++;
                let result: PromiseLike<R> | R;

                running++;
                try {
                    result = fn(list[index], index, controller.signal);
                } catch (error) {
                    fail(error);
                    return;
                }

                Promise.resolve(result).then((value) => {
                    running--;

                    if (settled) {
                        return;
                    }

                    results[index] = value;

                    if (running === 0 && next >= list.length) {
                        settled = true;
                        stopListening();
                        resolve(results);
                    } else {
                        startNext();
                    }
                }, fail);
            }
        };

        if (list.length === 0) {
            resolve(results);
            return;
        }

        // (after the 'aborted' check, so it doesn't call 'fail' right away, before this is set)
        const stopListening = onAbort(signal, fail);
        startNext();
    });
}

export interface MemoizeAsyncOptions<Args extends unknown[]> {
    /** The key that a result is cached under, from the arguments of the call. The first argument by default (compared like the keys of a `Map`, so an object by reference). For several arguments, return a string made of them (like `` (x, y) => `${x},${y}` ``). */
    key?: (...args: Args) => unknown;
    /** How long a result is kept (in milliseconds, from when it resolves). Forever by default. With `0`, only the calls made while it's still running share it. An expired result is dropped on the next call with its key (or with `delete()`/`clear()`). */
    ttl?: number;
}

export interface MemoizedAsync<Args extends unknown[], R> {
    (...args: Args): Promise<R>;
    /** Forgets the result of these arguments (their key), so the next call runs the function again. Returns whether there was one. */
    delete(...args: Args): boolean;
    /** Forgets all the results. */
    clear(): void;
}

/**
 * Caches the results of an async function (like a request), so it runs only once for each key (the first argument by default):
 * the calls with the same key share its result, even the ones made while it's still running.
 * A call that fails isn't cached, so the next one tries again.
 *
 *     const getUser = memoizeAsync((id: string) => fetch(`/users/${id}`).then((response) => response.json()), { ttl: 60_000 });
 *
 *     // a single request
 *     const [a, b] = await Promise.all([getUser("1"), getUser("1")]);
 */
export function memoizeAsync<Args extends unknown[], R>(
    fn: (...args: Args) => PromiseLike<R> | R,
    options: MemoizeAsyncOptions<Args> = {}
): MemoizedAsync<Args, R> {
    const { key = (...args: Args) => args[0], ttl = Infinity } = options;
    // 'expires' is in 'performance.now()' time (so a change to the system clock doesn't expire them), it's 'Infinity' while it's running
    const cache = new Map<unknown, { promise: Promise<R>; expires: number }>();

    const memoized = ((...args: Args) => {
        const cacheKey = key(...args);
        let entry = cache.get(cacheKey);

        // written this way so a 'NaN' expiry (from a 'NaN' ttl) counts as expired
        if (!entry || !(entry.expires > performance.now())) {
            const current = {
                // a function that throws rejects as well
                promise: new Promise<R>((resolve) => resolve(fn(...args))),
                expires: Infinity,
            };

            cache.set(cacheKey, current);
            current.promise.then(
                () => {
                    current.expires = performance.now() + ttl;
                },
                () => {
                    // unless it was deleted (and maybe called again) in the meantime
                    if (cache.get(cacheKey) === current) {
                        cache.delete(cacheKey);
                    }
                }
            );
            entry = current;
        }

        // a promise of its own for each call, so an error that a caller doesn't handle is still reported as an unhandled rejection (the cache handles the shared one)
        return entry.promise.then();
    }) as MemoizedAsync<Args, R>;

    memoized.delete = (...args: Args) => cache.delete(key(...args));
    memoized.clear = () => cache.clear();

    return memoized;
}

export interface Debounced<Args extends unknown[]> {
    (...args: Args): void;
    /** Cancel any pending call without invoking `fn`. */
    cancel(): void;
    /** Invoke any pending call immediately. */
    flush(): void;
}

/**
 * Returns a wrapper that delays calling `fn` until `ms` milliseconds have passed
 * since the last invocation. Subsequent calls within that window reset the timer.
 * An `Infinity` delay only calls `fn` on `flush()`.
 */
export function debounce<Args extends unknown[]>(
    fn: (...args: Args) => void,
    ms: number
): Debounced<Args> {
    // cancels the pending call's timer (a delay longer than about 24.8 days works too, 'setTimeout' would run it right away)
    let cancelTimer: (() => void) | undefined;
    let pendingArgs: Args | undefined;

    const debounced = ((...args: Args) => {
        pendingArgs = args;
        cancelTimer?.();
        cancelTimer = longTimeout(() => {
            cancelTimer = undefined;
            const a = pendingArgs!;
            pendingArgs = undefined;
            fn(...a);
        }, ms);
    }) as Debounced<Args>;

    debounced.cancel = () => {
        cancelTimer?.();
        cancelTimer = undefined;
        pendingArgs = undefined;
    };

    debounced.flush = () => {
        if (cancelTimer !== undefined && pendingArgs !== undefined) {
            cancelTimer();
            cancelTimer = undefined;
            const a = pendingArgs;
            pendingArgs = undefined;
            fn(...a);
        }
    };

    return debounced;
}

export interface Throttled<Args extends unknown[]> {
    (...args: Args): void;
    /** Cancel any pending trailing call and reset the throttle window. */
    cancel(): void;
}

/**
 * Returns a wrapper that calls `fn` at most once per `ms` milliseconds.
 * The first call within an idle window runs immediately (leading edge);
 * additional calls within the window schedule a single trailing call with the latest arguments.
 */
export function throttle<Args extends unknown[]>(
    fn: (...args: Args) => void,
    ms: number
): Throttled<Args> {
    let lastCallTime = -Infinity;
    // cancels the trailing call's timer (a delay longer than about 24.8 days works too, 'setTimeout' would run it right away)
    let cancelTimer: (() => void) | undefined;
    let trailingArgs: Args | undefined;

    const invoke = (args: Args) => {
        lastCallTime = performance.now();
        fn(...args);
    };

    const throttled = ((...args: Args) => {
        // 'performance.now()' instead of 'Date.now()', so a change to the system clock doesn't stop or rush the calls
        const now = performance.now();
        const elapsed = now - lastCallTime;

        if (elapsed >= ms) {
            // the trailing call can still be pending if its timer is late (a busy event loop), it's outdated now
            if (cancelTimer !== undefined) {
                cancelTimer();
                cancelTimer = undefined;
                trailingArgs = undefined;
            }

            invoke(args);
            return;
        }

        trailingArgs = args;
        if (cancelTimer === undefined) {
            cancelTimer = longTimeout(() => {
                cancelTimer = undefined;
                const a = trailingArgs!;
                trailingArgs = undefined;
                invoke(a);
            }, ms - elapsed);
        }
    }) as Throttled<Args>;

    throttled.cancel = () => {
        cancelTimer?.();
        cancelTimer = undefined;
        trailingArgs = undefined;
        lastCallTime = -Infinity;
    };

    return throttled;
}
