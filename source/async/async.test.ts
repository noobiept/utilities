import {
    describe,
    test,
    expect,
    expectTypeOf,
    vi,
    beforeEach,
    afterEach,
} from "vitest";
import {
    sleep,
    withTimeout,
    deferred,
    retry,
    pollUntil,
    debounce,
    throttle,
    mapConcurrent,
    memoizeAsync,
    TimeoutError,
    type WithTimeoutOptions,
} from "./async.js";

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("sleep", () => {
    test("resolves after the given delay.", async () => {
        const promise = sleep(100);
        let resolved = false;
        promise.then(() => {
            resolved = true;
        });

        await vi.advanceTimersByTimeAsync(50);
        expect(resolved).toBe(false);

        await vi.advanceTimersByTimeAsync(50);
        expect(resolved).toBe(true);
    });

    test("a delay longer than 'setTimeout' supports still waits for it (regression: it resolved right away).", async () => {
        const day = 24 * 60 * 60 * 1000;
        const promise = sleep(30 * day);
        let resolved = false;
        promise.then(() => {
            resolved = true;
        });

        await vi.advanceTimersByTimeAsync(30 * day - 1);
        expect(resolved).toBe(false);

        await vi.advanceTimersByTimeAsync(1);
        expect(resolved).toBe(true);
    });
});

describe("withTimeout", () => {
    test("resolves with the inner value when it settles in time.", async () => {
        const inner = sleep(50).then(() => "ok");
        const wrapped = withTimeout(inner, 100);

        await vi.advanceTimersByTimeAsync(50);
        await expect(wrapped).resolves.toBe("ok");
    });

    test("rejects with TimeoutError when the inner promise is too slow.", async () => {
        const inner = sleep(200).then(() => "late");
        const wrapped = withTimeout(inner, 100);

        const rejection = expect(wrapped).rejects.toBeInstanceOf(TimeoutError);
        await vi.advanceTimersByTimeAsync(100);
        await rejection;
    });

    test("propagates the inner promise's rejection if it loses the race.", async () => {
        const inner = sleep(50).then(() => {
            throw new Error("inner failure");
        });
        const wrapped = withTimeout(inner, 100);

        const rejection = expect(wrapped).rejects.toThrow("inner failure");
        await vi.advanceTimersByTimeAsync(50);
        await rejection;
    });

    test("an 'Infinity' timeout never rejects (regression: 'setTimeout' ran it right away).", async () => {
        const inner = deferred<string>();
        const wrapped = withTimeout(inner.promise, Infinity);
        let settled = false;
        wrapped.finally(() => {
            settled = true;
        });

        await vi.advanceTimersByTimeAsync(2 ** 32);
        expect(settled).toBe(false);

        inner.resolve("ok");
        await expect(wrapped).resolves.toBe("ok");
    });

    test("a timeout longer than 'setTimeout' supports still waits for it (regression: 'setTimeout' ran it right away).", async () => {
        const day = 24 * 60 * 60 * 1000;
        const inner = deferred<string>();
        const wrapped = withTimeout(inner.promise, 30 * day);
        let settled = false;
        const rejection = expect(wrapped).rejects.toBeInstanceOf(TimeoutError);
        wrapped.catch(() => {
            settled = true;
        });

        await vi.advanceTimersByTimeAsync(30 * day - 1);
        expect(settled).toBe(false);

        await vi.advanceTimersByTimeAsync(1);
        await rejection;
    });
});

describe("deferred", () => {
    test("exposes resolve so external code can settle the promise.", async () => {
        const d = deferred<number>();
        d.resolve(42);
        await expect(d.promise).resolves.toBe(42);
    });

    test("exposes reject so external code can fail the promise.", async () => {
        const d = deferred<number>();
        d.reject(new Error("nope"));
        await expect(d.promise).rejects.toThrow("nope");
    });
});

