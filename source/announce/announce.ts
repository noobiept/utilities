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
    // whether the screen readers watch it (a moment after it's added to the page)
    ready: boolean;
}

interface Message extends Required<AnnounceOptions> {
    message: string;
    time: number; // when it was announced
}

// the live regions of each container (the page's body, or a modal dialog)
const REGIONS = new WeakMap<Element, Partial<Record<Politeness, Region>>>();

// the messages that wait for their region, in the order they were announced: one waits while an older one does, so they're read in that order ('assertive' ones don't wait for the 'polite' ones, they interrupt them anyway)
const WAITING: Record<Politeness, Message[]> = { polite: [], assertive: [] };

// a live region that was just added to the page isn't watched by the screen readers right away, so a message added in the meantime would be missed
const NEW_REGION_DELAY = 100;

// visually hidden, but still in the accessibility tree (unlike 'display: none')
const VISUALLY_HIDDEN =
    "position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap;";

// sees the dialogs that are opened or closed (their 'open' attribute), also the library's `Dialog`, which is taken out of the page right after it's closed
let dialogsObserver: MutationObserver | undefined;

// the open dialogs in the order they were opened (the last one is on top), of the ones the observer saw
const OPENED: HTMLDialogElement[] = [];

/**
 * Announces a message to screen readers, without showing it: for a change that a sighted user sees, but isn't where the focus is (like "Saved", "3 results", or "Game over").
 *
 *     announce("Level 2");
 *     announce("Couldn't save the game", { politeness: "assertive" });
 *
 * The message is added to a visually hidden live region (`aria-live`), which the screen readers read out when something is added to it (the same message again as well).
 * While a modal dialog is open, the rest of the page is inert (the screen readers ignore it), so the message is added to a live region in the dialog instead.
 * (In the browsers without the `:modal` selector, before Chrome 105, Firefox 103 and Safari 15.6, that's the dialog with the focus.)
 *
 * It does nothing outside of a browser.
 */
export function announce(message: string, options: AnnounceOptions = {}) {
    if (typeof document === "undefined") {
        return;
    }

    const { politeness = "polite", duration = 7000 } = options;

    WAITING[politeness].push({
        message,
        politeness,
        duration,
        time: Date.now(),
    });
    deliver();
}

/**
 * Adds the waiting messages to their regions, in order, until one has to wait for its region.
 */
function deliver() {
    forgetToggledDialogs();

    for (const waiting of Object.values(WAITING)) {
        while (waiting.length > 0) {
            const { message, politeness, duration, time } = waiting[0];

            // dropped once it would have been removed already (when the page keeps taking its regions out, for example, regression: it was tried again and again)
            if (Date.now() - time > duration) {
                waiting.shift();
                continue;
            }

            const region = getRegion(politeness);

            // (its timer delivers them once it's ready)
            if (!region.ready) {
                break;
            }

            waiting.shift();

            const element = document.createElement("div");
            element.textContent = message;
            region.element.appendChild(element);

            // (a delay longer than 'setTimeout' takes, like 'Infinity', would remove it right away)
            longTimeout(() => element.remove(), duration);
        }
    }
}

/**
 * The region where a message goes now: in the modal dialog on top, or the page.
 */
function getRegion(politeness: Politeness) {
    // (no body yet in a script in the head)
    const container =
        topModalDialog() ?? document.body ?? document.documentElement;
    const existing = REGIONS.get(container)?.[politeness];

    // a region that was taken out of the page is added again, so it's new to the screen readers as well
    if (existing && existing.element.parentElement === container) {
        return existing;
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

    const region: Region = { element, ready: false };
    REGIONS.set(container, { ...REGIONS.get(container), [politeness]: region });

    setTimeout(() => {
        region.ready = true;
        deliver();
    }, NEW_REGION_DELAY);

    return region;
}

/**
 * Once a dialog is opened or closed, its regions and the page's would be new to the screen readers, so new ones are added instead: a closed dialog's regions are out of the accessibility tree (and the library's `Dialog` is taken out of the page, then put back with them), and so are the page's while a modal dialog is open (the page is inert).
 * Also for a dialog that was closed right before (the code that closes it often announces something next), since it reads the changes that the observer hasn't delivered yet.
 */
function forgetToggledDialogs() {
    if (!dialogsObserver) {
        dialogsObserver = new MutationObserver(forgetRegions);
        dialogsObserver.observe(document.documentElement, {
            subtree: true,
            attributeFilter: ["open"],
        });
        return;
    }

    forgetRegions(dialogsObserver.takeRecords());
}

function forgetRegions(changes: MutationRecord[]) {
    // (a <details> element has an 'open' attribute as well)
    const dialogs = changes
        .map((change) => change.target)
        .filter((target) => target instanceof HTMLDialogElement);

    if (dialogs.length === 0) {
        return;
    }

    // the order they're opened in (a dialog that is closed, or opened again, leaves its place)
    for (const dialog of dialogs) {
        const index = OPENED.indexOf(dialog);

        if (index >= 0) {
            OPENED.splice(index, 1);
        }
        if (dialog.open) {
            OPENED.push(dialog);
        }
    }

    // (no body yet in a script in the head, the map doesn't mind a `null`)
    for (const container of [
        ...dialogs,
        document.body,
        document.documentElement,
    ]) {
        const regions = REGIONS.get(container) ?? {};
        REGIONS.delete(container);

        for (const region of Object.values(regions)) {
            region.element.remove();
        }
    }
}

/**
 * The modal dialog that is on top (opened last), if there's one.
 */
function topModalDialog() {
    // the focus can only be in the one on top (the rest of the page is inert), which can come before the others in the page
    let focused = document.activeElement?.closest("dialog");

    while (focused) {
        // without the ':modal' selector, the open dialog with the focus is taken as the modal one (a non-modal dialog isn't inert, so a message in it is read as well, regression: it went to the page, which is inert behind a modal dialog)
        if (isModal(focused) ?? focused.open) {
            return focused;
        }
        // (a non-modal dialog in it)
        focused = focused.parentElement?.closest("dialog");
    }

    // with the focus on the body (when the element that had it was removed, for example), the modal dialog that was opened last, which can come before the others in the page (regression: it went to the last one in the page, which can be inert under it)
    // (without the ':modal' selector, the ones without the focus can't be told apart from the non-modal ones)
    for (let i = OPENED.length - 1; i >= 0; i--) {
        const dialog = OPENED[i];

        // (taken out of the page while it was open)
        if (!dialog.isConnected) {
            OPENED.splice(i, 1);
        } else if (isModal(dialog)) {
            return dialog;
        }
    }

    // or else the last one in the page, for the dialogs that were opened before the first message (before the observer)
    const dialogs = document.querySelectorAll("dialog[open]");

    for (let i = dialogs.length - 1; i >= 0; i--) {
        if (isModal(dialogs[i])) {
            return dialogs[i];
        }
    }

    return undefined;
}

/**
 * Whether the dialog is modal, or `undefined` in a browser without the `:modal` selector (from 2022), where it can't be told.
 */
function isModal(dialog: Element) {
    try {
        return dialog.matches(":modal");
    } catch {
        return undefined;
    }
}
