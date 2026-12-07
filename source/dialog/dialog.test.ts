import { describe, test, expect, beforeEach, afterEach, vi } from "vitest";
import { Dialog, DialogButtons, DialogPosition } from "./dialog.js";

// keeps track of the opened dialogs ('clearMocks' resets it before each test)
const openSpy = vi.spyOn(Dialog.prototype, "open");

// jsdom doesn't have the <dialog> methods, these do what the tests need from the browser's (the real ones are tested in the e2e tests)
const dialogPrototype = HTMLDialogElement.prototype as any;

function fakeShowModal(this: HTMLDialogElement) {
    if (this.open) {
        throw new DOMException("It's already opened.", "InvalidStateError");
    }

    // shown, with the focus on its first control
    this.setAttribute("open", "");
    this.querySelector("button")?.focus();
}

function fakeClose(this: HTMLDialogElement) {
    this.removeAttribute("open");
}

beforeEach(() => {
    document.body.replaceChildren();
    dialogPrototype.showModal = vi.fn(fakeShowModal);
    dialogPrototype.close = vi.fn(fakeClose);
});

afterEach(() => {
    openSpy.mock.contexts.forEach((dialog) => (dialog as Dialog).close());
    delete dialogPrototype.showModal;
    delete dialogPrototype.close;
});

/**
 * A button in the page (behind the dialogs), with the focus.
 */
function focusedButton() {
    const button = document.createElement("button");
    document.body.appendChild(button);
    button.focus();

    return button;
}

function pointer(
    type: "pointerdown" | "click",
    target: Element,
    point: { x: number; y: number }
) {
    target.dispatchEvent(
        new MouseEvent(type, {
            bubbles: true,
            clientX: point.x,
            clientY: point.y,
        })
    );
}

