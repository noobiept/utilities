import {
    describe,
    test,
    expect,
    expectTypeOf,
    afterEach,
    vi,
    type Mock,
} from "vitest";
import {
    mockXHR,
    mockURL,
    mockImage,
    mockAudio,
} from "../tests/mocks/global_objects.js";
import {
    generateFakeImageResponse,
    generateFakeAudioResponse,
} from "../tests/mocks/generate_data.js";
import { Preload, type PreloadResult } from "./preload.js";

type XhrListener = (event: ProgressEvent) => void;

type ControlledXhr = {
    status: number;
    response: any;
    responseType: XMLHttpRequestResponseType;
    readyState: number;
    open: Mock;
    send: Mock;
    abort: Mock;
    trigger: (type: string, event?: ProgressEvent) => void;
};

function mockControlledXHR() {
    const requests: ControlledXhr[] = [];

    class MockXHR {
        static DONE = 4;

        status = 200;
        response: any = "";
        responseType: XMLHttpRequestResponseType = "";
        readyState = 1;
        private listeners: Record<string, XhrListener[]> = {};

        constructor() {
            requests.push(this);
        }

        open = vi.fn();
        send = vi.fn();

        // like the browser, it dispatches the 'abort' event right away (when it's still loading)
        abort = vi.fn(() => {
            if (this.readyState !== MockXHR.DONE) {
                this.trigger("abort");
            }
        });

        addEventListener(type: string, listener: XhrListener) {
            if (!this.listeners[type]) {
                this.listeners[type] = [];
            }

            this.listeners[type].push(listener);
        }

        trigger(type: string, event = new ProgressEvent(type)) {
            if (["load", "error", "abort"].includes(type)) {
                this.readyState = MockXHR.DONE;
            }

            this.listeners[type]?.forEach((listener) => {
                listener.call(this, event);
            });
        }
    }

    window.XMLHttpRequest = MockXHR as any;

    return requests;
}

