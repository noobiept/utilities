// objects instead of an 'enum', which compiles to code that a bundler can't leave out when it's not used

/**
 * Where the dialog is placed in the window.
 */
export const DialogPosition = {
    center: 0,
    bottomLeft: 1,
    bottom: 2,
    bottomRight: 3,
} as const;

export type DialogPosition =
    (typeof DialogPosition)[keyof typeof DialogPosition];

/**
 * The buttons that are included in the dialog.
 */
export const DialogButtons = {
    none: 0,
    ok: 1,
} as const;

export type DialogButtons = (typeof DialogButtons)[keyof typeof DialogButtons];

export type DialogButtonsArg = DialogButtons | HTMLElement[];

export interface DialogArgs {
    title: string | HTMLElement; // a string is set as plain text, pass an HTMLElement if you need HTML content
    body: string | HTMLElement; // same as 'title', a string is set as plain text
    onClose?: () => void;
    modal?: boolean;
    closeOnOverlay?: boolean; // close a modal dialog when clicking outside of it (on its backdrop)
    buttons?: DialogButtonsArg; // either one of the included options or pass your own buttons implementation (by default the 'ok' button is included)
    position?: DialogPosition;
    /** `"alertdialog"` for an urgent message that needs an answer (like a confirmation), which screen readers read out right away (`"dialog"` by default). `Dialog.alert()` and `Dialog.confirm()` are `alertdialog`s. */
    role?: "dialog" | "alertdialog";
}

/**
 * The texts of the dialogs' buttons, when a dialog doesn't have its own.
 */
export interface DialogTexts {
    /** `"Ok"` by default. */
    ok: string;
    /** `"Cancel"` by default. */
    cancel: string;
}

export interface DialogAlertArgs {
    title: string | HTMLElement;
    body: string | HTMLElement;
    okText?: string; // 'Dialog.texts.ok' by default ("Ok")
    position?: DialogPosition;
}

export interface DialogConfirmArgs extends DialogAlertArgs {
    cancelText?: string; // 'Dialog.texts.cancel' by default ("Cancel")
}

// the modal dialogs that are opened, the last one is on top
const OPENED_MODALS: Dialog[] = [];

// to give each dialog's title/body a unique id (which the dialog points to, for its accessible name/description)
let DIALOG_COUNT = 0;

// the keys that act on a dialog: they click the control with the focus ('enter' and 'space'), or close it ('escape')
const KEYS_THAT_ACT = new Set(["Enter", " ", "Escape"]);

/**
 * A button of the dialog.
 */
function createButton(text: string, onClick: () => void) {
    const button = document.createElement("button");

    button.type = "button"; // so it doesn't submit a form that the dialog is in
    button.className = "dialogButton";
    button.textContent = text;
    button.addEventListener("click", onClick);

    return button;
}

/**
 * Whether the point is outside of the element's box.
 */
function isOutside(element: Element, event: MouseEvent) {
    const box = element.getBoundingClientRect();

    return (
        event.clientX < box.left ||
        event.clientX > box.right ||
        event.clientY < box.top ||
        event.clientY > box.bottom
    );
}

