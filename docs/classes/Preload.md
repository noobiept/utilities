[**Utilities**](../README.md)

***

[Utilities](../README.md) / Preload

# Class: Preload

Defined in: [source/preload/preload.ts:122](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/preload/preload.ts#L122)

Basic Usage:
    import { Preload } from '@drk4/utilities';

    const preload = new Preload();

    preload.addEventListener('complete', (loaded) => {
        console.log( loaded.loaded_ids );
        const image = preload.get( 'the_id' );
    });

    const manifest = [
            { id: 'the_id', path: 'path_to_file.png' },          // try to determine the type from the extension
            { id: 'other', path: 'other_path', type: 'json' }    // or just specify it directly
        ];
    preload.loadManifest( manifest );

File types (from the extension, unless the `type` is given, anything else is loaded as `text`):

- `image` (png, jpg, jpeg, gif, webp, avif, svg, bmp, ico) -- an `HTMLImageElement`
- `json` (json) -- the parsed value
- `text` (txt) -- a string
- `audio_ogg` (ogg, oga, opus), `audio_mp3` (mp3), and `audio` (wav, m4a, aac, flac, weba) -- an `HTMLAudioElement`

Events:

- `complete` -- `listener( data: { failed_ids: string[]; loaded_ids: string[]; } );` (also for an empty manifest, right after the call)
- `error` -- `listener( data: { id: string; event: ProgressEvent; status: number; error?: Error; } );` (any file that failed to load: a network error where the `status` is 0, an HTTP error status, or a file that couldn't be parsed/decoded with the reason in `error`)
- `abort` -- `listener( data: { id: string; event; } );`
- `progress` -- `listener( progress: number );`
- `fileload` -- `listener( data: { id: string; data: Object; } );`

## Extends

- [`EventDispatcher`](EventDispatcher.md)\<[`PreloadEvent`](../type-aliases/PreloadEvent.md)\>

## Constructors

### Constructor

> **new Preload**(`args?`): `Preload`

Defined in: [source/preload/preload.ts:141](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/preload/preload.ts#L141)

#### Parameters

##### args?

[`PreloadArgs`](../interfaces/PreloadArgs.md) = `{}`

#### Returns

`Preload`

#### Overrides

[`EventDispatcher`](EventDispatcher.md).[`constructor`](EventDispatcher.md#constructor)

## Methods

### addEventListener()

> **addEventListener**(`type`, `listener`): `boolean`

Defined in: [source/event\_dispatcher/event\_dispatcher.ts:41](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/event_dispatcher/event_dispatcher.ts#L41)

'listener' will receive a 'data' argument when its called.
What 'data' is, depends on the event type.

#### Parameters

##### type

[`PreloadEvent`](../type-aliases/PreloadEvent.md)

Type of the event.

##### listener

(`data`) => `void`

A function to be called when the event is dispatched.

#### Returns

`boolean`

If it was successfully added.

#### Inherited from

[`EventDispatcher`](EventDispatcher.md).[`addEventListener`](EventDispatcher.md#addeventlistener)

***

### dispatchEvent()

> **dispatchEvent**(`type`, `data?`): `void`

Defined in: [source/event\_dispatcher/event\_dispatcher.ts:103](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/event_dispatcher/event_dispatcher.ts#L103)

Dispatches an event, which will trigger the listeners of that event (in the order they were added).
Like with the DOM events, a listener added during the dispatch is only called on the next one, and a listener removed during the dispatch isn't called.

#### Parameters

##### type

[`PreloadEvent`](../type-aliases/PreloadEvent.md)

Type of the event to dispatch.

##### data?

`any`

Data to be sent to every listener.

#### Returns

`void`

#### Inherited from

[`EventDispatcher`](EventDispatcher.md).[`dispatchEvent`](EventDispatcher.md#dispatchevent)

***

### get()

> **get**(`id`): `any`

Defined in: [source/preload/preload.ts:409](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/preload/preload.ts#L409)

Get a previously loaded file.

#### Parameters

##### id

`string`

#### Returns

`any`

***

### hasListeners()

> **hasListeners**(`type`): `boolean`

Defined in: [source/event\_dispatcher/event\_dispatcher.ts:122](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/event_dispatcher/event_dispatcher.ts#L122)

Check if there are listeners to a particular event type.

#### Parameters

##### type

[`PreloadEvent`](../type-aliases/PreloadEvent.md)

The event type to check.

#### Returns

`boolean`

If there are listeners or not.

#### Inherited from

[`EventDispatcher`](EventDispatcher.md).[`hasListeners`](EventDispatcher.md#haslisteners)

***

### load()

> **load**(`id`, `path`, `typeId?`): `void`

Defined in: [source/preload/preload.ts:279](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/preload/preload.ts#L279)

Load a file.

#### Parameters

##### id

`string`

The id to be used later on to get the element.

##### path

`string`

Path to the file.

##### typeId?

`"image"` \| `"audio"` \| `"text"` \| `"json"` \| `"audio_ogg"` \| `"audio_mp3"`

Type of the file to load. If not provided then it will try to determine the type from the file extension.

#### Returns

`void`

#### Throws

If the path isn't a valid url, or the type isn't one of the supported ones (then nothing is loaded).

***

### loadManifest()

> **loadManifest**(`manifest`): `void`

Defined in: [source/preload/preload.ts:289](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/preload/preload.ts#L289)

Load several files.
With an empty manifest the `complete` event is still dispatched (right after this call, unless other files are loading, then it's dispatched with them).

#### Parameters

##### manifest

[`ManifestData`](../type-aliases/ManifestData.md)

#### Returns

`void`

#### Throws

If a path isn't a valid url, or a type isn't one of the supported ones (then none of the files is loaded).

***

### removeAllEventListeners()

> **removeAllEventListeners**(): `void`

Defined in: [source/event\_dispatcher/event\_dispatcher.ts:86](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/event_dispatcher/event_dispatcher.ts#L86)

Remove all the event listeners.

#### Returns

`void`

#### Inherited from

[`EventDispatcher`](EventDispatcher.md).[`removeAllEventListeners`](EventDispatcher.md#removealleventlisteners)

***

### removeEventListener()

> **removeEventListener**(`type`, `listener?`): `boolean`

Defined in: [source/event\_dispatcher/event\_dispatcher.ts:59](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/event_dispatcher/event_dispatcher.ts#L59)

Removes a specific listener of an event type, or all the listeners for that type (if 'listener' is not provided).

#### Parameters

##### type

[`PreloadEvent`](../type-aliases/PreloadEvent.md)

The event type.

##### listener?

(`data`) => `any`

The listener function to remove. If not provided then remove all the functions associated with the event type.

#### Returns

`boolean`

If it was successfully removed.

#### Inherited from

[`EventDispatcher`](EventDispatcher.md).[`removeEventListener`](EventDispatcher.md#removeeventlistener)

***

### get()

> `static` **get**(`id`): `any`

Defined in: [source/preload/preload.ts:137](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/preload/preload.ts#L137)

Get an element that was saved in the global `DATA` object.

#### Parameters

##### id

`string`

The id of the element we're retrieving.

#### Returns

`any`

The preloaded element.