describe("Preload", () => {
    const nativeXMLHttpRequest = window.XMLHttpRequest;
    const nativeURL = window.URL;
    const nativeImage = window.Image;
    const nativeAudio = window.Audio;

    afterEach(() => {
        window.XMLHttpRequest = nativeXMLHttpRequest;
        window.URL = nativeURL;
        window.Image = nativeImage;
        window.Audio = nativeAudio;
    });

    test("Loading json.", () => {
        expect.assertions(4);

        mockXHR(
            JSON.stringify({
                ok: true,
            })
        );

        const preload = new Preload();
        const manifest = [{ id: "json", path: "test.json" }];

        preload.addEventListener("complete", (data) => {
            expect(data.failed_ids.length).toBe(0);
            expect(data.loaded_ids.length).toBe(1);
            expect(data.loaded_ids[0]).toBe("json");

            const json = preload.get("json");
            expect(json["ok"]).toBe(true);
        });
        preload.loadManifest(manifest);
    });

    test("Loading an image.", () => {
        expect.assertions(1);

        mockXHR(generateFakeImageResponse());
        mockURL();
        mockImage();

        const preload = new Preload();
        const manifest = [{ id: "image", path: "test.png" }];

        preload.addEventListener("complete", (_data) => {
            const image = preload.get("image");
            expect(image instanceof Image).toBe(true);
        });
        preload.loadManifest(manifest);
    });

    test("The image object URL is revoked after the image loads.", () => {
        expect.assertions(2);

        mockXHR(generateFakeImageResponse());
        mockURL();
        mockImage();

        const preload = new Preload();

        preload.addEventListener("complete", (_data) => {
            expect(window.URL.createObjectURL).toHaveBeenCalled();
            expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("asd");
        });
        preload.load("image", "test.png");
    });

    test("The image object URL is revoked after the image fails.", () => {
        expect.assertions(3);

        mockXHR(generateFakeImageResponse());
        mockURL();

        class ErrorImage {
            onload: () => void = () => {};
            onerror: () => void = () => {};

            set src(_url: string) {
                this.onerror();
            }
        }

        window.Image = ErrorImage as any;

        const preload = new Preload();

        preload.addEventListener("complete", (data) => {
            expect(data.loaded_ids).toEqual([]);
            expect(data.failed_ids).toEqual(["image"]);
            expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("asd");
        });
        preload.load("image", "test.png");
    });

    test("Loading a text file.", () => {
        expect.assertions(1);

        const textContent = "test test";
        mockXHR(textContent);

        const preload = new Preload();
        const manifest = [{ id: "text", path: "text.txt" }];

        preload.addEventListener("complete", (_data) => {
            const text = preload.get("text");
            expect(text).toBe(textContent);
        });
        preload.loadManifest(manifest);
    });

    test("Loading a .ogg audio file.", () => {
        expect.assertions(1);

        mockXHR(generateFakeAudioResponse());
        mockURL();
        mockAudio();

        const preload = new Preload();
        const manifest = [{ id: "ogg", path: "test.ogg" }];

        preload.addEventListener("complete", (_data) => {
            const audio = preload.get("ogg");
            expect(audio instanceof Audio).toBe(true);
        });
        preload.loadManifest(manifest);
    });

    test("Loading a .mp3 audio file.", () => {
        expect.assertions(1);

        mockXHR(generateFakeAudioResponse());
        mockURL();
        mockAudio();

        const preload = new Preload();
        const manifest = [{ id: "mp3", path: "test.mp3" }];

        preload.addEventListener("complete", (_data) => {
            const audio = preload.get("mp3");
            expect(audio instanceof Audio).toBe(true);
        });
        preload.loadManifest(manifest);
    });

    test("Audio object URLs are revoked when the audio fails.", () => {
        expect.assertions(3);

        mockXHR(generateFakeAudioResponse());
        mockURL();

        class ErrorAudio {
            oncanplay: () => void = () => {};
            onerror: () => void = () => {};

            set src(_url: string) {}

            load() {
                this.onerror();
            }
        }

        window.Audio = ErrorAudio as any;

        const preload = new Preload();

        preload.addEventListener("complete", (data) => {
            expect(data.loaded_ids).toEqual([]);
            expect(data.failed_ids).toEqual(["mp3"]);
            expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("asd");
        });
        preload.load("mp3", "test.mp3");
    });

    test("Audio is only loaded once, even if 'canplay' fires again later (regression: after seeking it was reported again).", () => {
        mockXHR(generateFakeAudioResponse());
        mockURL();

        const audios: SeekableAudio[] = [];

        class SeekableAudio {
            oncanplay: (() => void) | null = null;
            onerror: (() => void) | null = null;

            constructor() {
                audios.push(this);
            }

            set src(_url: string) {}

            load() {
                this.oncanplay?.();
            }
        }

        window.Audio = SeekableAudio as any;

        const preload = new Preload();
        const onFileLoad = vi.fn();
        const onComplete = vi.fn();

        preload.addEventListener("fileload", onFileLoad);
        preload.addEventListener("complete", onComplete);
        preload.load("mp3", "test.mp3");

        // what the browser does later on (after seeking, or on a playback error)
        audios[0].oncanplay?.();
        audios[0].onerror?.();

        expect(onFileLoad).toHaveBeenCalledTimes(1);
        expect(onComplete).toHaveBeenCalledTimes(1);
        expect(onComplete).toHaveBeenCalledWith({
            failed_ids: [],
            loaded_ids: ["mp3"],
        });
    });

    test("Saving in a global object instead of on the preload instance.", () => {
        expect.assertions(3);

        const textContent = "test test";
        const id = "text";
        mockXHR(textContent);

        const preload = new Preload({ saveGlobal: true });
        const manifest = [{ id, path: "text.txt" }];

        preload.addEventListener("complete", (_data) => {
            // in the global state (where the instance gets it from as well)
            expect(Preload.get(id)).toBe(textContent);
            expect(preload.get(id)).toBe(textContent);

            // and not in another instance
            expect(new Preload().get(id)).toBeUndefined();
        });
        preload.loadManifest(manifest);
    });

    test("When an asset failed to load, its ID should be on the 'complete' event 'failed_ids' array.", () => {
        expect.assertions(2);

        const textContent = "test test";
        const id = "text";
        mockXHR(textContent, 500);

        const preload = new Preload();
        const manifest = [{ id, path: "text.txt" }];

        preload.addEventListener("complete", (data) => {
            expect(data.loaded_ids.length).toBe(0);
            expect(data.failed_ids[0]).toBe(id);
        });
        preload.loadManifest(manifest);
    });

    test("A failed load event is tracked as a failed asset.", () => {
        expect.assertions(2);

        const requests = mockControlledXHR();
        const preload = new Preload();

        preload.addEventListener("complete", (data) => {
            expect(data.loaded_ids).toEqual([]);
            expect(data.failed_ids).toEqual(["text"]);
        });

        preload.load("text", "text.txt");
        requests[0].status = 500;
        requests[0].trigger("load");
    });

    test("An HTTP error status dispatches the 'error' event, before the 'complete' event.", () => {
        const requests = mockControlledXHR();
        const preload = new Preload();
        const events: string[] = [];

        preload.addEventListener("error", (data) => {
            events.push(`error ${data.id}`);
        });
        preload.addEventListener("complete", (data) => {
            events.push(`complete ${data.failed_ids}`);
        });

        preload.load("missing", "missing.txt");
        requests[0].status = 404;
        requests[0].trigger("load");

        expect(events).toEqual(["error missing", "complete missing"]);
    });

    test("The 'error'/'abort' events are dispatched before the 'complete' event (regression: 'complete' came first).", () => {
        ["error", "abort"].forEach((type) => {
            const requests = mockControlledXHR();
            const preload = new Preload();
            const events: string[] = [];

            preload.addEventListener(type as "error" | "abort", () => {
                events.push(type);
            });
            preload.addEventListener("complete", () => {
                events.push("complete");
            });

            preload.load("file", "file.txt");
            requests[0].trigger(type);

            expect(events).toEqual([type, "complete"]);
        });
    });

    test("A listener that throws doesn't stop the 'complete' event (regression: the file wasn't counted).", () => {
        const cases = [
            { listener: "error", trigger: "error", status: 200 },
            { listener: "abort", trigger: "abort", status: 200 },
            { listener: "error", trigger: "load", status: 404 },
            { listener: "fileload", trigger: "load", status: 200 },
        ] as const;
        const reportError = vi
            .spyOn(window, "reportError")
            .mockImplementation(() => {});

        cases.forEach(({ listener, trigger, status }) => {
            const requests = mockControlledXHR();
            const preload = new Preload();
            const complete = vi.fn();
            const error = new Error("listener failed");
            const throwing = () => {
                throw error;
            };

            preload.addEventListener(listener, throwing);
            preload.addEventListener("complete", complete);

            preload.load("file", "file.txt");
            requests[0].status = status;
            requests[0].trigger(trigger);
            expect(reportError).toHaveBeenLastCalledWith(error);
            expect(complete).toHaveBeenCalledTimes(1);

            // the next load still works
            preload.removeEventListener(listener, throwing);
            preload.load("other", "other.txt");
            requests[1].trigger("error");
            expect(complete).toHaveBeenCalledTimes(2);
        });

        reportError.mockRestore();
    });

    test("The file type comes from the file name, ignoring the case and the url's query/hash (regression: 'Image.PNG' or 'data.json?v=2' loaded as text).", () => {
        const requests = mockControlledXHR();
        const preload = new Preload();

        preload.load("image", "assets/Image.PNG?v=2");
        preload.load("json", "assets/data.JSON#top");
        preload.load("text", "assets.v2/file");

        expect(requests.map((request) => request.responseType)).toEqual([
            "blob",
            "text",
            "text",
        ]);

        requests[1].response = '{ "ok": true }';
        requests[1].trigger("load");
        expect(preload.get("json")).toEqual({ ok: true });

        requests[2].response = "some text";
        requests[2].trigger("load");
        expect(preload.get("text")).toBe("some text");
    });

    test("Non-200 successful statuses are accepted.", () => {
        expect.assertions(2);

        const requests = mockControlledXHR();
        const preload = new Preload();
        const statuses = [204, 304, 0];

        preload.addEventListener("complete", (data) => {
            expect(data.failed_ids).toEqual([]);
            expect(data.loaded_ids).toEqual(["created", "cached", "local"]);
        });

        preload.loadManifest([
            { id: "created", path: "created.txt" },
            { id: "cached", path: "cached.txt" },
            { id: "local", path: "local.txt" },
        ]);

        requests.forEach((request, index) => {
            request.status = statuses[index];
            request.response = request.status.toString();
            request.trigger("load");
        });
    });

    test("Invalid json responses fail the asset.", () => {
        const requests = mockControlledXHR();
        const preload = new Preload();
        const onComplete = vi.fn();

        preload.addEventListener("complete", onComplete);
        preload.load("json", "test.json");

        // what a browser gives back for an invalid file (regression: with the 'json' response type it's 'null', which was loaded as a valid value)
        const request = requests[0];
        request.response =
            request.responseType === "json" ? null : "{ not valid json";
        request.trigger("load");

        expect(onComplete).toHaveBeenCalledWith({
            failed_ids: ["json"],
            loaded_ids: [],
        });
    });

    test("Every file that fails dispatches the 'error' event, with the status and the reason (regression: only network errors and HTTP error statuses did, without the status).", () => {
        const requests = mockControlledXHR();
        mockURL();

        class ErrorImage {
            onload: () => void = () => {};
            onerror: () => void = () => {};

            set src(_url: string) {
                this.onerror();
            }
        }

        class ErrorAudio {
            oncanplay: () => void = () => {};
            onerror: () => void = () => {};

            set src(_url: string) {}

            load() {
                this.onerror();
            }
        }

        window.Image = ErrorImage as any;
        window.Audio = ErrorAudio as any;

        const preload = new Preload();
        const errors: any[] = [];
        const onComplete = vi.fn();
        preload.addEventListener("error", (data) => errors.push(data));
        preload.addEventListener("complete", onComplete);

        preload.loadManifest([
            { id: "missing", path: "missing.txt" },
            { id: "json", path: "invalid.json" },
            { id: "image", path: "broken.png" },
            { id: "audio", path: "broken.mp3" },
            { id: "offline", path: "offline.txt" },
        ]);

        requests[0].status = 404;
        requests[0].trigger("load");
        requests[1].response = "{ not valid json";
        requests[1].trigger("load");
        requests[2].response = new Blob();
        requests[2].trigger("load");
        requests[3].response = new ArrayBuffer(1);
        requests[3].trigger("load");
        requests[4].status = 0;
        requests[4].trigger("error");

        expect(
            errors.map(({ id, status, error }) => [
                id,
                status,
                error?.constructor,
            ])
        ).toEqual([
            ["missing", 404, undefined],
            ["json", 200, SyntaxError],
            ["image", 200, Error],
            ["audio", 200, Error],
            ["offline", 0, undefined],
        ]);
        errors.forEach((data) => {
            expect(data.event).toBeInstanceOf(ProgressEvent);
        });
        expect(onComplete).toHaveBeenCalledWith({
            failed_ids: ["missing", "json", "image", "audio", "offline"],
            loaded_ids: [],
        });
    });

    test("The 'complete' event data is kept intact after the event (regression: the arrays were emptied).", () => {
        mockXHR("test test");

        const preload = new Preload();
        const completed: { failed_ids: string[]; loaded_ids: string[] }[] = [];

        preload.addEventListener("complete", (data) => {
            completed.push(data);
        });
        preload.load("first", "first.txt");
        preload.load("second", "second.txt");

        expect(completed).toEqual([
            { failed_ids: [], loaded_ids: ["first"] },
            { failed_ids: [], loaded_ids: ["second"] },
        ]);
    });

    test("More files can be loaded from the 'complete' listener.", () => {
        const requests = mockControlledXHR();
        const preload = new Preload();
        const loaded: string[][] = [];
        const progressValues: number[] = [];

        preload.addEventListener("progress", (progress) => {
            progressValues.push(progress);
        });
        preload.addEventListener("complete", (data) => {
            loaded.push(data.loaded_ids);

            if (loaded.length === 1) {
                preload.load("second", "second.txt");
            }
        });

        preload.load("first", "first.txt");
        requests[0].trigger("load");

        requests[1].trigger(
            "progress",
            new ProgressEvent("progress", {
                lengthComputable: true,
                loaded: 50,
                total: 100,
            })
        );
        requests[1].trigger("load");

        expect(progressValues).toEqual([50]);
        expect(loaded).toEqual([["first"], ["second"]]);
    });

    test("On abort event.", () => {
        expect.assertions(3);

        const requests = mockControlledXHR();
        const preload = new Preload();

        preload.addEventListener("abort", (event) => {
            expect(event.id).toBe("test");
        });
        preload.addEventListener("complete", (data) => {
            expect(data.loaded_ids).toEqual([]);
            expect(data.failed_ids).toEqual(["test"]);
        });

        preload.load("test", "test.txt");
        requests[0].trigger("abort");
    });

    test("On progress event.", () => {
        expect.assertions(1);

        mockXHR("test");

        const preload = new Preload();
        preload.addEventListener("progress", (progress) => {
            expect(typeof progress === "number").toBeTruthy();
        });
        preload.load("test", "test.txt");
    });

    test("Progress includes all files loading in parallel.", () => {
        expect.assertions(1);

        const requests = mockControlledXHR();
        const preload = new Preload();
        const progressValues: number[] = [];

        preload.addEventListener("progress", (progress) => {
            progressValues.push(progress);
        });

        preload.loadManifest([
            { id: "one", path: "one.txt" },
            { id: "two", path: "two.txt" },
        ]);

        requests[0].trigger(
            "progress",
            new ProgressEvent("progress", {
                lengthComputable: true,
                loaded: 50,
                total: 100,
            })
        );
        requests[1].trigger(
            "progress",
            new ProgressEvent("progress", {
                lengthComputable: true,
                loaded: 25,
                total: 100,
            })
        );

        requests[0].response = "one";
        requests[0].trigger("load");

        requests[1].trigger(
            "progress",
            new ProgressEvent("progress", {
                lengthComputable: true,
                loaded: 50,
                total: 100,
            })
        );

        expect(progressValues).toEqual([25, 38, 75]);
    });

    test("On error event.", () => {
        expect.assertions(1);

        mockXHR("test", 500); // Mock a failed request

        const preload = new Preload();
        preload.addEventListener("error", (e) => {
            expect(e).toBeTruthy();
        });
        preload.load("test", "test.txt");
    });

    test("An empty manifest still dispatches the 'complete' event, right after the call (regression: it never came).", async () => {
        const preload = new Preload();
        const onComplete = vi.fn();

        preload.loadManifest([]);

        // a listener added right after the call still gets it
        preload.addEventListener("complete", onComplete);
        expect(onComplete).not.toHaveBeenCalled();

        await Promise.resolve();
        expect(onComplete).toHaveBeenCalledExactlyOnceWith({
            failed_ids: [],
            loaded_ids: [],
        });
    });

    test("An empty manifest while other files are loading doesn't dispatch the 'complete' event before them.", async () => {
        const requests = mockControlledXHR();
        const preload = new Preload();
        const onComplete = vi.fn();
        preload.addEventListener("complete", onComplete);

        preload.load("file", "file.txt");
        preload.loadManifest([]);
        await Promise.resolve();
        expect(onComplete).not.toHaveBeenCalled();

        requests[0].response = "text";
        requests[0].trigger("load");
        await Promise.resolve();
        expect(onComplete).toHaveBeenCalledExactlyOnceWith({
            failed_ids: [],
            loaded_ids: ["file"],
        });
    });

    test("An empty manifest followed by a file dispatches the 'complete' event with that file.", async () => {
        const requests = mockControlledXHR();
        const preload = new Preload();
        const onComplete = vi.fn();
        preload.addEventListener("complete", onComplete);

        preload.loadManifest([]);
        preload.load("file", "file.txt");
        await Promise.resolve();
        expect(onComplete).not.toHaveBeenCalled();

        requests[0].response = "text";
        requests[0].trigger("load");
        expect(onComplete).toHaveBeenCalledExactlyOnceWith({
            failed_ids: [],
            loaded_ids: ["file"],
        });
    });

    test("A manifest with an invalid url rejects, without loading or counting any of its files (regression: the 'complete' event never came).", async () => {
        const requests = mockControlledXHR();
        const ControlledXhr = window.XMLHttpRequest as any;

        // like the browser, which throws when the url can't be parsed
        window.XMLHttpRequest = class extends ControlledXhr {
            open = vi.fn((_method: string, url: string) => {
                if (url === "http://[") {
                    throw new DOMException("Invalid URL", "SyntaxError");
                }
            });
        } as any;

        const preload = new Preload();
        const onComplete = vi.fn();
        preload.addEventListener("complete", onComplete);

        await expect(
            preload.loadManifest([
                { id: "valid", path: "valid.txt" },
                { id: "invalid", path: "http://[" },
            ])
        ).rejects.toThrow(DOMException);
        expect(
            requests.every((request) => !request.send.mock.calls.length)
        ).toBe(true);

        // the next files aren't waiting on them
        preload.load("next", "next.txt");
        const next = requests[requests.length - 1];
        next.response = "text";
        next.trigger("load");

        expect(onComplete).toHaveBeenCalledExactlyOnceWith({
            failed_ids: [],
            loaded_ids: ["next"],
        });
    });

    test("An unknown file type rejects with a TypeError, without loading anything (regression: the 'complete' event never came).", async () => {
        const requests = mockControlledXHR();
        const preload = new Preload();

        await expect(
            preload.load("video", "video.mp4", { type: "video" as any })
        ).rejects.toThrow(TypeError);
        expect(requests).toHaveLength(0);
    });

    test("The 'complete' event comes once for a manifest, even when a file loads right away.", () => {
        mockControlledXHR();
        const ControlledXhr = window.XMLHttpRequest as any;

        // a request that loads as soon as it's sent
        window.XMLHttpRequest = class extends ControlledXhr {
            send = vi.fn(() => {
                this.response = "text";
                this.trigger("load");
            });
        } as any;

        const preload = new Preload();
        const onComplete = vi.fn();
        preload.addEventListener("complete", onComplete);

        preload.loadManifest([
            { id: "first", path: "first.txt" },
            { id: "second", path: "second.txt" },
        ]);

        expect(onComplete).toHaveBeenCalledExactlyOnceWith({
            failed_ids: [],
            loaded_ids: ["first", "second"],
        });
    });

    test("Gets the type of the other common image/audio extensions (regression: they were loaded as text).", () => {
        const requests = mockControlledXHR();
        const preload = new Preload();
        const files = {
            "image.gif": "blob",
            "image.webp": "blob",
            "image.avif": "blob",
            "image.svg": "blob",
            "image.bmp": "blob",
            "favicon.ico": "blob",
            "audio.oga": "arraybuffer",
            "audio.opus": "arraybuffer",
            "audio.wav": "blob",
            "audio.m4a": "blob",
            "audio.aac": "blob",
            "audio.flac": "blob",
            "audio.weba": "blob",
            "unknown.xyz": "text",
        };

        Object.keys(files).forEach((path) => preload.load(path, path));

        expect(requests.map((request) => request.responseType)).toEqual(
            Object.values(files)
        );
    });

    test("Loading an audio file of the 'audio' type keeps the type the server sent.", () => {
        const requests = mockControlledXHR();
        mockURL();
        mockAudio();

        const preload = new Preload();
        const onComplete = vi.fn();
        preload.addEventListener("complete", onComplete);

        preload.load("wav", "sound.wav");

        const blob = new Blob(["RIFF"], { type: "audio/wav" });
        requests[0].response = blob;
        requests[0].trigger("load");

        expect(window.URL.createObjectURL).toHaveBeenCalledWith(blob);
        expect(preload.get("wav")).toBeInstanceOf(window.Audio);
        expect(onComplete).toHaveBeenCalledWith({
            failed_ids: [],
            loaded_ids: ["wav"],
        });
    });

    test("Loading an mp3/ogg file sets the audio type on the blob.", () => {
        const requests = mockControlledXHR();
        mockURL();
        mockAudio();

        const preload = new Preload();
        preload.load("mp3", "sound.mp3");
        preload.load("ogg", "sound.ogg");

        requests.forEach((request) => {
            request.response = new ArrayBuffer(1);
            request.trigger("load");
        });

        const blobs = vi
            .mocked(window.URL.createObjectURL)
            .mock.calls.map(([blob]) => (blob as Blob).type);
        expect(blobs).toEqual(["audio/mpeg", "audio/ogg"]);
    });

    describe("promises and cancellation", () => {
        /**
         * An image that loads (or fails) when the test says so.
         */
        function mockControlledImage() {
            const images: { onload: () => void; onerror: () => void }[] = [];

            window.Image = class {
                onload = () => {};
                onerror = () => {};
                src = "";

                constructor() {
                    images.push(this);
                }
            } as any;

            return images;
        }

        test("'loadManifest' resolves with the files of that call, while the 'complete' event has all the files that were loading.", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload();
            const onComplete = vi.fn();
            preload.addEventListener("complete", onComplete);

            const first = preload.loadManifest([
                { id: "a", path: "a.txt" },
                { id: "b", path: "b.txt" },
            ]);
            const second = preload.load("c", "c.txt");

            requests[0].trigger("load");
            requests[2].trigger("load");
            requests[1].status = 404;
            requests[1].trigger("load");

            await expect(first).resolves.toEqual({
                loaded_ids: ["a"],
                failed_ids: ["b"],
            });
            await expect(second).resolves.toEqual({
                loaded_ids: ["c"],
                failed_ids: [],
            });
            expect(onComplete).toHaveBeenCalledExactlyOnceWith({
                loaded_ids: ["a", "c"],
                failed_ids: ["b"],
            });
        });

        test("An empty manifest resolves with no files.", async () => {
            const preload = new Preload();

            await expect(preload.loadManifest([])).resolves.toEqual({
                loaded_ids: [],
                failed_ids: [],
            });
        });

        test("Aborting cancels the files that are still loading (they fail, with an 'abort' event), and rejects with the signal's reason.", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload();
            const controller = new AbortController();
            const onAbort = vi.fn();
            const onComplete = vi.fn();
            preload.addEventListener("abort", onAbort);
            preload.addEventListener("complete", onComplete);

            const loading = preload.loadManifest(
                [
                    { id: "loaded", path: "loaded.txt" },
                    { id: "cancelled", path: "cancelled.txt" },
                ],
                { signal: controller.signal }
            );
            requests[0].response = "text";
            requests[0].trigger("load");

            const reason = new Error("stop");
            controller.abort(reason);

            await expect(loading).rejects.toBe(reason);
            expect(requests[0].abort).not.toHaveBeenCalled();
            expect(requests[1].abort).toHaveBeenCalledTimes(1);
            expect(onAbort).toHaveBeenCalledExactlyOnceWith({
                id: "cancelled",
                event: expect.any(ProgressEvent),
            });
            expect(onComplete).toHaveBeenCalledExactlyOnceWith({
                loaded_ids: ["loaded"],
                failed_ids: ["cancelled"],
            });

            // what was loaded before is kept
            expect(preload.get("loaded")).toBe("text");
        });

        test("Aborting while a file is being decoded cancels it (the decoded file isn't kept).", async () => {
            const requests = mockControlledXHR();
            const images = mockControlledImage();
            mockURL();
            const preload = new Preload();
            const controller = new AbortController();
            const onAbort = vi.fn();
            const onFileLoad = vi.fn();
            preload.addEventListener("abort", onAbort);
            preload.addEventListener("fileload", onFileLoad);

            const loading = preload.load("image", "image.png", {
                signal: controller.signal,
            });
            requests[0].response = new Blob();
            requests[0].trigger("load");

            controller.abort();
            images[0].onload();

            await expect(loading).rejects.toThrow(
                expect.objectContaining({ name: "AbortError" })
            );
            expect(onAbort).toHaveBeenCalledTimes(1);
            expect(onFileLoad).not.toHaveBeenCalled();
            expect(preload.get("image")).toBeUndefined();
        });

        test("An audio that was cancelled while being decoded has its object url revoked.", async () => {
            const requests = mockControlledXHR();
            mockURL();
            const audios: { oncanplay: (() => void) | null }[] = [];
            window.Audio = class {
                oncanplay: (() => void) | null = null;
                onerror: (() => void) | null = null;
                src = "";
                load = vi.fn();

                constructor() {
                    audios.push(this);
                }
            } as any;

            const preload = new Preload();
            const controller = new AbortController();
            const loading = preload.load("sound", "sound.wav", {
                signal: controller.signal,
            });
            requests[0].response = new Blob();
            requests[0].trigger("load");

            controller.abort();
            audios[0].oncanplay!();

            await expect(loading).rejects.toThrow();
            expect(window.URL.revokeObjectURL).toHaveBeenCalledWith("asd");
            expect(preload.get("sound")).toBeUndefined();
        });

        test("A signal that was already aborted rejects without loading anything (or dispatching any event).", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload();
            const onComplete = vi.fn();
            preload.addEventListener("complete", onComplete);

            const reason = new Error("aborted before");
            await expect(
                preload.load("file", "file.txt", {
                    signal: AbortSignal.abort(reason),
                })
            ).rejects.toBe(reason);
            await expect(
                preload.loadManifest([], { signal: AbortSignal.abort() })
            ).rejects.toThrow();

            expect(requests).toHaveLength(0);
            expect(onComplete).not.toHaveBeenCalled();
        });

        test("Aborting after the files are done doesn't do anything (it stopped listening to the signal).", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload();
            const controller = new AbortController();
            const stopListening = vi.spyOn(
                controller.signal,
                "removeEventListener"
            );
            const onAbort = vi.fn();
            preload.addEventListener("abort", onAbort);

            const loading = preload.load("file", "file.txt", {
                signal: controller.signal,
            });
            requests[0].trigger("load");
            await expect(loading).resolves.toEqual({
                loaded_ids: ["file"],
                failed_ids: [],
            });
            expect(stopListening).toHaveBeenCalledTimes(1);

            controller.abort();
            expect(requests[0].abort).not.toHaveBeenCalled();
            expect(onAbort).not.toHaveBeenCalled();

            // the same with an empty manifest
            const empty = new AbortController();
            const stopEmpty = vi.spyOn(empty.signal, "removeEventListener");
            await preload.loadManifest([], { signal: empty.signal });
            expect(stopEmpty).toHaveBeenCalledTimes(1);
        });

        test("The events after a file is done (a late 'progress'/'error') are ignored.", () => {
            const requests = mockControlledXHR();
            const preload = new Preload();
            const onProgress = vi.fn();
            const onComplete = vi.fn();
            preload.addEventListener("progress", onProgress);
            preload.addEventListener("complete", onComplete);

            preload.load("file", "file.txt");
            requests[0].trigger("load");
            requests[0].trigger("progress");
            requests[0].trigger("error");

            expect(onProgress).not.toHaveBeenCalled();
            expect(onComplete).toHaveBeenCalledTimes(1);
        });
    });

    describe("unload", () => {
        test("Removes a loaded file.", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload();

            const loading = preload.load("file", "file.txt");
            requests[0].response = "text";
            requests[0].trigger("load");
            await loading;

            expect(preload.unload("file")).toBe(true);
            expect(preload.get("file")).toBeUndefined();
            expect(preload.unload("file")).toBe(false);
            expect(preload.unload("never loaded")).toBe(false);
        });

        test("Removes a file from the global data with 'saveGlobal'.", () => {
            const requests = mockControlledXHR();
            const preload = new Preload({ saveGlobal: true });

            preload.load("global file", "file.txt");
            requests[0].response = "text";
            requests[0].trigger("load");
            expect(Preload.get("global file")).toBe("text");

            expect(new Preload().unload("global file")).toBe(false);
            expect(preload.unload("global file")).toBe(true);
            expect(Preload.get("global file")).toBeUndefined();
        });

        test("Revokes the object url that an audio plays from (once).", () => {
            const requests = mockControlledXHR();
            mockURL();
            mockAudio();
            const preload = new Preload();

            preload.load("sound", "sound.wav");
            requests[0].response = new Blob();
            requests[0].trigger("load");
            expect(window.URL.revokeObjectURL).not.toHaveBeenCalled();

            expect(preload.get("sound")).toBeInstanceOf(window.Audio);
            preload.unload("sound");
            preload.unload("sound");
            expect(window.URL.revokeObjectURL).toHaveBeenCalledExactlyOnceWith(
                "asd"
            );
        });
    });

    test("The events and the results are typed.", async () => {
        mockControlledXHR();
        const preload = new Preload();

        preload.addEventListener("progress", (progress) => {
            expectTypeOf(progress).toEqualTypeOf<number>();
        });
        preload.addEventListener("error", (data) => {
            expectTypeOf(data.status).toEqualTypeOf<number>();
            expectTypeOf(data.error).toEqualTypeOf<Error | undefined>();
        });
        preload.addEventListener("complete", (data) => {
            expectTypeOf(data).toEqualTypeOf<PreloadResult>();
        });
        expectTypeOf(preload.load("a", "a.txt")).toEqualTypeOf<
            Promise<PreloadResult>
        >();
        expectTypeOf(preload.get<HTMLImageElement>("a")).toEqualTypeOf<
            HTMLImageElement | undefined
        >();

        // @ts-expect-error not one of the events
        preload.addEventListener("loaded", () => {});
        // @ts-expect-error the progress is a number
        preload.addEventListener("progress", (progress: string) => progress);
    });
});