/**
 * Create a dialog window with the given message.
 * Can be a modal (forces user interaction) or not.
 *
 * Usage:
 *
 *     const dialog = new Dialog({
 *         title: 'the title',
 *         body: 'the body'
 *     });
 *     dialog.open();
 *
 * Or wait for the answer with `Dialog.alert()` and `Dialog.confirm()`:
 *
 *     if (await Dialog.confirm({ title: 'Delete', body: 'Delete the file?' })) {
 *         // (...)
 *     }
 *
 * It's a `<dialog>` element. A modal dialog is opened with `showModal()`, so the browser takes care of what is behind it (it's inert, and the dialog's `::backdrop` covers it), moves the focus into the dialog (to its first control, or the dialog itself), gives the focus back once it's closed, and closes it on the 'escape' key.
 * A non-modal dialog is shown without taking the focus.
 * The 'enter', 'space', or 'escape' key that opened it (from a `keydown` listener, or held down) doesn't act on it, so it doesn't close it right away (from a listener in a shadow root, call `preventDefault()` on the 'escape' key yourself).
 * For assistive technologies, it's named after its title (which is a heading, an `<h2>`) and described by its body.
 *
 * A page that listens to the keys itself (on the `window`, like a game's controls) gets the keys of the dialog as well, and its `preventDefault()` stops the 'enter' and 'space' keys from clicking the dialog's buttons, and the 'escape' key from closing it.
 * So leave alone the keys that go to a dialog (to a control in it, or to the `<dialog>` itself, which a click on its text can focus), and all the keys while a modal dialog is open (the page behind it is inert, wherever the focus is):
 *
 *     window.addEventListener("keydown", (event) => {
 *         if (event.target instanceof Element && event.target.closest("dialog")) {
 *             return;
 *         }
 *
 *         if ([...document.querySelectorAll("dialog[open]")].some(isModal)) {
 *             return;
 *         }
 *
 *         // (...) the page's own keys
 *     });
 *
 *     function isModal(dialog: Element) {
 *         // the ':modal' selector is from Chrome 105, Firefox 103 and Safari 15.6, it throws in the browsers before them
 *         try {
 *             return dialog.matches(":modal");
 *         } catch {
 *             return false;
 *         }
 *     }
 *
 * jsdom doesn't have `showModal()`, so there a modal dialog is shown like a non-modal one, and the `:modal` selector never matches (stub the dialog's `matches()` to test this).
 *
 * The buttons' texts are in English by default, they can be set once in the language of the page with `Dialog.texts`:
 *
 *     Dialog.texts = { ok: "Aceitar", cancel: "Cancelar" };
 *
 * There's some basic styling available, that you can import in case there's no need for custom styling (may require to setup a css/style loader on your build configuration).
 *
 *     import "@drk4/utilities/dialog.css";
 */
export class Dialog {
    readonly container: HTMLDialogElement;
    readonly title: HTMLElement;
    readonly body: HTMLElement;
    readonly buttons?: HTMLElement;
    private readonly modal: boolean;
    private readonly onClose?: () => void;
    private previousFocus?: HTMLElement; // where to give the focus back to, once the modal dialog is closed
    private opened = false;
    private readonly keysPressedInside = new Set<string>(); // the keys that act on it which were pressed in it since it was opened (and are still down)

    // a key that is released anywhere (in a dialog opened on top of this one as well) is no longer down
    private readonly onKeyUp = (event: KeyboardEvent) => {
        this.keysPressedInside.delete(event.key);
    };

    /**
     * The texts of the buttons, when a dialog doesn't have its own (`okText`/`cancelText`): in English by default, set them once in the language of the page.
     * They're used when a dialog is created.
     */
    static texts: DialogTexts = { ok: "Ok", cancel: "Cancel" };

    /**
     * Open a dialog with an 'ok' button.
     *
     * @return Resolves once the dialog is closed.
     */
    static alert(args: DialogAlertArgs) {
        return new Promise<void>((resolve) => {
            const dialog: Dialog = new Dialog({
                title: args.title,
                body: args.body,
                position: args.position,
                role: "alertdialog",
                buttons: [
                    createButton(args.okText ?? Dialog.texts.ok, () =>
                        dialog.close()
                    ),
                ],
                onClose: resolve,
            });
            dialog.open();
        });
    }

    /**
     * Open a dialog with an 'ok' and a 'cancel' button.
     * The focus starts on the 'cancel' button.
     *
     * @return Resolves with `true` when it's closed with the 'ok' button, or `false` otherwise (the 'cancel' button, or the 'escape' key).
     */
    static confirm(args: DialogConfirmArgs) {
        return new Promise<boolean>((resolve) => {
            let confirmed = false;
            const ok = createButton(args.okText ?? Dialog.texts.ok, () => {
                confirmed = true;
                dialog.close();
            });
            const cancel = createButton(
                args.cancelText ?? Dialog.texts.cancel,
                () => dialog.close()
            );
            // the focus starts on the safer answer, so a stray 'enter' doesn't confirm (the 'ok' button is still first, in the order they're read and tabbed through)
            cancel.autofocus = true;
            const dialog: Dialog = new Dialog({
                title: args.title,
                body: args.body,
                position: args.position,
                role: "alertdialog",
                buttons: [ok, cancel],
                onClose: () => resolve(confirmed),
            });
            dialog.open();
        });
    }

