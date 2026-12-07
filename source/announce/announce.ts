import { longTimeout } from "../async/long_timeout.js";

export interface AnnounceOptions {
    /**
     * `"polite"` (the default) is read once the screen reader is done with what it's reading, and `"assertive"` right away (interrupting it), for something urgent (like an error).
     */
    politeness?: "polite" | "assertive";
    /**
     * How long the message stays in the page (in milliseconds, 7 seconds by default), so it can still be found a bit later (in the screen reader's history of the page). Then it's removed, so the page doesn't fill up with old messages.
     */
    duration?: number;
}

type Politeness = NonNullable<AnnounceOptions["politeness"]>;

interface Region {
    element: HTMLElement;
    // the messages that wait until the screen readers watch the region, in order (`undefined` once they do)
    waiting?: Required<AnnounceOptions & { message: string }>[];
}

// the live regions of each container (the page's body, or a modal dialog)
const REGIONS = new WeakMap<Element, Partial<Record<Politeness, Region>>>();

// the dialogs whose regions are dropped once they're closed
const WATCHED_DIALOGS = new WeakSet<Element>();

// a live region that was just added to the page isn't watched by the screen readers right away, so a message added in the meantime would be missed
const NEW_REGION_DELAY = 100;

// visually hidden, but still in the accessibility tree (unlike 'display: none')
const VISUALLY_HIDDEN =
    "position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap;";

/**
 * Announces a message to screen readers, without showing it: for a change that a sighted user sees, but isn't where the focus is (like "Saved", "3 results", or "Game over").
 *
 *     announce("Level 2");
 *     announce("Couldn't save the game", { politeness: "assertive" });
 *
 * The message is added to a visually hidden live region (`aria-live`), which the screen readers read out when something is added to it (the same message again as well).
 * While a modal dialog is open, the rest of the page is inert (the screen readers ignore it), so the message is added to a live region in the dialog instead.
 *
 * It does nothing outside of a browser.
 */
export function announce(message: string, options: AnnounceOptions = {}) {
    if (typeof document === "undefined") {
        return;
    }

    const { politeness = "polite", duration = 7000 } = options;
    const region = getRegion(politeness);

    if (region.waiting) {
        region.waiting.push({ message, politeness, duration });
        return;
    }

    const element = document.createElement("div");
    element.textContent = message;
    region.element.appendChild(element);

    // (a delay longer than 'setTimeout' takes, like 'Infinity', would remove it right away)
    longTimeout(() => element.remove(), duration);
}

/**
 * The region where a message goes now: in the modal dialog on top, or the page.
 */
function getRegion(politeness: Politeness) {
    const dialog = topModalDialog();
    // (no body yet in a script in the head)
    const container = dialog ?? document.body ?? document.documentElement;
    const existing = REGIONS.get(container)?.[politeness];

    // a region that was taken out of the page is added again, so it's new to the screen readers as well
    if (existing && existing.element.parentElement === container) {
        return existing;
    }

    if (dialog && !WATCHED_DIALOGS.has(dialog)) {
        WATCHED_DIALOGS.add(dialog);
        dialog.addEventListener("close", () => {
            // unless it's from before it was opened again (the browser sends it later on)
            if (!dialog.open) {
                removeRegions(dialog);
            }
        });
    }

    return createRegion(container, politeness);
}

function createRegion(container: Element, politeness: Politeness) {
    const element = document.createElement("div");

    // a 'log' reads out what is added to it (not the whole region again)
    element.setAttribute("role", "log");
    element.setAttribute("aria-live", politeness);
    element.setAttribute("aria-relevant", "additions");
    element.className = "announce";
    element.style.cssText = VISUALLY_HIDDEN;

    container.appendChild(element);

    const waiting: NonNullable<Region["waiting"]> = [];
    const region: Region = { element, waiting };
    REGIONS.set(container, { ...REGIONS.get(container), [politeness]: region });

    // then the messages go where they would now (here, unless the dialog it's in was closed in the meantime)
    setTimeout(() => {
        region.waiting = undefined;

        for (const { message, ...options } of waiting) {
            announce(message, options);
        }
    }, NEW_REGION_DELAY);

    return region;
}

/**
 * A closed dialog's regions are out of the accessibility tree, so they'd be new to the screen readers once it's opened again (and the library's `Dialog` is taken out of the page, and put back with them), new ones are added then.
 */
function removeRegions(dialog: Element) {
    const regions = REGIONS.get(dialog) ?? {};
    REGIONS.delete(dialog);

    for (const region of Object.values(regions)) {
        region.element.remove();
    }
}

/**
 * The modal dialog that is on top (opened last), if there's one.
 */
function topModalDialog() {
    // the focus can only be in the one on top (the rest of the page is inert), which can come before the others in the page
    let focused = document.activeElement?.closest("dialog");

    while (focused) {
        if (isModal(focused)) {
            return focused;
        }
        // (a non-modal dialog in it)
        focused = focused.parentElement?.closest("dialog");
    }

    const dialogs =
        document.querySelectorAll<HTMLDialogElement>("dialog[open]");

    for (let i = dialogs.length - 1; i >= 0; i--) {
        if (isModal(dialogs[i])) {
            return dialogs[i];
        }
    }

    return undefined;
}

function isModal(dialog: Element) {
    try {
        return dialog.matches(":modal");
    } catch {
        // a browser without the ':modal' selector (from 2022), or jsdom
        return false;
    }
}
