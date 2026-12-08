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

    test("The messages that wait for a new region keep their order (regression: the second one was added right away, before the first).", () => {
        announce("3 results");
        announce("Filters applied");

        const [region] = regions();
        expect(messages(region)).toEqual([]);

        vi.advanceTimersByTime(100);
        expect(messages(region)).toEqual(["3 results", "Filters applied"]);
    });

    test("A 'duration' longer than 'setTimeout' takes keeps the message (regression: 'Infinity' removed it right away).", () => {
        announce("Game over", { duration: Infinity });
        announce("Level 2", { duration: 30 * 24 * 60 * 60 * 1000 }); // 30 days
        vi.advanceTimersByTime(100);

        const [region] = regions();
        vi.advanceTimersByTime(2 ** 31);
        expect(messages(region)).toEqual(["Game over", "Level 2"]);

        vi.advanceTimersByTime(30 * 24 * 60 * 60 * 1000);
        expect(messages(region)).toEqual(["Game over"]);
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

    test("The modal dialog with the focus is the one on top, even when it comes first in the page (regression: it went to the last one, which is inert under it).", () => {
        const top = openDialog(true);
        const bottom = openDialog(true);
        const button = document.createElement("button");
        top.appendChild(button);
        button.focus();

        announce("In the dialog");
        vi.advanceTimersByTime(100);
        expect(regions(bottom)).toHaveLength(0);
        expect(messages(regions(top)[0])).toEqual(["In the dialog"]);

        // and not a non-modal dialog in it
        const nonModal = openDialog(false);
        top.appendChild(nonModal);
        nonModal.appendChild(button);
        button.focus();

        announce("Still in the dialog");
        expect(regions(nonModal)).toHaveLength(0);
        expect(messages(regions(top)[0])).toEqual([
            "In the dialog",
            "Still in the dialog",
        ]);
    });

    test("With the focus on the body, the modal dialog that was opened last is the one on top, even when it comes first in the page (regression: it went to the last one in the page, which is inert under it).", () => {
        // (it sees the dialogs that are opened since the first message)
        announce("Before");
        vi.advanceTimersByTime(100);

        const top = document.createElement("dialog");
        const bottom = document.createElement("dialog");
        const nonModal = document.createElement("dialog");
        document.body.append(top, bottom, nonModal);

        for (const dialog of [top, bottom]) {
            // jsdom doesn't know the ':modal' selector
            vi.spyOn(dialog, "matches").mockImplementation(
                (selector: string) =>
                    selector === ":modal" && dialog.hasAttribute("open")
            );
        }

        bottom.setAttribute("open", "");
        top.setAttribute("open", "");
        // (and not a non-modal one that was opened after them)
        nonModal.setAttribute("open", "");

        announce("On top");
        vi.advanceTimersByTime(100);
        expect(regions(bottom)).toHaveLength(0);
        expect(regions(nonModal)).toHaveLength(0);
        expect(regions(top).map(messages)).toEqual([["On top"]]);

        // once it's closed, the one under it
        top.removeAttribute("open");

        announce("Under it");
        vi.advanceTimersByTime(100);
        expect(regions(bottom).map(messages)).toEqual([["Under it"]]);
    });

    describe("a dialog that is opened or closed", () => {
        /**
         * Closed the way the browser does it (its 'open' attribute is removed), and taken out of the page like the library's 'Dialog' does (or not).
         */
        function close(dialog: HTMLDialogElement, takeOut: boolean) {
            dialog.removeAttribute("open");

            if (takeOut) {
                dialog.remove();
            }
        }

        function reopen(dialog: HTMLDialogElement) {
            document.body.appendChild(dialog);
            dialog.setAttribute("open", "");
        }

        test.for([
            ["taken out of the page", true],
            ["left in the page", false],
        ] as const)(
            "Gets a new region once it's opened again, %s (regression: the old one came back with it, which was new to the screen readers, but the message was added right away).",
            ([, takeOut]) => {
                const dialog = openDialog(true);
                announce("Opened");
                vi.advanceTimersByTime(100);
                const [old] = regions(dialog);

                // (right before, like with the browser's 'close' event that comes later on, and once without a message)
                close(dialog, takeOut);
                reopen(dialog);
                close(dialog, takeOut);
                reopen(dialog);

                announce("Saved");
                const [region] = regions(dialog);
                expect(region).not.toBe(old);
                expect(regions(dialog)).toHaveLength(1);
                expect(messages(region)).toEqual([]);

                vi.advanceTimersByTime(100);
                expect(messages(region)).toEqual(["Saved"]);
            }
        );

        test("The page gets a new region as well once a modal dialog is closed, since it was inert behind it (regression: a message right after closing it was added right away).", () => {
            announce("Before");
            vi.advanceTimersByTime(100);
            const [old] = regions();

            const dialog = openDialog(true);
            close(dialog, true);
            announce("Deleted");

            const [region] = regions();
            expect(region).not.toBe(old);
            expect(regions()).toHaveLength(1);
            vi.advanceTimersByTime(100);
            expect(messages(region)).toEqual(["Deleted"]);

            // but not for a <details> element that is opened (it has an 'open' attribute as well)
            const details = document.createElement("details");
            document.body.appendChild(details);
            details.setAttribute("open", "");
            announce("Still");
            expect(regions()).toEqual([region]);
            expect(messages(region)).toEqual(["Deleted", "Still"]);
        });

        test("A message that waits for its region goes to the page, if the dialog closes in the meantime.", () => {
            const dialog = openDialog(true);
            announce("Saved");

            close(dialog, true);
            vi.advanceTimersByTime(100);
            expect(regions(dialog)).toHaveLength(0);

            // in a new region of the page, so a moment later as well
            vi.advanceTimersByTime(100);
            expect(messages(regions()[0])).toEqual(["Saved"]);
        });

        test("The messages keep their order when one that waits goes somewhere else (regression: one announced before a dialog opened came after one announced in it).", () => {
            announce("A");
            const dialog = openDialog(true);
            announce("B");
            vi.advanceTimersByTime(100);
            expect(messages(regions(dialog)[0])).toEqual(["A", "B"]);

            // and one that waits in a dialog that is closed (the next one comes after it)
            const top = openDialog(true);
            announce("C");
            close(top, true);
            announce("D");
            expect(messages(regions(dialog)[0])).toEqual(["A", "B", "C", "D"]);
        });
    });

    test("A message that can't be added for longer than its 'duration' is dropped (regression: when the page kept taking its regions out, it was tried again and again).", () => {
        announce("Level 2", { duration: 1000 });

        for (let i = 0; i < 12; i++) {
            regions().forEach((region) => region.remove());
            vi.advanceTimersByTime(100);
        }
        // nothing left to try again
        expect(vi.getTimerCount()).toBe(0);

        announce("Level 3");
        vi.advanceTimersByTime(100);
        expect(regions().map(messages)).toEqual([["Level 3"]]);
    });

    test("In a browser without the ':modal' selector, it's added to the dialog with the focus (regression: it went to the page, which is inert behind a modal dialog), or else to the page.", () => {
        const dialog = openDialog(true);
        vi.spyOn(dialog, "matches").mockImplementation(() => {
            throw new DOMException("Unknown selector.", "SyntaxError");
        });

        // without the focus, it can't be told apart from a non-modal dialog
        announce("In the page");
        vi.advanceTimersByTime(100);
        expect(regions(dialog)).toHaveLength(0);
        expect(regions().map(messages)).toEqual([["In the page"]]);

        const button = document.createElement("button");
        dialog.appendChild(button);
        button.focus();

        announce("In the dialog");
        vi.advanceTimersByTime(100);
        expect(regions(dialog).map(messages)).toEqual([["In the dialog"]]);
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
