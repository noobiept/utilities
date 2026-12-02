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
    format?: "daytime" | "partial_daytime" | "string" | "short_string";
    internationalization?: InternationalizationConfig;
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
 * - partial_daytime:
 *      `ss`, `mm:ss`, `hh:mm:ss` or "dd hh:mm:ss", depending on the time value.
 *
 * - string:
 *     `(d) days (h) hours (m) minutes (s) seconds`
 *
 * - short_string:
 *    `(d)d (h)h (m)m (s)s`
 *
 * The number of `units` can limit the number of units shown in the string/short_string formats (days/hours, or hours/minutes or minutes/seconds, and not days/hours/minutes for example (for a `units` with value 2)).
 *
 * The display string can be internationalized with the `internationalization` argument (when using the `string` or `short_string`).
 *
 * A negative time is shown with a minus sign (for example `-00:01:30`, or `-1 minute 30 seconds`).
 *
 * Throws a `RangeError` for an unknown `format`.
 *
 * Defaults:
 *     units: undefined (shows all non-zero if format is type `string` or `short_string`)
 *     format: string
 */
export function timeToString(args: TimeToStringArgs) {
    const { time } = args;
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
        case "short_string":
            return (
                sign + formatShortString(separated, units, internationalization)
            );

        case "daytime":
            return sign + formatDaytime(separated);

        case "partial_daytime":
            return sign + formatPartialDaytime(separated);

        case "string":
            return sign + formatString(separated, units, internationalization);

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

function formatString(
    time: SeparatedTime,
    units: number,
    { day, hour, minute, second }: InternationalizationConfig
): string {
    const names = [
        {
            single: " " + day.single,
            plural: " " + day.plural,
            time: time.days,
        },
        {
            single: " " + hour.single,
            plural: " " + hour.plural,
            time: time.hours,
        },
        {
            single: " " + minute.single,
            plural: " " + minute.plural,
            time: time.minutes,
        },
        {
            single: " " + second.single,
            plural: " " + second.plural,
            time: time.seconds,
        },
    ];

    let result = "";

    for (let a = 0; a < names.length; a++) {
        const item = names[a];

        if (item.time > 0) {
            if (result !== "") {
                result += " ";
            }

            result +=
                item.time === 1
                    ? item.time + item.single
                    : item.time + item.plural;
            units--;

            // reached the limit of the units that we want to display
            if (units === 0) {
                break;
            }
        }
    }

    return result !== "" ? result : `0 ${second.plural}`;
}

function formatShortString(
    time: SeparatedTime,
    units: number,
    { day, hour, minute, second }: InternationalizationConfig
): string {
    const secondChar = second.single.charAt(0);
    const names = [
        { name: day.single.charAt(0), time: time.days },
        { name: hour.single.charAt(0), time: time.hours },
        { name: minute.single.charAt(0), time: time.minutes },
        { name: secondChar, time: time.seconds },
    ];

    let result = "";

    for (let a = 0; a < names.length; a++) {
        const item = names[a];

        if (item.time > 0) {
            if (result !== "") {
                result += ` ${item.time}${item.name}`;
            } else {
                result += `${item.time}${item.name}`;
            }

            units--;

            // reached the limit of the units that we want to display
            if (units === 0) {
                break;
            }
        }
    }

    return result !== "" ? result : `0${secondChar}`;
}
