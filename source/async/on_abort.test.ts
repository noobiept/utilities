import { describe, test, expect, vi } from "vitest";
import { onAbort } from "./on_abort.js";

describe("onAbort", () => {
    test("Calls back with the reason once the signal aborts, until it stops listening.", () => {
        const controller = new AbortController();
        const callback = vi.fn();

        onAbort(controller.signal, callback);
        const reason = new Error("stop");
        controller.abort(reason);
        expect(callback).toHaveBeenCalledExactlyOnceWith(reason);

        const other = new AbortController();
        const stopped = vi.fn();
        onAbort(other.signal, stopped)();
        other.abort();
        expect(stopped).not.toHaveBeenCalled();
    });

    test("Calls back right away when the signal was already aborted (where the 'abort' event doesn't come anymore).", () => {
        const reason = new Error("before");
        const callback = vi.fn();

        const stop = onAbort(AbortSignal.abort(reason), callback);

        expect(callback).toHaveBeenCalledExactlyOnceWith(reason);
        expect(stop).not.toThrow();
    });

    test("Without a signal, it never calls back.", () => {
        const callback = vi.fn();

        expect(onAbort(undefined, callback)).not.toThrow();
        expect(callback).not.toHaveBeenCalled();
    });
});
