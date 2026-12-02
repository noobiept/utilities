import { onAbort } from "../async/on_abort.js";
import { EventDispatcher } from "../event_dispatcher/event_dispatcher.js";
import { isBoolean } from "../is_type/is_type.js";

export interface ManifestFile {
    id: string;
    path: string;
    type?: FileInfoType; // if not specified it tries to guess from the file extension
}

export type ManifestData = ManifestFile[];

/**
 * The files of a `load()`/`loadManifest()` call (or of every file that was loading, for the `complete` event) that were loaded, and the ones that failed.
 */
export interface PreloadResult {
    failed_ids: string[];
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
        status: number; // 0 for a network error
        error?: Error; // why a file that was received couldn't be used (parsed/decoded)
    };
    abort: { id: string; event: ProgressEvent };
    progress: number; // from 0 to 100
    fileload: { id: string; data: any };
}

export type PreloadEvent = keyof PreloadEvents;

export interface LoadOptions {
    /** Cancels the files that are still loading (they count as failed, with an `abort` event), and the promise rejects with the signal's reason. */
    signal?: AbortSignal;
}

export interface LoadFileOptions extends LoadOptions {
    type?: FileInfoType; // if not specified it tries to guess from the file extension
}

// supported file types
const FileInfo = {
    image: {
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
        extensions: ["json"],
        responseType: "text", // parsed by us, with the 'json' response type an invalid file comes back as 'null' (the same as a valid file with just 'null')
    },
    text: {
        extensions: ["txt"],
        responseType: "text",
    },
    audio_ogg: {
        extensions: ["ogg", "oga", "opus"],
        responseType: "arraybuffer",
    },
    audio_mp3: {
        extensions: ["mp3"],
        responseType: "arraybuffer",
    },
    // the other audio formats, with the type the server sends
    audio: {
        extensions: ["wav", "m4a", "aac", "flac", "weba"],
        responseType: "blob",
    },
} as const;

export type FileInfoType = keyof typeof FileInfo;

export interface PreloadArgs {
    saveGlobal?: boolean; // save to global 'data' object, or to this object's 'data'
}

// the files loaded with 'saveGlobal', by their id
const DATA = new Map<string, any>();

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
        const type = Object.entries(FileInfo).find(([_, value]) =>
            (value.extensions as unknown as string[]).includes(extension)
        );

        if (type) {
            return type[0] as FileInfoType;
        }
    }

    return "text"; // default to type 'text'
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
 *     const { failed_ids } = await preload.loadManifest( manifest );
 *     const image = preload.get( 'the_id' );
 *
 * `load()` and `loadManifest()` return a promise that resolves once their files are done, with the ids that were loaded and the ones that failed (it doesn't reject when a file fails).
 * They can be cancelled with an `AbortSignal`:
 *
 *     const controller = new AbortController();
 *     preload.loadManifest( manifest, { signal: controller.signal } );
 *     controller.abort(); // the files still loading count as failed, and the promise rejects with the signal's reason
 *
 * File types (from the extension, unless the `type` is given, anything else is loaded as `text`):
 *
 * - `image` (png, jpg, jpeg, gif, webp, avif, svg, bmp, ico) -- an `HTMLImageElement`
 * - `json` (json) -- the parsed value
 * - `text` (txt) -- a string
 * - `audio_ogg` (ogg, oga, opus), `audio_mp3` (mp3), and `audio` (wav, m4a, aac, flac, weba) -- an `HTMLAudioElement`
 *
 * Events (see `PreloadEvents` for the data they send):
 *
 * - `complete` -- every file that was loading is done (from all the calls that were loading at the same time), also for an empty manifest, right after the call
 * - `error` -- a file failed to load: a network error where the `status` is 0, an HTTP error status, or a file that couldn't be parsed/decoded with the reason in `error`
 * - `abort` -- a file was cancelled
 * - `progress` -- the percentage of the files that are loading
 * - `fileload` -- a file was loaded
 */
export class Preload extends EventDispatcher<PreloadEvents> {
    private _save_global: boolean;
    private _data = new Map<string, any>();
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
        return DATA.get(id);
    }

    constructor(args: PreloadArgs = {}) {
        super();

        this._save_global = isBoolean(args.saveGlobal)
            ? args.saveGlobal
            : false;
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
        const data = {
            failed_ids: this._failed_ids,
            loaded_ids: this._loaded_ids,
        };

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
     * @param options The `type` of the file (if not provided then it's determined from the file extension), and a `signal` to cancel it.
     * @return Resolves once the file is done, with its id in `loaded_ids` or `failed_ids`. It rejects if the path isn't a valid url, or the type isn't one of the supported ones (then nothing is loaded), or with the signal's reason when it's aborted.
     */
    load(id: string, path: string, options: LoadFileOptions = {}) {
        return this.loadManifest([{ id, path, type: options.type }], options);
    }

    /**
     * Load several files.
     * With an empty manifest the `complete` event is still dispatched (right after this call, unless other files are loading, then it's dispatched with them).
     *
     * @param manifest The files to load.
     * @param options A `signal` to cancel the files that are still loading.
     * @return Resolves once all the files are done, with the ids that were loaded and the ones that failed. It rejects if a path isn't a valid url, or a type isn't one of the supported ones (then none of the files is loaded), or with the signal's reason when it's aborted.
     */
    loadManifest(
        manifest: ManifestData,
        options: LoadOptions = {}
    ): Promise<PreloadResult> {
        const { signal } = options;

        // a throw in here rejects the promise
        return new Promise((resolve, reject) => {
            if (signal?.aborted) {
                reject(signal.reason);
                return;
            }

            const result: PreloadResult = { failed_ids: [], loaded_ids: [] };
            let remaining = manifest.length;

            const done = (id: string, loaded: boolean) => {
                (loaded ? result.loaded_ids : result.failed_ids).push(id);
                remaining--;

                if (remaining === 0) {
                    stopListening();
                    resolve(result);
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
                    stopListening();
                    resolve(result);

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

        const request = new XMLHttpRequest();

        // throws when the path isn't a valid url
        request.open("get", path, true);
        request.responseType = FileInfo[type].responseType;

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
                this._store.set(id, data);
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

            switch (type) {
                case "image":
                    loadImage(response, succeed, onError);
                    break;

                case "json":
                    loadJson(response, succeed, onError);
                    break;

                case "audio_mp3":
                    loadAudio(
                        new Blob([response], { type: "audio/mpeg" }),
                        succeed,
                        onError
                    );
                    break;

                case "audio_ogg":
                    loadAudio(
                        new Blob([response], { type: "audio/ogg" }),
                        succeed,
                        onError
                    );
                    break;

                case "audio":
                    loadAudio(response, succeed, onError);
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
     * Get a previously loaded file.
     *
     * @return The loaded file (`undefined` if there's none with that id).
     */
    get<T = any>(id: string): T | undefined {
        return this._store.get(id);
    }

    /**
     * Remove a loaded file (from this object, or from the global data with the `saveGlobal` option), so it can be garbage collected.
     * The object url that an audio plays from is revoked as well, so it can't be played anymore.
     *
     * @return If there was a file with that id.
     */
    unload(id: string) {
        const store = this._store;

        if (!store.has(id)) {
            return false;
        }

        const data = store.get(id);
        const objectUrl = AUDIO_URLS.get(data);

        store.delete(id);

        if (objectUrl) {
            AUDIO_URLS.delete(data);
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
