import { round } from "../number/number.js";
import { isNumber } from "../is_type/is_type.js";

export type SeparatedTime = {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
};

export type UnitDescription = {
    single: string;
    plural: string;
};

export type InternationalizationConfig = {
    day: UnitDescription;
    hour: UnitDescription;
    minute: UnitDescription;
    second: UnitDescription;
};

export interface TimeToStringArgs {
    time: number;
    units?: number;
    /**
     * How the time is written (`"string"` by default), see `timeToString`.
     * `"partial_daytime"` and `"short_string"` are the old names of `"partialDaytime"` and `"shortString"` (deprecated, they're no longer accepted in v10).
     */
    format?:
        | "daytime"
        | "partialDaytime"
        | "string"
        | "shortString"
        | "partial_daytime"
        | "short_string";
    /** The names of the units, for the `string` and `shortString` formats (in English by default). Not used with a `locale`. */
    internationalization?: InternationalizationConfig;
    /**
     * Writes the `string` and `shortString` formats in this language (like `"pt"`, `"de-CH"`, or a list of them in order of preference), with the plural forms and the number format of the language: `"1 hora e 30,5 segundos"`, or `"1 h 30,5 s"`.
     * It's the same text as `Intl.DurationFormat` (with the `long` and `narrow` styles), but works in older browsers as well.
     */
    locale?: Intl.LocalesArgument;
}

const defaultInternationalization: InternationalizationConfig = {
    day: {
        single: "day",
        plural: "days",
    },
    hour: {
        single: "hour",
        plural: "hours",
    },
    minute: {
        single: "minute",
        plural: "minutes",
    },
    second: {
        single: "second",
        plural: "seconds",
    },
};

/**
 * Converts a time (in milliseconds) to a string (with the number of days/hours...).
 * The units available are: day/hour/minute/second.
 *
 * There's 4 possible display formats.
 *
 * - daytime:
 *     `dd hh:mm:ss` or `hh:mm:ss` (where d=day, h=hour, m=minute, s=second)
 *
 * - partialDaytime:
 *      `ss`, `mm:ss`, `hh:mm:ss` or "dd hh:mm:ss", depending on the time value.
 *
 * - string:
 *     `(d) days (h) hours (m) minutes (s) seconds`
 *
 * - shortString:
 *    `(d)d (h)h (m)m (s)s`
 *
 * (`partial_daytime` and `short_string` are the old names of `partialDaytime` and `shortString`, deprecated.)
 *
 * The number of `units` can limit the number of units shown in the string/shortString formats (days/hours, or hours/minutes or minutes/seconds, and not days/hours/minutes for example (for a `units` with value 2)).
 *
 * The `string` and `shortString` formats can be written in another language with `locale` (like `"pt"`), which uses the browser's translations (`Intl`), or with your own names of the units (`internationalization`).
 *
 * A negative time is shown with a minus sign (for example `-00:01:30`, or `-1 minute 30 seconds`).
 *
 * Throws a `RangeError` for an unknown `format`.
 *
 * Defaults:
 *     units: undefined (shows all non-zero if format is type `string` or `shortString`)
 *     format: string
 */
export function timeToString(args: TimeToStringArgs) {
    const { time, locale } = args;
    let { units, format, internationalization } = args;

    // setup the default values if not provided
    if (!isNumber(units) || units < 1) {
        units = -1; // means it shows all non-zero units
    }

    if (!format) {
        format = "string";
    }

    if (!internationalization) {
        internationalization = defaultInternationalization;
    }

    // :: convert to days/hours :: //

    //in milliseconds
    const second = 1000;
    const minute = 60 * second;
    const hour = 60 * minute;
    const day = 24 * hour;

    // count the number of days/hours/minutes/seconds (of the absolute value, a negative time just gets a minus sign in the end)
    let remainder = Math.abs(time);

    let daysLeft = Math.floor(remainder / day);
    remainder = remainder % day;

    let hoursLeft = Math.floor(remainder / hour);
    remainder = remainder % hour;

    let minutesLeft = Math.floor(remainder / minute);
    remainder = remainder % minute;

    let secondsLeft = round(remainder / second, 2);

    // the seconds rounding can hit 60 (for example 59999 milliseconds), carry it over to the higher units so we don't end up with '59 minutes 60 seconds' instead of '1 hour'
    if (secondsLeft >= 60) {
        secondsLeft = 0;
        minutesLeft++;

        if (minutesLeft >= 60) {
            minutesLeft = 0;
            hoursLeft++;

            if (hoursLeft >= 24) {
                hoursLeft = 0;
                daysLeft++;
            }
        }
    }

    const separated = {
        days: daysLeft,
        hours: hoursLeft,
        minutes: minutesLeft,
        seconds: secondsLeft,
    };

    // :: construct the string :: //

    // a negative time (a count-down timer that went past zero, for example), unless it rounds to zero
    const isZero =
        daysLeft === 0 &&
        hoursLeft === 0 &&
        minutesLeft === 0 &&
        secondsLeft === 0;
    const sign = time < 0 && !isZero ? "-" : "";

    switch (format) {
        case "shortString":
        case "short_string":
            return (
                sign +
                (locale === undefined
                    ? formatShortString(separated, units, internationalization)
                    : formatLocale(separated, units, locale, "narrow"))
            );

        case "daytime":
            return sign + formatDaytime(separated);

        case "partialDaytime":
        case "partial_daytime":
            return sign + formatPartialDaytime(separated);

        case "string":
            return (
                sign +
                (locale === undefined
                    ? formatString(separated, units, internationalization)
                    : formatLocale(separated, units, locale, "long"))
            );

        // only from JavaScript, or a cast (regression: it returned 'undefined')
        default:
            throw new RangeError(
                `timeToString: unknown format '${String(format)}'.`
            );
    }
}

