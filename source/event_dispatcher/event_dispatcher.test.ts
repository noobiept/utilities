import { describe, test, expect, expectTypeOf, vi, afterEach } from "vitest";
import { EventDispatcher } from "./event_dispatcher.js";

// also when a test fails before its end (which left 'queueMicrotask' doing nothing, and 'reportError' undefined, for the rest of the file)
afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe("EventDispatcher", () => {
    test("Basic functionality.", () => {
        const dispatcher = new EventDispatcher();
        const event = "test";
        const listener1 = vi.fn();
        const listener2 = vi.fn();

        // not listeners yet
        expect(dispatcher.hasListeners(event)).toBe(false);

        // add some listeners
        dispatcher.addEventListener(event, listener1);
        dispatcher.addEventListener(event, listener2);
        expect(dispatcher.hasListeners(event)).toBe(true);

        // they were both called
        dispatcher.dispatchEvent(event);
        expect(listener1).toHaveBeenCalled();
        expect(listener2).toHaveBeenCalled();

        // remove one of the listeners
        dispatcher.removeEventListener(event, listener1);
        expect(dispatcher.hasListeners(event)).toBe(true);

        // the listener1 only was called once (previously)
        // listener2 gets called again, so 2 in total
        dispatcher.dispatchEvent(event);
        expect(listener1).toHaveBeenCalledTimes(1);
        expect(listener2).toHaveBeenCalledTimes(2);
    });

    test("Don't add the same listener more than once.", () => {
        const dispatcher = new EventDispatcher();
        const event = "test";
        const listener = vi.fn();

        // try to add 2 times the same listener
        dispatcher.addEventListener(event, listener);
        const remove = dispatcher.addEventListener(event, listener);

        // when sending an event, should only call the listener once
        dispatcher.dispatchEvent(event);
        expect(listener).toHaveBeenCalledTimes(1);

        // the second call returns a function that removes the listener as well
        remove();
        expect(dispatcher.hasListeners(event)).toBe(false);
    });

    test("Adding a listener returns a function that removes it.", () => {
        const dispatcher = new EventDispatcher();
        const listener = vi.fn();
        const other = vi.fn();

        const remove = dispatcher.addEventListener("test", listener);
        dispatcher.addEventListener("test", other);
        remove();
        dispatcher.dispatchEvent("test");

        expect(listener).not.toHaveBeenCalled();
        expect(other).toHaveBeenCalledTimes(1);

        // only that listener, even when it was added again
        dispatcher.addEventListener("test", listener);
        remove();
        dispatcher.dispatchEvent("test");
        expect(listener).toHaveBeenCalledTimes(1);

        // and nothing once all of them were removed
        const removeLater = dispatcher.addEventListener("test", vi.fn());
        dispatcher.removeAllEventListeners();
        expect(removeLater).not.toThrow();
    });

    test("A 'once' listener is removed after its first call (before it, so it isn't called again from a dispatch within it).", () => {
        const dispatcher = new EventDispatcher();
        const listener = vi.fn(() => dispatcher.dispatchEvent("test"));

        dispatcher.addEventListener("test", listener, { once: true });
        dispatcher.dispatchEvent("test");
        dispatcher.dispatchEvent("test");

        expect(listener).toHaveBeenCalledTimes(1);
        expect(dispatcher.hasListeners("test")).toBe(false);
    });

    test("A listener is removed when its signal is aborted, and isn't added with a signal that was already aborted.", () => {
        const dispatcher = new EventDispatcher();
        const listener = vi.fn();
        const controller = new AbortController();

        dispatcher.addEventListener("test", listener, {
            signal: controller.signal,
        });
        dispatcher.dispatchEvent("test");
        controller.abort();
        dispatcher.dispatchEvent("test");

        expect(listener).toHaveBeenCalledTimes(1);
        expect(dispatcher.hasListeners("test")).toBe(false);

        const remove = dispatcher.addEventListener("test", listener, {
            signal: controller.signal,
        });
        expect(dispatcher.hasListeners("test")).toBe(false);
        remove();
    });

    test("A removed listener stops listening to its signal (so aborting it later doesn't remove the same listener added again).", () => {
        const dispatcher = new EventDispatcher();
        const listener = vi.fn();
        const controller = new AbortController();
        const stopListening = vi.spyOn(
            controller.signal,
            "removeEventListener"
        );

        const remove = dispatcher.addEventListener("test", listener, {
            signal: controller.signal,
        });
        remove();
        expect(stopListening).toHaveBeenCalledTimes(1);

        dispatcher.addEventListener("test", listener);
        controller.abort();
        dispatcher.dispatchEvent("test");
        expect(listener).toHaveBeenCalledTimes(1);

        // and with the other ways to remove it
        for (const removeIt of [
            () => dispatcher.removeEventListener("other", listener),
            () => dispatcher.removeEventListener("other"),
            () => dispatcher.removeAllEventListeners(),
            () => dispatcher.dispatchEvent("other"), // a 'once' listener
        ]) {
            const signal = new AbortController().signal;
            const stop = vi.spyOn(signal, "removeEventListener");

            dispatcher.addEventListener("other", listener, {
                signal,
                once: true,
            });
            removeIt();

            expect(stop).toHaveBeenCalledTimes(1);
            expect(dispatcher.hasListeners("other")).toBe(false);
        }
    });

    test("A listener that throws doesn't stop the others, the error is reported instead (regression: it was thrown from 'dispatchEvent').", () => {
        const dispatcher = new EventDispatcher();
        const error = new Error("listener");
        const reportError = vi
            .spyOn(window, "reportError")
            .mockImplementation(() => {});
        const second = vi.fn();

        dispatcher.addEventListener("test", () => {
            throw error;
        });
        dispatcher.addEventListener("test", second);

        expect(() => dispatcher.dispatchEvent("test")).not.toThrow();
        expect(second).toHaveBeenCalledTimes(1);
        expect(reportError).toHaveBeenCalledWith(error);
    });

    test("Without 'reportError' (in Node), the error is thrown from a microtask.", () => {
        const dispatcher = new EventDispatcher();
        const error = new Error("listener");
        const queueMicrotask = vi
            .spyOn(globalThis, "queueMicrotask")
            .mockImplementation(() => {});
        vi.stubGlobal("reportError", undefined);

        dispatcher.addEventListener("test", () => {
            throw error;
        });
        dispatcher.dispatchEvent("test");

        const task = queueMicrotask.mock.calls[0][0];
        expect(task).toThrow(error);
    });

    test("The data is typed from the event map.", () => {
        const dispatcher = new EventDispatcher<{
            count: number;
            done: void;
            maybe: string | undefined;
        }>();
        const counts: number[] = [];

        dispatcher.addEventListener("count", (data) => {
            expectTypeOf(data).toEqualTypeOf<number>();
            counts.push(data);
        });
        dispatcher.addEventListener("done", (data) => {
            expectTypeOf(data).toEqualTypeOf<void>();
        });

        dispatcher.dispatchEvent("count", 1);
        dispatcher.dispatchEvent("done");
        dispatcher.dispatchEvent("maybe");
        expect(counts).toEqual([1]);

        // @ts-expect-error the data is required
        dispatcher.dispatchEvent("count");
        // @ts-expect-error the data is a number
        dispatcher.dispatchEvent("count", "1");
        // @ts-expect-error not one of the events
        dispatcher.addEventListener("other", () => {});

        // a union of the event types still works, with data that isn't typed
        const untyped = new EventDispatcher<"a" | "b">();
        untyped.addEventListener("a", (data) => {
            expectTypeOf(data).toBeAny();
        });
        untyped.dispatchEvent("a", { anything: true });
        untyped.dispatchEvent("b");
        // @ts-expect-error not one of the events
        untyped.dispatchEvent("c");
    });

    test("Should return false when trying to remove an event that doesn't exist.", () => {
        const dispatcher = new EventDispatcher();
        const event = "test";

        const removed = dispatcher.removeEventListener(event);
        expect(removed).toBe(false);
    });

    test("Should remove all listeners when removing an event without specifying any listener.", () => {
        const dispatcher = new EventDispatcher();
        const event = "test";
        const listener1 = vi.fn();
        const listener2 = vi.fn();

        dispatcher.addEventListener(event, listener1);
        dispatcher.addEventListener(event, listener2);

        expect(dispatcher.hasListeners(event)).toBe(true);

        dispatcher.removeEventListener(event);
        expect(dispatcher.hasListeners(event)).toBe(false);

        dispatcher.dispatchEvent(event);
        expect(listener1).not.toHaveBeenCalled();
        expect(listener2).not.toHaveBeenCalled();
    });

    test("Shouldn't be able to remove a listener that wasn't added.", () => {
        const dispatcher = new EventDispatcher();
        const event = "test";

        const listener1 = vi.fn();
        const listener2 = vi.fn();

        // only add the first one
        dispatcher.addEventListener(event, listener1);

        const removed = dispatcher.removeEventListener(event, listener2);
        expect(removed).toBe(false);
    });

    test("Should remove all listeners, of all types.", () => {
        const dispatcher = new EventDispatcher();
        const event1 = "test1";
        const event2 = "test2";
        const listener1 = vi.fn();
        const listener2 = vi.fn();

        dispatcher.addEventListener(event1, listener1);
        dispatcher.addEventListener(event2, listener2);

        expect(dispatcher.hasListeners(event1)).toBe(true);
        expect(dispatcher.hasListeners(event2)).toBe(true);

        dispatcher.removeAllEventListeners();

        expect(dispatcher.hasListeners(event1)).toBe(false);
        expect(dispatcher.hasListeners(event2)).toBe(false);
    });

    test("Listeners are called in the order they were added.", () => {
        const dispatcher = new EventDispatcher();
        const calls: string[] = [];

        dispatcher.addEventListener("test", () => calls.push("first"));
        dispatcher.addEventListener("test", () => calls.push("second"));
        dispatcher.addEventListener("test", () => calls.push("third"));
        dispatcher.dispatchEvent("test");

        expect(calls).toEqual(["first", "second", "third"]);
    });

    test("Removing listeners during a dispatch doesn't skip or repeat the others (regression).", () => {
        const dispatcher = new EventDispatcher();
        const calls: string[] = [];
        const first = () => calls.push("first");
        const second = () => {
            calls.push("second");
            dispatcher.removeEventListener("test", third); // not called anymore
        };
        const third = () => calls.push("third");
        const fourth = () => {
            calls.push("fourth");
            dispatcher.removeEventListener("test", first); // was already called
        };

        dispatcher.addEventListener("test", first);
        dispatcher.addEventListener("test", second);
        dispatcher.addEventListener("test", third);
        dispatcher.addEventListener("test", fourth);
        dispatcher.dispatchEvent("test");

        expect(calls).toEqual(["first", "second", "fourth"]);
    });

    test("A listener added during a dispatch is only called on the next one.", () => {
        const dispatcher = new EventDispatcher();
        const added = vi.fn();

        dispatcher.addEventListener("test", () => {
            dispatcher.addEventListener("test", added);
        });

        dispatcher.dispatchEvent("test");
        expect(added).not.toHaveBeenCalled();

        dispatcher.dispatchEvent("test");
        expect(added).toHaveBeenCalledTimes(1);
    });

    test("Removing all the listeners during a dispatch stops the dispatch.", () => {
        const dispatcher = new EventDispatcher();
        const second = vi.fn();

        dispatcher.addEventListener("test", () => {
            dispatcher.removeAllEventListeners();
        });
        dispatcher.addEventListener("test", second);
        dispatcher.dispatchEvent("test");

        expect(second).not.toHaveBeenCalled();
    });

    test("A listener removed and added again during a dispatch is only called on the next one, like a new listener (regression: it was still called).", () => {
        const dispatcher = new EventDispatcher();
        const second = vi.fn();
        const first = () => {
            dispatcher.removeEventListener("test", first);
            dispatcher.removeEventListener("test", second);
            dispatcher.addEventListener("test", second);
        };

        dispatcher.addEventListener("test", first);
        dispatcher.addEventListener("test", second);

        dispatcher.dispatchEvent("test");
        expect(second).not.toHaveBeenCalled();

        dispatcher.dispatchEvent("test");
        expect(second).toHaveBeenCalledTimes(1);
    });

    test("The listeners removed for one type, or for all the types, during a dispatch aren't called.", () => {
        const dispatcher = new EventDispatcher();
        const second = vi.fn();

        dispatcher.addEventListener("test", () => {
            dispatcher.removeEventListener("test");
        });
        dispatcher.addEventListener("test", second);
        dispatcher.dispatchEvent("test");

        expect(second).not.toHaveBeenCalled();
        expect(dispatcher.hasListeners("test")).toBe(false);
    });
});
