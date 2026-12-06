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

// the live regions of each container (the page's body, or a modal dialog)
const REGIONS = new WeakMap<
    Element,
    Partial<Record<Politeness, HTMLElement>>
>();

// a live region that was just added to the page isn't watched by the screen readers right away, so a message added at the same time would be missed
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
    // (no body yet in a script in the head)
    const container =
        topModalDialog() ?? document.body ?? document.documentElement;
    const existing = REGIONS.get(container)?.[politeness];

    const add = (region: HTMLElement) => {
        const element = document.createElement("div");
        element.textContent = message;
        region.appendChild(element);

        setTimeout(() => element.remove(), duration);
    };

    // a region that was taken out of the page (with the dialog it was in, for example) is added again, so it's new to the screen readers as well
    if (existing && existing.parentElement === container) {
        add(existing);
    } else {
        const region = createRegion(container, politeness);
        setTimeout(() => add(region), NEW_REGION_DELAY);
    }
}

function createRegion(container: Element, politeness: Politeness) {
    const region = document.createElement("div");

    // a 'log' reads out what is added to it (not the whole region again)
    region.setAttribute("role", "log");
    region.setAttribute("aria-live", politeness);
    region.setAttribute("aria-relevant", "additions");
    region.className = "announce";
    region.style.cssText = VISUALLY_HIDDEN;

    container.appendChild(region);
    REGIONS.set(container, { ...REGIONS.get(container), [politeness]: region });

    return region;
}

/**
 * The modal dialog that is on top (opened last), if there's one.
 */
function topModalDialog() {
    const dialogs = document.querySelectorAll("dialog[open]");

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
