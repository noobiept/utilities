import { longTimeout } from "../async/long_timeout.js";

/**
 * Call a function after a certain time has passed, like `setTimeout()` (but a delay longer than about 24.8 days works too, and an `Infinity` one never calls it).
 */
export class Timeout {
    private is_active = false;
    private cancel?: () => void;

    /**
     * Starts the timeout. If there was an active timeout already, that one is canceled.
     */
    start(functionToCall: () => void, interval: number) {
        this.clear();

        this.is_active = true;
        this.cancel = longTimeout(() => {
            this.is_active = false;
            this.cancel = undefined;

            functionToCall();
        }, interval);
    }

    /**
     * Cancels the timeout.
     */
    clear() {
        this.cancel?.();
        this.cancel = undefined;
        this.is_active = false;
    }

    /**
     * Returns whether the timeout is active or not.
     */
    isActive() {
        return this.is_active;
    }
}
