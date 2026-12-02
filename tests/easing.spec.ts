import { test, expect } from "@playwright/test";

test.describe("Easing", () => {
    test("The playground page draws each of the easing functions.", async ({
        page,
    }) => {
        const errors: Error[] = [];
        page.on("pageerror", (error) => errors.push(error));

        await page.goto("http://localhost:8080/easing.html");

        const select = page.locator("#EasingName");
        await expect(select.locator("option")).toHaveCount(31);
        await expect(select).toHaveValue("quadOut");

        for (const name of ["elasticOut", "backInOut", "bounceIn"]) {
            await select.selectOption(name);
            await page.waitForTimeout(200);
        }

        // something was drawn on the canvas
        const drawn = await page
            .locator("#EasingCanvas")
            .evaluate((canvas: HTMLCanvasElement) => {
                const { data } = canvas
                    .getContext("2d")!
                    .getImageData(0, 0, canvas.width, canvas.height);

                return data.some((value, index) => index % 4 === 3 && value);
            });
        expect(drawn).toBe(true);
        expect(errors).toEqual([]);
    });
});
