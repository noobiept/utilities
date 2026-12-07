// Checks the package as it's published, after the build (`pnpm run build`).
// It packs the package, installs it in a temporary project, then loads it (as an ES module, as CommonJS, and the
// script tag build) and type-checks a project that uses it with the different module settings.
// The 'package_exports' unit test only checks the 'package.json' fields, this one checks that they actually work.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import vm from "node:vm";
import { rollup } from "rollup";

const root = resolve(import.meta.dirname, "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const tsc = join(root, "node_modules", "typescript", "bin", "tsc");
const project = mkdtempSync(join(tmpdir(), "utilities-package-"));

/**
 * Run a command in the temporary project, and return its output.
 */
function run(command, args) {
    return execFileSync(command, args, { cwd: project, encoding: "utf8" });
}

/**
 * Run a module in a new Node process (from the temporary project, so it resolves the installed package), and return what it prints as JSON.
 */
function runModule(fileName, code) {
    writeFileSync(join(project, fileName), code);

    return JSON.parse(run(process.execPath, [fileName]));
}

/**
 * Type-check the temporary project's files with the given compiler options.
 */
function typeCheck(name, compilerOptions, files) {
    const config = `tsconfig.${name}.json`;

    writeFileSync(
        join(project, config),
        JSON.stringify({
            compilerOptions: {
                strict: true,
                noEmit: true,
                skipLibCheck: false, // the package's declarations are what's being checked
                lib: ["es2022", "dom"],
                types: [],
                ...compilerOptions,
            },
            files,
        })
    );

    try {
        run(process.execPath, [tsc, "--project", config]);
    } catch (error) {
        throw new Error(
            `The types don't work with the '${name}' settings:\n${error.stdout}`,
            { cause: error }
        );
    }
    console.log(`✓ the types work with the '${name}' settings`);
}

try {
    // the files that are published (from the 'files' field)
    const packed = JSON.parse(
        execFileSync(
            "npm",
            ["pack", "--json", "--silent", "--pack-destination", project],
            { cwd: root, encoding: "utf8" }
        )
    );
    // npm 11 lists the packed packages in an array, and npm 12 (which the release workflow uses) in an object by their names (regression: it failed the release)
    const [{ filename }] = Array.isArray(packed)
        ? packed
        : Object.values(packed);
    const installed = join(project, "node_modules", ...pkg.name.split("/"));
    mkdirSync(installed, { recursive: true });
    run("tar", [
        "-xzf",
        join(project, filename),
        "-C",
        installed,
        "--strip-components=1",
    ]);
    writeFileSync(
        join(project, "package.json"),
        JSON.stringify({ name: "consumer", private: true, type: "module" })
    );

    // what the entry point exports (compiled from the source by 'tsc', in the 'temp' folder)
    const expected = Object.keys(
        await import(pathToFileURL(join(root, "temp", "index.js")).href)
    ).sort();
    assert.ok(expected.length > 0, "The entry point doesn't export anything.");

    const esm = runModule(
        "esm.js",
        `const utilities = await import("${pkg.name}");
        const css = import.meta.resolve("${pkg.name}/dialog.css");
        console.log(JSON.stringify({ names: Object.keys(utilities).sort(), css }));`
    );
    assert.deepEqual(esm.names, expected, "The ES module exports differ.");
    assert.ok(
        existsSync(new URL(esm.css)),
        "The 'dialog.css' stylesheet doesn't resolve to a file."
    );
    console.log("✓ it can be imported as an ES module (with 'dialog.css')");

    const cjs = runModule(
        "cjs.cjs",
        `const utilities = require("${pkg.name}");
        require.resolve("${pkg.name}/dialog.css");
        console.log(JSON.stringify(Object.keys(utilities).sort()));`
    );
    assert.deepEqual(cjs, expected, "The CommonJS module exports differ.");
    console.log(
        "✓ it can be required as a CommonJS module (with 'dialog.css')"
    );

    // the script tag build, which sets the 'Utilities' global
    const context = vm.createContext({});
    vm.runInContext(
        readFileSync(join(installed, "build", "utilities.iife.js"), "utf8"),
        context
    );
    assert.deepEqual(
        Object.keys(context.Utilities).sort(),
        expected,
        "The 'Utilities' global of the script tag build differs."
    );
    console.log("✓ the script tag build sets the 'Utilities' global");

    // a bundler leaves out what isn't used (nothing in the package runs on import, and the 'sideEffects' field says so)
    assert.deepEqual(
        pkg.sideEffects,
        ["*.css"],
        "Only the stylesheets should have side effects."
    );
    const full = readFileSync(
        join(installed, "build", "utilities.mjs"),
        "utf8"
    );
    const bundle = await rollup({
        input: "entry",
        plugins: [
            {
                name: "consumer",
                resolveId: (source) =>
                    source === pkg.name
                        ? join(installed, "build", "utilities.mjs")
                        : source,
                load: (id) =>
                    id === "entry"
                        ? `import { sleep } from "${pkg.name}";\nsleep(1);`
                        : null,
            },
        ],
    });
    const { output } = await bundle.generate({ format: "esm" });
    const code = output[0].code;

    // strings that the minified code of the other modules keeps (the dialog, the preload, the enum like objects, 'timeToString', the easing functions, and 'announce')
    for (const marker of [
        "aria-labelledby",
        "XMLHttpRequest",
        "bottomLeft",
        "forward",
        "unknown format",
        "elasticInOut",
        "aria-relevant",
    ]) {
        assert.ok(
            !code.includes(marker),
            `Importing just 'sleep' also bundles other code ('${marker}'):\n${code}`
        );
    }
    assert.ok(
        code.length < full.length / 10,
        `Importing just 'sleep' bundles ${code.length} of the ${full.length} bytes.`
    );
    console.log(
        `✓ a bundler leaves out what isn't used ('sleep' alone is ${code.length} of the ${full.length} bytes)`
    );

    // every export has its type declaration (and they're not 'any', or the expected error wouldn't happen)
    writeFileSync(
        join(project, "consumer.mts"),
        `import { ${expected.join(", ")} } from "${pkg.name}";
        export const all = [${expected.join(", ")}];
        export const text: string = timeToString({ time: 1000 });
        // @ts-expect-error
        timeToString({ time: "1000" });`
    );
    writeFileSync(
        join(project, "consumer.cts"),
        `import utilities = require("${pkg.name}");
        export const all = [${expected.map((name) => `utilities.${name}`).join(", ")}];
        export const text: string = utilities.timeToString({ time: 1000 });
        // @ts-expect-error
        utilities.timeToString({ time: "1000" });`
    );

    typeCheck("node16", { module: "node16", moduleResolution: "node16" }, [
        "consumer.mts",
        "consumer.cts",
    ]);
    typeCheck(
        "nodenext",
        { module: "nodenext", moduleResolution: "nodenext" },
        ["consumer.mts", "consumer.cts"]
    );
    typeCheck("bundler", { module: "esnext", moduleResolution: "bundler" }, [
        "consumer.mts",
    ]);
} finally {
    rmSync(project, { recursive: true, force: true });
}