describe("retry", () => {
    test("returns the first successful result.", async () => {
        let calls = 0;
        const fn = vi.fn(async () => {
            calls++;
            if (calls < 3) throw new Error("fail");
            return "success";
        });

        const promise = retry(fn, { attempts: 5, delay: 10 });
        await vi.advanceTimersByTimeAsync(20);

        await expect(promise).resolves.toBe("success");
        expect(fn).toHaveBeenCalledTimes(3);
    });

    test("rejects with a RangeError when 'attempts' is less than 1.", async () => {
        const fn = vi.fn();
        await expect(retry(fn, { attempts: 0 })).rejects.toBeInstanceOf(
            RangeError
        );
        expect(fn).not.toHaveBeenCalled();
    });

    test("rejects with a RangeError when 'attempts' is 'NaN' (regression: it threw 'undefined' without calling 'fn').", async () => {
        const fn = vi.fn();
        await expect(retry(fn, { attempts: NaN })).rejects.toBeInstanceOf(
            RangeError
        );
        expect(fn).not.toHaveBeenCalled();
    });

    test("rounds a fractional 'attempts' down (regression: it waited once more after the last attempt).", async () => {
        const fn = vi.fn(async () => {
            throw new Error("fails");
        });
        let rejected = false;

        retry(fn, { attempts: 2.5, delay: 100 }).catch(() => {
            rejected = true;
        });

        // attempt 1 at t=0, wait 100 → attempt 2 at t=100, and then it's done
        await vi.advanceTimersByTimeAsync(100);
        expect(fn).toHaveBeenCalledTimes(2);
        expect(rejected).toBe(true);
    });

    test("re-throws the last error after exhausting attempts.", async () => {
        const fn = vi.fn(async () => {
            throw new Error("always fails");
        });

        const promise = retry(fn, { attempts: 3, delay: 5 });
        const rejection = expect(promise).rejects.toThrow("always fails");
        await vi.advanceTimersByTimeAsync(15);
        await rejection;

        expect(fn).toHaveBeenCalledTimes(3);
    });

    test("calls onError after each failed attempt.", async () => {
        const onError = vi.fn();
        const fn = vi.fn(async () => {
            throw new Error("boom");
        });

        const promise = retry(fn, { attempts: 2, onError });
        const rejection = expect(promise).rejects.toThrow("boom");
        await vi.advanceTimersByTimeAsync(0);
        await rejection;

        expect(onError).toHaveBeenCalledTimes(2);
        expect(onError).toHaveBeenNthCalledWith(1, expect.any(Error), 1);
        expect(onError).toHaveBeenNthCalledWith(2, expect.any(Error), 2);
    });

    test("applies exponential backoff when 'backoff' > 1.", async () => {
        const timestamps: number[] = [];
        const start = Date.now();
        const fn = vi.fn(async () => {
            timestamps.push(Date.now() - start);
            throw new Error("nope");
        });

        const promise = retry(fn, {
            attempts: 3,
            delay: 100,
            backoff: 2,
        });
        const rejection = expect(promise).rejects.toThrow("nope");

        // attempt 1 at t=0, wait 100 → attempt 2 at t=100, wait 200 → attempt 3 at t=300
        await vi.advanceTimersByTimeAsync(300);
        await rejection;

        expect(timestamps).toStrictEqual([0, 100, 300]);
    });
});

describe("pollUntil", () => {
    test("returns the first truthy value.", async () => {
        let counter = 0;
        const check = vi.fn(() => {
            counter++;
            return counter >= 3 ? `got-${counter}` : undefined;
        });

        const promise = pollUntil(check, { interval: 10, timeout: 1000 });
        await vi.advanceTimersByTimeAsync(30);

        await expect(promise).resolves.toBe("got-3");
    });

    test("rejects with TimeoutError when the check never succeeds.", async () => {
        const check = vi.fn(() => false);

        const promise = pollUntil(check, { interval: 10, timeout: 50 });
        const rejection = expect(promise).rejects.toBeInstanceOf(TimeoutError);
        await vi.advanceTimersByTimeAsync(100);
        await rejection;
    });

    test("rejects with TimeoutError when a check never settles (regression: it waited forever).", async () => {
        let calls = 0;
        const check = vi.fn((): Promise<string | false> => {
            calls++;
            // the second check hangs
            return calls === 1
                ? Promise.resolve(false)
                : new Promise<string>(() => {});
        });

        const promise = pollUntil(check, { interval: 10, timeout: 50 });
        const rejection = expect(promise).rejects.toBeInstanceOf(TimeoutError);
        await vi.advanceTimersByTimeAsync(50);
        await rejection;
        expect(check).toHaveBeenCalledTimes(2);
    });

    test("an 'Infinity' timeout keeps polling (regression: it timed out right away).", async () => {
        let counter = 0;
        const check = vi.fn(async () => {
            await sleep(20);
            counter++;
            return counter >= 3 ? "done" : false;
        });

        const promise = pollUntil(check, { interval: 100, timeout: Infinity });
        await vi.advanceTimersByTimeAsync(300);

        await expect(promise).resolves.toBe("done");
        expect(check).toHaveBeenCalledTimes(3);
    });

    test("doesn't sleep past the deadline (regression: it waited for the next interval, then threw the check's result away).", async () => {
        const check = vi.fn(async () => {
            await sleep(20);
            return false;
        });

        const promise = pollUntil(check, { interval: 100, timeout: 50 });
        let settled = false;
        const rejection = expect(promise).rejects.toBeInstanceOf(TimeoutError);
        promise.catch(() => {
            settled = true;
        });

        // gives up at the deadline, after a last check there which has no time left to settle (a 0ms timer runs 1ms later)
        await vi.advanceTimersByTimeAsync(49);
        expect(settled).toBe(false);
        await vi.advanceTimersByTimeAsync(2);
        await rejection;
        expect(check).toHaveBeenCalledTimes(2);

        await vi.advanceTimersByTimeAsync(200);
        expect(check).toHaveBeenCalledTimes(2);
    });

    test("checks one last time at the deadline (regression: with a timeout that is a multiple of the interval, it gave up without it).", async () => {
        let counter = 0;
        const check = vi.fn(() => {
            counter++;
            return counter >= 2 ? "done" : false;
        });

        const promise = pollUntil(check, { interval: 1000, timeout: 1000 });
        await vi.advanceTimersByTimeAsync(1000);

        await expect(promise).resolves.toBe("done");
        expect(check).toHaveBeenCalledTimes(2);
    });

    test("a change to the system clock doesn't move the deadline (regression: turning it forward timed out right away).", async () => {
        let counter = 0;
        const check = vi.fn(() => {
            counter++;
            if (counter === 1) {
                vi.setSystemTime(Date.now() + 60 * 60 * 1000);
            }
            return counter >= 3 ? "done" : false;
        });

        const promise = pollUntil(check, { interval: 10, timeout: 1000 });
        await vi.advanceTimersByTimeAsync(20);

        await expect(promise).resolves.toBe("done");
    });
});

