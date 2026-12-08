/**
 * The event types of an `EventDispatcher`, from its type argument: an event map (the event types and the data each one sends), or a union of the event types (where the data isn't typed).
 */
type EventsOf<Events> = [Events] extends [string]
    ? { [Type in Events]: any }
    : Events;

/**
 * The event types of an `EventDispatcher<Events>`.
 */
export type EventType<Events> = keyof EventsOf<Events> & string;

/**
 * The data that the `Type` event of an `EventDispatcher<Events>` sends to its listeners.
 */
export type EventData<
    Events,
    Type extends EventType<Events>,
> = EventsOf<Events>[Type];

/**
 * The data argument of `dispatchEvent`, which can be left out when the event doesn't send anything (`undefined`, `void`, or `any`).
 */
type DispatchArgs<Data> = undefined extends Data ? [data?: Data] : [data: Data];

export interface ListenerOptions {
    once?: boolean; // remove the listener after its first call
    signal?: AbortSignal; // remove the listener when the signal is aborted (it isn't added when the signal was already aborted)
}

interface ListenerEntry {
    listener: (data: any) => void;
    once: boolean;
    removed: boolean; // so a dispatch that is going on doesn't call it anymore (even if the same listener is added again)
    stopListening: () => void; // stop listening to the abort signal
}

/**
 * Report an error that a listener threw, without stopping the dispatch (like the DOM events do).
 * It goes to the window's `error` event and the console in a browser, and to `uncaughtException` in Node (which doesn't have `reportError`).
 */
function report(error: unknown) {
    if (typeof reportError === "function") {
        reportError(error);
    } else {
        queueMicrotask(() => {
            throw error;
        });
    }
}

/**
 * Base class that provides a way to add/remove listeners, and dispatch events.
 * The type argument is an event map, with the data that each event type sends to its listeners (`undefined` or `void` for none).
 *
 * Basic Usage:
 *     import { EventDispatcher } from '@drk4/utilities';
 *
 *     type MyEvents = {
 *         anEvent: { something: string };
 *         somethingElse: void;
 *     };
 *
 *     class MyClass extends EventDispatcher<MyEvents> {
 *         // (...)
 *         onClick() {
 *             this.dispatchEvent('anEvent', { something: 'here' });
 *             this.dispatchEvent('somethingElse');
 *         }
 *     }
 *
 *     const instance = new MyClass();
 *     const stop = instance.addEventListener('anEvent', (data) => console.log(data.something));
 *     stop(); // removes the listener
 *
 * A union of the event types (`EventDispatcher<'anEvent' | 'somethingElse'>`) works as well, then the data isn't typed.
 *
 * Like with the DOM events, a listener that throws doesn't stop the others: the error is reported (with `reportError`) instead of thrown from `dispatchEvent`.
 *
 * So in a test, an `expect()` that fails in a listener doesn't fail the test.
 * With Vitest and jsdom, the error is an `error` event on the window, which Vitest reports as an unhandled error: the run fails, but not the test that caused it, and nothing fails when the page has its own `error` listener on the window.
 * Check the data after `dispatchEvent()` instead, with a mock listener for example:
 *
 *     const listener = vi.fn();
 *     instance.addEventListener('anEvent', listener);
 *     instance.onClick();
 *     expect(listener).toHaveBeenCalledWith({ something: 'here' });
 */
export class EventDispatcher<
    Events extends string | object = Record<string, any>,
> {
    private _listeners = new Map<string, ListenerEntry[]>();

    /**
     * Add a listener, which receives the event's data when it's called.
     * A listener that was already added for the event type isn't added again.
     *
     * @param type Type of the event.
     * @param listener A function to be called when the event is dispatched.
     * @param options Remove the listener after its first call (`once`), or when a `signal` is aborted.
     * @return A function that removes the listener.
     */
    addEventListener<Type extends EventType<Events>>(
        type: Type,
        listener: (data: EventData<Events, Type>) => void,
        options: ListenerOptions = {}
    ): () => void {
        const remove = () => this.removeEventListener(type, listener);
        const { signal } = options;

        if (signal?.aborted) {
            return () => {};
        }

        let entries = this._listeners.get(type);

        if (!entries) {
            entries = [];
            this._listeners.set(type, entries);
        }

        if (entries.some((entry) => entry.listener === listener)) {
            return remove;
        }

        const entry: ListenerEntry = {
            listener,
            once: options.once === true,
            removed: false,
            stopListening: () => {},
        };

        if (signal) {
            const onAbort = () => this._remove(type, entry);

            signal.addEventListener("abort", onAbort, { once: true });
            entry.stopListening = () =>
                signal.removeEventListener("abort", onAbort);
        }

        entries.push(entry);
        return () => this._remove(type, entry);
    }

    /**
     * Removes a specific listener of an event type, or all the listeners for that type (if 'listener' is not provided).
     *
     * @param type The event type.
     * @param listener The listener function to remove. If not provided then remove all the functions associated with the event type.
     * @return If it was successfully removed.
     */
    removeEventListener<Type extends EventType<Events>>(
        type: Type,
        listener?: (data: EventData<Events, Type>) => void
    ) {
        const entries = this._listeners.get(type);

        if (!entries) {
            return false;
        }

        if (typeof listener === "undefined") {
            entries.forEach((entry) => this._discard(entry));
            this._listeners.delete(type);
            return true;
        }

        const entry = entries.find((entry) => entry.listener === listener);

        return entry ? this._remove(type, entry) : false;
    }

    /**
     * Remove all the event listeners.
     */
    removeAllEventListeners() {
        this._listeners.forEach((entries) =>
            entries.forEach((entry) => this._discard(entry))
        );
        this._listeners.clear();
    }

    /**
     * Dispatches an event, which will trigger the listeners of that event (in the order they were added).
     * Like with the DOM events, a listener added during the dispatch is only called on the next one, and a listener removed during the dispatch isn't called.
     *
     * @param type Type of the event to dispatch.
     * @param args The data to send to every listener (it can be left out when the event doesn't send anything).
     */
    dispatchEvent<Type extends EventType<Events>>(
        type: Type,
        ...args: DispatchArgs<EventData<Events, Type>>
    ) {
        const entries = this._listeners.get(type);

        if (!entries) {
            return;
        }

        // go through a copy, so adding/removing listeners from within a listener doesn't skip or repeat any of the others
        for (const entry of entries.slice()) {
            if (entry.removed) {
                continue;
            }

            // removed before the call, so a dispatch from within the listener doesn't call it again
            if (entry.once) {
                this._remove(type, entry);
            }

            try {
                entry.listener(args[0]);
            } catch (error) {
                report(error);
            }
        }
    }

    /**
     * Check if there are listeners to a particular event type.
     *
     * @param type The event type to check.
     * @return If there are listeners or not.
     */
    hasListeners(type: EventType<Events>) {
        return (this._listeners.get(type)?.length ?? 0) > 0;
    }

    /**
     * Remove a listener's entry (if it's still there).
     */
    private _remove(type: string, entry: ListenerEntry) {
        const entries = this._listeners.get(type);
        const index = entries?.indexOf(entry) ?? -1;

        if (index === -1) {
            return false;
        }

        entries!.splice(index, 1);
        this._discard(entry);

        if (entries!.length === 0) {
            this._listeners.delete(type);
        }

        return true;
    }

    /**
     * A removed entry isn't called anymore, and stops listening to its abort signal.
     */
    private _discard(entry: ListenerEntry) {
        entry.removed = true;
        entry.stopListening();
    }
}
