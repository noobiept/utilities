// ---------- String Utilities ---------- //

// the latin letters that don't decompose into a base letter and a diacritic (so stripping the diacritics doesn't take care of them)
const LATIN_LETTERS: Record<string, string> = {
    ß: "ss",
    æ: "ae",
    œ: "oe",
    ø: "o",
    ł: "l",
    đ: "d",
    ð: "d",
    þ: "th",
    ħ: "h",
    ŧ: "t",
    ı: "i",
};

export interface SlugifyOptions {
    /**
     * Keeps the letters and digits of every script (lowercased, with their accents), like `"привет-мир"`, `"東京-2025"`, or `"olá-mundo"`, instead of only the latin letters (without their accents) and the digits.
     * Browsers show them in the address bar as they are (they're percent-encoded in the request).
     */
    unicode?: boolean;
}

/**
 * Converts a string to a URL-friendly slug.
 * Lowercases, strips diacritics (and writes letters like `ß`, `æ` or `ł` as `ss`, `ae` or `l`), collapses non-alphanumerics into single hyphens, and trims edges.
 * Other scripts (like Greek, Cyrillic, or Chinese) aren't transliterated, so they're dropped, unless the `unicode` option keeps them.
 */
export function slugify(str: string, options: SlugifyOptions = {}): string {
    if (options.unicode) {
        return (
            str
                // the compatibility characters as the usual ones (like 'ﬁ' as 'fi', or a full-width 'Ａ' as 'A'), and a letter with a separate accent as one
                .normalize("NFKC")
                .toLowerCase()
                .normalize("NFKC")
                .replace(/[^\p{L}\p{N}\p{M}]+/gu, "-")
                .replace(/^-+|-+$/g, "")
        );
    }

    return (
        str
            .normalize("NFKD")
            .replace(/\p{M}/gu, "")
            .toLowerCase()
            // (regression: they were dropped, so 'Straße' was 'stra-e')
            .replace(/[ßæœøłđðþħŧı]/g, (letter) => LATIN_LETTERS[letter])
            .trim()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
    );
}

/**
 * Truncates `str` so the result is at most `length` characters long.
 * The ellipsis (default `"..."`) is included in the length budget. If the input
 * already fits, it's returned unchanged.
 *
 * The length is in UTF-16 code units (like `str.length`, and an input's `maxlength`), and it's never cut in the middle of a character as it's shown:
 * one that takes several code units (like an emoji, a flag, or a letter with a separate accent) is kept whole or left out, so the result can be a bit shorter than `length`.
 * (Without `Intl.Segmenter`, in Firefox before 2024, it only keeps the characters of two code units whole, like most emojis.)
 */
export function truncate(
    str: string,
    length: number,
    ellipsis = "..."
): string {
    if (str.length <= length) {
        return str;
    }
    if (length <= ellipsis.length) {
        return sliceStart(ellipsis, Math.max(0, length));
    }
    return sliceStart(str, length - ellipsis.length) + ellipsis;
}

let graphemes: Intl.Segmenter | undefined;

/**
 * The start of `str`, up to `end` (in UTF-16 code units), without cutting a character as it's shown (a grapheme) in half.
 */
function sliceStart(str: string, end: number) {
    if (end >= str.length) {
        return str;
    }

    if (typeof Intl.Segmenter !== "function") {
        return sliceStartByCodePoint(str, end);
    }

    graphemes ??= new Intl.Segmenter(undefined, { granularity: "grapheme" });

    let cut = 0;
    for (const { index, segment } of graphemes.segment(str)) {
        if (index + segment.length > end) {
            break;
        }
        cut = index + segment.length;
    }

    return str.slice(0, cut);
}

/**
 * The start of `str`, up to `end` (in UTF-16 code units), without cutting a surrogate pair in half (regression: an emoji cut in half left an invalid character).
 */
function sliceStartByCodePoint(str: string, end: number) {
    const last = str.charCodeAt(end - 1);

    // a high surrogate is the first half of a pair, it's not a character on its own
    if (last >= 0xd800 && last <= 0xdbff) {
        return str.slice(0, end - 1);
    }

    return str.slice(0, end);
}

/**
 * Uppercases the first character of the string. The rest is left untouched.
 * With a `locale`, it's uppercased like in that language (in Turkish, `i` is `İ`), otherwise the same way in any language.
 */
export function capitalize(str: string, locale?: Intl.LocalesArgument): string {
    if (str.length === 0) {
        return str;
    }

    // the whole first character, which can take two UTF-16 code units (regression: only the first half of it was taken)
    const first = String.fromCodePoint(str.codePointAt(0)!);

    const upper =
        locale === undefined
            ? first.toUpperCase()
            : first.toLocaleUpperCase(locale);

    return upper + str.slice(first.length);
}

/**
 * Escapes the five HTML metacharacters (`& < > " '`) so the result is safe to
 * interpolate into HTML text content or attribute values.
 */
export function escapeHtml(str: string): string {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

/**
 * Escapes regex metacharacters so the string can be used as a literal inside a `RegExp`.
 */
export function escapeRegExp(str: string): string {
    return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const DEFAULT_ALPHABET =
    "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/**
 * Generates a random string of `length` characters drawn uniformly from `alphabet`.
 * Defaults to URL-safe alphanumerics. Returns an empty string if `length < 1` or
 * the alphabet is empty.
 *
 * It uses `Math.random()`, which isn't cryptographically secure: don't use it for secrets (like tokens or passwords).
 */
export function randomString(
    length: number,
    alphabet = DEFAULT_ALPHABET
): string {
    if (length < 1 || alphabet.length === 0) {
        return "";
    }

    let result = "";
    for (let i = 0; i < length; i++) {
        result += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    return result;
}

/**
 * Interpolates `{{name}}` placeholders in `str` using values from `vars`.
 * Whitespace inside the braces is tolerated (`{{ name }}` works too).
 * Missing keys are replaced with an empty string.
 */
export function template(
    str: string,
    vars: Record<string, string | number | boolean>
): string {
    return str.replace(/\{\{\s*([\w$]+)\s*\}\}/g, (_, key) => {
        const value = Object.prototype.hasOwnProperty.call(vars, key)
            ? vars[key]
            : undefined;
        return value !== undefined ? String(value) : "";
    });
}