describe("debounce", () => {
    test("only calls fn once after the wait period, with the last arguments.", () => {
        const fn = vi.fn();
        const d = debounce(fn, 100);

        d("a");
        d("b");
        d("c");
        expect(fn).not.toHaveBeenCalled();

        vi.advanceTimersByTime(99);
        expect(fn).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenCalledWith("c");
    });

    test("cancel() prevents the pending call.", () => {
        const fn = vi.fn();
        const d = debounce(fn, 100);

        d("x");
        d.cancel();
        vi.advanceTimersByTime(200);

        expect(fn).not.toHaveBeenCalled();
    });

    test("flush() invokes the pending call immediately.", () => {
        const fn = vi.fn();
        const d = debounce(fn, 100);

        d("x");
        d.flush();

        expect(fn).toHaveBeenCalledWith("x");

        // and there should be no further call after the original delay
        vi.advanceTimersByTime(200);
        expect(fn).toHaveBeenCalledTimes(1);
    });

    test("flush() is a no-op when there's nothing pending.", () => {
        const fn = vi.fn();
        const d = debounce(fn, 100);

        d.flush();
        expect(fn).not.toHaveBeenCalled();
    });
});

describe("throttle", () => {
    test("calls fn immediately on the leading edge.", () => {
        const fn = vi.fn();
        const t = throttle(fn, 100);

        t("a");
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenLastCalledWith("a");
    });

    test("suppresses calls within the throttle window and schedules a trailing call with the latest args.", () => {
        const fn = vi.fn();
        const t = throttle(fn, 100);

        t("a");
        t("b");
        t("c");

        // only the leading edge so far
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenLastCalledWith("a");

        // trailing call fires at the end of the window
        vi.advanceTimersByTime(100);
        expect(fn).toHaveBeenCalledTimes(2);
        expect(fn).toHaveBeenLastCalledWith("c");
    });

    test("cancel() drops the pending trailing call.", () => {
        const fn = vi.fn();
        const t = throttle(fn, 100);

        t("a");
        t("b");
        t.cancel();

        vi.advanceTimersByTime(200);
        expect(fn).toHaveBeenCalledTimes(1);
        expect(fn).toHaveBeenLastCalledWith("a");
    });

    test("a late trailing call doesn't run after a newer leading call (regression: it ran with outdated args).", () => {
        const fn = vi.fn();
        const t = throttle(fn, 100);

        t("a");
        t("b"); // trailing call scheduled for the end of the window

        // a busy event loop: the window is over, but the trailing timer didn't get to run yet
        const now = vi
            .spyOn(performance, "now")
            .mockReturnValue(performance.now() + 150);
        t("c");
        now.mockRestore();
        vi.runAllTimers();

        expect(fn.mock.calls).toEqual([["a"], ["c"]]);
    });

    test("a change to the system clock doesn't delay the trailing call (regression: turning it back an hour delayed it an hour).", () => {
        const fn = vi.fn();
        const t = throttle(fn, 100);

        t("a");
        vi.setSystemTime(Date.now() - 60 * 60 * 1000);
        t("b");

        vi.advanceTimersByTime(100);
        expect(fn.mock.calls).toEqual([["a"], ["b"]]);
    });
});

