// Copies the dev pages (with the dev build, from `pnpm run e2e:build`) into the documentation site, as a playground where the components can be tried out.
import { cpSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dev = join(root, "dev");
const playground = join(root, "docs", "playground");

for (const required of [join(dev, "build", "index.js"), join(root, "docs")]) {
    if (!existsSync(required)) {
        throw new Error(
            `'${required}' is missing, run 'pnpm run documentation' and 'pnpm run e2e:build' first.`
        );
    }
}

// the pages, and what they load (the config files to build/serve them are left out)
cpSync(dev, playground, {
    recursive: true,
    filter: (source) =>
        source === dev ||
        /^(\w+\.html|scripts|assets|build)$/.test(
            source.slice(dev.length + 1).split(/[\\/]/)[0]
        ),
});

console.log(`✓ the playground is in '${playground}'`);
