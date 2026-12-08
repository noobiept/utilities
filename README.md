[![Open in Visual Studio Code](https://open.vscode.dev/badges/open-in-vscode.svg)](https://open.vscode.dev/noobiept/utilities) ![Workflow](https://github.com/noobiept/utilities/actions/workflows/build.yml/badge.svg)

# Utilities Library

A small, dependency-free collection of TypeScript utility functions and classes for the browser and Node.js — async/control-flow helpers, randomness, strings, type guards, math, timers, and a few DOM helpers.

# Installation

- `npm install @drk4/utilities`
- `pnpm add @drk4/utilities`

It's compiled to ES2022, and works in the browsers from 2022 on (Chrome/Edge 98, Firefox 98, Safari 15.4) and in Node.js 18 or newer.

# What's included

| Category                | Functions / classes                                                                                                                               |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Async**               | `sleep` · `retry` · `debounce` · `throttle` · `withTimeout` · `pollUntil` · `deferred` · `mapConcurrent` · `memoizeAsync`                         |
| **Random**              | `pickOne` · `pickN` · `weightedPick` · `seededRandom`                                                                                             |
| **Array**               | `shuffle`                                                                                                                                         |
| **String**              | `slugify` · `truncate` · `template` · `capitalize` · `escapeHtml` · `escapeRegExp` · `randomString`                                               |
| **Type guards**         | `isString` · `isNumber` · `isInteger` · `isBoolean` · `isArray` · `isFunction`                                                                    |
| **Number**              | `getRandomInt` · `getRandomFloat` · `getSeveralRandomInts` · `range` · `round` · `numberOfDigits` · `clamp` · `lerp` · `inverseLerp` · `mapRange` |
| **Trigonometry**        | `calculateAngle` · `calculateDistance` · `toRadians` · `toDegrees`                                                                                |
| **Collision detection** | `boxBoxCollision` · `circleCircleCollision` · `circlePointCollision` · `pointBoxCollision` · `circleBoxCollision`                                 |
| **Object**              | `deepClone`                                                                                                                                       |
| **Time**                | `timeToString` · `Timer` · `Timeout`                                                                                                              |
| **Accessibility**       | `announce`                                                                                                                                        |
| **Dialog**              | `Dialog`                                                                                                                                          |
| **Preload**             | `Preload`                                                                                                                                         |
| **Storage**             | `saveObject` · `getObject` · `removeObject`                                                                                                       |
| **Events**              | `EventDispatcher`                                                                                                                                 |
| **Easing**              | `Easing`                                                                                                                                          |

See the [full documentation](https://noobiept.github.io/utilities/) for every function and its signature, and try out the components in the [playground](https://noobiept.github.io/utilities/playground/).

# Examples

```ts
import { sleep, debounce, retry } from "@drk4/utilities";

// only fire the search once the user pauses typing for 200ms
const onInput = debounce((query) => search(query), 200);

// retry a flaky operation up to 5 times with exponential backoff (100, 200, 400... ms, up to 1 second, a random half of it),
// but not when it can't work
const data = await retry(() => request("/api/data"), {
    attempts: 5,
    delay: 100,
    backoff: 2,
    maxDelay: 1000,
    jitter: 0.5,
    shouldRetry: (error) => !(error instanceof NotFoundError),
});

await sleep(500); // promise-based delay
```

```ts
import { pollUntil, withTimeout } from "@drk4/utilities";

// give up on a slow request after 5 seconds (the function gets a signal, so the request is aborted as well)
const response = await withTimeout(
    (signal) => fetch("/api/data", { signal }),
    5000
);

// poll until the job is done, and let the user cancel it
const controller = new AbortController();
cancelButton.onclick = () => controller.abort();

const job = await pollUntil(
    (signal) =>
        fetch("/api/job", { signal })
            .then((r) => r.json())
            .then((job) => job.done && job),
    { interval: 1000, timeout: 60_000, signal: controller.signal }
);
```

```ts
import { mapConcurrent, memoizeAsync } from "@drk4/utilities";

// download them all, 4 at a time (if one fails, the others are canceled)
const pages = await mapConcurrent(
    urls,
    (url, index, signal) => fetch(url, { signal }).then((r) => r.text()),
    { concurrency: 4 }
);

// a single request for each user (even while it's still loading), kept for a minute
const getUser = memoizeAsync(
    (id: string) => fetch(`/api/users/${id}`).then((r) => r.json()),
    { ttl: 60_000 }
);
```

```ts
import { deferred } from "@drk4/utilities";

// a promise you can resolve/reject from the outside
const ready = deferred<string>();
socket.on("ready", (value) => ready.resolve(value));
const value = await ready.promise;
```

```ts
import { slugify, template, truncate, capitalize } from "@drk4/utilities";

slugify("Olá, World!"); // "ola-world"
slugify("Привет, мир!", { unicode: true }); // "привет-мир" (keeps the letters of any language)
template("Hello, {{name}}!", { name: "World" }); // "Hello, World!"

// an emoji made of several (or a letter with a separate accent) is never cut in half
truncate("Family 👨‍👩‍👧 trip", 15); // "Family ..."
capitalize("istanbul", "tr"); // "İstanbul" (with the rules of the language)
```

```ts
import { seededRandom, weightedPick } from "@drk4/utilities";

// reproducible random sequence for a given seed
const rng = seededRandom(42);
rng.int(1, 6); // dice roll
rng.shuffle(["a", "b", "c", "d"]);

// save the state (a number) with the game, to continue the same sequence once it's loaded
const state = rng.getState();
rng.setState(state);

// pick by weight — "common" wins ~99% of the time
weightedPick(["rare", "common"], [1, 99]);
```

```ts
import { timeToString } from "@drk4/utilities";

const second = 1000;
const minute = 60 * second;
const hour = 60 * minute;

const time = 2 * hour + 30 * minute;
const text = timeToString({ time }); // "2 hours 30 minutes"
const daytime = timeToString({ time, format: "daytime" }); // "02:30:00"

// in another language (with its plural forms and number format)
timeToString({ time, locale: "pt" }); // "2 horas e 30 minutos"
timeToString({ time, locale: "de", format: "shortString" }); // "2h, 30 Min."
```

```ts
import { Timeout } from "@drk4/utilities";

const timeout = new Timeout();
timeout.start(() => {
    console.log("Done!");
}, 1000);
```

```ts
import { Preload } from "@drk4/utilities";

const preload = new Preload();
preload.addEventListener("progress", (progress) => {
    loadingBar.value = progress; // from 0 to 100
});

const manifest = [
    { id: "hero", path: "images/hero.png" },
    { id: "level1", path: "levels/1.json" },
    { id: "music", path: "sounds/music.ogg", optional: true },
];
// rejects when a file that isn't optional couldn't be loaded
await preload.loadManifest(manifest, { rejectOnError: true });

const hero = preload.requireImage("hero"); // an HTMLImageElement
const level = preload.requireJson<LevelData>("level1");
const music = preload.getAudio("music"); // undefined if it couldn't be loaded

// leaving the level, the files can be unloaded (an audio's object url is revoked as well)
preload.unload("level1");

// decode the sounds for Web Audio instead (an AudioBuffer each), and give up on a file after 10 seconds
const context = new AudioContext();
const sounds = new Preload({
    decodeAudio: (data) => context.decodeAudioData(data),
    timeout: 10_000,
});
```

```ts
import { Dialog } from "@drk4/utilities";
import "@drk4/utilities/dialog.css"; // optional styling

const body = document.createElement("div");
body.innerHTML = "Some HTML elements here";

const dialog = new Dialog({
    title: "The Title", // title/body can be either a string (set as plain text) or an HTMLElement
    body,
});
dialog.open();

// or wait for the answer
if (await Dialog.confirm({ title: "Restart", body: "Start a new game?" })) {
    restart();
}

// the default texts of the buttons, in the page's language
Dialog.texts = { ok: "Aceitar", cancel: "Cancelar" };
```

```ts
import { announce } from "@drk4/utilities";

// read out by the screen readers, without showing it (for a change that isn't where the focus is)
announce("Game saved");
announce("Couldn't connect to the server", { politeness: "assertive" });
```

```ts
import { EventDispatcher } from "@drk4/utilities";

// the events, and the data each one sends to the listeners
type ShipEvents = {
    hit: { damage: number };
    destroyed: void;
};

class Ship extends EventDispatcher<ShipEvents> {
    takeDamage(damage: number) {
        this.dispatchEvent("hit", { damage });
    }
}

const ship = new Ship();
const controller = new AbortController();

ship.addEventListener("hit", (data) => console.log(data.damage), {
    signal: controller.signal, // removed once the signal is aborted (there's also 'once')
});
const stop = ship.addEventListener("destroyed", () => gameOver());
stop(); // removes that listener
```

```ts
import { Easing, lerp, clamp, inverseLerp } from "@drk4/utilities";

// count up to the score in a second, slowing down at the end
const start = performance.now();
const tick = (now: number) => {
    const progress = clamp((now - start) / 1000, 0, 1);
    score.textContent = String(
        Math.round(lerp(0, 1234, Easing.quartOut(progress)))
    );

    if (progress < 1) {
        requestAnimationFrame(tick);
    }
};
requestAnimationFrame(tick);

// fade out the header over the first 300 pixels of scrolling
const scrolled = clamp(inverseLerp(0, 300, window.scrollY), 0, 1);
header.style.opacity = String(1 - Easing.quadIn(scrolled));
```

In Node you can require it (some things only work in the browser though):

```js
const Utilities = require("@drk4/utilities");

const values = [1, 2, 3];
Utilities.shuffle(values);
```

Or load it directly with a `script` tag — everything is exposed under the global `Utilities`:

```html
<script src="path/to/library/utilities.iife.js"></script>
<script>
    Utilities.shuffle([1, 2, 3]);
</script>
```

# Development

- `corepack enable` (install pnpm)
- `pnpm install` (install the dependencies)
- `pnpm run dev` (run a dev build and a local server where you can try out some test pages that are used while developing the library components)
- `pnpm run test` (run the tests)
- `pnpm run build` (builds into the `/build` directory)
- `pnpm run documentation` (build the documentation website into the `/docs` directory)
- `pnpm run site` (the documentation website, plus the dev pages as a playground in `/docs/playground`, like it's published to GitHub Pages)

Check `package.json` scripts section for more information.

# Release

1. Run `pnpm run everything` (tests in Chromium, Firefox and WebKit, build, package check and documentation), and try the dev pages (`pnpm run dev`) in the different browsers.
2. Update the version in `package.json` and the `CHANGELOG.md`, and commit.
3. Tag the commit and push it (`git tag vX.Y.Z` and `git push origin master vX.Y.Z`).
4. The `release` workflow stages the package on npm (with provenance), then approve it on [npmjs.com](https://www.npmjs.com/package/@drk4/utilities) to publish it.
5. The `docs` workflow publishes the documentation and the playground of that version to [GitHub Pages](https://noobiept.github.io/utilities/).