    constructor(args: DialogArgs) {
        this.onClose = args.onClose;
        this.modal = args.modal !== false;

        const elements = this.createContainer(args);

        this.container = elements.container;
        this.title = elements.title;
        this.body = elements.body;
        this.buttons = this.createButtonsList(elements.container, args.buttons);

        this.setTitle(args.title);
        this.setBody(args.body);

        // the 'escape' key (closes it here, so it's the same as the other ways to close it)
        this.container.addEventListener("cancel", (event) => {
            event.preventDefault();
            this.close();
        });

        // closed by the browser instead (a form with the 'dialog' method, or the 'escape' key when it doesn't let the 'cancel' event stop it), unless it's from before the dialog was opened again
        this.container.addEventListener("close", () => {
            if (this.opened && !this.container.open) {
                this.close();
            }
        });

        if (this.modal && args.closeOnOverlay) {
            this.closeOnBackdrop();
        }

        this.ignoreKeysPressedBefore();
    }

    /**
     * A key that was pressed before the dialog opened (the 'enter' that opened it, from a 'keydown' listener, or held down) doesn't act on the dialog: the rest of that key press goes to the control that took the focus (its 'keypress' clicks a button, and so does each 'keydown' repeat while it's held down), which would close it right away (and answer a `confirm()`).
     * Only the keys that act on a dialog, so a letter still goes to a field in it (like in a dialog that is opened by typing in it).
     */
    private ignoreKeysPressedBefore() {
        const options = { capture: true };

        this.container.addEventListener(
            "keydown",
            (event) => {
                if (!KEYS_THAT_ACT.has(event.key)) {
                    return;
                }

                if (!event.repeat) {
                    this.keysPressedInside.add(event.key);
                } else if (!this.keysPressedInside.has(event.key)) {
                    event.preventDefault();
                }
            },
            options
        );
        this.container.addEventListener(
            "keypress",
            (event) => {
                if (
                    KEYS_THAT_ACT.has(event.key) &&
                    !this.keysPressedInside.has(event.key)
                ) {
                    event.preventDefault();
                }
            },
            options
        );
    }

    private createContainer(args: DialogArgs) {
        const container = document.createElement("dialog");
        // a heading, so it can be found like the other sections of the page (with a screen reader's list of headings)
        const title = document.createElement("h2");
        const body = document.createElement("div");

        title.className = "dialogTitle";
        body.className = "dialogBody";

        container.className = "dialog";

        if (args.role === "alertdialog") {
            container.setAttribute("role", "alertdialog");
        }

        // named after its title and described by its body
        const id = ++DIALOG_COUNT;
        title.id = `dialog-${id}-title`;
        body.id = `dialog-${id}-body`;
        container.setAttribute("aria-labelledby", title.id);
        container.setAttribute("aria-describedby", body.id);

        switch (args.position) {
            case DialogPosition.bottomLeft:
                container.classList.add("dialog-bottomLeft");
                break;
            case DialogPosition.bottom:
                container.classList.add("dialog-bottom");
                break;
            case DialogPosition.bottomRight:
                container.classList.add("dialog-bottomRight");
                break;

            default:
                container.classList.add("dialog-center");
                break;
        }

        container.appendChild(title);
        container.appendChild(body);

        return { container, title, body };
    }

    private createButtonsList(
        container: HTMLElement,
        buttonsArg: DialogButtonsArg = DialogButtons.ok
    ) {
        if (buttonsArg === DialogButtons.none) {
            return;
        }

        const buttons = document.createElement("div");
        buttons.className = "dialogButtons";

        if (Array.isArray(buttonsArg)) {
            buttons.append(...buttonsArg);
        } else {
            buttons.appendChild(
                createButton(Dialog.texts.ok, () => this.close())
            );
        }

        container.appendChild(document.createElement("hr"));
        container.appendChild(buttons);

        return buttons;
    }