describe("long delays", () => {
    const day = 24 * 60 * 60 * 1000;

    test("debounce waits for a delay longer than 'setTimeout' supports (regression: it called 'fn' right away).", async () => {
        const fn = vi.fn();
        const debounced = debounce(fn, 30 * day);

        debounced("a");
        await vi.advanceTimersByTimeAsync(30 * day - 1);
        expect(fn).not.toHaveBeenCalled();

        await vi.advanceTimersByTimeAsync(1);
        expect(fn).toHaveBeenCalledExactlyOnceWith("a");
    });

    test("debounce with an 'Infinity' delay only calls 'fn' on 'flush()'.", async () => {
        const fn = vi.fn();
        const debounced = debounce(fn, Infinity);

        debounced("a");
        await vi.advanceTimersByTimeAsync(100 * day);
        expect(fn).not.toHaveBeenCalled();

        debounced.flush();
        expect(fn).toHaveBeenCalledExactlyOnceWith("a");
    });

    test("throttle waits for a trailing call longer than 'setTimeout' supports (regression: it ran right away).", async () => {
        const fn = vi.fn();
        const throttled = throttle(fn, 30 * day);

        throttled("leading");
        throttled("trailing");
        expect(fn).toHaveBeenCalledExactlyOnceWith("leading");

        await vi.advanceTimersByTimeAsync(30 * day - 1);
        expect(fn).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(1);
        expect(fn).toHaveBeenLastCalledWith("trailing");
        expect(fn).toHaveBeenCalledTimes(2);
    });

    test("throttle's 'cancel()' drops a long trailing call.", async () => {
        const fn = vi.fn();
        const throttled = throttle(fn, 30 * day);

        throttled("leading");
        throttled("trailing");
        throttled.cancel();

        await vi.advanceTimersByTimeAsync(60 * day);
        expect(fn).toHaveBeenCalledExactlyOnceWith("leading");
    });
});

