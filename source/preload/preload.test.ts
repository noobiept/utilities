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
import { TimeoutError } from "../async/async.js";
import {
    Preload,
    PreloadError,
    type PreloadEvents,
    type PreloadResult,
} from "./preload.js";

type XhrListener = (event: ProgressEvent) => void;

type ControlledXhr = {
    status: number;
    response: any;
    responseType: XMLHttpRequestResponseType;
    readyState: number;
    timeout: number;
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
        timeout = 0;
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
            if (["load", "error", "abort", "timeout"].includes(type)) {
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
            expect(data.failedIds.length).toBe(0);
            expect(data.loadedIds.length).toBe(1);
            expect(data.loadedIds[0]).toBe("json");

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
            expect(data.loadedIds).toEqual([]);
            expect(data.failedIds).toEqual(["image"]);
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
            expect(data.loadedIds).toEqual([]);
            expect(data.failedIds).toEqual(["mp3"]);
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
            failedIds: [],
            loadedIds: ["mp3"],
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

    test("When an asset failed to load, its ID should be on the 'complete' event 'failedIds' array.", () => {
        expect.assertions(2);

        const textContent = "test test";
        const id = "text";
        mockXHR(textContent, 500);

        const preload = new Preload();
        const manifest = [{ id, path: "text.txt" }];

        preload.addEventListener("complete", (data) => {
            expect(data.loadedIds.length).toBe(0);
            expect(data.failedIds[0]).toBe(id);
        });
        preload.loadManifest(manifest);
    });

    test("A failed load event is tracked as a failed asset.", () => {
        expect.assertions(2);

        const requests = mockControlledXHR();
        const preload = new Preload();

        preload.addEventListener("complete", (data) => {
            expect(data.loadedIds).toEqual([]);
            expect(data.failedIds).toEqual(["text"]);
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
            events.push(`complete ${data.failedIds}`);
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

    test("A string as the third argument of 'load()' is the type, like in v8 (regression: from JavaScript, it was ignored, so a file without the extension of its type was loaded as text).", async () => {
        const requests = mockControlledXHR();
        const preload = new Preload();

        preload.load("config", "data/config", "json" as any);
        preload.load("sound", "sounds/effect", "audioMp3" as any);

        expect(requests.map((request) => request.responseType)).toEqual([
            "text",
            "arraybuffer",
        ]);

        requests[0].response = '{ "level": 2 }';
        requests[0].trigger("load");
        expect(preload.getJson("config")).toEqual({ level: 2 });

        // and an unknown one rejects, like in the options
        await expect(
            preload.load("video", "video.mp4", "video" as any)
        ).rejects.toThrow(TypeError);
    });

    test("Non-200 successful statuses are accepted.", () => {
        expect.assertions(2);

        const requests = mockControlledXHR();
        const preload = new Preload();
        const statuses = [204, 304, 0];

        preload.addEventListener("complete", (data) => {
            expect(data.failedIds).toEqual([]);
            expect(data.loadedIds).toEqual(["created", "cached", "local"]);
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
            failedIds: ["json"],
            loadedIds: [],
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
            failedIds: ["missing", "json", "image", "audio", "offline"],
            loadedIds: [],
        });
    });

    test("The 'complete' event data is kept intact after the event (regression: the arrays were emptied).", () => {
        mockXHR("test test");

        const preload = new Preload();
        const completed: { failedIds: string[]; loadedIds: string[] }[] = [];

        preload.addEventListener("complete", (data) => {
            completed.push(data);
        });
        preload.load("first", "first.txt");
        preload.load("second", "second.txt");

        expect(completed).toEqual([
            { failedIds: [], loadedIds: ["first"] },
            { failedIds: [], loadedIds: ["second"] },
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
            loaded.push(data.loadedIds);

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
            expect(data.loadedIds).toEqual([]);
            expect(data.failedIds).toEqual(["test"]);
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
            failedIds: [],
            loadedIds: [],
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
            failedIds: [],
            loadedIds: ["file"],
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
            failedIds: [],
            loadedIds: ["file"],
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
            failedIds: [],
            loadedIds: ["next"],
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
            failedIds: [],
            loadedIds: ["first", "second"],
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
            failedIds: [],
            loadedIds: ["wav"],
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
                loadedIds: ["a"],
                failedIds: ["b"],
            });
            await expect(second).resolves.toEqual({
                loadedIds: ["c"],
                failedIds: [],
            });
            expect(onComplete).toHaveBeenCalledExactlyOnceWith({
                loadedIds: ["a", "c"],
                failedIds: ["b"],
            });
        });

        test("An empty manifest resolves with no files.", async () => {
            const preload = new Preload();

            await expect(preload.loadManifest([])).resolves.toEqual({
                loadedIds: [],
                failedIds: [],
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
                loadedIds: ["loaded"],
                failedIds: ["cancelled"],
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
                loadedIds: ["file"],
                failedIds: [],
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

    describe("the old names (deprecated)", () => {
        test("A result has the lists under the old names as well ('failed_ids' and 'loaded_ids'), the same arrays, which aren't enumerable (it's shown, compared, and serialized with the new ones).", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload();
            const completed: PreloadResult[] = [];
            preload.addEventListener("complete", (data) => {
                completed.push(data);
            });

            const loading = preload.loadManifest([
                { id: "loaded", path: "loaded.txt" },
                { id: "failed", path: "failed.txt" },
            ]);
            requests[0].trigger("load");
            requests[1].trigger("error");
            const result = await loading;

            for (const data of [result, completed[0]]) {
                expect(data.failed_ids).toBe(data.failedIds);
                expect(data.loaded_ids).toBe(data.loadedIds);
                expect(data.failed_ids).toEqual(["failed"]);
                expect(data.loaded_ids).toEqual(["loaded"]);
                expect(Object.keys(data)).toEqual(["failedIds", "loadedIds"]);
                expect(JSON.parse(JSON.stringify(data))).toEqual({
                    failedIds: ["failed"],
                    loadedIds: ["loaded"],
                });

                // destructuring them still works
                const { failed_ids, loaded_ids } = data;
                expect([failed_ids, loaded_ids]).toEqual([
                    ["failed"],
                    ["loaded"],
                ]);
            }
        });

        test("The old names of the audio types ('audio_ogg' and 'audio_mp3') load the audio like the new ones ('audioOgg' and 'audioMp3').", () => {
            const requests = mockControlledXHR();
            mockURL();
            mockAudio();
            const preload = new Preload();
            const types = [
                "audioOgg",
                "audio_ogg",
                "audioMp3",
                "audio_mp3",
            ] as const;

            types.forEach((type) =>
                preload.load(type, "sound-without-extension", { type })
            );
            requests.forEach((request) => {
                request.response = new ArrayBuffer(1);
                request.trigger("load");
            });

            expect(requests.map((request) => request.responseType)).toEqual(
                types.map(() => "arraybuffer")
            );
            expect(
                vi
                    .mocked(window.URL.createObjectURL)
                    .mock.calls.map(([blob]) => (blob as Blob).type)
            ).toEqual(["audio/ogg", "audio/ogg", "audio/mpeg", "audio/mpeg"]);
            types.forEach((type) => {
                expect(preload.getAudio(type)).toBeInstanceOf(window.Audio);
            });
        });
    });

    describe("typed getters", () => {
        /**
         * Load a file of each kind (an image, an audio, a text, and a json file).
         */
        async function loadAll(preload: Preload) {
            const requests = mockControlledXHR();
            mockURL();
            mockImage();
            mockAudio();

            const loading = preload.loadManifest([
                { id: "image", path: "image.png" },
                { id: "audio", path: "sound.mp3" },
                { id: "text", path: "text.txt" },
                { id: "json", path: "data.json" },
                { id: "null json", path: "null.json" },
                { id: "string json", path: "string.json" },
                { id: "svg markup", path: "image.svg", type: "text" },
            ]);
            const responses = [
                new Blob(),
                new ArrayBuffer(1),
                "some text",
                '{ "level": 1 }',
                "null",
                '"a string"',
                "<svg></svg>",
            ];

            requests.forEach((request, index) => {
                request.response = responses[index];
                request.trigger("load");
            });

            await expect(loading).resolves.toMatchObject({ failedIds: [] });
        }

        test("'getImage', 'getAudio', 'getText', and 'getJson' get a file of that type, and are 'undefined' for a file of another type (or no file).", async () => {
            const preload = new Preload();
            await loadAll(preload);

            expect(preload.getImage("image")).toBeInstanceOf(window.Image);
            expect(preload.getAudio("audio")).toBeInstanceOf(window.Audio);
            expect(preload.getText("text")).toBe("some text");
            expect(preload.getJson("json")).toEqual({ level: 1 });

            // what the file is, not what the value looks like
            expect(preload.getJson("null json")).toBeNull();
            expect(preload.getJson("string json")).toBe("a string");
            expect(preload.getText("string json")).toBeUndefined();
            expect(preload.getText("svg markup")).toBe("<svg></svg>");
            expect(preload.getImage("svg markup")).toBeUndefined();

            for (const id of ["audio", "text", "json", "missing"]) {
                expect(preload.getImage(id)).toBeUndefined();
            }
            for (const id of ["image", "text", "json", "missing"]) {
                expect(preload.getAudio(id)).toBeUndefined();
            }
            for (const id of ["image", "audio", "json", "missing"]) {
                expect(preload.getText(id)).toBeUndefined();
            }
            for (const id of ["image", "audio", "text", "missing"]) {
                expect(preload.getJson(id)).toBeUndefined();
            }

            // and not once it's unloaded
            preload.unload("image");
            expect(preload.getImage("image")).toBeUndefined();
        });

        test("'requireImage', 'requireAudio', 'requireText', and 'requireJson' get a file of that type, or throw an error that names the id.", async () => {
            const preload = new Preload();
            await loadAll(preload);

            expect(preload.requireImage("image")).toBeInstanceOf(window.Image);
            expect(preload.requireAudio("audio")).toBeInstanceOf(window.Audio);
            expect(preload.requireText("text")).toBe("some text");
            expect(preload.requireJson("json")).toEqual({ level: 1 });
            expect(preload.requireJson("null json")).toBeNull();

            expect(() => preload.requireImage("ship")).toThrow(
                "Preload: there's no image loaded with the id 'ship'."
            );
            expect(() => preload.requireImage("text")).toThrow(
                "Preload: there's no image loaded with the id 'text'."
            );
            expect(() => preload.requireAudio("image")).toThrow(
                "Preload: there's no audio file loaded with the id 'image'."
            );
            expect(() => preload.requireText("json")).toThrow(
                "Preload: there's no text file loaded with the id 'json'."
            );
            expect(() => preload.requireJson("text")).toThrow(
                "Preload: there's no json file loaded with the id 'text'."
            );
        });

        test("The static getters get the files that were loaded with 'saveGlobal'.", async () => {
            const preload = new Preload({ saveGlobal: true });
            await loadAll(preload);

            expect(Preload.getImage("image")).toBeInstanceOf(window.Image);
            expect(Preload.getAudio("audio")).toBeInstanceOf(window.Audio);
            expect(Preload.getText("text")).toBe("some text");
            expect(Preload.getJson("json")).toEqual({ level: 1 });
            expect(Preload.requireImage("image")).toBeInstanceOf(window.Image);
            expect(Preload.requireAudio("audio")).toBeInstanceOf(window.Audio);
            expect(Preload.requireText("text")).toBe("some text");
            expect(Preload.requireJson("json")).toEqual({ level: 1 });

            expect(Preload.getImage("text")).toBeUndefined();
            expect(() => Preload.requireJson("missing")).toThrow(
                "Preload: there's no json file loaded with the id 'missing'."
            );

            // the same files as the object's
            expect(preload.getText("text")).toBe("some text");

            for (const id of ["image", "audio", "text", "json"]) {
                preload.unload(id);
            }
            expect(Preload.getText("text")).toBeUndefined();
        });

        test("The getters are typed.", () => {
            const preload = new Preload();

            expectTypeOf(preload.getImage("a")).toEqualTypeOf<
                HTMLImageElement | undefined
            >();
            expectTypeOf(preload.getAudio("a")).toEqualTypeOf<
                HTMLAudioElement | undefined
            >();
            expectTypeOf(preload.getText("a")).toEqualTypeOf<
                string | undefined
            >();
            expectTypeOf(preload.getJson("a")).toEqualTypeOf<unknown>();
            expectTypeOf(preload.getJson<{ level: number }>("a")).toEqualTypeOf<
                { level: number } | undefined
            >();
            expectTypeOf(
                preload.requireImage
            ).returns.toEqualTypeOf<HTMLImageElement>();
            expectTypeOf(
                preload.requireAudio
            ).returns.toEqualTypeOf<HTMLAudioElement>();
            expectTypeOf(preload.requireText).returns.toEqualTypeOf<string>();
            expectTypeOf(
                preload.requireJson<{ level: number }>
            ).returns.toEqualTypeOf<{ level: number }>();
            expectTypeOf(Preload.getAudio<AudioBuffer>).returns.toEqualTypeOf<
                AudioBuffer | undefined
            >();

            // the audio is what 'decodeAudio' gives
            const decoded = new Preload({
                decodeAudio: (data) =>
                    Promise.resolve({ length: data.byteLength }),
            });
            expectTypeOf(decoded.getAudio("a")).toEqualTypeOf<
                { length: number } | undefined
            >();
            expectTypeOf(decoded.requireAudio).returns.toEqualTypeOf<{
                length: number;
            }>();
        });
    });

    describe("rejectOnError", () => {
        test("Rejects with a 'PreloadError' when a file that isn't optional failed, once all the files are done (with the ids of those files, and the result).", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload();
            const onComplete = vi.fn();
            preload.addEventListener("complete", onComplete);

            const loading = preload.loadManifest(
                [
                    { id: "ship", path: "ship.txt" },
                    { id: "map", path: "map.txt" },
                    { id: "music", path: "music.txt", optional: true },
                    { id: "level", path: "level.txt" },
                ],
                { rejectOnError: true }
            );
            let settled = false;
            loading.catch(() => {}).finally(() => (settled = true));

            requests[0].trigger("error");
            requests[1].status = 404;
            requests[1].trigger("load");
            requests[2].trigger("error");
            await Promise.resolve();
            expect(settled).toBe(false);

            requests[3].trigger("load");
            const error = await loading.catch((error) => error);

            expect(error).toBeInstanceOf(PreloadError);
            expect(error.name).toBe("PreloadError");
            expect(error.message).toBe("Preload: couldn't load 'ship', 'map'.");
            expect(error.failedIds).toEqual(["ship", "map"]);
            expect(error.result).toEqual({
                failedIds: ["ship", "map", "music"],
                loadedIds: ["level"],
            });

            // the events are the same
            expect(onComplete).toHaveBeenCalledExactlyOnceWith({
                failedIds: ["ship", "map", "music"],
                loadedIds: ["level"],
            });
            expect(preload.getText("level")).toBe("");
        });

        test("Resolves when only optional files failed, and when no file failed.", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload();

            const loading = preload.loadManifest(
                [
                    { id: "ship", path: "ship.txt" },
                    { id: "music", path: "music.txt", optional: true },
                ],
                { rejectOnError: true }
            );
            requests[0].trigger("load");
            requests[1].trigger("error");

            await expect(loading).resolves.toEqual({
                failedIds: ["music"],
                loadedIds: ["ship"],
            });

            const all = preload.load("ship", "ship.txt", {
                rejectOnError: true,
            });
            requests[2].trigger("load");
            await expect(all).resolves.toEqual({
                failedIds: [],
                loadedIds: ["ship"],
            });
        });

        test("'load()' rejects as well, and without the option the files that failed are in the result (it resolves).", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload();

            const strict = preload.load("ship", "ship.txt", {
                rejectOnError: true,
            });
            const lenient = preload.load("map", "map.txt");
            requests.forEach((request) => request.trigger("error"));

            await expect(strict).rejects.toThrow(PreloadError);
            await expect(strict).rejects.toMatchObject({
                failedIds: ["ship"],
            });
            await expect(lenient).resolves.toEqual({
                failedIds: ["map"],
                loadedIds: [],
            });
        });

        test("Aborting still rejects with the signal's reason (not a 'PreloadError').", async () => {
            mockControlledXHR();
            const preload = new Preload();
            const controller = new AbortController();
            const reason = new Error("stop");

            const loading = preload.load("ship", "ship.txt", {
                rejectOnError: true,
                signal: controller.signal,
            });
            controller.abort(reason);

            await expect(loading).rejects.toBe(reason);
        });
    });

    describe("timeout", () => {
        test("A file that takes longer than the 'timeout' fails, with an 'error' event that has a 'TimeoutError'.", async () => {
            const requests = mockControlledXHR();
            const preload = new Preload({ timeout: 5000 });
            const errors: PreloadEvents["error"][] = [];
            preload.addEventListener("error", (data) => errors.push(data));

            const loading = preload.load("slow", "slow.txt");
            expect(requests[0].timeout).toBe(5000);

            // what the browser does when the time runs out
            requests[0].status = 0;
            requests[0].trigger("timeout");

            await expect(loading).resolves.toEqual({
                failedIds: ["slow"],
                loadedIds: [],
            });
            expect(errors).toHaveLength(1);
            expect(errors[0].status).toBe(0);
            expect(errors[0].event.type).toBe("timeout");
            expect(errors[0].error).toBeInstanceOf(TimeoutError);
            expect(errors[0].error?.message).toBe(
                "Preload: the file 'slow' took longer than 5000 milliseconds to load."
            );
        });

        test("There's no limit by default, or with a 'timeout' that isn't a positive number (or is longer than a request can wait, about 49.7 days).", () => {
            const requests = mockControlledXHR();
            const timeouts = [undefined, 0, -1, NaN, Infinity, 2 ** 32];

            timeouts.forEach((timeout) => {
                new Preload({ timeout }).load("file", "file.txt");
            });

            expect(requests.map((request) => request.timeout)).toEqual(
                timeouts.map(() => 0)
            );
        });

        test("A fraction of a millisecond is rounded up (so it isn't '0', which is no limit).", () => {
            const requests = mockControlledXHR();

            new Preload({ timeout: 0.5 }).load("file", "file.txt");
            new Preload({ timeout: 1500.2 }).load("file", "file.txt");

            expect(requests.map((request) => request.timeout)).toEqual([
                1, 1501,
            ]);
        });
    });

    describe("decodeAudio", () => {
        test("Decodes the audio files (fetched as an 'ArrayBuffer', for every audio type), and what it gives is the loaded file.", async () => {
            const requests = mockControlledXHR();
            mockURL();
            const audioConstructor = vi.fn();
            window.Audio = audioConstructor as any;

            const decodeAudio = vi.fn(async (data: ArrayBuffer) => ({
                decoded: data.byteLength,
            }));
            const preload = new Preload({ decodeAudio });
            const onFileLoad = vi.fn();
            preload.addEventListener("fileload", onFileLoad);

            const loading = preload.loadManifest([
                { id: "ogg", path: "sound.ogg" },
                { id: "mp3", path: "sound.mp3" },
                { id: "wav", path: "sound.wav" },
            ]);
            expect(requests.map((request) => request.responseType)).toEqual([
                "arraybuffer",
                "arraybuffer",
                "arraybuffer",
            ]);

            const buffers = [1, 2, 3].map((size) => new ArrayBuffer(size));
            requests.forEach((request, index) => {
                request.response = buffers[index];
                request.trigger("load");
            });

            await expect(loading).resolves.toEqual({
                failedIds: [],
                loadedIds: ["ogg", "mp3", "wav"],
            });
            expect(decodeAudio.mock.calls).toEqual(
                buffers.map((buffer) => [buffer])
            );
            expect(preload.getAudio("ogg")).toEqual({ decoded: 1 });
            expect(preload.requireAudio("wav")).toEqual({ decoded: 3 });
            expect(onFileLoad).toHaveBeenCalledWith({
                id: "mp3",
                data: { decoded: 2 },
            });

            // no '<audio>' element, or object url
            expect(audioConstructor).not.toHaveBeenCalled();
            expect(window.URL.createObjectURL).not.toHaveBeenCalled();
        });

        test("Doesn't decode the other files.", async () => {
            const requests = mockControlledXHR();
            const decodeAudio = vi.fn();
            const preload = new Preload({ decodeAudio });

            const loading = preload.loadManifest([
                { id: "text", path: "text.txt" },
                { id: "json", path: "data.json" },
            ]);
            expect(requests.map((request) => request.responseType)).toEqual([
                "text",
                "text",
            ]);
            requests[0].response = "text";
            requests[1].response = "{}";
            requests.forEach((request) => request.trigger("load"));

            await loading;
            expect(decodeAudio).not.toHaveBeenCalled();
            expect(preload.getText("text")).toBe("text");
        });

        test("A decoding that fails fails the file, with the reason in the 'error' event (a promise that rejects, a function that throws, or a reason that isn't an error).", async () => {
            const requests = mockControlledXHR();
            const encodingError = new DOMException(
                "Unable to decode audio data",
                "EncodingError"
            );
            const thrown = new TypeError("not audio");
            const decoders = [
                () => Promise.reject(encodingError),
                () => {
                    throw thrown;
                },
                () => Promise.reject(null), // like old browsers did
            ];
            const errors: (Error | undefined)[] = [];

            for (const [index, decodeAudio] of decoders.entries()) {
                const preload = new Preload({ decodeAudio });
                preload.addEventListener("error", (data) =>
                    errors.push(data.error)
                );

                const loading = preload.load("sound", "sound.mp3");
                requests[index].response = new ArrayBuffer(1);
                requests[index].trigger("load");

                await expect(loading).resolves.toEqual({
                    failedIds: ["sound"],
                    loadedIds: [],
                });
                expect(preload.getAudio("sound")).toBeUndefined();
            }

            expect(errors[0]).toBe(encodingError);
            expect(errors[1]).toBe(thrown);
            expect(errors[2]).toBeInstanceOf(Error);
            expect(errors[2]?.message).toBe("The audio couldn't be decoded.");
            expect(errors[2]?.cause).toBeNull();
        });

        test("A file that is cancelled while it's being decoded isn't kept once it's decoded.", async () => {
            const requests = mockControlledXHR();
            let finishDecoding!: (audio: string) => void;
            const preload = new Preload({
                decodeAudio: () =>
                    new Promise<string>((resolve) => {
                        finishDecoding = resolve;
                    }),
            });
            const controller = new AbortController();
            const onAbort = vi.fn();
            const onFileLoad = vi.fn();
            preload.addEventListener("abort", onAbort);
            preload.addEventListener("fileload", onFileLoad);

            const loading = preload.load("sound", "sound.mp3", {
                signal: controller.signal,
            });
            requests[0].response = new ArrayBuffer(1);
            requests[0].trigger("load");

            controller.abort();
            finishDecoding("decoded");

            await expect(loading).rejects.toThrow(
                expect.objectContaining({ name: "AbortError" })
            );
            await Promise.resolve();
            expect(onAbort).toHaveBeenCalledTimes(1);
            expect(onFileLoad).not.toHaveBeenCalled();
            expect(preload.getAudio("sound")).toBeUndefined();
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