    /**
     * A click on the backdrop (which is outside of the dialog's box, but its target is the dialog) closes it.
     * Only when the press started there as well, so selecting some text in the dialog that ends outside of it doesn't close it.
     */
    private closeOnBackdrop() {
        let pressedOutside = false;

        this.container.addEventListener("pointerdown", (event) => {
            pressedOutside =
                event.target === this.container &&
                isOutside(this.container, event);
        });
        this.container.addEventListener("click", (event) => {
            if (
                pressedOutside &&
                event.target === this.container &&
                isOutside(this.container, event)
            ) {
                this.close();
            }

            pressedOutside = false;
        });
    }

    /**
     * Add the dialog to the page.
     */
    open() {
        if (this.opened) {
            return;
        }

        const focused = document.activeElement;
        this.keysPressedInside.clear();

        // it's only opened once it's shown, so it can be opened again if this fails
        document.body.appendChild(this.container);

        // a non-modal dialog is shown without taking the focus (which 'show()' does), and without the 'showModal()' support (like jsdom) a modal one is just shown as well
        if (this.modal && typeof this.container.showModal === "function") {
            try {
                this.container.showModal();
            } catch (error) {
                this.container.remove();
                throw error;
            }
        } else {
            this.container.setAttribute("open", "");
        }

        this.opened = true;
        document.addEventListener("keyup", this.onKeyUp, { capture: true });

        if (this.modal) {
            this.previousFocus =
                focused instanceof HTMLElement && focused !== document.body
                    ? focused
                    : undefined;
            OPENED_MODALS.push(this);

            // the 'escape' key that opened it (from a 'keydown' listener) would close it right away: the browser takes that key press as a request to close the modal dialog on top, which is this one now
            // ('window.event' is the event that is being dispatched, but not in a listener in a shadow root)
            const event = window.event;

            if (
                event instanceof KeyboardEvent &&
                event.type === "keydown" &&
                event.key === "Escape"
            ) {
                event.preventDefault();
            }
        }
    }

    /**
     * Remove the dialog from the page.
     */
    close() {
        if (!this.opened) {
            return;
        }
        this.opened = false;
        document.removeEventListener("keyup", this.onKeyUp, { capture: true });

        // the browser gives the focus back to where it was before the modal dialog was opened
        if (typeof this.container.close === "function") {
            this.container.close();
        } else {
            this.container.removeAttribute("open");
        }

        // doesn't throw if something else already took it out of the page
        this.container.remove();

        if (this.modal) {
            this.removeModal();
        }

        this.onClose?.();
    }

    /**
     * The browser can't give the focus back when that element was in a dialog that was closed in the meantime (like a wizard, where the next step opens before the current one closes), then it's given back to where it was before that one opened.
     */
    private removeModal() {
        const index = OPENED_MODALS.indexOf(this);
        OPENED_MODALS.splice(index, 1);

        // the dialog that was opened on top of this one, gives the focus back to where this one would have
        const above = OPENED_MODALS[index];

        if (
            above &&
            (above.previousFocus === undefined ||
                this.container.contains(above.previousFocus))
        ) {
            above.previousFocus = this.previousFocus;
        }

        // unless it already went somewhere else
        const focused = document.activeElement;

        if (
            this.previousFocus?.isConnected &&
            (focused === null || focused === document.body)
        ) {
            this.previousFocus.focus({ preventScroll: true });
        }
        this.previousFocus = undefined;
    }

    /**
     * Check if the dialog is opened or not.
     */
    isOpened() {
        return this.opened;
    }

    /**
     * Toggle between the open/close state.
     */
    toggle() {
        if (this.opened) {
            this.close();
        } else {
            this.open();
        }
    }

    /**
     * Change the title of the dialog.
     * A string is set as plain text — pass an `HTMLElement` if you need HTML content.
     */
    setTitle(content: string | HTMLElement) {
        this.title.replaceChildren(content);
    }

    /**
     * Change the body of the dialog.
     * A string is set as plain text — pass an `HTMLElement` if you need HTML content.
     */
    setBody(content: string | HTMLElement) {
        this.body.replaceChildren(content);
    }
}