/**
 * Pad a time value to 2 digits, while keeping the decimal part intact (if there's one).
 * Seconds can be fractional (for example `1.5`), and padding the whole string would skip the leading zero (we want `01.5` instead of `1.5`).
 */
function padTimeValue(value: number): string {
    const [integerPart, decimalPart] = value.toString().split(".");
    const padded = integerPart.padStart(2, "0");

    return decimalPart ? `${padded}.${decimalPart}` : padded;
}

function formatDaytime(time: SeparatedTime): string {
    let date = "";

    if (time.days > 0) {
        date += `${time.days} `;
    }

    const hoursString = padTimeValue(time.hours);
    const minutesString = padTimeValue(time.minutes);
    const secondsString = padTimeValue(time.seconds);

    date += `${hoursString}:${minutesString}:${secondsString}`;

    return date;
}

function formatPartialDaytime(time: SeparatedTime): string {
    const values = [
        {
            value: time.days,
            separator: "",
        },
        {
            value: time.hours,
            separator: " ",
        },
        {
            value: time.minutes,
            separator: ":",
        },
        {
            value: time.seconds,
            separator: ":",
        },
    ];

    let date = "";

    // first value isn't padded
    let foundFirst = false;
    for (let a = 0; a < values.length; a++) {
        const item = values[a];

        if (foundFirst) {
            date += item.separator + padTimeValue(item.value);
        } else if (item.value > 0) {
            foundFirst = true;
            date += item.value.toString();
        }
    }

    if (date === "") {
        date = "0";
    }

    return date;
}

type Unit = "day" | "hour" | "minute" | "second";

/**
 * The units that the `string` formats show: the ones that aren't zero (from the largest), up to `units` of them (all of them when it's negative).
 */
function shownUnits(time: SeparatedTime, units: number) {
    const all: { unit: Unit; value: number }[] = [
        { unit: "day", value: time.days },
        { unit: "hour", value: time.hours },
        { unit: "minute", value: time.minutes },
        { unit: "second", value: time.seconds },
    ];
    const nonZero = all.filter((item) => item.value > 0);

    return units < 0 ? nonZero : nonZero.slice(0, units);
}

function formatString(
    time: SeparatedTime,
    units: number,
    names: InternationalizationConfig
): string {
    const shown = shownUnits(time, units);

    if (shown.length === 0) {
        return `0 ${names.second.plural}`;
    }

    return shown
        .map(
            ({ unit, value }) =>
                `${value} ${value === 1 ? names[unit].single : names[unit].plural}`
        )
        .join(" ");
}

function formatShortString(
    time: SeparatedTime,
    units: number,
    names: InternationalizationConfig
): string {
    const shown = shownUnits(time, units);

    if (shown.length === 0) {
        return `0${names.second.single.charAt(0)}`;
    }

    return shown
        .map(({ unit, value }) => `${value}${names[unit].single.charAt(0)}`)
        .join(" ");
}

/**
 * The `string`/`shortString` formats in the language of `locale`, with `Intl` (each unit with the plural form and the number format of the language, and the list of them joined like in the language).
 * It's what `Intl.DurationFormat` does, which is too recent for some of the browsers that the library supports.
 */
function formatLocale(
    time: SeparatedTime,
    units: number,
    locale: Intl.LocalesArgument,
    display: "long" | "narrow"
): string {
    const shown = shownUnits(time, units);
    const parts = (
        shown.length > 0 ? shown : [{ unit: "second" as Unit, value: 0 }]
    ).map(({ unit, value }) =>
        new Intl.NumberFormat(locale, {
            style: "unit",
            unit,
            unitDisplay: display,
        }).format(value)
    );

    return new Intl.ListFormat(locale, { style: display, type: "unit" }).format(
        parts
    );
}