describe("cancellation (AbortSignal)", () => {
    /**
     * A promise that never settles on its own (like a request that hangs).
     */
    const hang = () => new Promise<never>(() => {});

    describe("sleep", () => {
        test("rejects with the signal's reason when it aborts, instead of resolving.", async () => {
            const controller = new AbortController();
            const reason = new Error("canceled");
            const promise = sleep(100, { signal: controller.signal });
            const rejection = expect(promise).rejects.toBe(reason);

            await vi.advanceTimersByTimeAsync(50);
            controller.abort(reason);
            await rejection;
        });

        test("rejects right away with an already aborted signal (an 'AbortError' by default).", async () => {
            const promise = sleep(100, { signal: AbortSignal.abort() });

            await expect(promise).rejects.toMatchObject({ name: "AbortError" });
            expect(vi.getTimerCount()).toBe(0);
        });

        test("aborting after it resolved doesn't change anything.", async () => {
            const controller = new AbortController();
            const promise = sleep(100, { signal: controller.signal });

            await vi.advanceTimersByTimeAsync(100);
            controller.abort();
            await expect(promise).resolves.toBeUndefined();
        });
    });

    describe("withTimeout", () => {
        test("a function task gets a signal that aborts when the time runs out.", async () => {
            let taskSignal: AbortSignal | undefined;
            const promise = withTimeout((signal) => {
                taskSignal = signal;
                return hang();
            }, 100);
            const rejection =
                expect(promise).rejects.toBeInstanceOf(TimeoutError);

            expect(taskSignal?.aborted).toBe(false);
            await vi.advanceTimersByTimeAsync(100);
            await rejection;
            expect(taskSignal?.aborted).toBe(true);
            expect(taskSignal?.reason).toBeInstanceOf(TimeoutError);
        });

        test("the task's signal doesn't abort when it settles in time (a response body could still be read).", async () => {
            let taskSignal: AbortSignal | undefined;
            const promise = withTimeout(async (signal) => {
                taskSignal = signal;
                return "ok";
            }, 100);

            await expect(promise).resolves.toBe("ok");
            await vi.advanceTimersByTimeAsync(1000);
            expect(taskSignal?.aborted).toBe(false);
        });

        test("rejects with the caller's signal reason when it aborts, and aborts the task's signal.", async () => {
            const controller = new AbortController();
            const reason = new Error("canceled");
            let taskSignal: AbortSignal | undefined;
            const promise = withTimeout(
                (signal) => {
                    taskSignal = signal;
                    return hang();
                },
                1000,
                { signal: controller.signal }
            );
            const rejection = expect(promise).rejects.toBe(reason);

            controller.abort(reason);
            await rejection;
            expect(taskSignal?.reason).toBe(reason);
        });

        test("doesn't call the task with an already aborted signal.", async () => {
            const task = vi.fn(hang);
            const promise = withTimeout(task, 1000, {
                signal: AbortSignal.abort(),
            });

            await expect(promise).rejects.toMatchObject({ name: "AbortError" });
            expect(task).not.toHaveBeenCalled();
        });

        test("a task that throws rejects with its error.", async () => {
            const promise = withTimeout(() => {
                throw new Error("failed");
            }, 1000);

            await expect(promise).rejects.toThrow("failed");
        });

        test("the timeout message can be given as an option, or as a string (deprecated).", async () => {
            const options = withTimeout(hang(), 10, { message: "options" });
            const string = withTimeout(hang(), 10, "string");
            const rejections = [
                expect(options).rejects.toThrow("options"),
                expect(string).rejects.toThrow("string"),
            ];

            await vi.advanceTimersByTimeAsync(10);
            await Promise.all(rejections);
        });

        test("a variable that can be either a string or the options still compiles (with the deprecated overload).", async () => {
            const options = "message" as string | WithTimeoutOptions;
            const promise = withTimeout(Promise.resolve(1), 10, options);

            expectTypeOf(promise).toEqualTypeOf<Promise<number>>();
            await expect(promise).resolves.toBe(1);
        });
    });

    describe("retry", () => {
        test("stops retrying when the signal aborts during the delay.", async () => {
            const controller = new AbortController();
            const reason = new Error("canceled");
            const onError = vi.fn();
            const fn = vi.fn(async () => {
                throw new Error("fails");
            });
            const promise = retry(fn, {
                attempts: 5,
                delay: 100,
                onError,
                signal: controller.signal,
            });
            const rejection = expect(promise).rejects.toBe(reason);

            await vi.advanceTimersByTimeAsync(50);
            controller.abort(reason);
            await rejection;

            await vi.advanceTimersByTimeAsync(1000);
            expect(fn).toHaveBeenCalledTimes(1);
            expect(onError).toHaveBeenCalledTimes(1);
        });

        test("rejects right away when the signal aborts during an attempt, which isn't counted as failed.", async () => {
            const controller = new AbortController();
            const reason = new Error("canceled");
            const onError = vi.fn();
            const fn = vi.fn(hang);
            const promise = retry(fn, {
                attempts: 5,
                onError,
                signal: controller.signal,
            });
            const rejection = expect(promise).rejects.toBe(reason);

            controller.abort(reason);
            await rejection;
            expect(fn).toHaveBeenCalledTimes(1);
            expect(onError).not.toHaveBeenCalled();
        });

        test("doesn't call 'fn' with an already aborted signal, nor give it any argument otherwise.", async () => {
            const fn = vi.fn(async () => "ok");

            await expect(
                retry(fn, { attempts: 3, signal: AbortSignal.abort() })
            ).rejects.toMatchObject({ name: "AbortError" });
            expect(fn).not.toHaveBeenCalled();

            await expect(retry(fn, { attempts: 3 })).resolves.toBe("ok");
            expect(fn).toHaveBeenCalledWith();
        });
    });

    describe("pollUntil", () => {
        test("the check gets a signal that aborts when the time runs out (so a hung request can be canceled).", async () => {
            const signals: AbortSignal[] = [];
            const promise = pollUntil(
                (signal) => {
                    signals.push(signal);
                    return hang();
                },
                { interval: 10, timeout: 100 }
            );
            const rejection =
                expect(promise).rejects.toBeInstanceOf(TimeoutError);

            await vi.advanceTimersByTimeAsync(100);
            await rejection;
            expect(signals).toHaveLength(1);
            expect(signals[0].reason).toBeInstanceOf(TimeoutError);
        });

        test("stops polling when the signal aborts between checks.", async () => {
            const controller = new AbortController();
            const reason = new Error("canceled");
            const check = vi.fn(() => false);
            const promise = pollUntil(check, {
                interval: 100,
                timeout: Infinity,
                signal: controller.signal,
            });
            const rejection = expect(promise).rejects.toBe(reason);

            await vi.advanceTimersByTimeAsync(150);
            expect(check).toHaveBeenCalledTimes(2);

            controller.abort(reason);
            await rejection;

            await vi.advanceTimersByTimeAsync(1000);
            expect(check).toHaveBeenCalledTimes(2);
        });

        test("aborts the running check's signal when the caller's signal aborts.", async () => {
            const controller = new AbortController();
            const reason = new Error("canceled");
            let checkSignal: AbortSignal | undefined;
            const promise = pollUntil(
                (signal) => {
                    checkSignal = signal;
                    return hang();
                },
                { interval: 10, timeout: 1000, signal: controller.signal }
            );
            const rejection = expect(promise).rejects.toBe(reason);

            controller.abort(reason);
            await rejection;
            expect(checkSignal?.reason).toBe(reason);
        });
    });
});

