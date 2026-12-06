import { describe, test, expect } from "vitest";
import fc from "fast-check";
import {
    slugify,
    truncate,
    capitalize,
    escapeHtml,
    escapeRegExp,
    randomString,
    template,
} from "./string.js";

describe("slugify", () => {
    test("lowercases and joins words with hyphens.", () => {
        expect(slugify("Hello World")).toBe("hello-world");
    });

    test("collapses runs of non-alphanumerics into a single hyphen.", () => {
        expect(slugify("foo --- bar___baz")).toBe("foo-bar-baz");
    });

    test("trims leading and trailing separators.", () => {
        expect(slugify("---hello---")).toBe("hello");
        expect(slugify("  spaced  ")).toBe("spaced");
    });

    test("strips diacritics.", () => {
        expect(slugify("Olá Mundo")).toBe("ola-mundo");
        expect(slugify("naïve café")).toBe("naive-cafe");
    });

    test("returns an empty string for input with no alphanumerics.", () => {
        expect(slugify("---")).toBe("");
        expect(slugify("")).toBe("");
    });

    test("writes out the latin letters that don't have a diacritic to strip (regression: they were dropped, so 'Straße' was 'stra-e').", () => {
        expect(slugify("Łódź Straße Ærø")).toBe("lodz-strasse-aero");
        expect(slugify("Þór Œuvre ĦAŦ Kırmızı Đorđe Ðað")).toBe(
            "thor-oeuvre-hat-kirmizi-dorde-dad"
        );
    });
});

describe("truncate", () => {
    test("returns the input unchanged when it already fits.", () => {
        expect(truncate("hello", 10)).toBe("hello");
        expect(truncate("hello", 5)).toBe("hello");
    });

    test("appends ellipsis within the length budget.", () => {
        expect(truncate("hello world", 8)).toBe("hello...");
        expect(truncate("hello world", 8).length).toBe(8);
    });

    test("supports a custom ellipsis.", () => {
        expect(truncate("hello world", 7, "…")).toBe("hello …");
    });

    test("returns a slice of the ellipsis when the length is too small for the full ellipsis.", () => {
        expect(truncate("hello world", 2)).toBe("..");
        expect(truncate("hello world", 0)).toBe("");
    });

    test("returns an empty string for negative lengths.", () => {
        expect(truncate("hello world", -1)).toBe("");
        expect(truncate("hello world", -5)).toBe("");
    });

    test("doesn't cut an emoji in half, so the result can be one shorter (regression: it left half of it, an invalid character).", () => {
        expect(truncate("ab👍cd", 3, "")).toBe("ab");
        expect(truncate("ab👍cd", 4, "")).toBe("ab👍");
        expect(truncate("ab👍cdef", 6)).toBe("ab...");
        expect(truncate("hello", 1, "👉👉")).toBe("");
        expect(truncate("hello", 3, "👉👉")).toBe("👉");
    });
});

describe("capitalize", () => {
    test("uppercases the first character.", () => {
        expect(capitalize("hello")).toBe("Hello");
        expect(capitalize("h")).toBe("H");
    });

    test("leaves the rest of the string untouched.", () => {
        expect(capitalize("hELLO")).toBe("HELLO");
        expect(capitalize("Already")).toBe("Already");
    });

    test("returns an empty string unchanged.", () => {
        expect(capitalize("")).toBe("");
    });

    test("uppercases a first character that takes two UTF-16 code units (regression: it only took the first half of it).", () => {
        // the Deseret letters are outside of the basic plane, with an uppercase/lowercase pair
        expect(capitalize("𐐨𐐯")).toBe("𐐀𐐯");
        expect(capitalize("👍 ok")).toBe("👍 ok");
    });
});

describe("escapeHtml", () => {
    test("escapes the five HTML metacharacters.", () => {
        expect(escapeHtml('<div class="x">a & b\'s</div>')).toBe(
            "&lt;div class=&quot;x&quot;&gt;a &amp; b&#39;s&lt;/div&gt;"
        );
    });

    test("escapes ampersands before other characters (no double-encoding).", () => {
        expect(escapeHtml("&lt;")).toBe("&amp;lt;");
    });

    test("leaves safe characters alone.", () => {
        expect(escapeHtml("hello world 123")).toBe("hello world 123");
    });
});

describe("escapeRegExp", () => {
    test("escapes regex metacharacters.", () => {
        expect(escapeRegExp("a.b*c+d?")).toBe("a\\.b\\*c\\+d\\?");
    });

    test("produces a string that matches the original literally inside a RegExp.", () => {
        const input = "1+1=2 (probably)";
        const regex = new RegExp(escapeRegExp(input));

        expect(regex.test(input)).toBe(true);
        expect(regex.test("1 1=2 (probably)")).toBe(false);
    });
});

describe("randomString", () => {
    test("returns a string of the requested length.", () => {
        expect(randomString(10).length).toBe(10);
        expect(randomString(1).length).toBe(1);
    });

    test("only uses characters from the alphabet.", () => {
        const alphabet = "ab";
        const result = randomString(50, alphabet);
        for (const ch of result) {
            expect(alphabet.includes(ch)).toBe(true);
        }
    });

    test("returns an empty string for invalid inputs.", () => {
        expect(randomString(0)).toBe("");
        expect(randomString(-5)).toBe("");
        expect(randomString(5, "")).toBe("");
    });
});

