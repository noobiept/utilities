import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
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
                (data: { loadedIds: string[]; failedIds: string[] }) => {
                    events.push("complete");
                    (window as any).preload = preload; // to check the loaded files afterwards
                    resolve({
                        loaded: data.loadedIds,
                        failed: data.failedIds,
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
                json: preload.getJson("json"),
                json2: preload.getJson("json2"),
                text: preload.getText("text"),
                image: preload.getImage("image") instanceof HTMLImageElement,
                mp3: preload.getAudio("mp3") instanceof HTMLAudioElement,
                ogg: preload.getAudio("ogg") instanceof HTMLAudioElement,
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
        expect(result.loaded.failedIds).toEqual([]);
        expect([...result.loaded.loadedIds].sort()).toEqual(["mp3", "text"]);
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
                (data: { failedIds: string[] }) => {
                    events.push(`complete ${data.failedIds}`);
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

    test("Should decode the audio files with 'decodeAudio' (Web Audio), and fail one that can't be decoded.", async ({
        page,
    }) => {
        await page.route("**/sound.wav", (route) =>
            route.fulfill({ contentType: "audio/wav", body: silentWav() })
        );
        await page.route("**/broken.mp3", (route) =>
            route.fulfill({ contentType: "audio/mpeg", body: "not a sound" })
        );

        const result = await page.evaluate(async () => {
            const devBuild = "/build/index.js";
            const { Preload } = await import(devBuild);
            // (an offline context doesn't need a click on the page first)
            const context = new OfflineAudioContext(1, 22050, 22050);
            const preload = new Preload({
                decodeAudio: (data: ArrayBuffer) =>
                    context.decodeAudioData(data),
            });
            const errors: string[] = [];

            preload.addEventListener(
                "error",
                (data: { id: string; error?: Error }) => {
                    errors.push(`${data.id} ${data.error instanceof Error}`);
                }
            );

            const { loadedIds, failedIds } = await preload.loadManifest([
                { id: "wav", path: "sound.wav" },
                { id: "mp3", path: "assets/scumm_bar.mp3" },
                { id: "broken", path: "broken.mp3" },
            ]);
            const isSound = (audio: unknown) =>
                audio instanceof AudioBuffer && audio.duration > 0;

            return {
                loaded: [...loadedIds].sort(),
                failed: failedIds,
                errors,
                wav: isSound(preload.getAudio("wav")),
                mp3: isSound(preload.getAudio("mp3")),
            };
        });

        expect(result).toEqual({
            loaded: ["mp3", "wav"],
            failed: ["broken"],
            errors: ["broken true"],
            wav: true,
            mp3: true,
        });
    });

    test("Should fail a file that takes longer than the 'timeout', with a 'TimeoutError'.", async ({
        page,
    }) => {
        // a server that really answers late (WebKit doesn't time out a request that waits on a 'page.route', which holds it outside of its network)
        const server = createServer((_request, response) => {
            const timer = setTimeout(() => {
                response.writeHead(200, { "access-control-allow-origin": "*" });
                response.end("slow");
            }, 2000);
            response.on("close", () => clearTimeout(timer));
        });
        await new Promise<void>((resolve) =>
            server.listen(0, "127.0.0.1", resolve)
        );
        const { port } = server.address() as AddressInfo;

        try {
            const result = await page.evaluate(async (slowUrl) => {
                const devBuild = "/build/index.js";
                const { Preload } = await import(devBuild);
                const preload = new Preload({ timeout: 200 });
                const errors: string[] = [];

                preload.addEventListener(
                    "error",
                    (data: { id: string; status: number; error?: Error }) => {
                        errors.push(
                            `${data.id} ${data.status} ${data.error?.name}`
                        );
                    }
                );

                const { loadedIds, failedIds } = await preload.loadManifest([
                    { id: "slow", path: slowUrl },
                    { id: "text", path: "assets/text.txt" },
                ]);

                return { loaded: loadedIds, failed: failedIds, errors };
            }, `http://127.0.0.1:${port}/slow.txt`);

            expect(result).toEqual({
                loaded: ["text"],
                failed: ["slow"],
                errors: ["slow 0 TimeoutError"],
            });
        } finally {
            server.closeAllConnections();
            server.close();
        }
    });

    test("Should reject with a 'PreloadError' for a file that failed, with 'rejectOnError' (unless it's optional).", async ({
        page,
    }) => {
        await page.route("**/missing.txt", (route) =>
            route.fulfill({ status: 404, body: "not found" })
        );

        const result = await page.evaluate(async () => {
            const devBuild = "/build/index.js";
            const { Preload, PreloadError } = await import(devBuild);
            const preload = new Preload();
            const options = { rejectOnError: true };

            const optional = await preload.loadManifest(
                [
                    { id: "text", path: "assets/text.txt" },
                    { id: "missing", path: "missing.txt", optional: true },
                ],
                options
            );
            const error = await preload
                .loadManifest(
                    [
                        { id: "json", path: "assets/test.json" },
                        { id: "missing", path: "missing.txt" },
                    ],
                    options
                )
                .catch((error: Error) => error);

            return {
                optional: optional.failedIds,
                isPreloadError: error instanceof PreloadError,
                message: error.message,
                failed: error.failedIds,
                loaded: error.result.loadedIds,
            };
        });

        expect(result).toEqual({
            optional: ["missing"],
            isPreloadError: true,
            message: "Preload: couldn't load 'missing'.",
            failed: ["missing"],
            loaded: ["json"],
        });
    });
});
