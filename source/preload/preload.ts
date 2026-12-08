import { TimeoutError } from "../async/async.js";
import { onAbort } from "../async/on_abort.js";
import { EventDispatcher } from "../event_dispatcher/event_dispatcher.js";
import { isBoolean } from "../is_type/is_type.js";

export interface ManifestFile {
    id: string;
    path: string;
    type?: FileInfoType; // if not specified it tries to guess from the file extension
    /** The file can fail without failing the promise, with the `rejectOnError` option (like a game's music, which it can run without). */
    optional?: boolean;
}

export type ManifestData = ManifestFile[];

/**
 * The files of a `load()`/`loadManifest()` call (or of every file that was loading, for the `complete` event) that were loaded, and the ones that failed.
 */
export interface PreloadResult {
    /** The ids of the files that failed. */
    failedIds: string[];
    /** The ids of the files that were loaded. */
    loadedIds: string[];
    /** @deprecated Use `failedIds`, it's the same list (this one is removed in v10). */
    failed_ids: string[];
    /** @deprecated Use `loadedIds`, it's the same list (this one is removed in v10). */
    loaded_ids: string[];
}

/**
 * The events of `Preload`, with the data they send to the listeners.
 */
export interface PreloadEvents {
    complete: PreloadResult; // every file that was loading is done (also for an empty manifest, right after the call)
    error: {
        id: string;
        event: ProgressEvent;
        status: number; // 0 for a network error, or a file that took longer than the 'timeout'
        error?: Error; // why a file that was received couldn't be used (parsed/decoded), or a 'TimeoutError' when it took longer than the 'timeout'
    };
    abort: { id: string; event: ProgressEvent };
    progress: number; // from 0 to 100
    fileload: { id: string; data: any };
}

export type PreloadEvent = keyof PreloadEvents;

export interface LoadOptions {
    /** Cancels the files that are still loading (they count as failed, with an `abort` event), and the promise rejects with the signal's reason. */
    signal?: AbortSignal;
    /** Rejects with a `PreloadError` when a file that isn't `optional` failed (once all the files are done), instead of resolving with it in `failedIds`. So awaiting it is enough to know that the files are there. */
    rejectOnError?: boolean;
}

export interface LoadFileOptions extends LoadOptions {
    type?: FileInfoType; // if not specified it tries to guess from the file extension
}

/**
 * The type of a file, which says how it's loaded (see `Preload`): `"image"`, `"json"`, `"text"`, or one of the audio types (`"audioOgg"`, `"audioMp3"`, or `"audio"`).
 * `"audio_ogg"` and `"audio_mp3"` are the old names of `"audioOgg"` and `"audioMp3"` (deprecated, they're no longer accepted in v10).
 */
export type FileInfoType =
    | "image"
    | "json"
    | "text"
    | "audioOgg"
    | "audioMp3"
    | "audio"
    | "audio_ogg"
    | "audio_mp3";

/**
 * What a loaded file is, which the typed getters check (`getImage()`, ...).
 */
type FileKind = "image" | "json" | "text" | "audio";

interface FileTypeInfo {
    kind: FileKind;
    extensions: readonly string[];
    responseType: XMLHttpRequestResponseType;
    mimeType?: string; // the type of an audio file (for its '<audio>' element), instead of the one the server sent
}

const OGG: FileTypeInfo = {
    kind: "audio",
    extensions: ["ogg", "oga", "opus"],
    responseType: "arraybuffer",
    mimeType: "audio/ogg",
};

const MP3: FileTypeInfo = {
    kind: "audio",
    extensions: ["mp3"],
    responseType: "arraybuffer",
    mimeType: "audio/mpeg",
};

// supported file types
const FileInfo: Record<FileInfoType, FileTypeInfo> = {
    image: {
        kind: "image",
        extensions: [
            "png",
            "jpg",
            "jpeg",
            "gif",
            "webp",
            "avif",
            "svg",
            "bmp",
            "ico",
        ],
        responseType: "blob",
    },
    json: {
        kind: "json",
        extensions: ["json"],
        responseType: "text", // parsed by us, with the 'json' response type an invalid file comes back as 'null' (the same as a valid file with just 'null')
    },
    text: {
        kind: "text",
        extensions: ["txt"],
        responseType: "text",
    },
    audioOgg: OGG,
    audioMp3: MP3,
    // the other audio formats, with the type the server sends
    audio: {
        kind: "audio",
        extensions: ["wav", "m4a", "aac", "flac", "weba"],
        responseType: "blob",
    },
    // the old names of 'audioOgg' and 'audioMp3' (deprecated), which aren't guessed from the extension
    audio_ogg: { ...OGG, extensions: [] },
    audio_mp3: { ...MP3, extensions: [] },
};