describe("template", () => {
    test("replaces placeholders with values from vars.", () => {
        expect(template("Hello, {{name}}!", { name: "World" })).toBe(
            "Hello, World!"
        );
    });

    test("tolerates whitespace inside the braces.", () => {
        expect(
            template("{{ greeting }}, {{name}}", { greeting: "Hi", name: "X" })
        ).toBe("Hi, X");
    });

    test("replaces missing keys with an empty string.", () => {
        expect(template("Hello, {{name}}!", {})).toBe("Hello, !");
    });

    test("stringifies non-string values.", () => {
        expect(template("count={{n}} ok={{ok}}", { n: 42, ok: true })).toBe(
            "count=42 ok=true"
        );
    });

    test("leaves text outside placeholders untouched.", () => {
        expect(template("no placeholders here", { name: "X" })).toBe(
            "no placeholders here"
        );
    });

    test("does not resolve inherited object properties.", () => {
        // keys like 'constructor'/'toString' must be treated as missing, not
        // pulled from Object.prototype.
        expect(template("[{{constructor}}|{{toString}}]", {})).toBe("[|]");
    });
});

describe("properties", () => {
    // any text: graphemes (like emojis with two UTF-16 code units, or combined characters), and any code point
    const text = fc.oneof(
        fc.string({ unit: "grapheme", maxLength: 30 }),
        fc.string({ unit: "binary", maxLength: 30 })
    );
    // half of a surrogate pair (an invalid character), which it can't leave in the result
    const LONE_SURROGATE =
        /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

    test("'truncate' keeps the start of the text within the length (one less at most), without cutting a character in half.", () => {
        fc.assert(
            fc.property(
                text,
                fc.integer({ min: -2, max: 40 }),
                fc.oneof(fc.constantFrom("...", "…", ""), text),
                (str, length, ellipsis) => {
                    fc.pre(!LONE_SURROGATE.test(str + ellipsis));
                    const result = truncate(str, length, ellipsis);

                    if (str.length <= length) {
                        expect(result).toBe(str);
                        return;
                    }

                    const budget = Math.max(length, 0);
                    expect(result.length).toBeLessThanOrEqual(budget);
                    expect(result.length).toBeGreaterThanOrEqual(budget - 1);
                    expect(result).not.toMatch(LONE_SURROGATE);

                    if (length > ellipsis.length) {
                        expect(result.endsWith(ellipsis)).toBe(true);
                        expect(
                            str.startsWith(
                                result.slice(0, result.length - ellipsis.length)
                            )
                        ).toBe(true);
                    }
                }
            )
        );
    });

    test("'slugify' gives words of lowercase letters and digits joined by single hyphens, which it leaves as they are.", () => {
        fc.assert(
            fc.property(text, (str) => {
                const slug = slugify(str);

                expect(slug).toMatch(/^([a-z0-9]+(-[a-z0-9]+)*)?$/);
                expect(slugify(slug)).toBe(slug);
            })
        );

        // the words in a text, between other (ascii) characters
        fc.assert(
            fc.property(
                fc.array(fc.stringMatching(/^[a-z0-9]{1,8}$/), {
                    minLength: 1,
                    maxLength: 5,
                }),
                fc.stringMatching(/^[ -/:-@[-`{-~]{1,3}$/),
                (words, separator) => {
                    expect(slugify(words.join(separator))).toBe(
                        words.join("-")
                    );
                }
            )
        );
    });

    test("'capitalize' only changes the first character (never cutting one in half), and capitalizing again changes nothing.", () => {
        fc.assert(
            fc.property(text, (str) => {
                fc.pre(!LONE_SURROGATE.test(str));
                const result = capitalize(str);
                const firstLength =
                    str.length > 0
                        ? String.fromCodePoint(str.codePointAt(0)!).length
                        : 0;

                expect(result.endsWith(str.slice(firstLength))).toBe(true);
                expect(result).not.toMatch(LONE_SURROGATE);
                expect(capitalize(result)).toBe(result);
            })
        );
    });

    test("'escapeRegExp' gives a pattern that matches exactly the text.", () => {
        fc.assert(
            fc.property(text, (str) => {
                fc.pre(!LONE_SURROGATE.test(str));
                const pattern = `^${escapeRegExp(str)}$`;

                for (const flags of ["", "u", "v"]) {
                    expect(new RegExp(pattern, flags).test(str)).toBe(true);
                }
            })
        );
    });

    test("'escapeHtml' gives html that is read back as the same text, in an element and in an attribute.", () => {
        fc.assert(
            fc.property(text, (str) => {
                // the html parser changes these whatever the escaping (a line break to '\n', and drops the NUL character)
                fc.pre(!/[\r\0]/.test(str) && !LONE_SURROGATE.test(str));
                const escaped = escapeHtml(str);
                const parsed = new DOMParser().parseFromString(
                    `<p title="${escaped}">${escaped}</p>`,
                    "text/html"
                );
                const element = parsed.querySelector("p")!;

                expect(escaped).not.toMatch(/[<>"']/);
                expect(element.textContent).toBe(str);
                expect(element.getAttribute("title")).toBe(str);
            })
        );
    });

    test("'template' replaces a placeholder with its value, and leaves a text without placeholders as it is.", () => {
        fc.assert(
            fc.property(
                text,
                fc.stringMatching(/^[\w$]{1,10}$/),
                fc.oneof(fc.string(), fc.integer(), fc.boolean()),
                (str, name, value) => {
                    fc.pre(!str.includes("{{"));
                    const vars = { [name]: value };

                    expect(template(str, vars)).toBe(str);
                    expect(template(`${str}{{${name}}}${str}`, vars)).toBe(
                        `${str}${String(value)}${str}`
                    );
                }
            )
        );
    });
});