describe("TimeoutError", () => {
    test("has the right name and instanceof.", () => {
        const err = new TimeoutError("custom");
        expect(err).toBeInstanceOf(Error);
        expect(err).toBeInstanceOf(TimeoutError);
        expect(err.name).toBe("TimeoutError");
        expect(err.message).toBe("custom");
    });

    test("uses a default message when none is provided.", () => {
        const err = new TimeoutError();
        expect(err.message).toBe("Operation timed out");
    });
});

describe("retry (shouldRetry, maxDelay, and jitter)", () => {
    test("Throws an error right away when 'shouldRetry' returns false for it.", async () => {
        const fn = vi
            .fn()
            .mockRejectedValueOnce(new Error("temporary"))
            .mockRejectedValueOnce(new Error("fatal"))
            .mockResolvedValue("never");
        const shouldRetry = vi.fn(
            (error: unknown) => (error as Error).message !== "fatal"
        );
        const onError = vi.fn();

        const promise = retry(fn, {
            attempts: 5,
            delay: 10,
            shouldRetry,
            onError,
        });
        const rejection = expect(promise).rejects.toThrow("fatal");
        await vi.advanceTimersByTimeAsync(10);
        await rejection;

        expect(fn).toHaveBeenCalledTimes(2);
        expect(shouldRetry.mock.calls).toEqual([
            [new Error("temporary"), 1],
            [new Error("fatal"), 2],
        ]);
        // still called for every failure
        expect(onError).toHaveBeenCalledTimes(2);
    });

    test("Isn't asked about the last attempt's error.", async () => {
        const shouldRetry = vi.fn(() => true);
        const promise = retry(() => Promise.reject(new Error("fails")), {
            attempts: 2,
            shouldRetry,
        });

        await expect(promise).rejects.toThrow("fails");
        expect(shouldRetry).toHaveBeenCalledTimes(1);
    });

    test("'maxDelay' limits how much 'backoff' grows the delay.", async () => {
        const fn = vi.fn(async () => {
            throw new Error("fails");
        });

        retry(fn, {
            attempts: 4,
            delay: 100,
            backoff: 10,
            maxDelay: 300,
        }).catch(() => {});

        // waits 100, then 300 (instead of 1000), and 300 again (instead of 10000)
        await vi.advanceTimersByTimeAsync(100);
        expect(fn).toHaveBeenCalledTimes(2);
        await vi.advanceTimersByTimeAsync(299);
        expect(fn).toHaveBeenCalledTimes(2);
        await vi.advanceTimersByTimeAsync(1);
        expect(fn).toHaveBeenCalledTimes(3);
        await vi.advanceTimersByTimeAsync(300);
        expect(fn).toHaveBeenCalledTimes(4);
    });

    test("'jitter' makes that part of the wait random.", async () => {
        const random = vi.spyOn(Math, "random").mockReturnValue(0.5);
        const fn = vi.fn(async () => {
            throw new Error("fails");
        });

        retry(fn, { attempts: 3, delay: 1000, jitter: 0.5 }).catch(() => {});

        // half of the delay is random: 1000 * (1 - 0.5 * 0.5)
        await vi.advanceTimersByTimeAsync(749);
        expect(fn).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(fn).toHaveBeenCalledTimes(2);

        // all of it is random with 'jitter: 1', so it can be any wait from none to the whole delay
        random.mockReturnValue(0.75);
        const other = vi.fn(async () => {
            throw new Error("fails");
        });
        retry(other, { attempts: 2, delay: 1000, jitter: 1 }).catch(() => {});

        await vi.advanceTimersByTimeAsync(249);
        expect(other).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);
        expect(other).toHaveBeenCalledTimes(2);
    });

    test("Rejects with a RangeError for a 'jitter' that isn't between 0 and 1.", async () => {
        const fn = vi.fn();

        for (const jitter of [-0.1, 1.5, NaN]) {
            await expect(
                retry(fn, { attempts: 2, jitter })
            ).rejects.toBeInstanceOf(RangeError);
        }
        expect(fn).not.toHaveBeenCalled();
    });
});

