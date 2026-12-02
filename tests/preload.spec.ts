import { test, expect, type Page } from "@playwright/test";

// These run in a real browser, since the unit tests mock the XMLHttpRequest/Image/Audio objects (and can't catch how the browser really behaves).

type ManifestData = { id: string; path: string; type?: string }[];

/**
 * Preload the files on the page, and resolve with the 'complete' event data plus the events that were dispatched (in order).
 */
function preload(page: Page, manifest: ManifestData) {
    return page.evaluate(async (manifest) => {
        // the dev build served by the test server (in a variable, since it's not a module the editor can resolve)
        const devBuild = "/build/index.js";
        const { Preload } = await import(devBuild);
        const preload = new Preload();
        const events: string[] = [];

        preload.addEventListener("fileload", (data: { id: string }) => {
            events.push(`fileload ${data.id}`);
        });
        preload.addEventListener("error", (data: { id: string }) => {
            events.push(`error ${data.id}`);
        });

        return new Promise<{
            loaded: string[];
            failed: string[];
            events: string[];
        }>((resolve) => {
            preload.addEventListener(
                "complete",
                (data: { loaded_ids: string[]; failed_ids: string[] }) => {
                    events.push("complete");
                    (window as any).preload = preload; // to check the loaded files afterwards
                    resolve({
                        loaded: data.loaded_ids,
                        failed: data.failed_ids,
                        events,
                    });
                }
            );
            preload.loadManifest(manifest);
        });
    }, manifest);
}

/**
 * A short silent wav file (16-bit mono PCM).
 */
function silentWav(seconds = 0.1, sampleRate = 22050) {
    const dataSize = Math.round(seconds * sampleRate) * 2;
    const wav = Buffer.alloc(44 + dataSize);

    wav.write("RIFF", 0);
    wav.writeUInt32LE(36 + dataSize, 4);
    wav.write("WAVE", 8);
    wav.write("fmt ", 12);
    wav.writeUInt32LE(16, 16); // size of the format chunk
    wav.writeUInt16LE(1, 20); // PCM
    wav.writeUInt16LE(1, 22); // mono
    wav.writeUInt32LE(sampleRate, 24);
    wav.writeUInt32LE(sampleRate * 2, 28); // bytes per second
    wav.writeUInt16LE(2, 32); // bytes per sample
    wav.writeUInt16LE(16, 34); // bits per sample
    wav.write("data", 36);
    wav.writeUInt32LE(dataSize, 40);

    return wav;
}

