# Legend

❗ = breaking change

# v9.1.0 - 08/12/2026

## Added

- `Preload` takes a `decodeAudio` function, which decodes the audio files instead of loading them into an `<audio>` element: for Web Audio, `new Preload({ decodeAudio: (data) => context.decodeAudioData(data) })` gives an `AudioBuffer` for each one (and `getAudio()` is typed after it). A file that can't be decoded fails, with an `error` event that has the decoding's error.
- `Preload.load()` and `loadManifest()` have the `rejectOnError` option: once the files are done, the promise rejects with a `PreloadError` (with the `failedIds` and the whole `result`) when a file failed, so awaiting it is enough to know that the files are there. A manifest file can be `optional` (like the music of a game), then it can fail without failing the promise.
- `Preload` has typed getters: `getImage()`, `getAudio()`, `getText()`, and `getJson<T>()` give `undefined` when there's no file of that kind with the id, and `requireImage()`, `requireAudio()`, `requireText()`, and `requireJson<T>()` throw an error that names the id (for the files that the page can't do without). They're static as well, for the files loaded with `saveGlobal`.
- `Preload` takes a `timeout`, how long a file can take to load (in milliseconds): one that takes longer fails, with an `error` event that has a `TimeoutError`.
- `removeObject(key)` removes a key from the local storage, and returns `false` when the storage can't be used (like `saveObject`).
- The `EasingName` type, the names of the `Easing` functions (`Easing[name]` is an `EasingFunction`).
- camelCase names for the snake_case ones (which are deprecated, see below): `failedIds` and `loadedIds` in the result of `Preload.load()`/`loadManifest()` and the `complete` event, the `partialDaytime` and `shortString` formats of `timeToString` (and the `Timer`), and the `audioOgg` and `audioMp3` file types of `Preload`.

## Deprecated

They still work, and are removed in v10.