describe("mapConcurrent", () => {
    test("Maps the items with at most 'concurrency' calls at the same time, and resolves with the results in order.", async () => {
        let running = 0;
        let mostRunning = 0;
        const fn = vi.fn(async (item: number, index: number) => {
            running++;
            mostRunning = Math.max(mostRunning, running);
            await sleep(item);
            running--;
            return `${index}:${item * 2}`;
        });

        const promise = mapConcurrent([30, 10, 20, 5, 15], fn, {
            concurrency: 2,
        });

        // only the first two start
        expect(fn).toHaveBeenCalledTimes(2);

        // 10 is done at 10 → 20 starts, 30 is done at 30 → 5 starts, 20 is done at 30 → 15 starts, ...
        await vi.advanceTimersByTimeAsync(10);
        expect(fn).toHaveBeenCalledTimes(3);
        await vi.advanceTimersByTimeAsync(100);

        await expect(promise).resolves.toEqual([
            "0:60",
            "1:20",
            "2:40",
            "3:10",
            "4:30",
        ]);
        expect(mostRunning).toBe(2);
    });

    test("Starts all of them at once with an 'Infinity' concurrency.", async () => {
        const fn = vi.fn((item: number) => sleep(item).then(() => item));
        const promise = mapConcurrent([3, 2, 1], fn, {
            concurrency: Infinity,
        });

        expect(fn).toHaveBeenCalledTimes(3);
        await vi.advanceTimersByTimeAsync(3);
        await expect(promise).resolves.toEqual([3, 2, 1]);
    });

    test("Takes any iterable, and a function that returns a value (instead of a promise).", async () => {
        await expect(
            mapConcurrent(new Set(["a", "b"]), (item) => item.toUpperCase(), {
                concurrency: 1,
            })
        ).resolves.toEqual(["A", "B"]);
    });

    test("Resolves with an empty array for no items.", async () => {
        const fn = vi.fn();

        await expect(
            mapConcurrent([], fn, { concurrency: 2 })
        ).resolves.toEqual([]);
        expect(fn).not.toHaveBeenCalled();
    });

    test("Rejects (instead of throwing) when the items aren't iterable, or their iterator throws (regression: the call itself threw).", async () => {
        const fn = vi.fn();
        const error = new Error("iterator");
        const broken: Iterable<number> = {
            [Symbol.iterator]: () => ({
                next: () => {
                    throw error;
                },
            }),
        };

        let notIterable: Promise<unknown[]> | undefined;
        expect(() => {
            notIterable = mapConcurrent(undefined as any, fn, {
                concurrency: 2,
            });
        }).not.toThrow();
        await expect(notIterable).rejects.toThrow(TypeError);

        await expect(
            mapConcurrent(broken, fn, { concurrency: 2 })
        ).rejects.toBe(error);
        expect(fn).not.toHaveBeenCalled();
    });

    test("Rejects with the error of a call that fails right away, doesn't start the items that are left, and aborts the signal of the running ones.", async () => {
        const error = new Error("fails");
        const signals: AbortSignal[] = [];
        const fn = vi.fn(
            async (item: number, _index: number, signal: AbortSignal) => {
                signals.push(signal);
                await sleep(item);

                if (item === 10) {
                    throw error;
                }
                return item;
            }
        );

        const promise = mapConcurrent([50, 10, 50, 50], fn, {
            concurrency: 2,
        });
        const rejection = expect(promise).rejects.toBe(error);

        await vi.advanceTimersByTimeAsync(10);
        await rejection;

        expect(fn).toHaveBeenCalledTimes(2);
        expect(signals[0].aborted).toBe(true);
        expect(signals[0].reason).toBe(error);

        // the call that was still running finishing later doesn't change anything
        await vi.advanceTimersByTimeAsync(100);
        expect(fn).toHaveBeenCalledTimes(2);
    });

    test("Rejects when a call throws (instead of returning a rejected promise).", async () => {
        const fn = vi.fn((item: number) => {
            if (item === 2) {
                throw new Error("throws");
            }
            return sleep(10).then(() => item);
        });

        await expect(
            mapConcurrent([1, 2, 3], fn, { concurrency: 5 })
        ).rejects.toThrow("throws");
        expect(fn).toHaveBeenCalledTimes(2);
    });

    test("Can be canceled with an AbortSignal: rejects with its reason right away, and aborts the signal of the running calls.", async () => {
        const controller = new AbortController();
        const signals: AbortSignal[] = [];
        // they stop when their signal aborts (and reject, which doesn't change the result)
        const fn = vi.fn(
            (item: number, _index: number, signal: AbortSignal) => {
                signals.push(signal);
                return sleep(1000, { signal }).then(() => item);
            }
        );

        const promise = mapConcurrent([1, 2, 3], fn, {
            concurrency: 2,
            signal: controller.signal,
        });
        const reason = new Error("canceled");
        controller.abort(reason);

        await expect(promise).rejects.toBe(reason);
        expect(signals[0].aborted).toBe(true);

        await vi.advanceTimersByTimeAsync(2000);
        expect(fn).toHaveBeenCalledTimes(2);
    });

    test("Rejects without calling 'fn' when the signal is aborted already.", async () => {
        const fn = vi.fn();

        await expect(
            mapConcurrent([1], fn, {
                concurrency: 1,
                signal: AbortSignal.abort(),
            })
        ).rejects.toHaveProperty("name", "AbortError");
        expect(fn).not.toHaveBeenCalled();
    });

    test("Rejects with a RangeError for a 'concurrency' that is less than 1.", async () => {
        const fn = vi.fn();

        for (const concurrency of [0, 0.5, -1, NaN]) {
            await expect(
                mapConcurrent([1], fn, { concurrency })
            ).rejects.toBeInstanceOf(RangeError);
        }
        expect(fn).not.toHaveBeenCalled();
    });
});

