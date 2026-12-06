import { describe, test, expect, vi, beforeEach, afterEach } from "vitest";
import { announce } from "./announce.js";

beforeEach(() => {
    vi.useFakeTimers();
    document.body.replaceChildren();
});

afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
});

function regions(container: Element = document.body) {
    return [...container.querySelectorAll<HTMLElement>(":scope > .announce")];
}

function messages(region: Element) {
    return [...region.children].map((element) => element.textContent);
}

/**
 * An open dialog, that is modal (or not).
 */
function openDialog(modal: boolean) {
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    // jsdom doesn't know the ':modal' selector
    vi.spyOn(dialog, "matches").mockImplementation(
        (selector: string) => modal && selector === ":modal"
    );
    document.body.appendChild(dialog);

    return dialog;
}

describe("announce", () => {
    test("Adds the message to a visually hidden live region (a moment later the first time, so the screen readers see the region first).", () => {
        announce("Saved");

        const [region] = regions();
        expect(region.getAttribute("role")).toBe("log");
        expect(region.getAttribute("aria-live")).toBe("polite");
        expect(region.getAttribute("aria-relevant")).toBe("additions");
        expect(region.style.position).toBe("absolute");
        expect(region.style.clipPath).toBe("inset(50%)");
        expect(region.style.width).toBe("1px");
        expect(messages(region)).toEqual([]);

        vi.advanceTimersByTime(100);
        expect(messages(region)).toEqual(["Saved"]);

        // right away once the region is there, and the same message again is added again (so it's read again)
        announce("Saved");
        expect(messages(region)).toEqual(["Saved", "Saved"]);
        expect(regions()).toHaveLength(1);
    });

    test("Removes the message after 'duration' (7 seconds by default).", () => {
        announce("First");
        vi.advanceTimersByTime(100);
        announce("Second", { duration: 1000 });

        const [region] = regions();
        vi.advanceTimersByTime(1000);
        expect(messages(region)).toEqual(["First"]);

        vi.advanceTimersByTime(6000);
        expect(messages(region)).toEqual([]);
    });

    test("An 'assertive' message has a region of its own.", () => {
        announce("Polite");
        announce("Urgent", { politeness: "assertive" });
        vi.advanceTimersByTime(100);

        const [polite, assertive] = regions();
        expect(polite.getAttribute("aria-live")).toBe("polite");
        expect(messages(polite)).toEqual(["Polite"]);
        expect(assertive.getAttribute("aria-live")).toBe("assertive");
        expect(messages(assertive)).toEqual(["Urgent"]);
    });

    test("Adds it to the modal dialog that is on top (the rest of the page is inert), but not to a non-modal one.", () => {
        const bottom = openDialog(true);
        const top = openDialog(true);
        const nonModal = openDialog(false);

        announce("In the dialog");
        vi.advanceTimersByTime(100);

        expect(regions(nonModal)).toHaveLength(0);
        expect(regions(bottom)).toHaveLength(0);
        expect(messages(regions(top)[0])).toEqual(["In the dialog"]);

        // once it's closed, in the page again
        top.remove();
        announce("In the page");
        vi.advanceTimersByTime(100);
        expect(regions(bottom)).toHaveLength(1);
    });

    test("In a browser without the ':modal' selector, it's added to the page.", () => {
        const dialog = openDialog(true);
        vi.spyOn(dialog, "matches").mockImplementation(() => {
            throw new DOMException("Unknown selector.", "SyntaxError");
        });

        announce("In the page");
        vi.advanceTimersByTime(100);

        expect(regions(dialog)).toHaveLength(0);
        expect(regions()).toHaveLength(1);
    });

    test("A region that was taken out of the page is added again.", () => {
        announce("One");
        vi.advanceTimersByTime(100);
        regions()[0].remove();

        announce("Two");
        vi.advanceTimersByTime(100);
        expect(regions().map(messages)).toEqual([["Two"]]);
    });

    test("Adds the region to the 'html' element when there's no body yet.", () => {
        const body = document.body;
        body.remove();

        try {
            announce("Loading");
            vi.advanceTimersByTime(100);
            expect(messages(regions(document.documentElement)[0])).toEqual([
                "Loading",
            ]);
        } finally {
            regions(document.documentElement).forEach((region) =>
                region.remove()
            );
            document.documentElement.appendChild(body);
        }
    });

    test("Does nothing outside of a browser.", () => {
        vi.stubGlobal("document", undefined);

        expect(() => announce("Nothing")).not.toThrow();
    });
});
