import { test, expect, type Page } from "@playwright/test";

/**
 * Run `callback` on the page with the dev build's `Dialog` class (the same module the dev page uses).
 */
async function withDialog(page: Page, callback: string) {
    await page.evaluate(async (callback) => {
        // in a variable, since it's not a module the editor can resolve
        const devBuild = "/build/index.js";
        const { Dialog } = await import(devBuild);

        new Function("Dialog", callback)(Dialog);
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

    test("Should keep the keyboard away from the page behind a modal dialog.", async ({
        page,
    }) => {
        // opened from the keyboard, since Safari doesn't focus a button that is clicked (so there would be no focus to give back)
        const opener = page.locator("#OpenModalDialog");
        await opener.focus();
        await page.keyboard.press("Enter");
        await expect(page.locator(".dialog")).toBeVisible();

        // the focus moved into the dialog, so 'space' doesn't activate the button that opened it (regression: it opened another dialog)
        await page.keyboard.press("Space");
        await expect(page.locator(".dialog")).toHaveCount(1);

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

        // These values come only from dialog.css — an unstyled <div> would be
        // position:static / z-index:auto, and the title would not be bold. So
        // if the stylesheet failed to load, these assertions fail.
        await expect(dialog).toHaveCSS("position", "fixed");
        await expect(dialog).toHaveCSS("z-index", "101");
        await expect(page.locator(".dialogTitle")).toHaveCSS(
            "font-weight",
            "700"
        );

        // blurs the page behind the modal (regression: it blurred the overlay itself, which had no visible effect)
        await expect(page.locator(".dialogOverlay")).toHaveCSS(
            "backdrop-filter",
            "blur(5px)"
        );

        // the line above the buttons
        await expect(page.locator(".dialog hr")).toBeVisible();
    });

    test("Should be announced as a dialog, named after its title and described by its body.", async ({
        page,
    }) => {
        await page.locator("#OpenModalDialog").click();

        const dialog = page.getByRole("dialog", { name: "A Dialog" });
        await expect(dialog).toBeVisible();
        await expect(dialog).toHaveAttribute("aria-modal", "true");
        await expect(dialog).toHaveAccessibleDescription("Hi.");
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
            page.getByRole("dialog", { name: "Step 2" })
        ).toBeFocused();

        // the page stays inert behind the remaining dialog
        await opener.focus();
        await expect(opener).not.toBeFocused();

        await page.keyboard.press("Escape");
        await expect(page.locator(".dialog")).toHaveCount(0);
        await expect(opener).toBeFocused();
    });
});