describe("Dialog", () => {
    test("Creates a <dialog> with the title, the body, and the 'ok' button.", () => {
        const dialog = new Dialog({ title: "The title", body: "The body" });
        dialog.open();

        const container = document.querySelector(".dialog")!;
        expect(container).toBe(dialog.container);
        expect(container.tagName).toBe("DIALOG");
        expect(container.querySelector(".dialogTitle")).toBe(dialog.title);
        expect(dialog.title.textContent).toBe("The title");
        expect(container.querySelector(".dialogBody")).toBe(dialog.body);
        expect(dialog.body.textContent).toBe("The body");
        expect(container.querySelector("hr")).not.toBeNull();
        expect(container.querySelector(".dialogButtons")).toBe(dialog.buttons);

        const ok = container.querySelector<HTMLButtonElement>(".dialogButton")!;
        expect(ok.textContent).toBe("Ok");
        expect(ok.type).toBe("button"); // so it doesn't submit a form that the dialog is in
    });

    test("Strings are set as plain text, not parsed as HTML.", () => {
        const dialog = new Dialog({
            title: "<b>title</b>",
            body: "<img src=x onerror=alert(1)>",
        });

        expect(dialog.title.textContent).toBe("<b>title</b>");
        expect(dialog.title.children).toHaveLength(0);
        expect(dialog.body.textContent).toBe("<img src=x onerror=alert(1)>");
        expect(dialog.body.children).toHaveLength(0);

        dialog.setTitle("<i>other</i>");
        dialog.setBody("<i>other</i>");
        expect(dialog.title.children).toHaveLength(0);
        expect(dialog.body.children).toHaveLength(0);
    });

    test("HTML elements as the title/body.", () => {
        const title = document.createElement("span");
        const body = document.createElement("div");
        const dialog = new Dialog({ title, body });

        expect(dialog.title.firstChild).toBe(title);
        expect(dialog.body.firstChild).toBe(body);

        // replaces the previous content
        const other = document.createElement("p");
        dialog.setTitle(other);
        dialog.setBody("text");
        expect([...dialog.title.childNodes]).toEqual([other]);
        expect(dialog.body.textContent).toBe("text");
        expect(dialog.body.children).toHaveLength(0);
    });

    test("The 'position' argument sets its class (centered by default).", () => {
        const positions = [
            [undefined, "dialog-center"],
            [DialogPosition.center, "dialog-center"],
            [DialogPosition.bottomLeft, "dialog-bottomLeft"],
            [DialogPosition.bottom, "dialog-bottom"],
            [DialogPosition.bottomRight, "dialog-bottomRight"],
        ] as const;

        positions.forEach(([position, className]) => {
            const dialog = new Dialog({ title: "", body: "", position });
            expect(dialog.container.classList.contains(className)).toBe(true);
        });
    });

    test("Opening and closing (with 'open()', 'close()', 'toggle()', or the 'ok' button).", () => {
        const onClose = vi.fn();
        const dialog = new Dialog({ title: "", body: "", onClose });

        expect(dialog.isOpened()).toBe(false);
        dialog.open();
        dialog.open();
        expect(dialog.isOpened()).toBe(true);
        expect(dialog.container.open).toBe(true);
        expect(document.querySelectorAll(".dialog")).toHaveLength(1);

        dialog.close();
        dialog.close();
        expect(dialog.isOpened()).toBe(false);
        expect(dialog.container.open).toBe(false);
        expect(document.querySelector(".dialog")).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);

        dialog.toggle();
        expect(dialog.isOpened()).toBe(true);
        dialog.toggle();
        expect(dialog.isOpened()).toBe(false);

        dialog.open();
        document.querySelector<HTMLElement>(".dialogButton")!.click();
        expect(dialog.isOpened()).toBe(false);
        expect(onClose).toHaveBeenCalledTimes(3);
    });

    test("A modal dialog is opened with 'showModal()' (the browser makes the page behind it inert, and moves the focus into it).", () => {
        const opener = focusedButton();
        const dialog = new Dialog({ title: "", body: "" });
        dialog.open();

        expect(dialogPrototype.showModal).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(dialog.buttons!.firstChild);

        // and gives the focus back once it's closed
        dialog.close();
        expect(dialogPrototype.close).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(opener);
    });

    test("A non-modal dialog is shown without taking the focus.", () => {
        const button = focusedButton();
        const dialog = new Dialog({ title: "", body: "", modal: false });
        dialog.open();

        expect(dialogPrototype.showModal).not.toHaveBeenCalled();
        expect(dialog.container.open).toBe(true);
        expect(document.activeElement).toBe(button);

        dialog.close();
        expect(dialog.container.open).toBe(false);
        expect(document.activeElement).toBe(button);
    });

    test("Without the <dialog> methods (like in jsdom), a modal dialog is just shown.", () => {
        delete dialogPrototype.showModal;
        delete dialogPrototype.close;

        const onClose = vi.fn();
        const dialog = new Dialog({ title: "", body: "", onClose });
        dialog.open();
        expect(dialog.container.open).toBe(true);

        dialog.close();
        expect(dialog.container.open).toBe(false);
        expect(document.querySelector(".dialog")).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test("The 'escape' key (the 'cancel' event) closes it, the same as the other ways to close it.", () => {
        const onClose = vi.fn();
        const dialog = new Dialog({ title: "", body: "", onClose });
        dialog.open();

        const cancel = new Event("cancel", { cancelable: true });
        dialog.container.dispatchEvent(cancel);

        expect(cancel.defaultPrevented).toBe(true);
        expect(dialog.isOpened()).toBe(false);
        expect(document.querySelector(".dialog")).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test("When the browser closes it (a form with the 'dialog' method), it's closed as well.", () => {
        const onClose = vi.fn();
        const dialog = new Dialog({ title: "", body: "", onClose });
        dialog.open();

        dialog.container.removeAttribute("open");
        dialog.container.dispatchEvent(new Event("close"));

        expect(dialog.isOpened()).toBe(false);
        expect(document.querySelector(".dialog")).toBeNull();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test("The 'close' event from before it was opened again is ignored (the browser sends it later on).", () => {
        const onClose = vi.fn();
        const dialog = new Dialog({ title: "", body: "", onClose });
        dialog.open();
        dialog.close();
        dialog.open();

        dialog.container.dispatchEvent(new Event("close"));

        expect(dialog.isOpened()).toBe(true);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    test("A key that was pressed before it opened doesn't act on it (the rest of that key press, and its repeats while it's held down), but a key pressed in it does.", () => {
        const dialog = new Dialog({ title: "", body: "" });
        dialog.open();
        const ok = dialog.buttons!.querySelector("button")!;

        // whether the browser was kept from doing what the key does (the 'keypress' of 'enter' clicks a button)
        const prevented = (
            type: "keydown" | "keypress" | "keyup",
            init: KeyboardEventInit = {}
        ) => {
            const event = new KeyboardEvent(type, {
                key: "Enter",
                bubbles: true,
                cancelable: true,
                ...init,
            });
            ok.dispatchEvent(event);

            return event.defaultPrevented;
        };

        // the 'enter' that opened it (its 'keydown' came before), held down
        expect(prevented("keypress")).toBe(true);
        expect(prevented("keydown", { repeat: true })).toBe(true);
        expect(prevented("keypress")).toBe(true);
        expect(prevented("keyup")).toBe(false);

        // pressed again, in the dialog (and held down)
        expect(prevented("keydown")).toBe(false);
        expect(prevented("keypress")).toBe(false);
        expect(prevented("keydown", { repeat: true })).toBe(false);
        expect(prevented("keypress")).toBe(false);
        expect(prevented("keyup")).toBe(false);

        // the same for 'space' and 'escape' (held down, an 'escape' repeat would close it)
        expect(prevented("keypress", { key: " " })).toBe(true);
        expect(prevented("keydown", { key: "Escape", repeat: true })).toBe(
            true
        );

        // but not a letter (regression: it didn't go to a field in the dialog, like in one that is opened by typing in it), or another key
        expect(prevented("keypress", { key: "k" })).toBe(false);
        expect(prevented("keydown", { key: "k", repeat: true })).toBe(false);
        expect(prevented("keydown", { key: "Tab", repeat: true })).toBe(false);

        // a key that was still down when it closed is from before it was opened again
        prevented("keydown");
        dialog.close();
        dialog.open();
        expect(prevented("keypress")).toBe(true);
    });

    test("A key that is released somewhere else (in a dialog opened on top of it) is no longer down in it (regression: holding 'enter' after a confirm clicked the button that opened it again).", () => {
        const dialog = new Dialog({ title: "", body: "" });
        dialog.open();
        const ok = dialog.buttons!.querySelector("button")!;
        const key = (target: Element, type: "keydown" | "keyup") =>
            target.dispatchEvent(
                new KeyboardEvent(type, { key: "Enter", bubbles: true })
            );

        // pressed in it, and released in a confirm that it opened
        key(ok, "keydown");
        const confirm = new Dialog({ title: "", body: "" });
        confirm.open();
        key(confirm.container, "keyup");
        confirm.close();

        // so a repeat that comes back to it is from a key press in the confirm
        const repeat = new KeyboardEvent("keydown", {
            key: "Enter",
            repeat: true,
            bubbles: true,
            cancelable: true,
        });
        ok.dispatchEvent(repeat);
        expect(repeat.defaultPrevented).toBe(true);
    });

    describe("the 'escape' key that opened it (from a 'keydown' listener)", () => {
        /**
         * Dispatches a 'keydown' in the page, with a listener that opens the dialog.
         */
        function openFromKeyDown(dialog: Dialog, key: string) {
            const button = focusedButton();
            button.addEventListener("keydown", () => dialog.open());

            const event = new KeyboardEvent("keydown", {
                key,
                bubbles: true,
                cancelable: true,
            });
            button.dispatchEvent(event);

            return event;
        }

        test("Doesn't close a modal dialog (the browser takes it as a request to close the dialog on top, which is that one now).", () => {
            const dialog = new Dialog({ title: "", body: "" });
            expect(openFromKeyDown(dialog, "Escape").defaultPrevented).toBe(
                true
            );
            expect(dialog.isOpened()).toBe(true);
        });

        test("But another key's 'keydown' is left as it is (the rest of its key press is ignored instead), and so is a non-modal dialog's (which the key doesn't close).", () => {
            const dialog = new Dialog({ title: "", body: "" });
            expect(openFromKeyDown(dialog, "Enter").defaultPrevented).toBe(
                false
            );
            dialog.close();

            const nonModal = new Dialog({ title: "", body: "", modal: false });
            expect(openFromKeyDown(nonModal, "Escape").defaultPrevented).toBe(
                false
            );
        });
    });

    describe("'closeOnOverlay'", () => {
        // jsdom doesn't do the layout, so the dialog's box is at (0, 0) with no size
        const inside = { x: 0, y: 0 };
        const outside = { x: 10, y: 10 };

        test("Clicking the backdrop (outside of the dialog's box, where the target is the dialog) closes it.", () => {
            const onClose = vi.fn();
            const dialog = new Dialog({
                title: "",
                body: "",
                closeOnOverlay: true,
                onClose,
            });
            dialog.open();

            pointer("pointerdown", dialog.container, outside);
            pointer("click", dialog.container, outside);

            expect(dialog.isOpened()).toBe(false);
            expect(onClose).toHaveBeenCalledTimes(1);
        });

        test("Clicking the dialog itself doesn't close it.", () => {
            const dialog = new Dialog({
                title: "",
                body: "",
                closeOnOverlay: true,
            });
            dialog.open();

            // its padding
            pointer("pointerdown", dialog.container, inside);
            pointer("click", dialog.container, inside);
            expect(dialog.isOpened()).toBe(true);

            // its content (wherever the point is, the target isn't the dialog)
            pointer("pointerdown", dialog.body, outside);
            pointer("click", dialog.body, outside);
            expect(dialog.isOpened()).toBe(true);
        });

        test("A press that started in the dialog doesn't close it (when selecting some text that ends outside of it).", () => {
            const dialog = new Dialog({
                title: "",
                body: "",
                closeOnOverlay: true,
            });
            dialog.open();

            pointer("pointerdown", dialog.body, inside);
            pointer("click", dialog.container, outside);
            expect(dialog.isOpened()).toBe(true);

            // and only for that click
            pointer("pointerdown", dialog.container, outside);
            pointer("click", dialog.container, inside);
            pointer("click", dialog.container, outside);
            expect(dialog.isOpened()).toBe(true);
        });

        test("Without the option, or on a non-modal dialog (which doesn't have a backdrop), it doesn't close.", () => {
            const dialogs = [
                new Dialog({ title: "", body: "" }),
                new Dialog({
                    title: "",
                    body: "",
                    closeOnOverlay: true,
                    modal: false,
                }),
            ];

            dialogs.forEach((dialog) => {
                dialog.open();
                pointer("pointerdown", dialog.container, outside);
                pointer("click", dialog.container, outside);
                expect(dialog.isOpened()).toBe(true);
            });
        });
    });

    test("Without buttons.", () => {
        const dialog = new Dialog({
            title: "",
            body: "",
            buttons: DialogButtons.none,
        });

        expect(dialog.buttons).toBeUndefined();
        expect(dialog.container.querySelector("hr")).toBeNull();
        expect(dialog.container.querySelector(".dialogButtons")).toBeNull();
    });

    test("With custom buttons.", () => {
        const first = document.createElement("button");
        const second = document.createElement("button");
        const dialog = new Dialog({
            title: "",
            body: "",
            buttons: [first, second],
        });

        expect([...dialog.buttons!.children]).toEqual([first, second]);
        expect(dialog.container.querySelector("hr")).not.toBeNull();
    });

    test("A dialog with a specific id.", () => {
        const dialog = new Dialog({ title: "", body: "" });
        dialog.container.id = "SpecificID";
        dialog.open();

        expect(document.getElementById("SpecificID")).toBe(dialog.container);
    });

    test("Is named after its title and described by its body, with its own ids.", () => {
        const dialog = new Dialog({ title: "The title", body: "The body" });
        const container = dialog.container;

        expect(
            container.querySelector(
                `#${container.getAttribute("aria-labelledby")}`
            )
        ).toBe(dialog.title);
        expect(
            container.querySelector(
                `#${container.getAttribute("aria-describedby")}`
            )
        ).toBe(dialog.body);

        // still the same elements after changing the content
        dialog.setTitle(document.createElement("span"));
        dialog.setBody("Another body");
        expect(container.getAttribute("aria-labelledby")).toBe(dialog.title.id);
        expect(container.getAttribute("aria-describedby")).toBe(dialog.body.id);

        const other = new Dialog({ title: "", body: "" });
        expect(
            new Set([
                dialog.title.id,
                dialog.body.id,
                other.title.id,
                other.body.id,
            ]).size
        ).toBe(4);
    });

    describe("the focus", () => {
        test("Is given back through stacked modal dialogs, like a wizard's steps (where the next step opens before the current one closes, so the browser can't give the focus back into it).", () => {
            const opener = focusedButton();
            const first = new Dialog({ title: "Step 1", body: "" });
            const second = new Dialog({ title: "Step 2", body: "" });

            first.open();
            second.open();
            first.close();
            expect(document.activeElement).toBe(second.buttons!.firstChild);

            second.close();
            expect(document.activeElement).toBe(opener);
        });

        test("Is given back to the dialog below, when the one on top closes first.", () => {
            const opener = focusedButton();
            const first = new Dialog({ title: "", body: "" });
            const second = new Dialog({ title: "", body: "" });

            first.open();
            second.open();
            second.close();
            expect(document.activeElement).toBe(first.buttons!.firstChild);

            first.close();
            expect(document.activeElement).toBe(opener);
        });

        test("Isn't moved back when it already went somewhere else, or there's nowhere to give it back to.", () => {
            focusedButton();
            const dialog = new Dialog({ title: "", body: "" });
            dialog.open();

            const other = document.createElement("input");
            document.body.appendChild(other);
            other.focus();
            dialog.close();
            expect(document.activeElement).toBe(other);

            // opened without any focus
            other.blur();
            const second = new Dialog({ title: "", body: "" });
            second.open();
            second.close();
            expect(document.activeElement).toBe(document.body);

            // the element is gone from the page
            const removed = focusedButton();
            const third = new Dialog({ title: "", body: "" });
            third.open();
            removed.remove();
            third.close();
            expect(document.activeElement).toBe(document.body);
        });

        test("A wizard step above one that had no focus to give back gets the one below's.", () => {
            const opener = focusedButton();
            const first = new Dialog({
                title: "",
                body: "",
                buttons: DialogButtons.none,
            });
            const second = new Dialog({ title: "", body: "" });

            first.open();
            // the first dialog doesn't have a control to take the focus, so there's nothing to give back to
            (document.activeElement as HTMLElement).blur();
            second.open();
            first.close();
            second.close();

            expect(document.activeElement).toBe(opener);
        });
    });

    test("A dialog that failed to open isn't opened, and can be opened again.", () => {
        const dialog = new Dialog({ title: "", body: "" });

        // not added to the page
        const spy = vi
            .spyOn(document.body, "appendChild")
            .mockImplementationOnce(() => {
                throw new Error("failed");
            });
        expect(() => dialog.open()).toThrow("failed");
        spy.mockRestore();
        expect(dialog.isOpened()).toBe(false);

        // or the browser didn't show it (when it's already shown, by something else)
        dialog.container.setAttribute("open", "");
        expect(() => dialog.open()).toThrow(DOMException);
        expect(dialog.isOpened()).toBe(false);
        expect(document.querySelector(".dialog")).toBeNull();

        dialog.container.removeAttribute("open");
        dialog.open();
        expect(dialog.isOpened()).toBe(true);
    });

    test("Closing a dialog that was already taken out of the page (regression: it threw).", () => {
        const onClose = vi.fn();
        const dialog = new Dialog({ title: "", body: "", onClose });
        dialog.open();

        document.body.replaceChildren();

        expect(() => dialog.close()).not.toThrow();
        expect(dialog.isOpened()).toBe(false);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    describe("'Dialog.alert()' and 'Dialog.confirm()'", () => {
        function buttons() {
            return [
                ...document.querySelectorAll<HTMLButtonElement>(
                    ".dialogButton"
                ),
            ];
        }

        test("'alert()' resolves once it's closed.", async () => {
            const closed = Dialog.alert({
                title: "Title",
                body: "Body",
                okText: "Got it",
                position: DialogPosition.bottom,
            });

            const dialog = document.querySelector(".dialog")!;
            expect(dialog.classList.contains("dialog-bottom")).toBe(true);
            expect(dialog.querySelector(".dialogTitle")!.textContent).toBe(
                "Title"
            );
            expect(buttons().map((button) => button.textContent)).toEqual([
                "Got it",
            ]);

            buttons()[0].click();
            await expect(closed).resolves.toBeUndefined();
            expect(document.querySelector(".dialog")).toBeNull();
        });

        test("'alert()' has an 'Ok' button by default.", () => {
            Dialog.alert({ title: "", body: "" });

            expect(buttons().map((button) => button.textContent)).toEqual([
                "Ok",
            ]);
            buttons()[0].click();
        });

        test("'confirm()' resolves with `true` for the 'ok' button.", async () => {
            const answer = Dialog.confirm({ title: "", body: "" });

            expect(buttons().map((button) => button.textContent)).toEqual([
                "Ok",
                "Cancel",
            ]);
            // the focus starts on the safer answer (where the browser's 'showModal()' moves it)
            expect(buttons().map((button) => button.autofocus)).toEqual([
                false,
                true,
            ]);
            buttons()[0].click();

            await expect(answer).resolves.toBe(true);
            expect(document.querySelector(".dialog")).toBeNull();
        });

        test("'confirm()' resolves with `false` for the 'cancel' button, or the 'escape' key.", async () => {
            const cancelled = Dialog.confirm({
                title: "",
                body: "",
                okText: "Delete",
                cancelText: "Keep",
            });
            expect(buttons().map((button) => button.textContent)).toEqual([
                "Delete",
                "Keep",
            ]);
            buttons()[1].click();
            await expect(cancelled).resolves.toBe(false);

            const escaped = Dialog.confirm({ title: "", body: "" });
            document
                .querySelector(".dialog")!
                .dispatchEvent(new Event("cancel", { cancelable: true }));
            await expect(escaped).resolves.toBe(false);
        });
    });
});

describe("Dialog's roles and texts", () => {
    const defaultTexts = { ...Dialog.texts };

    afterEach(() => {
        Dialog.texts = { ...defaultTexts };
    });

    function buttonTexts() {
        return [...document.querySelectorAll(".dialogButton")].map(
            (button) => button.textContent
        );
    }

    test("The title is a heading.", () => {
        const dialog = new Dialog({ title: "The title", body: "" });

        expect(dialog.title.tagName).toBe("H2");
        expect(dialog.title.className).toBe("dialogTitle");
    });

    test("It's a 'dialog' by default (the role of the element), or an 'alertdialog'.", () => {
        const dialog = new Dialog({ title: "", body: "" });
        const alert = new Dialog({ title: "", body: "", role: "alertdialog" });
        const explicit = new Dialog({ title: "", body: "", role: "dialog" });

        expect(dialog.container.hasAttribute("role")).toBe(false);
        expect(alert.container.getAttribute("role")).toBe("alertdialog");
        expect(explicit.container.hasAttribute("role")).toBe(false);
    });

    test("'alert()' and 'confirm()' are 'alertdialog's.", () => {
        Dialog.alert({ title: "", body: "" });
        Dialog.confirm({ title: "", body: "" });

        const roles = [...document.querySelectorAll(".dialog")].map((dialog) =>
            dialog.getAttribute("role")
        );
        expect(roles).toEqual(["alertdialog", "alertdialog"]);
    });

    test("The buttons' texts come from 'Dialog.texts' when the dialog doesn't have its own.", () => {
        Dialog.texts = { ok: "Aceitar", cancel: "Cancelar" };

        new Dialog({ title: "", body: "" }).open();
        expect(buttonTexts()).toEqual(["Aceitar"]);
        document.body.replaceChildren();

        Dialog.alert({ title: "", body: "" });
        expect(buttonTexts()).toEqual(["Aceitar"]);
        document.body.replaceChildren();

        Dialog.confirm({ title: "", body: "" });
        expect(buttonTexts()).toEqual(["Aceitar", "Cancelar"]);
        document.body.replaceChildren();

        // its own texts first
        Dialog.texts.ok = "Ok!";
        Dialog.confirm({ title: "", body: "", cancelText: "Não" });
        expect(buttonTexts()).toEqual(["Ok!", "Não"]);
    });
});
