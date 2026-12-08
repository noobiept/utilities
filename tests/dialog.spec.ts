import { test, expect, type Page } from "@playwright/test";

/**
 * Run `callback` on the page with the dev build's `Dialog` class and `announce` function (the same module the dev page uses).
 */
async function withDialog(page: Page, callback: string) {
    await page.evaluate(async (callback) => {
        // in a variable, since it's not a module the editor can resolve
        const devBuild = "/build/index.js";
        const { Dialog, announce } = await import(devBuild);

        new Function("Dialog", "announce", callback)(Dialog, announce);
    }, callback);
}

test.describe("Dialog", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto("http://localhost:8080/dialog.html");
    });

    test("Should open and close a basic dialog.", async ({ page }) => {
        await expect(page.locator(".dialog")).not.toBeVisible();

        await page.locator("#OpenModalDialog").click();
        await expect(page.locator(".dialog")).toBeVisible();

        await page.locator(".dialogButton").click();
        await expect(page.locator(".dialog")).not.toBeVisible();
    });

    test("Should close the dialog when the 'escape' key is pressed.", async ({
        page,
    }) => {
        await expect(page.locator(".dialog")).not.toBeVisible();

        await page.locator("#OpenModalDialog").click();
        await expect(page.locator(".dialog")).toBeVisible();

        await page.keyboard.press("Escape");
        await expect(page.locator(".dialog")).not.toBeVisible();
    });

    test("Should close the dialog when the 'enter' key is pressed.", async ({
        page,
    }) => {
        expect(page.locator(".dialog")).not.toBeVisible();

        await page.locator("#OpenModalDialog").click();
        await expect(page.locator(".dialog")).toBeVisible();

        await page.keyboard.press("Enter");
        await expect(page.locator(".dialog")).not.toBeVisible();
    });

    test("Should stay open when opened with the 'enter' key.", async ({
        page,
    }) => {
        // the button's click happens on the key press, so the key is released with the dialog already opened (regression: that closed it right away)
        await page.locator("#OpenModalDialog").focus();
        await page.keyboard.press("Enter");
        await expect(page.locator(".dialog")).toHaveCount(1);
        await expect(page.locator(".dialog")).toBeVisible();

        // the focus is in the dialog now, so pressing 'enter' again closes it instead of opening another one
        await page.keyboard.press("Enter");
        await expect(page.locator(".dialog")).toHaveCount(0);
        await expect(page.locator("#ModalDialogCount")).toHaveText("1");
    });

    for (const key of ["Enter", "Space"]) {
        test(`Should not answer a confirm opened from the 'keydown' of the '${key}' key with the rest of that key press (regression: it clicked the button that took the focus).`, async ({
            page,
        }) => {
            // like a field that asks before doing what the key is for
            await page.evaluate(async (key) => {
                const devBuild = "/build/index.js";
                const { Dialog } = await import(devBuild);
                const field = document.createElement("input");
                field.id = "Field";
                field.addEventListener("keydown", async (event) => {
                    if (event.code === key) {
                        const confirmed = await Dialog.confirm({
                            title: "Delete",
                            body: "Delete the file?",
                        });
                        field.dataset.answer = String(confirmed);
                    }
                });
                document.body.appendChild(field);
            }, key);

            const field = page.locator("#Field");
            await field.focus();
            await page.keyboard.press(key);

            const dialog = page.getByRole("alertdialog", { name: "Delete" });
            await expect(dialog).toBeVisible();
            await expect(field).not.toHaveAttribute("data-answer");

            // a key pressed in the dialog works
            await page.keyboard.press("Escape");
            await expect(dialog).toHaveCount(0);
            await expect(field).toHaveAttribute("data-answer", "false");
        });
    }

    test("Should stay open while the 'enter' key that opened it is held down (regression: its repeat clicked the dialog's button).", async ({
        page,
    }) => {
        await page.locator("#OpenModalDialog").focus();
        await page.keyboard.down("Enter");
        await page.keyboard.down("Enter"); // a repeat, since it's still down
        await page.keyboard.up("Enter");
        await expect(page.locator(".dialog")).toBeVisible();
        await expect(page.locator("#ModalDialogCount")).toHaveText("0");

        await page.keyboard.press("Enter");
        await expect(page.locator(".dialog")).toHaveCount(0);
        await expect(page.locator("#ModalDialogCount")).toHaveText("1");
    });

    test("Should stay open when opened from a 'keydown' of the 'escape' key, like a pause menu (regression: the browser took it as a request to close it).", async ({
        page,
    }) => {
        await withDialog(
            page,
            `document.addEventListener("keydown", (event) => {
                if (event.key === "Escape" && !document.querySelector(".dialog")) {
                    new Dialog({ title: "Paused", body: "" }).open();
                }
            });`
        );
        const dialog = page.getByRole("dialog", { name: "Paused" });

        // held down as well
        await page.keyboard.down("Escape");
        await page.keyboard.down("Escape");
        await page.keyboard.up("Escape");
        await expect(dialog).toBeVisible();

        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
    });

    test("Should let the letter that opened it go to a field in it, like in a dialog that is opened by typing in it.", async ({
        page,
    }) => {
        await withDialog(
            page,
            `document.addEventListener("keydown", (event) => {
                if (event.key === "k" && !document.querySelector(".dialog")) {
                    const field = document.createElement("input");
                    field.id = "Search";
                    field.autofocus = true;
                    new Dialog({ title: "Search", body: field }).open();
                }
            });`
        );

        await page.keyboard.type("key");
        await expect(page.locator("#Search")).toHaveValue("key");
    });

    test("Should not click the button that opened a confirm again, while the 'enter' key that answered it is held down (regression: the key was still down in the dialog below).", async ({
        page,
    }) => {
        await withDialog(
            page,
            `window.confirms = 0;
            const reset = document.createElement("button");
            reset.id = "Reset";
            reset.textContent = "Reset";
            reset.addEventListener("click", () => {
                window.confirms++;
                Dialog.confirm({ title: "Reset", body: "Reset the game?" });
            });
            new Dialog({ title: "Settings", body: reset }).open();`
        );

        await page.locator("#Reset").focus();
        await page.keyboard.press("Enter");
        const confirm = page.getByRole("alertdialog", { name: "Reset" });
        await expect(confirm).toBeVisible();

        // answered (its 'cancel' button has the focus), and held down, so it repeats once the focus is back on 'Reset'
        await page.keyboard.down("Enter");
        await expect(confirm).toHaveCount(0);
        await expect(page.locator("#Reset")).toBeFocused();
        await page.keyboard.down("Enter");
        await page.keyboard.up("Enter");

        await expect(confirm).toHaveCount(0);
        expect(await page.evaluate(() => (window as any).confirms)).toBe(1);
    });

    test("Should keep the keyboard away from the page behind a modal dialog.", async ({
        page,
    }) => {
        // opened from the keyboard, since Safari doesn't focus a button that is clicked (so there would be no focus to give back)
        const opener = page.locator("#OpenModalDialog");
        await opener.focus();
        await page.keyboard.press("Enter");
        await expect(page.locator(".dialog")).toBeVisible();

        // the focus moved into the dialog (to its button), so the keys don't reach the button that opened it (regression: 'space' opened another dialog)
        await expect(page.locator(".dialogButton")).toBeFocused();

        // the page behind it is inert, so it can't take the focus
        await opener.focus();
        await expect(opener).not.toBeFocused();

        // it gets the focus back once the dialog is closed
        await page.keyboard.press("Escape");
        await expect(page.locator(".dialog")).toHaveCount(0);
        await expect(opener).toBeFocused();
    });

    test("Should apply the dialog stylesheet.", async ({ page }) => {
        await page.locator("#OpenModalDialog").click();
        const dialog = page.locator(".dialog");
        await expect(dialog).toBeVisible();

        // These values come only from dialog.css (the browser's own style of a
        // <dialog> has no z-index, an 'auto' margin, and the title would not be
        // bold). So if the stylesheet failed to load, these assertions fail.
        await expect(dialog).toHaveCSS("z-index", "101");
        await expect(dialog).toHaveCSS("margin", "0px");
        await expect(dialog).toHaveCSS("display", "flex");
        await expect(page.locator(".dialogTitle")).toHaveCSS(
            "font-weight",
            "700"
        );

        // blurs the page behind the modal
        expect(
            await dialog.evaluate(
                (element) =>
                    getComputedStyle(element, "::backdrop").backdropFilter
            )
        ).toBe("blur(5px)");

        // the line above the buttons
        await expect(page.locator(".dialog hr")).toBeVisible();
    });

    test("Should be announced as a dialog, named after its title and described by its body.", async ({
        page,
    }) => {
        await page.locator("#OpenModalDialog").click();

        const dialog = page.getByRole("dialog", { name: "A Dialog" });
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAccessibleDescription("Hi.");
        expect(
            await dialog.evaluate((element) => element.matches(":modal"))
        ).toBe(true);

        // its title is a heading, so it's in the screen readers' list of headings
        await expect(
            dialog.getByRole("heading", { level: 2, name: "A Dialog" })
        ).toBeVisible();
    });

    test("Should follow the page's color scheme.", async ({ page }) => {
        await page.emulateMedia({ colorScheme: "dark" });
        const background = async () => {
            await withDialog(
                page,
                `new Dialog({ title: "Colors", body: "" }).open();`
            );
            const dialog = page.getByRole("dialog", { name: "Colors" });
            const color = await dialog.evaluate(
                (element) => getComputedStyle(element).backgroundColor
            );

            await page.keyboard.press("Escape");
            await expect(dialog).toHaveCount(0);
            return color;
        };

        // light in a page that doesn't support a dark mode (even when the user prefers it), so it doesn't stand out
        expect(await background()).toBe("rgb(255, 255, 255)");

        // the page supports both, so it's the user's preference
        await page.selectOption("#ColorScheme", "light dark");
        expect(await background()).toBe("rgb(35, 35, 35)");

        await page.emulateMedia({ colorScheme: "light" });
        expect(await background()).toBe("rgb(255, 255, 255)");
    });

    test("Should follow the font size that the user set in the browser.", async ({
        page,
    }) => {
        await page.evaluate(() => {
            document.documentElement.style.fontSize = "32px";
        });
        await page.locator("#OpenModalDialog").click();

        // 1.375rem, so twice its size with the default 16px
        await expect(page.locator(".dialogButton")).toHaveCSS(
            "font-size",
            "44px"
        );
    });

    test("Should keep a long body within the window, where it scrolls (regression: the rest of the dialog was out of reach).", async ({
        page,
    }) => {
        await page.setViewportSize({ width: 400, height: 300 });
        await withDialog(
            page,
            `const body = document.createElement("div");
            body.style.height = "2000px";
            body.textContent = "A long body.";
            new Dialog({ title: "Long", body }).open();`
        );

        await expect(page.getByRole("dialog", { name: "Long" })).toBeInViewport(
            { ratio: 1 }
        );
        await expect(page.locator(".dialogButton")).toBeInViewport({
            ratio: 1,
        });

        const body = page.locator(".dialogBody");
        expect(
            await body.evaluate(
                (element) => element.scrollHeight > element.clientHeight
            )
        ).toBe(true);
    });

    test("Should give the focus back through stacked modal dialogs, like a wizard's steps.", async ({
        page,
    }) => {
        const opener = page.locator("#OpenModalDialog");
        await opener.focus();

        // the next step opens before the current one closes
        await withDialog(
            page,
            `const current = new Dialog({ title: "Step 1", body: "" });
            current.open();
            new Dialog({ title: "Step 2", body: "" }).open();
            current.close();`
        );
        await expect(
            page.getByRole("dialog", { name: "Step 2" }).getByRole("button")
        ).toBeFocused();

        // the page stays inert behind the remaining dialog
        await opener.focus();
        await expect(opener).not.toBeFocused();

        await page.keyboard.press("Escape");
        await expect(page.locator(".dialog")).toHaveCount(0);
        await expect(opener).toBeFocused();
    });
    test("Should close when clicking the backdrop (with 'closeOnOverlay'), but not the dialog itself.", async ({
        page,
    }) => {
        await withDialog(
            page,
            `new Dialog({ title: "Backdrop", body: "Click outside.", closeOnOverlay: true }).open();`
        );
        const dialog = page.getByRole("dialog", { name: "Backdrop" });
        await expect(dialog).toBeVisible();

        await dialog.click({ position: { x: 2, y: 2 } }); // its padding
        await page.locator(".dialogBody").click();
        await expect(dialog).toBeVisible();

        await page.mouse.click(5, 5);
        await expect(dialog).toHaveCount(0);
    });

    test("Should show a non-modal dialog without taking the focus, or making the page inert.", async ({
        page,
    }) => {
        const opener = page.locator("#OpenDialog");
        await opener.focus();
        await page.keyboard.press("Enter");

        const dialog = page.getByRole("dialog", { name: "Non-modal dialog" });
        await expect(dialog).toBeVisible();
        await expect(opener).toBeFocused();
        expect(
            await dialog.evaluate((element) => element.matches(":modal"))
        ).toBe(false);

        // the page still works
        await page.locator("#OpenModalDialog").focus();
        await expect(page.locator("#OpenModalDialog")).toBeFocused();
    });

    test("Should resolve 'Dialog.confirm()' with the answer.", async ({
        page,
    }) => {
        const answer = (action: "ok" | "cancel" | "escape") =>
            page.evaluate(async (action) => {
                const devBuild = "/build/index.js";
                const { Dialog } = await import(devBuild);
                const answer = Dialog.confirm({
                    title: "Delete",
                    body: "Delete the file?",
                    okText: "Delete",
                });
                const buttons =
                    document.querySelectorAll<HTMLElement>(".dialogButton");

                if (action === "ok") {
                    buttons[0].click();
                } else if (action === "cancel") {
                    buttons[1].click();
                }

                return answer;
            }, action);

        expect(await answer("ok")).toBe(true);
        expect(await answer("cancel")).toBe(false);

        const escaped = answer("escape");
        // an 'alertdialog', so the screen readers read out its body right away
        await expect(
            page.getByRole("alertdialog", { name: "Delete" })
        ).toHaveAccessibleDescription("Delete the file?");
        // the focus starts on the safer answer
        await expect(
            page.getByRole("button", { name: "Cancel" })
        ).toBeFocused();
        await page.keyboard.press("Escape");
        expect(await escaped).toBe(false);
        await expect(page.locator(".dialog")).toHaveCount(0);
    });

    test("Should announce a message in the modal dialog that is open, since the rest of the page is inert.", async ({
        page,
    }) => {
        await withDialog(
            page,
            `new Dialog({ title: "Saving", body: "" }).open();
            announce("Saved");`
        );
        const dialog = page.getByRole("dialog", { name: "Saving" });
        await expect(dialog.getByRole("log")).toHaveText("Saved");

        // in the page once the dialog is closed
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
        await page.locator("#Announce").click();
        await expect(page.getByRole("log")).toHaveText("Message number 1.");
    });

    test("Should announce in a new region once the dialog is opened again (the old one would be new to the screen readers as well).", async ({
        page,
    }) => {
        await withDialog(
            page,
            `const dialog = new Dialog({ title: "Saving", body: "" });
            dialog.open();
            announce("Opened");
            window.reopen = () => {
                dialog.close();
                setTimeout(() => {
                    dialog.open();
                    announce("Saved");
                }, 50);
            };`
        );
        const dialog = page.getByRole("dialog", { name: "Saving" });
        const log = dialog.getByRole("log");
        await expect(log).toHaveText("Opened");
        await log.evaluate((element) => element.setAttribute("data-old", ""));

        await page.evaluate(() => (window as any).reopen());
        await expect(log).toHaveText("Saved");
        await expect(log).not.toHaveAttribute("data-old");
    });

    test("Should announce in a new region of the page right after a modal dialog is closed (the old one was inert behind it).", async ({
        page,
    }) => {
        await page.locator("#Announce").click();
        const log = page.getByRole("log");
        await expect(log).toHaveText("Message number 1.");
        await log.evaluate((element) => element.setAttribute("data-old", ""));

        await withDialog(
            page,
            `const dialog = new Dialog({ title: "Delete", body: "" });
            dialog.open();
            dialog.close();
            announce("Deleted");`
        );
        await expect(log).toHaveText("Deleted");
        await expect(log).not.toHaveAttribute("data-old");
    });

    test("Should announce in the modal dialog on top, even when it comes first in the page.", async ({
        page,
    }) => {
        // the page's own dialog (before the library's, which is added at the end of the page), opened over the library's
        await withDialog(
            page,
            `new Dialog({ title: "Below", body: "" }).open();
            const settings = document.createElement("dialog");
            settings.setAttribute("aria-label", "Settings");
            settings.append(document.createElement("button"));
            document.body.prepend(settings);
            settings.showModal();
            announce("Saved");`
        );

        await expect(
            page.getByRole("dialog", { name: "Settings" }).getByRole("log")
        ).toHaveText("Saved");
        await expect(page.locator(".dialog .announce")).toHaveCount(0);
    });

    test("Should announce in the modal dialog that was opened last when the focus is on the body, even when it comes first in the page.", async ({
        page,
    }) => {
        // (it sees the dialogs that are opened after its first message)
        await page.locator("#Announce").click();
        await expect(page.getByRole("log")).toHaveText("Message number 1.");

        await withDialog(
            page,
            `new Dialog({ title: "Below", body: "" }).open();
            const settings = document.createElement("dialog");
            settings.setAttribute("aria-label", "Settings");
            const button = document.createElement("button");
            settings.append(button);
            document.body.prepend(settings);
            settings.showModal();
            // the element with the focus is removed, so the focus goes to the body
            button.remove();
            window.focusOnBody = document.activeElement === document.body;
            announce("Saved");`
        );

        expect(await page.evaluate(() => (window as any).focusOnBody)).toBe(
            true
        );
        await expect(
            page.getByRole("dialog", { name: "Settings" }).getByRole("log")
        ).toHaveText("Saved");
        await expect(page.locator(".dialog .announce")).toHaveCount(0);
    });
});