test.describe("Preload", () => {
    test.beforeEach(async ({ page }) => {
        await page.goto("http://localhost:8080/index.html");
    });

    test("Should load every supported file type.", async ({ page }) => {
        const result = await preload(page, [
            { id: "json", path: "assets/test.json" },
            { id: "json2", path: "assets/json_without_ext", type: "json" },
            { id: "image", path: "assets/image.png" },
            { id: "text", path: "assets/text.txt" },
            { id: "mp3", path: "assets/scumm_bar.mp3" },
            { id: "ogg", path: "assets/space_ship_1.ogg" },
        ]);

        expect(result.failed).toEqual([]);
        expect([...result.loaded].sort()).toEqual(
            ["image", "json", "json2", "mp3", "ogg", "text"].sort()
        );

        const loaded = await page.evaluate(() => {
            const preload = (window as any).preload;

            return {
                json: preload.get("json"),
                json2: preload.get("json2"),
                text: preload.get("text"),
                image: preload.get("image") instanceof HTMLImageElement,
                mp3: preload.get("mp3") instanceof HTMLAudioElement,
                ogg: preload.get("ogg") instanceof HTMLAudioElement,
            };
        });
        expect(loaded).toEqual({
            json: { ok: true },
            json2: { nice: true },
            text: "Some text.\n",
            image: true,
            mp3: true,
            ogg: true,
        });
    });

    test("Should fail a json file with invalid content.", async ({ page }) => {
        // with the browser's own json parsing, an invalid file came back as 'null' (and was loaded as a valid value)
        await page.route("**/invalid.json", (route) =>
            route.fulfill({
                contentType: "application/json",
                body: "{ not valid json",
            })
        );

        const result = await preload(page, [
            { id: "invalid", path: "invalid.json" },
        ]);

        expect(result.loaded).toEqual([]);
        expect(result.failed).toEqual(["invalid"]);
    });

    test("Should dispatch the 'error' event for an HTTP error status, before 'complete'.", async ({
        page,
    }) => {
        await page.route("**/missing.txt", (route) =>
            route.fulfill({ status: 404, body: "not found" })
        );

        const result = await preload(page, [
            { id: "missing", path: "missing.txt" },
        ]);

        expect(result.failed).toEqual(["missing"]);
        expect(result.events).toEqual(["error missing", "complete"]);
    });

    test("Should report an audio file only once, even after seeking.", async ({
        page,
    }) => {
        // the browser fires 'canplay' again after seeking, which dispatched the 'fileload'/'complete' events again
        await preload(page, [{ id: "mp3", path: "assets/scumm_bar.mp3" }]);

        const eventsAfterSeeking = await page.evaluate(async () => {
            const preload = (window as any).preload;
            const audio: HTMLAudioElement = preload.get("mp3");
            let events = 0;

            preload.addEventListener("fileload", () => events++);
            preload.addEventListener("complete", () => events++);

            for (const time of [5, 0]) {
                audio.currentTime = time;
                await new Promise((resolve) => {
                    audio.addEventListener("canplay", resolve, { once: true });

                    // WebKit doesn't fire 'canplay' again for an audio that is buffered already
                    audio.addEventListener(
                        "seeked",
                        () => setTimeout(resolve, 200),
                        { once: true }
                    );
                });
            }

            return events;
        });

        expect(eventsAfterSeeking).toBe(0);
    });

    test("Should load the other common image/audio formats (regression: they were loaded as text).", async ({
        page,
    }) => {
        // 1x1 images, and a short sound
        const files = {
            "image.gif": {
                contentType: "image/gif",
                body: Buffer.from(
                    "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
                    "base64"
                ),
            },
            "image.webp": {
                contentType: "image/webp",
                body: Buffer.from(
                    "UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==",
                    "base64"
                ),
            },
            "image.svg": {
                contentType: "image/svg+xml",
                body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
            },
            "sound.wav": { contentType: "audio/wav", body: silentWav() },
        };

        for (const [path, response] of Object.entries(files)) {
            await page.route(`**/${path}`, (route) => route.fulfill(response));
        }

        const result = await preload(
            page,
            Object.keys(files).map((path) => ({ id: path, path }))
        );

        expect(result.failed).toEqual([]);
        expect([...result.loaded].sort()).toEqual(Object.keys(files).sort());

        const loaded = await page.evaluate(() => {
            const preload = (window as any).preload;

            return {
                gif: preload.get("image.gif") instanceof HTMLImageElement,
                webp: preload.get("image.webp") instanceof HTMLImageElement,
                svg: preload.get("image.svg") instanceof HTMLImageElement,
                wav: preload.get("sound.wav") instanceof HTMLAudioElement,
            };
        });
        expect(loaded).toEqual({ gif: true, webp: true, svg: true, wav: true });
    });

    test("Should resolve with the files of the call, and unload a file.", async ({
        page,
    }) => {
        const result = await page.evaluate(async () => {
            const devBuild = "/build/index.js";
            const { Preload } = await import(devBuild);
            const preload = new Preload();

            const loaded = await preload.loadManifest([
                { id: "text", path: "assets/text.txt" },
                { id: "mp3", path: "assets/scumm_bar.mp3" },
            ]);
            const audio: HTMLAudioElement = preload.get("mp3");
            const unloaded = preload.unload("mp3");

            // the audio's object url was revoked, so it can't play anymore
            const error = await new Promise((resolve) => {
                audio.addEventListener("error", () => resolve(true), {
                    once: true,
                });
                audio.load();
            });

            return {
                loaded,
                unloaded,
                mp3: preload.get("mp3") ?? null,
                error,
            };
        });

        // in the order they finished loading
        expect(result.loaded.failed_ids).toEqual([]);
        expect([...result.loaded.loaded_ids].sort()).toEqual(["mp3", "text"]);
        expect(result.unloaded).toBe(true);
        expect(result.mp3).toBeNull();
        expect(result.error).toBe(true);
    });

    test("Should cancel the files that are still loading when the signal is aborted.", async ({
        page,
    }) => {
        // a file that takes long enough to still be loading when it's aborted
        await page.route("**/slow.txt", async (route) => {
            await new Promise((resolve) => setTimeout(resolve, 2000));
            await route.fulfill({ body: "slow" }).catch(() => {});
        });

        const result = await page.evaluate(async () => {
            const devBuild = "/build/index.js";
            const { Preload } = await import(devBuild);
            const preload = new Preload();
            const controller = new AbortController();
            const events: string[] = [];

            preload.addEventListener("abort", (data: { id: string }) => {
                events.push(`abort ${data.id}`);
            });
            preload.addEventListener(
                "complete",
                (data: { failed_ids: string[] }) => {
                    events.push(`complete ${data.failed_ids}`);
                }
            );

            const loading = preload.load("slow", "slow.txt", {
                signal: controller.signal,
            });
            setTimeout(() => controller.abort(), 100);

            const error = await loading.catch((error: Error) => error.name);

            return { error, events, slow: preload.get("slow") ?? null };
        });

        expect(result).toEqual({
            error: "AbortError",
            events: ["abort slow", "complete slow"],
            slow: null,
        });
    });

    test("Should dispatch the 'complete' event for an empty manifest (regression: it never came).", async ({
        page,
    }) => {
        const result = await preload(page, []);

        expect(result).toEqual({
            loaded: [],
            failed: [],
            events: ["complete"],
        });
    });
});
