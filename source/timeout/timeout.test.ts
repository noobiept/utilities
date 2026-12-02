// @vitest-environment node
// (without the DOM, it uses the global timers, so it works outside of a browser as well)
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { Timeout } from "./timeout.js";

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe("Timeout", () => {
    test("with valid arguments.", () => {
        const timeout = new Timeout();
        const func = vi.fn();

        timeout.start(func, 10);

        vi.advanceTimersByTime(9);
        expect(func).not.toHaveBeenCalled();

        vi.advanceTimersByTime(1);
        expect(func).toHaveBeenCalledTimes(1);
    });

    test("the 'isActive()' method.", () => {
        const timeout = new Timeout();
        const func = vi.fn(() => {
            // not active anymore
            expect(timeout.isActive()).toBe(false);
        });

        // not active yet
        expect(timeout.isActive()).toBe(false);

        timeout.start(func, 10);

        // active during this time
        expect(timeout.isActive()).toBe(true);

        vi.advanceTimersByTime(10);
        expect(func).toHaveBeenCalledTimes(1);
        expect(timeout.isActive()).toBe(false);
    });

    test("'.start()' on an already active timeout.", () => {
        const timeout = new Timeout();
        const first = vi.fn();
        const second = vi.fn();

        // this won't be called
        timeout.start(first, 10);

        // starting the timeout should reset the previous one
        timeout.start(second, 100);

        vi.advanceTimersByTime(1000);
        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
    });

    test("the '.clear()' method.", () => {
        const timeout = new Timeout();
        const func = vi.fn();

        timeout.start(func, 10);
        timeout.clear();
        expect(timeout.isActive()).toBe(false);

        vi.advanceTimersByTime(1000);
        expect(func).not.toHaveBeenCalled();

        // clearing it again (or one that was never started) doesn't throw
        timeout.clear();
        new Timeout().clear();
    });

    test("a delay longer than 'setTimeout' supports still waits for it (regression: it ran right away).", () => {
        const day = 24 * 60 * 60 * 1000;
        const timeout = new Timeout();
        const func = vi.fn();

        timeout.start(func, 30 * day);

        vi.advanceTimersByTime(30 * day - 1);
        expect(func).not.toHaveBeenCalled();
        expect(timeout.isActive()).toBe(true);

        vi.advanceTimersByTime(1);
        expect(func).toHaveBeenCalledTimes(1);
        expect(timeout.isActive()).toBe(false);
    });

    test("an 'Infinity' delay never calls it.", () => {
        const timeout = new Timeout();
        const func = vi.fn();

        timeout.start(func, Infinity);

        vi.advanceTimersByTime(2 ** 40);
        expect(func).not.toHaveBeenCalled();
        expect(timeout.isActive()).toBe(true);
    });
});