// how an error names what is missing, for each kind of file
const KIND_NAMES: Record<FileKind, string> = {
    image: "image",
    json: "json file",
    text: "text file",
    audio: "audio file",
};

/**
 * A loaded file, and what it is.
 */
interface LoadedFile {
    kind: FileKind;
    data: any;
}

export interface PreloadArgs<Audio = HTMLAudioElement> {
    saveGlobal?: boolean; // save to global 'data' object, or to this object's 'data'
    /** How long a file can take to load, in milliseconds (no limit by default). One that takes longer fails, with an `error` event that has a `TimeoutError`. */
    timeout?: number;
    /**
     * Decodes the audio files, instead of loading them in an `<audio>` element: it gets the file's data, and what it returns (or what the promise it returns resolves with) is the loaded file.
     * A decoding that fails (a promise that rejects, or a function that throws) fails the file, with the reason in the `error` event.
     *
     * For Web Audio, `(data) => context.decodeAudioData(data)` gives an `AudioBuffer` for each audio file.
     */
    decodeAudio?: (data: ArrayBuffer) => PromiseLike<Audio> | Audio;
}

// the files loaded with 'saveGlobal', by their id
const DATA = new Map<string, LoadedFile>();

// the object url that each audio element plays from (revoked when the audio is unloaded)
const AUDIO_URLS = new WeakMap<object, string>();

/**
 * Determine the type of a file based on its extension. If it can't figure it out it defaults to type 'text'.
 *
 * @param file The file name.
 * @return The file type.
 */