describe("memoizeAsync", () => {
    test("Runs the function once for each key (the first argument by default), even for the calls made while it's still running.", async () => {
        const fn = vi.fn((id: string) => sleep(10).then(() => `user ${id}`));
        const getUser = memoizeAsync(fn);

        const promises = [getUser("1"), getUser("1"), getUser("2")];
        await vi.advanceTimersByTimeAsync(10);

        await expect(Promise.all(promises)).resolves.toEqual([
            "user 1",
            "user 1",
            "user 2",
        ]);
        await expect(getUser("1")).resolves.toBe("user 1");
        expect(fn).toHaveBeenCalledTimes(2);
    });

    test("Doesn't cache a call that fails (or throws), so the next one tries again.", async () => {
        const fn = vi
            .fn()
            .mockRejectedValueOnce(new Error("fails"))
            .mockImplementationOnce(() => {
                throw new Error("throws");
            })
            .mockResolvedValue("works");
        const memoized = memoizeAsync(fn);

        await expect(memoized()).rejects.toThrow("fails");
        await expect(memoized()).rejects.toThrow("throws");
        await expect(memoized()).resolves.toBe("works");
        await expect(memoized()).resolves.toBe("works");
        expect(fn).toHaveBeenCalledTimes(3);
    });

    test("Keeps a result for 'ttl' milliseconds from when it resolves.", async () => {
        const fn = vi.fn(() => sleep(100).then(() => "value"));
        const memoized = memoizeAsync(fn, { ttl: 50 });

        memoized();
        await vi.advanceTimersByTimeAsync(149);
        await memoized();
        expect(fn).toHaveBeenCalledTimes(1);

        await vi.advanceTimersByTimeAsync(1);
        memoized();
        expect(fn).toHaveBeenCalledTimes(2);
    });

    test("With a 'ttl' of 0 (or 'NaN'), only the calls made while it's running share it.", async () => {
        for (const ttl of [0, NaN]) {
            const fn = vi.fn(() => sleep(10).then(() => "value"));
            const memoized = memoizeAsync(fn, { ttl });

            memoized();
            memoized();
            await vi.advanceTimersByTimeAsync(10);
            expect(fn).toHaveBeenCalledTimes(1);

            memoized();
            expect(fn).toHaveBeenCalledTimes(2);
        }
    });

    test("Caches by the 'key' of the arguments.", async () => {
        const fn = vi.fn(async (x: number, y: number) => x + y);
        const add = memoizeAsync(fn, { key: (x, y) => `${x},${y}` });

        await expect(add(1, 2)).resolves.toBe(3);
        await expect(add(1, 2)).resolves.toBe(3);
        await expect(add(1, 3)).resolves.toBe(4);
        expect(fn).toHaveBeenCalledTimes(2);
    });

    test("Forgets a result with 'delete()', or all of them with 'clear()'.", async () => {
        const fn = vi.fn(async (id: number) => id);
        const memoized = memoizeAsync(fn);

        await memoized(1);
        await memoized(2);
        expect(memoized.delete(1)).toBe(true);
        expect(memoized.delete(1)).toBe(false);

        await memoized(1);
        await memoized(2);
        expect(fn).toHaveBeenCalledTimes(3);

        memoized.clear();
        await memoized(1);
        await memoized(2);
        expect(fn).toHaveBeenCalledTimes(5);
    });

    test("A call that fails after it was deleted (and called again) doesn't remove the new one.", async () => {
        const fn = vi
            .fn()
            .mockImplementationOnce(() =>
                sleep(20).then(() => Promise.reject(new Error("old")))
            )
            .mockImplementation(() => sleep(10).then(() => "new"));
        const memoized = memoizeAsync(fn);

        const old = memoized();
        const oldRejection = expect(old).rejects.toThrow("old");
        memoized.delete();
        const current = memoized();

        await vi.advanceTimersByTimeAsync(20);
        await oldRejection;
        await expect(current).resolves.toBe("new");

        // the new result is still cached
        await expect(memoized()).resolves.toBe("new");
        expect(fn).toHaveBeenCalledTimes(2);
    });
});