- `failed_ids` and `loaded_ids` (of `Preload`'s result and `complete` event), use `failedIds` and `loadedIds` (the same lists). The result only lists the new names (in `Object.keys()`, JSON, a spread, or a `toEqual()`), the old ones are still there to read (`result.failed_ids`).
- The `partial_daytime` and `short_string` formats of `timeToString` and the `Timer`, use `partialDaytime` and `shortString`.
- The `audio_ogg` and `audio_mp3` file types of `Preload`, use `audioOgg` and `audioMp3`.
- A string as the third argument of `withTimeout`, give the message in the options instead (`withTimeout(task, ms, { message })`), like the options of the other async functions.

## Fixed

- `lerp` (and `mapRange`, which uses it) is exact when `start` and `end` are the same (`lerp(123.4, 123.4, 0.2)` was `123.40000000000002`), never steps backwards as `t` grows (it went from `2.08` back to `2.0799999999999996`), and stays between `start` and `end` (`lerp(100, 100.00000000000001, 0.021)` was `99.99999999999999`). It's still exact at the ends. It's the algorithm of C++'s `std::lerp`.
- `mapConcurrent` rejects (instead of throwing from the call) when the items aren't iterable, or their iterator throws, like with its other errors.
- `Timer` ticks once every `interval` when it's longer than about 24.8 days (`setInterval` ran it every millisecond, without the time moving).
- `Preload.load()` takes a string as the third argument as the `type`, like in v8 (from JavaScript, it was ignored, so a file without the extension of its type was loaded as text). The options (`{ type }`) are still the way to give it.
- `announce` adds the message to the dialog with the focus in the browsers without the `:modal` selector (before Chrome 105, Firefox 103 and Safari 15.6), where it went to the page, which is inert behind a modal dialog (so the screen readers didn't read it).
- `announce` adds the message to the modal dialog that was opened last when the focus is on the body (like when the element that had it was removed), which isn't always the last one in the page: it went to the one under it, which is inert. (For the dialogs that were opened before its first message, it's still the last one in the page.)

## Documentation

- `Dialog`: how a page that listens to the keys itself (like a game's controls) can leave alone the keys of a dialog, which its `preventDefault()` stopped from clicking the dialog's buttons or closing it.
- `EventDispatcher`: an `expect()` that fails in a listener doesn't fail the test (it's reported, not thrown), so check the data after `dispatchEvent()` instead.

## Development

- The e2e tests check `Preload`'s `decodeAudio` (with Web Audio), `timeout`, and `rejectOnError` in the browsers, and the preload playground plays the sounds with Web Audio as well.
- The `EventDispatcher` tests restore what they mock after each test, also when one fails before its end (that left `queueMicrotask` doing nothing, and `reportError` undefined, for the rest of the file).

# v9.0.0 - 07/12/2026

## Added

- `Preload.load()` and `loadManifest()` return a promise, which resolves once their files are done with the ids that were loaded and the ones that failed (`const { failed_ids } = await preload.loadManifest(manifest)`), and they can be canceled with an `AbortSignal` (the `signal` option): the files that are still loading (or being decoded) fail with an `abort` event, and the promise rejects with the signal's reason.
- `Preload.unload(id)` removes a loaded file so it can be garbage collected (and revokes the object url that an audio plays from).
- `Preload`'s events and `get<T>()` are typed (`PreloadEvents` has the data of each event).
- `Dialog.alert()` and `Dialog.confirm()` open a dialog and resolve once it's closed (`confirm` with `true` for the 'ok' button, and `false` for the 'cancel' button or the 'escape' key). The focus starts on the 'cancel' button in `confirm`, the safer answer.
- `EventDispatcher` takes an event map, with the data that each event sends to its listeners (`EventDispatcher<{ hit: { damage: number }; destroyed: void }>`), so the listeners' data and `dispatchEvent()` are typed. A union of the event types still works, with data that isn't typed.
- `EventDispatcher.addEventListener()` has the `once` and `signal` options.
- `getObject` takes a `fallback`, returned (instead of `null`) when there's nothing saved, or it can't be read.
- `Easing`, the usual easing functions (like `quadOut`, `backIn`, `elasticOut`, or `bounceInOut`), to change the speed of an animation along the way (`lerp(start, end, Easing.quadOut(progress))`).
- `clamp`, `lerp`, `inverseLerp`, and `mapRange`.
- `circleBoxCollision`.
- `seededRandom` has `getState()` and `setState()`, to save where its sequence is (with a saved game, for example) and continue it later.
- `mapConcurrent(items, fn, { concurrency, signal })` maps the items with an async function, with at most `concurrency` calls at the same time, and resolves with the results in order. When one fails, it rejects with its error right away, and the signal given to the calls that are still running aborts.
- `memoizeAsync(fn, { key, ttl })` caches the results of an async function, so the calls with the same key share one (even the ones made while it's still running). A call that fails isn't cached.
- `retry` has the `maxDelay` (the longest wait, however much `backoff` grows it), `jitter` (a random part of each wait, so the clients that failed together don't retry together), and `shouldRetry` (to throw an error that another attempt won't fix right away) options.
- `timeToString` (and the `Timer`'s format) takes a `locale`, to write the `string` and `short_string` formats in that language with the browser's translations (`timeToString({ time, locale: "pt" })` is `"2 horas e 30 minutos"`), with the plural forms and the number format of the language. It's the same text as `Intl.DurationFormat`, but works in older browsers as well.
- `announce(message, { politeness, duration })` reads a message out to the screen readers without showing it, for a change that a sighted user sees but isn't where the focus is (like "Saved", "3 results", or "Game over"). It's added to a visually hidden live region, which is in the modal dialog that is open (the rest of the page is inert then).
- `Dialog.texts` sets the default texts of the 'ok' and 'cancel' buttons (to translate them), and the `role` option makes a dialog an `alertdialog` (for an urgent message that needs an answer).
- `slugify` has the `unicode` option, which keeps the letters and numbers of any language (`slugify("Привет, мир!", { unicode: true })` is `"привет-мир"`) instead of only the latin ones.
- `capitalize` takes a `locale`, for the languages with their own rules (`capitalize("istanbul", "tr")` is `"İstanbul"`).
- The documentation is a website now (on GitHub Pages), with a playground where the components can be tried out.
- `sleep`, `retry`, and `pollUntil` can be canceled with an `AbortSignal` (the `signal` option): they reject with its reason right away (an `AbortError` by default), without waiting for a delay or an attempt/check that is still running.
- `withTimeout` also takes a function, which gets an `AbortSignal` that aborts when the time runs out (with the `TimeoutError` as the reason), so the work can be canceled as well (`withTimeout((signal) => fetch(url, { signal }), 5000)`). Its third argument can now be options (`{ message, signal }`), a string is still the message.

## Changed

- ❗ It's compiled to ES2022 (it was ES2018), for the browsers from 2022 on (Chrome/Edge 98, Firefox 98, Safari 15.4), and Node.js 18 or newer.
- ❗ `MouseButton`, `DialogPosition`, and `DialogButtons` are objects (`as const`) instead of TypeScript enums, with the same values, so a bundler can leave them out when they're not used. They don't map the values back to the names anymore (`DialogPosition[0]`).
- ❗ `Dialog` is a `<dialog>` element now. A modal dialog is opened with `showModal()`, so the browser makes the page behind it inert, covers it with the `::backdrop` (instead of the `.dialogOverlay` element, which is gone), moves the focus into the dialog, gives it back once it's closed, and closes it on the 'escape' key. The focus goes to its first control (the 'ok' button by default) instead of the dialog itself, so the 'enter' key activates that control: it no longer closes a dialog by itself (like a dialog without buttons). The 'enter', 'space', or 'escape' key that opened it (from a `keydown` listener, or held down) still doesn't act on it. `closeOnOverlay` closes it on a click on the backdrop. A non-modal dialog is still shown without taking the focus. The dialog no longer sets its own `role`, `aria-modal`, or `tabindex` (the `<dialog>` has them), and it's still named after its title and described by its body. Where `showModal()` isn't supported (like jsdom), the dialog is just shown.
- ❗ `EventDispatcher.addEventListener()` returns a function that removes the listener (instead of whether it was added).
- ❗ A listener that throws no longer stops the `EventDispatcher` from calling the others: like with the DOM events, the error is reported (with `reportError`, or thrown from a microtask where there's none, like in Node) instead of thrown from `dispatchEvent()`.
- ❗ The third argument of `Preload.load()` is now the options (`{ type, signal }`) instead of the type.
- ❗ `Preload.load()`/`loadManifest()` reject for an invalid url or file type (instead of throwing).
- ❗ `Preload.get()` gets the files that were loaded with the `saveGlobal` option as well (it returned `undefined` for them), and returns `undefined` for an id that wasn't loaded. The `PreloadData` type was removed, and `PreloadEvent` is the keys of `PreloadEvents`.
- ❗ `deepClone` uses `structuredClone`, so a `Date`, `Map`, `Set`, `RegExp`, `undefined`, `Infinity`, and circular references are copied as they are (with json, a date became a string, a map/set an empty object, and the others were dropped or threw). It throws for what can't be cloned, like a function (json dropped it).
- ❗ `createEnum` was removed, use an `as const` object instead (like `MouseButton`).
- ❗ `saveObject` returns `false` when the storage is full or blocked by the browser (it threw), and `true` when it was saved. A value that has no json, like `undefined` or a function, removes the key, so `getObject` returns the fallback (it saved the string `"undefined"`). `getObject` returns the fallback when the storage is blocked (it threw).
- `shuffle` returns the array with the type of its elements (it was `any[]`).
- The package has the `sideEffects` field (only the stylesheets have side effects), so a bundler can leave out what isn't used.
- ❗ `pollUntil` gives the `check` an `AbortSignal` that aborts when it gives up on it (when the time runs out, or the `signal` option aborts), so a request that hangs can be canceled. A `check` function with parameters of its own now gets the signal as its first one, wrap it in an arrow function to keep it as it was (`() => isReady()`).
- ❗ `Preload` now recognizes more image (`gif`, `webp`, `avif`, `svg`, `bmp`, `ico`) and audio (`oga`, `opus` as `audio_ogg`, and a new `audio` type for `wav`, `m4a`, `aac`, `flac`, `weba`) extensions, which were loaded as text. To keep loading one of them as text (the markup of an `svg` file, for example), give it the `text` type.
- ❗ `slugify` now writes out the latin letters that don't have a diacritic to strip (`ß`, `æ`, `œ`, `ø`, `ł`, `đ`, `ð`, `þ`, `ħ`, `ŧ`, `ı`), instead of dropping them (`Straße` is `strasse` instead of `stra-e`), so some slugs change.
- ❗ `round` rounds a negative half away from zero, like a positive one (`round(-2.5, 0)` is `-3`, and `round(-1.005, 2)` is `-1.01`), where it rounded it up like `Math.round` does (`-2` and `-1`).
- `Dialog` is now named after its title and described by its body, for assistive technologies.
- `Dialog.alert()` and `Dialog.confirm()` are `alertdialog`s, so the screen readers read out their body right away.
- ❗ The `Dialog`'s title is an `h2` heading (it was a `div`), so it's in the screen readers' list of headings. The included `dialog.css` keeps its size, without it the title is as big as the browser's `h2`.
- The included `dialog.css` uses `rem`/`em` sizes (instead of pixels), so the dialog follows the font size that the user set in the browser, and it's dark when the user prefers it in a page that supports a dark mode (`color-scheme: light dark`).
- The included `dialog.css` keeps the dialog within the window, with a long body scrolling inside it (the dialog is a flex column now).
- `Timeout` works outside of a browser as well (it used `window.setTimeout`).
- `Preload.loadManifest()` counts all the files before sending any, so the `complete` event comes once for the whole manifest.
- `randomString` now says that it isn't cryptographically secure.

## Fixed

- `round` leaves a number that has no more decimals than `dec` as it is: an integer like `1.0387054418093183e+35` changed in its last digit (and again when it was rounded again), and `round(1234.5678901234567, 15)` was `1234.567890123457`.
- `weightedPick` (and the `seededRandom` one) no longer returns `undefined` when the rounding of the weights leaves a bit of the roll, with `Infinity` weights, or with weights that add up past the largest number. The `seededRandom` results for a seed are unchanged.
- `Preload` dispatches the `complete` event for an empty manifest (it never came).
- `Preload.load()`/`loadManifest()` fail for an invalid url or file type without counting any of the files (the `complete` event never came, and the rest of the manifest wasn't loaded).
- `round` rounds the number as it's written (`round(1.005, 2)` is `1.01`, it was `1`), and works with very large/small numbers.
- `numberOfDigits` counts the digits of very large/small numbers as written in full (`1e21` has 22, it was 5).
- `getRandomInt`, `getSeveralRandomInts`, and `seededRandom().int()` only return integers when the limits aren't integers.
- `truncate` no longer cuts what is seen as one character: one that takes two UTF-16 code units (like an emoji), or one made of several (like 👨‍👩‍👧, a flag, or a letter with a separate accent, where `Intl.Segmenter` is supported). `capitalize` no longer cuts one that takes two code units in half.
- `debounce`, `throttle`, and `Timeout` now wait for a delay longer than about 24.8 days instead of running right away (like `sleep` already did), and an `Infinity` one waits forever.
- `retry` rejects with a `RangeError` for a `NaN` number of attempts (it threw `undefined`), and rounds a fractional one down (it waited once more after the last attempt).
- `timeToString` throws a `RangeError` for an unknown format (it returned `undefined`).
- `Timer` uses the default interval when it's not a positive number (the time became `NaN`), and `.add()`/`.setUpdateFormat()` update the html element right away.

## Development

- The tests are type-checked (`pnpm run typecheck`, also in the CI).
- The published package is checked after the build (`pnpm run check:package`, also in the CI and before publishing): it's installed in a temporary project, loaded as an ES module, as CommonJS, and with the script tag build, and type-checked with the `node16`, `nodenext`, and `bundler` module settings.
- The e2e tests run in Chromium, Firefox, and WebKit (they ran only in Chromium).
- The `Timer` and `Timeout` unit tests use fake timers (about 5 seconds faster), and the coverage thresholds were raised.
- The CI workflow only gets read access to the repository contents.
- The documentation is built as a website (with the default TypeDoc theme, instead of markdown), published to GitHub Pages by the `docs` workflow when a version tag is pushed, together with the dev pages as a playground (`pnpm run site` builds both). The `docs/` folder isn't committed anymore, a warning fails the documentation build, and `typedoc-plugin-markdown` was removed.
- The package check also checks that a bundler leaves out what isn't used (importing just `sleep` bundles less than a tenth of the library).
- The e2e tests check the dialog's roles and heading, its dark colors, that it follows the browser's font size, and `announce` in a modal dialog. The dialog playground has an `announce` button and a color scheme option.
- Property-based tests (with `fast-check`) check the number, string, random, collision, `deepClone`, and `timeToString` functions with random values (they found the `round` bug).
- Updated the runtimes (Node 26.14, pnpm 12.26) and the package dependencies to their latest versions (TypeScript stays on v6, the tooling doesn't support v7 yet).

# v8.0.0 - 14/11/2026

## Changed

- ❗ `Dialog` titles/bodies given as strings are now set as plain text instead of being parsed as HTML (avoids markup/script injection from untrusted strings). Pass an `HTMLElement` when you need HTML content.
- `Timer` now counts from monotonic elapsed time instead of assuming exact intervals, so it no longer drifts away from real elapsed time (inexact intervals, throttled background tabs, etc.).
- `Timer.start()` no longer mutates the given arguments object.
- ❗ `EventDispatcher` now calls the listeners in the order they were added (it used to call them in reverse order).
- `Dialog` leaves the 'enter' key to the controls that act on it themselves (buttons, links, `<summary>`, text areas, and the fields of a form), in the dialog (also inside an open shadow DOM) or in something opened on top of it (like a popup), and a modal dialog doesn't let the 'enter' key reach the page behind it.
- ❗ A modal `Dialog` now makes the page behind it `inert` while it's opened (it was only covered by the overlay, so it could still take the focus), and moves the focus into the dialog (giving it back when closed). The dialog gets a `tabindex="-1"` for that, and the included `dialog.css` hides its focus outline.
- ❗ `Preload` now dispatches the `error` event for every file that fails, not only on network errors: HTTP error statuses (404, 500, etc.), and files that can't be parsed (invalid json) or decoded (images, audio). Its data now also has the request's `status`, and the reason in `error` when a file couldn't be parsed/decoded.
- ❗ `pollUntil`'s `timeout` now also limits the checks: it rejects at the deadline, without waiting for a check that is still running or for the next interval. The last check is right at the deadline, so an async `check` only counts there (or with a `timeout` of `0`) if it settles right away.
- The included `dialog.css` now blurs the page behind a modal dialog (it was blurring the overlay itself, with no visible effect), and the line above the buttons is visible.
- Replaced `npm-run-all` with `npm-run-all2` (maintained fork), and dropped `rollup-plugin-copy` (dev dependencies).
- Updated the runtimes and package dependencies to their latest versions (TypeScript stays on v6, the tooling doesn't support v7 yet).

## Fixed

- `timeToString` now shows negative times with a minus sign (`-00:01:30`), instead of values like `-1:-1:-1.5`.
- `pollUntil` now times out even when a `check` never settles (it waited forever).
- `sleep`, `withTimeout` and `pollUntil` now wait for a delay/timeout longer than about 24.8 days (the longest `setTimeout` delay) instead of finishing right away, and an `Infinity` one waits forever.
- `pollUntil` and `throttle` are no longer affected by changes to the system clock (turning it forward timed out `pollUntil`, turning it back delayed the `throttle` trailing call).
- `throttle` no longer runs a late trailing call (with outdated arguments) after a newer call.
- `Dialog` keyboard shortcuts only close the dialog on top when several modal dialogs are opened (a single key press closed all of them).
- `Dialog.close()` no longer throws when its elements were already taken out of the page.
- `Preload` now gets the file type from the file name only, ignoring the case and the url's query/hash (`image.PNG` or `data.json?v=2` were loaded as text).
- `Preload` now dispatches the `error`/`abort` events before the `complete` event.
- The type declarations now work with `moduleResolution` `node16`/`nodenext` (the re-exports were missing the file extensions, so no exports were visible), and CommonJS projects get their own declarations (`.d.cts`), since the ES module ones failed with `TS1479` on `node16`.
- `Dialog` opened with a key press (on a button, or from a `keydown` listener) no longer closes right away (it was closing on that same key).
- `Dialog` keyboard shortcuts ignore a key that something else already took care of (a widget that calls `preventDefault()`, or an input method composing text), and releasing a key after another modal dialog opened on top no longer closes the one below.
- A `Dialog` whose `open()` failed (when there's no `document.body` yet, for example) is no longer left marked as opened, with its overlay blocking the page, and closing it no longer takes another dialog off the keyboard shortcuts.
- `EventDispatcher` no longer skips or repeats listeners when one is removed (or removed and added again) during a dispatch.
- `Preload` now reports each audio file only once — `canplay` firing again later (after seeking for example) dispatched the `fileload`/`complete` events again.
- `Preload` now fails json files with invalid content (they were loaded as `null`).
- `Preload` still dispatches the `complete` event when a `fileload`/`error`/`abort` listener throws (the file wasn't counted).
- `Preload` no longer empties the `loaded_ids`/`failed_ids` arrays of the `complete` event after it's dispatched, and more files can be loaded from the `complete` listener.
- `timeToString` no longer shows 60 seconds when the seconds round up — `59999` now gives `1 minute` instead of `60 seconds` (and `00:01:00` instead of `00:00:60` with the `daytime` format).
- `timeToString` now pads fractional seconds correctly on the `daytime`/`partial_daytime` formats (`00:00:01.5` instead of `00:00:1.5`).
- `Dialog` custom buttons (your own `HTMLElement[]`) now get the `dialogButtons` class on their container, so the included styling applies to them as well.
- `Preload` now revokes the image object URLs once the images load, so the blobs can be garbage collected.
- `Preload` now reports a correct `progress` percentage when several files are loading in parallel.
- `Preload` now accepts any 2xx response status, plus `304` (cache) and `0` (`file://` protocol), instead of only `200`.
- `getObject` (local storage) now returns `null` when the saved data isn't valid json, instead of throwing.

## Documentation

- Fixed the stylesheet import path in the `Dialog` docs (`@drk4/utilities/dialog.css`), the `EventDispatcher` usage example, and the `getRandomFloat` (`max` is exclusive) and `Timer` `onTick` (called every `interval`) descriptions.

# v7.0.1 - 02/06/2026

## Documentation

- Restructured the "What's included" table to follow the source module layout (split out `Array`, `Trigonometry`, and `Collision detection`; gave `Dialog` and `Preload` their own rows).
- Added `pnpm` install instructions, a `deferred` example, and documented the `Utilities` global exposed by the `script`-tag (IIFE) build.

# v7.0.0 - 31/05/2026

## Changed

- ❗ `isString` and `isBoolean` no longer accept boxed wrapper objects (`new String(...)` / `new Boolean(...)`); they now only match primitives, consistent with `isNumber`.
- `isArray` now narrows its argument with a TypeScript type guard (`element is any[]`).
- Simplified `isNumber`'s implementation (removed a redundant `parseFloat` check); behavior is unchanged.
- Updated the runtimes and package dependencies to their latest versions.

## Added

- `async` module: `sleep`, `withTimeout`, `deferred`, `retry`, `pollUntil`, `debounce`, `throttle`, and a `TimeoutError` class.
- `random` module: `pickOne`, `pickN`, `weightedPick`, and a seedable `seededRandom` generator.
- `string` module: `slugify`, `truncate`, `capitalize`, `escapeHtml`, `escapeRegExp`, `randomString`, and `template`.

## Fixed

- `isFunction` now returns `true` for `async`, generator, and async-generator functions (it previously returned `false` for them).
- The `dialog.css` stylesheet can now be imported as `@drk4/utilities/dialog.css`; it was previously unreachable through the package `exports` map.

# v6.4.0 - 14/05/2026

## Changed

- Replaced jest with vitest as the test runner.
- Modernized the TypeScript config (`moduleResolution: bundler`, `module: esnext`, explicit `rootDir`).
- Updated package dependencies.

## Added

- `exports` field in `package.json` with conditional exports (types/import/require).

## Fixed

- Test files (`*.test.d.ts`) are no longer published to npm.
- Re-added e2e tests to the CI pipeline.

# v6.3.2 - 23/01/2026

## Changed

- Updated dependencies.

## Fixed

- Audio loading issue in `Preload`.
- Failed IDs tracking on error/abort in `Preload`.

# v6.3.0 - 08/02/2025

## Changed

- Replaced cypress with playwright for e2e tests.
- Replaced npm with pnpm for package manager.
- Upgraded package dependencies to latest versions.

# v6.2.1 - 14/07/2024

## Fixed

- Import issue due to file extensions.

# v6.2.0 - 27/06/2024

## Changed

- Updated node and package dependencies.

# v6.1.3 - 10/09/2023

## Fixed

- Fix issue in `timeToString` where when time was `0` it didn't respected the internationalization.

# V6.1.2 - 30/07/2023

## Fixed

- Type definitions not being loaded correctly.

# v6.1.1 - 30/07/2023

## Fixed

- Build issue.
- Generate documentation as markdown.

# v6.1.0 - 30/07/2023

## Changed

- Changes in `timeToString`.
    - Add `short_string` format.
    - Add `internationalization` argument to replace the display value of the result (when using the `string` or `short_string` formats).

# v6.0.0 - 18/05/2022

## Added

- New format type `partial_daytime` added to the `timeToString` function.

## Changed

- `Timer` class arguments was adjusted. ❗
- In the `timeToString` function, `units` now default to `undefined` instead of `2`, which makes it show all non-zero units (if `format` has value `string`). ❗
- Updated NodeJS and dependencies.
- `Timer` class now accepts the same arguments as in the `timeToString` function to control how the time is displayed on the html element (also allows a custom function instead).

# v5.1.0 - 15/08/2021

## Changed

- Updated NodeJS and dependencies to latest versions.
- Improve some npm scripts.

# v5.0.0 - 30/11/2020

## Added

- End to end tests with cypress.

## Changed

- Improved dialog class.
    - Add option to close the dialog on overlay click.
    - Add option to not show the buttons or to add a custom implementation.
    - Make some properties 'readonly' instead of 'private'.
- Improve the build system.
- Renamed the 'MOUSE_CODE' dictionary to the 'MouseButton' enum.

## Removed

- The 'KEY_CODE' dictionary (use the 'KeyboardEvent.key' or '.code' instead).

# v4.0.0 - 22/04/2020

## Added

- A changelog file.
- A 'Preload' class to pre-load assets (audio/images/etc).
- A 'EventDispatcher' class to handle events.
- Add a code linter (eslint).

## Changed

- Improve the build system.
- Remove runtime type checks from some functions.
- Reworked the 'getSeveralRandomInts()' function.
- Add new function 'range()', that creates an array with all the numbers in-between the given range.