function getType(file: string): FileInfoType {
    // only from the file name (without the url's query/hash), and case insensitive (so 'image.PNG?v=2' is a 'png')
    const fileName = file.split(/[?#]/)[0].split("/").pop() ?? "";
    const extension = fileName.split(".").pop()?.toLowerCase();

    if (extension) {
        const type = (Object.keys(FileInfo) as FileInfoType[]).find((name) =>
            FileInfo[name].extensions.includes(extension)
        );

        if (type) {
            return type;
        }
    }

    return "text"; // default to type 'text'
}

/**
 * A result, with the lists under their old names as well (not enumerable, so the result is shown, compared, and serialized with the new ones).
 */
function createResult(
    failedIds: string[] = [],
    loadedIds: string[] = []
): PreloadResult {
    return Object.defineProperties(
        { failedIds, loadedIds },
        {
            failed_ids: {
                value: failedIds,
                writable: true,
                configurable: true,
            },
            loaded_ids: {
                value: loadedIds,
                writable: true,
                configurable: true,
            },
        }
    ) as PreloadResult;
}

/**
 * The data of a loaded file, when it's of that kind (`undefined` otherwise, or when there's none).
 */
function fileOfKind(
    store: Map<string, LoadedFile>,
    id: string,
    kind: FileKind
) {
    const file = store.get(id);

    return file?.kind === kind ? file.data : undefined;
}

/**
 * The data of a loaded file of that kind.
 *
 * @throws An error that names the id, when there's none.
 */
function requireFile(
    store: Map<string, LoadedFile>,
    id: string,
    kind: FileKind
) {
    const file = store.get(id);

    if (file?.kind !== kind) {
        throw new Error(
            `Preload: there's no ${KIND_NAMES[kind]} loaded with the id '${id}'.`
        );
    }

    return file.data;
}

/**
 * The error that `load()`/`loadManifest()` reject with when a file that isn't `optional` failed, with the `rejectOnError` option.
 */
export class PreloadError extends Error {
    /** The ids of the files that failed, and aren't optional. */
    readonly failedIds: string[];
    /** The files of the call that were loaded, and the ones that failed (optional or not). */
    readonly result: PreloadResult;

    constructor(failedIds: string[], result: PreloadResult) {
        super(
            `Preload: couldn't load ${failedIds.map((id) => `'${id}'`).join(", ")}.`
        );
        this.name = "PreloadError";
        this.failedIds = failedIds;
        this.result = result;
    }
}

/**
 * A file that is being loaded.
 */
interface FileLoad {
    send: () => void;
    abort: () => void; // cancel it, if it's still loading
}

/**
 * Basic Usage:
 *     import { Preload } from '@drk4/utilities';
 *
 *     const preload = new Preload();
 *
 *     preload.addEventListener('progress', (progress) => {
 *         console.log( `${progress}%` );
 *     });
 *
 *     const manifest = [
 *             { id: 'the_id', path: 'path_to_file.png' },          // try to determine the type from the extension
 *             { id: 'other', path: 'other_path', type: 'json' }    // or just specify it directly
 *         ];
 *     const { failedIds } = await preload.loadManifest( manifest );
 *     const image = preload.getImage( 'the_id' );
 *
 * `load()` and `loadManifest()` return a promise that resolves once their files are done, with the ids that were loaded and the ones that failed (it doesn't reject when a file fails).
 * With the `rejectOnError` option, it rejects with a `PreloadError` when a file that isn't `optional` failed instead, so awaiting it is enough to know that the files are there:
 *
 *     try {
 *         await preload.loadManifest( [
 *             { id: 'ship', path: 'ship.png' },
 *             { id: 'music', path: 'music.ogg', optional: true }, // the game can run without it
 *         ], { rejectOnError: true } );
 *     } catch ( error ) {
 *         // 'error.failedIds' has the files that failed (and aren't optional)
 *     }
 *
 *     const ship = preload.requireImage( 'ship' );
 *     const music = preload.getAudio( 'music' ); // 'undefined' when it failed
 *
 * They can be cancelled with an `AbortSignal`:
 *
 *     const controller = new AbortController();
 *     preload.loadManifest( manifest, { signal: controller.signal } );
 *     controller.abort(); // the files still loading count as failed, and the promise rejects with the signal's reason
 *
 * The loaded files are typed with `getImage()`, `getAudio()`, `getText()`, and `getJson()`, which are `undefined` when there's no file of that type with the id.
 * For the files that can't be missing, `requireImage()`, `requireAudio()`, `requireText()`, and `requireJson()` throw an error that names the id instead.
 * `get()` returns any file.
 *
 * File types (from the extension, unless the `type` is given, anything else is loaded as `text`):
 *
 * - `image` (png, jpg, jpeg, gif, webp, avif, svg, bmp, ico) -- an `HTMLImageElement`
 * - `json` (json) -- the parsed value
 * - `text` (txt) -- a string
 * - `audioOgg` (ogg, oga, opus), `audioMp3` (mp3), and `audio` (wav, m4a, aac, flac, weba) -- an `HTMLAudioElement`, or what the `decodeAudio` option gives
 *
 * To play the audio with Web Audio, decode it with the `decodeAudio` option:
 *
 *     const context = new AudioContext();
 *     const preload = new Preload({ decodeAudio: (data) => context.decodeAudioData(data) });
 *
 *     await preload.load( 'music', 'music.ogg' );
 *     const music = preload.getAudio( 'music' ); // an 'AudioBuffer'
 *
 * Events (see `PreloadEvents` for the data they send):
 *
 * - `complete` -- every file that was loading is done (from all the calls that were loading at the same time), also for an empty manifest, right after the call
 * - `error` -- a file failed to load: a network error where the `status` is 0, an HTTP error status, a file that couldn't be parsed/decoded with the reason in `error`, or a file that took longer than the `timeout` with a `TimeoutError` in `error`
 * - `abort` -- a file was cancelled
 * - `progress` -- the percentage of the files that are loading
 * - `fileload` -- a file was loaded
 */
export class Preload<
    Audio = HTMLAudioElement,
> extends EventDispatcher<PreloadEvents> {
    private _save_global: boolean;
    private _timeout: number; // for the requests, '0' is no limit
    private _decode_audio?: (data: ArrayBuffer) => PromiseLike<Audio> | Audio;
    private _data = new Map<string, LoadedFile>();
    private _total_items = 0;
    private _loaded_items = 0;
    private _failed_ids: string[] = []; // list of the ids that failed to load
    private _loaded_ids: string[] = []; // list of the ids that were successfully loaded
    private _file_progress = new Map<string, number>(); // loaded fraction (0 to 1) of each file that is still in flight

    /**
     * Get a file that was loaded with the `saveGlobal` option.
     *
     * @param id The id of the file.
     * @return The loaded file (`undefined` if there's none with that id).
     */
    static get<T = any>(id: string): T | undefined {
        return DATA.get(id)?.data;
    }

    /**
     * Like `getImage()`, for a file that was loaded with the `saveGlobal` option.
     */
    static getImage(id: string): HTMLImageElement | undefined {
        return fileOfKind(DATA, id, "image");
    }

    /**
     * Like `getAudio()`, for a file that was loaded with the `saveGlobal` option (the type is what the `decodeAudio` option gives, when it's used).
     */
    static getAudio<T = HTMLAudioElement>(id: string): T | undefined {
        return fileOfKind(DATA, id, "audio");
    }

    /**
     * Like `getText()`, for a file that was loaded with the `saveGlobal` option.
     */
    static getText(id: string): string | undefined {
        return fileOfKind(DATA, id, "text");
    }

    /**
     * Like `getJson()`, for a file that was loaded with the `saveGlobal` option.
     */
    static getJson<T = unknown>(id: string): T | undefined {
        return fileOfKind(DATA, id, "json");
    }

    /**
     * Like `requireImage()`, for a file that was loaded with the `saveGlobal` option.
     */
    static requireImage(id: string): HTMLImageElement {
        return requireFile(DATA, id, "image");
    }

    /**
     * Like `requireAudio()`, for a file that was loaded with the `saveGlobal` option (the type is what the `decodeAudio` option gives, when it's used).
     */
    static requireAudio<T = HTMLAudioElement>(id: string): T {
        return requireFile(DATA, id, "audio");
    }

    /**
     * Like `requireText()`, for a file that was loaded with the `saveGlobal` option.
     */
    static requireText(id: string): string {
        return requireFile(DATA, id, "text");
    }

    /**
     * Like `requireJson()`, for a file that was loaded with the `saveGlobal` option.
     */
    static requireJson<T = unknown>(id: string): T {
        return requireFile(DATA, id, "json");
    }

    constructor(args: PreloadArgs<Audio> = {}) {
        super();

        const { timeout, decodeAudio } = args;

        this._save_global = isBoolean(args.saveGlobal)
            ? args.saveGlobal
            : false;
        // a whole number of milliseconds for the request (rounded up, so a fraction isn't '0'), which can't be longer than about 49.7 days (a longer one, like 'Infinity', is no limit)
        this._timeout =
            timeout !== undefined && timeout > 0 && timeout < 2 ** 32
                ? Math.ceil(timeout)
                : 0;
        this._decode_audio =
            typeof decodeAudio === "function" ? decodeAudio : undefined;
    }

    /**
     * Where the loaded files are kept (the global data with the `saveGlobal` option).
     */
    private get _store() {
        return this._save_global ? DATA : this._data;
    }

    /**
     * Count a file that is done, and dispatch the `complete` event once all of them are.
     */
    private _count(id: string, loaded: boolean) {
        this._file_progress.delete(id);
        this._loaded_items++;
        (loaded ? this._loaded_ids : this._failed_ids).push(id);

        if (this._loaded_items >= this._total_items) {
            this._loading_complete();
        }
    }

    /**
     * All the elements were dealt with. Dispatch the `complete` event with a list of the loaded ids, and another list with the ids that failed to load as well.
     */
    private _loading_complete() {
        const data = createResult(this._failed_ids, this._loaded_ids);

        // reset before dispatching (so the listeners can load more files), with new arrays since the listeners can hold on to the old ones
        this._failed_ids = [];
        this._loaded_ids = [];
        this._loaded_items = 0;
        this._total_items = 0;
        this._file_progress.clear();

        this.dispatchEvent("complete", data);
    }

    /**
     * Dispatch the current progress percentage.
     *
     * @param event The event that was triggered.
     * @param id The id of the file the event refers to.
     */
    private _on_progress(event: ProgressEvent, id: string) {
        if (event.lengthComputable) {
            this._file_progress.set(id, event.loaded / event.total);
        }

        // count every file that is still in flight by its loaded fraction (several files can be loading in parallel)
        let inFlight = 0;
        this._file_progress.forEach((fraction) => {
            inFlight += fraction;
        });

        const progress = Math.round(
            ((this._loaded_items + inFlight) / this._total_items) * 100
        );

        this.dispatchEvent("progress", progress);
    }

    /**
     * Load a file.
     *
     * @param id The id to be used later on to get the element.
     * @param path Path to the file.
     * @param options The `type` of the file (if not provided then it's determined from the file extension), a `signal` to cancel it, and `rejectOnError` to reject when it fails.
     * @return Resolves once the file is done, with its id in `loadedIds` or `failedIds` (or rejects with a `PreloadError` when it failed, with the `rejectOnError` option). It rejects if the path isn't a valid url, or the type isn't one of the supported ones (then nothing is loaded), or with the signal's reason when it's aborted.
     */
    load(id: string, path: string, options: LoadFileOptions = {}) {
        // a string is the type, like in v8 (from JavaScript, regression: it was ignored, so the type came from the extension instead)
        const fileOptions: LoadFileOptions =
            typeof options === "string" ? { type: options } : options;

        return this.loadManifest(
            [{ id, path, type: fileOptions.type }],
            fileOptions
        );
    }

    /**
     * Load several files.
     * With an empty manifest the `complete` event is still dispatched (right after this call, unless other files are loading, then it's dispatched with them).
     *
     * @param manifest The files to load.
     * @param options A `signal` to cancel the files that are still loading, and `rejectOnError` to reject when a file that isn't `optional` fails.
     * @return Resolves once all the files are done, with the ids that were loaded and the ones that failed (or rejects with a `PreloadError` when a file that isn't `optional` failed, with the `rejectOnError` option). It rejects if a path isn't a valid url, or a type isn't one of the supported ones (then none of the files is loaded), or with the signal's reason when it's aborted.
     */
    loadManifest(
        manifest: ManifestData,
        options: LoadOptions = {}
    ): Promise<PreloadResult> {
        const { signal, rejectOnError = false } = options;

        // a throw in here rejects the promise
        return new Promise((resolve, reject) => {
            if (signal?.aborted) {
                reject(signal.reason);
                return;
            }

            const result = createResult();
            let remaining = manifest.length;

            // the files that can't fail (with the 'rejectOnError' option)
            const required = new Set(
                rejectOnError
                    ? manifest
                          .filter((file) => file.optional !== true)
                          .map((file) => file.id)
                    : []
            );

            const settle = () => {
                stopListening();

                const failed = result.failedIds.filter((id) =>
                    required.has(id)
                );

                if (failed.length > 0) {
                    reject(new PreloadError(failed, result));
                } else {
                    resolve(result);
                }
            };

            const done = (id: string, loaded: boolean) => {
                (loaded ? result.loadedIds : result.failedIds).push(id);
                remaining--;

                if (remaining === 0) {
                    settle();
                }
            };

            // set up all the requests before sending any, so an invalid file throws without leaving the others behind, or being counted (regression: the 'complete' event never came)
            const files = manifest.map((info) =>
                this._create_request(info, done)
            );

            // rejects first, so the promise has the signal's reason (and not the result of the files it cancels)
            const stopListening = onAbort(signal, (reason) => {
                reject(reason);
                files.forEach((file) => file.abort());
            });

            if (files.length === 0) {
                // a microtask, so it comes after this call (like with the files), and with the files that started loading right after it (regression: it never came)
                queueMicrotask(() => {
                    settle();

                    if (this._total_items === 0) {
                        this._loading_complete();
                    }
                });
                return;
            }

            // all the files are counted before any is sent, so the 'complete' event comes after the last one
            this._total_items += files.length;
            files.forEach((file) => file.send());
        });
    }

    /**
     * Set up the request that loads a file (without sending it).
     *
     * @param onDone Called once the file is done (loaded, or failed).
     * @throws If the path isn't a valid url, or the type isn't one of the supported ones.
     */
    private _create_request(
        { id, path, type: typeId }: ManifestFile,
        onDone: (id: string, loaded: boolean) => void
    ): FileLoad {
        const type = typeId ?? getType(path);

        if (!Object.hasOwn(FileInfo, type)) {
            throw new TypeError(
                `Preload: unknown file type '${type}' (of the file '${id}').`
            );
        }

        const { kind, responseType, mimeType } = FileInfo[type];
        const decodeAudio = kind === "audio" ? this._decode_audio : undefined;
        const request = new XMLHttpRequest();

        // throws when the path isn't a valid url
        request.open("get", path, true);
        // the data of the file as it is, for the audio that is decoded
        request.responseType = decodeAudio ? "arraybuffer" : responseType;
        request.timeout = this._timeout;

        // a file is done only once (a file that is cancelled while it's being decoded ignores the result)
        let done = false;

        const finish = (loaded: boolean, dispatch: () => void) => {
            if (done) {
                return false;
            }
            done = true;

            dispatch();
            this._count(id, loaded);
            onDone(id, loaded);
            return true;
        };

        const succeed = (data: any) =>
            finish(true, () => {
                this._store.set(id, { kind, data });
                this.dispatchEvent("fileload", { id, data });
            });

        const fail = (event: ProgressEvent, error?: Error) =>
            finish(false, () => {
                this.dispatchEvent("error", {
                    id,
                    event,
                    status: request.status,
                    error,
                });
            });

        const abort = (event: ProgressEvent) =>
            finish(false, () => {
                this.dispatchEvent("abort", { id, event });
            });

        // add the request events
        request.addEventListener("error", (event) => {
            fail(event);
        });
        request.addEventListener("timeout", (event) => {
            fail(
                event,
                new TimeoutError(
                    `Preload: the file '${id}' took longer than ${this._timeout} milliseconds to load.`
                )
            );
        });
        request.addEventListener("abort", (event) => {
            abort(event);
        });
        request.addEventListener("progress", (event) => {
            if (!done) {
                this._on_progress(event, id);
            }
        });
        request.addEventListener("load", (event) => {
            const status = request.status;

            // accept any 2xx status, plus 304 from cache and 0 for the 'file://' protocol
            const success =
                (status >= 200 && status < 300) ||
                status === 304 ||
                status === 0;

            if (!success) {
                fail(event);
                return;
            }

            // the request is done, but the file can still fail (when it can't be parsed/decoded)
            const onError = (error: Error) => fail(event, error);
            const response = request.response;

            switch (kind) {
                case "image":
                    loadImage(response, succeed, onError);
                    break;

                case "json":
                    loadJson(response, succeed, onError);
                    break;

                case "audio":
                    if (decodeAudio) {
                        decode(decodeAudio, response, succeed, onError);
                    } else {
                        loadAudio(
                            mimeType
                                ? new Blob([response], { type: mimeType })
                                : response,
                            succeed,
                            onError
                        );
                    }
                    break;

                default:
                    succeed(response);
                    break;
            }
        });

        return {
            send: () => request.send(),
            abort: () => {
                if (done) {
                    return;
                }

                // the request dispatches its 'abort' event right away (unless it's done already)
                if (request.readyState !== XMLHttpRequest.DONE) {
                    request.abort();
                }

                // the file was received and is being decoded
                abort(new ProgressEvent("abort"));
            },
        };
    }

    /**
     * Get a previously loaded file (of any type, see `getImage()`, `getAudio()`, `getText()`, and `getJson()` for the typed ones).
     *
     * @return The loaded file (`undefined` if there's none with that id).
     */
    get<T = any>(id: string): T | undefined {
        return this._store.get(id)?.data;
    }

    /**
     * Get a loaded image.
     *
     * @return The image (`undefined` if there's none with that id: it wasn't loaded, it failed, or the file isn't an image).
     */
    getImage(id: string): HTMLImageElement | undefined {
        return fileOfKind(this._store, id, "image");
    }

    /**
     * Get a loaded audio file: an `HTMLAudioElement`, or what the `decodeAudio` option gives (like an `AudioBuffer`).
     *
     * @return The audio (`undefined` if there's none with that id: it wasn't loaded, it failed, or the file isn't an audio file).
     */
    getAudio(id: string): Audio | undefined {
        return fileOfKind(this._store, id, "audio");
    }

    /**
     * Get a loaded text file.
     *
     * @return The text (`undefined` if there's none with that id: it wasn't loaded, it failed, or the file isn't a text file).
     */
    getText(id: string): string | undefined {
        return fileOfKind(this._store, id, "text");
    }

    /**
     * Get a loaded json file (the parsed value, which isn't checked against `T`).
     *
     * @return The value (`undefined` if there's none with that id: it wasn't loaded, it failed, or the file isn't a json file).
     */
    getJson<T = unknown>(id: string): T | undefined {
        return fileOfKind(this._store, id, "json");
    }

    /**
     * Get a loaded image that can't be missing (instead of `getImage()` with a `!`).
     *
     * @throws An error that names the id, when there's no image with it (once the files of a `loadManifest()` with `rejectOnError` are loaded, that's a wrong id).
     */
    requireImage(id: string): HTMLImageElement {
        return requireFile(this._store, id, "image");
    }

    /**
     * Get a loaded audio file that can't be missing (an `HTMLAudioElement`, or what the `decodeAudio` option gives).
     *
     * @throws An error that names the id, when there's no audio file with it.
     */
    requireAudio(id: string): Audio {
        return requireFile(this._store, id, "audio");
    }

    /**
     * Get a loaded text file that can't be missing.
     *
     * @throws An error that names the id, when there's no text file with it.
     */
    requireText(id: string): string {
        return requireFile(this._store, id, "text");
    }

    /**
     * Get a loaded json file that can't be missing (the parsed value, which isn't checked against `T`).
     *
     * @throws An error that names the id, when there's no json file with it.
     */
    requireJson<T = unknown>(id: string): T {
        return requireFile(this._store, id, "json");
    }

    /**
     * Remove a loaded file (from this object, or from the global data with the `saveGlobal` option), so it can be garbage collected.
     * The object url that an audio plays from is revoked as well, so it can't be played anymore.
     *
     * @return If there was a file with that id.
     */
    unload(id: string) {
        const store = this._store;
        const file = store.get(id);

        if (!file) {
            return false;
        }

        const objectUrl = AUDIO_URLS.get(file.data);

        store.delete(id);

        if (objectUrl) {
            AUDIO_URLS.delete(file.data);
            URL.revokeObjectURL(objectUrl);
        }

        return true;
    }
}

/**
 * Load an audio resource.
 *
 * @param onLoad Returns `false` when the file was cancelled in the meantime (and the audio isn't used).
 */
function loadAudio(
    blob: Blob,
    onLoad: (audio: HTMLAudioElement) => boolean,
    onError: (error: Error) => void
) {
    // the object url needs to outlive this function — the audio element keeps streaming from it (on replay/seek), so it's only revoked on error, or when the audio is unloaded
    const objectUrl = URL.createObjectURL(blob);
    const audio = new Audio();

    // 'canplay' fires again later on (after seeking for example), so only react to the first event (a later error isn't a failed load either)
    const done = () => {
        audio.oncanplay = null;
        audio.onerror = null;
    };

    audio.oncanplay = () => {
        done();
        AUDIO_URLS.set(audio, objectUrl);

        if (!onLoad(audio)) {
            AUDIO_URLS.delete(audio);
            URL.revokeObjectURL(objectUrl);
        }
    };
    audio.onerror = () => {
        done();
        URL.revokeObjectURL(objectUrl);
        onError(new Error("The audio couldn't be decoded."));
    };
    audio.src = objectUrl;

    audio.load();
}

/**
 * Decode an audio resource with the `decodeAudio` option.
 */
function decode<Audio>(
    decodeAudio: (data: ArrayBuffer) => PromiseLike<Audio> | Audio,
    data: ArrayBuffer,
    onLoad: (audio: Audio) => void,
    onError: (error: Error) => void
) {
    // a function that throws fails the file as well
    new Promise<Audio>((resolve) => resolve(decodeAudio(data))).then(
        onLoad,
        (error: unknown) => {
            // ('decodeAudioData()' rejects with a 'DOMException', which isn't an 'Error' everywhere, like in jsdom)
            onError(
                error instanceof Error || error instanceof DOMException
                    ? error
                    : new Error("The audio couldn't be decoded.", {
                          cause: error,
                      })
            );
        }
    );
}

/**
 * Load a json resource.
 */
function loadJson(
    response: string,
    onLoad: (data: any) => void,
    onError: (error: Error) => void
) {
    let data;

    try {
        data = JSON.parse(response);
    } catch (error) {
        onError(error as Error);
        return;
    }

    onLoad(data);
}

/**
 * Load an image resource.
 */
function loadImage(
    response: Blob,
    onLoad: (image: HTMLImageElement) => void,
    onError: (error: Error) => void
) {
    const image = new Image();
    const objectUrl = URL.createObjectURL(response);

    // once the image is decoded the object url is no longer needed, revoke it so the blob can be garbage collected
    image.onload = () => {
        URL.revokeObjectURL(objectUrl);
        onLoad(image);
    };
    image.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        onError(new Error("The image couldn't be decoded."));
    };
    image.src = objectUrl;
}
