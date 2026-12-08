import { describe, test, expect } from "vitest";
import fc from "fast-check";
import { timeToString } from "./time_to_string.js";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("timeToString", () => {
    test("The 'string', 'shortString', 'daytime' and 'partialDaytime' formats.", () => {
        const values = [
            {
                time: 0,
                string: "0 seconds",
                short: "0s",
                daytime: "00:00:00",
                partial: "0",
            },
            {
                time: SECOND,
                string: "1 second",
                short: "1s",
                daytime: "00:00:01",
                partial: "1",
            },
            {
                time: 30 * SECOND,
                string: "30 seconds",
                short: "30s",
                daytime: "00:00:30",
                partial: "30",
            },
            {
                time: MINUTE,
                string: "1 minute",
                short: "1m",
                daytime: "00:01:00",
                partial: "1:00",
            },
            {
                time: MINUTE + SECOND,
                string: "1 minute 1 second",
                short: "1m 1s",
                daytime: "00:01:01",
                partial: "1:01",
            },
            {
                time: 2 * MINUTE + 30 * SECOND,
                string: "2 minutes 30 seconds",
                short: "2m 30s",
                daytime: "00:02:30",
                partial: "2:30",
            },
            {
                time: HOUR,
                string: "1 hour",
                short: "1h",
                daytime: "01:00:00",
                partial: "1:00:00",
            },
            {
                time: HOUR + SECOND,
                string: "1 hour 1 second",
                short: "1h 1s",
                daytime: "01:00:01",
                partial: "1:00:01",
            },
            {
                time: HOUR + 2 * MINUTE,
                string: "1 hour 2 minutes",
                short: "1h 2m",
                daytime: "01:02:00",
                partial: "1:02:00",
            },
            {
                time: HOUR + 5 * SECOND,
                string: "1 hour 5 seconds",
                short: "1h 5s",
                daytime: "01:00:05",
                partial: "1:00:05",
            },
            {
                time: 2 * HOUR + 30 * MINUTE,
                string: "2 hours 30 minutes",
                short: "2h 30m",
                daytime: "02:30:00",
                partial: "2:30:00",
            },
            {
                time: 10 * HOUR + 7 * MINUTE + 21 * SECOND,
                string: "10 hours 7 minutes 21 seconds",
                short: "10h 7m 21s",
                daytime: "10:07:21",
                partial: "10:07:21",
            },
            {
                time: DAY,
                string: "1 day",
                short: "1d",
                daytime: "1 00:00:00",
                partial: "1 00:00:00",
            },
            {
                time: DAY + 30 * MINUTE,
                string: "1 day 30 minutes",
                short: "1d 30m",
                daytime: "1 00:30:00",
                partial: "1 00:30:00",
            },
            {
                time: 10 * DAY + 20 * SECOND,
                string: "10 days 20 seconds",
                short: "10d 20s",
                daytime: "10 00:00:20",
                partial: "10 00:00:20",
            },
        ];

        for (let a = 0; a < values.length; a++) {
            const value = values[a];
            const stringResult = timeToString({ time: value.time });
            const shortStringResult = timeToString({
                time: value.time,
                format: "shortString",
            });
            const daytimeResult = timeToString({
                time: value.time,
                format: "daytime",
            });
            const partialDaytimeResult = timeToString({
                time: value.time,
                format: "partialDaytime",
            });

            expect(stringResult).toBe(value.string);
            expect(shortStringResult).toBe(value.short);
            expect(daytimeResult).toBe(value.daytime);
            expect(partialDaytimeResult).toBe(value.partial);
        }
    });

    test("Seconds that round up to 60 carry over to the higher units.", () => {
        // 59999ms rounds to 60 seconds, which should carry over to '1 minute'
        expect(timeToString({ time: MINUTE - 1 })).toBe("1 minute");
        expect(timeToString({ time: MINUTE - 1, format: "daytime" })).toBe(
            "00:01:00"
        );

        // cascades all the way up (59:59.999 -> 1 hour, 23:59:59.999 -> 1 day)
        expect(timeToString({ time: HOUR - 1 })).toBe("1 hour");
        expect(timeToString({ time: DAY - 1, format: "daytime" })).toBe(
            "1 00:00:00"
        );

        // below the rounding threshold it still shows the fractional seconds
        expect(timeToString({ time: MINUTE - 10 })).toBe("59.99 seconds");
    });

    test("Negative times get a minus sign (regression: they gave values like '-1:-1:-1.5').", () => {
        const time = -(MINUTE + 30 * SECOND);

        expect(timeToString({ time })).toBe("-1 minute 30 seconds");
        expect(timeToString({ time, format: "shortString" })).toBe("-1m 30s");
        expect(timeToString({ time, format: "daytime" })).toBe("-00:01:30");
        expect(timeToString({ time, format: "partialDaytime" })).toBe("-1:30");
        expect(timeToString({ time: -1500, format: "daytime" })).toBe(
            "-00:00:01.5"
        );

        // the rounding carries over the same way as with positive times
        expect(timeToString({ time: -(MINUTE - 1) })).toBe("-1 minute");

        // no sign when it rounds to zero
        expect(timeToString({ time: -4 })).toBe("0 seconds");
        expect(timeToString({ time: -4, format: "daytime" })).toBe("00:00:00");
    });

    test("Fractional seconds keep the padding on the 'daytime' formats.", () => {
        expect(timeToString({ time: 1500, format: "daytime" })).toBe(
            "00:00:01.5"
        );
        expect(timeToString({ time: 1500, format: "partialDaytime" })).toBe(
            "1.5"
        );
        expect(
            timeToString({ time: MINUTE + 1500, format: "partialDaytime" })
        ).toBe("1:01.5");
        expect(timeToString({ time: 1500 })).toBe("1.5 seconds");
    });

    test("The 'units' argument.", () => {
        const values = [
            // test default value (undefined, should show all non-zero units)
            {
                time: DAY + HOUR + MINUTE + SECOND,
                units: undefined,
                string: "1 day 1 hour 1 minute 1 second",
                short: "1d 1h 1m 1s",
            },
            {
                time: DAY + MINUTE + SECOND,
                units: undefined,
                string: "1 day 1 minute 1 second",
                short: "1d 1m 1s",
            },

            // test with 3 units
            {
                time: DAY + 30 * MINUTE + SECOND,
                units: 3,
                string: "1 day 30 minutes 1 second",
                short: "1d 30m 1s",
            },

            // test with more units than actually shown (doesn't show when the unit value is 0)
            {
                time: DAY,
                units: 4,
                string: "1 day",
                short: "1d",
            },
            // test with less units than could have been
            {
                time: DAY + HOUR + MINUTE + SECOND,
                units: 1,
                string: "1 day",
                short: "1d",
            },
            // test with <1 unit (should go to the default units value)
            {
                time: DAY + HOUR + SECOND,
                units: 0,
                string: "1 day 1 hour 1 second",
                short: "1d 1h 1s",
            },
        ];

        values.forEach((value) => {
            const stringResult = timeToString({
                time: value.time,
                format: "string",
                units: value.units,
            });
            const shortStringResult = timeToString({
                time: value.time,
                format: "shortString",
                units: value.units,
            });

            expect(stringResult).toBe(value.string);
            expect(shortStringResult).toBe(value.short);
        });

        // doesn't have an impact when it has a different format than `string`
        expect(
            timeToString({
                time: DAY + HOUR + MINUTE + SECOND,
                units: 2,
                format: "daytime",
            })
        ).toBe("1 01:01:01");
    });

    test("Different display values for the day/hour/minute/second units.", () => {
        const internationalization = {
            day: {
                single: "Tag",
                plural: "Tage",
            },
            hour: {
                single: "Stunde",
                plural: "Stunden",
            },
            minute: {
                single: "Minute",
                plural: "Minuten",
            },
            second: {
                single: "Sekunde",
                plural: "Sekunden",
            },
        };

        expect(
            timeToString({
                time: DAY + HOUR + MINUTE + SECOND,
                format: "string",
                internationalization,
            })
        ).toBe("1 Tag 1 Stunde 1 Minute 1 Sekunde");

        expect(
            timeToString({
                time: 2 * DAY + 2 * HOUR + 2 * MINUTE + 2 * SECOND,
                format: "string",
                internationalization,
            })
        ).toBe("2 Tage 2 Stunden 2 Minuten 2 Sekunden");

        expect(
            timeToString({
                time: 0,
                format: "string",
                internationalization,
            })
        ).toBe("0 Sekunden");

        expect(
            timeToString({
                time: DAY + HOUR + MINUTE + SECOND,
                format: "shortString",
                internationalization,
            })
        ).toBe("1T 1S 1M 1S");

        expect(
            timeToString({
                time: 0,
                format: "shortString",
                internationalization,
            })
        ).toBe("0S");
    });

    test("The old names of the formats ('partial_daytime' and 'short_string') still work the same (deprecated).", () => {
        const time = DAY + MINUTE + 1500;

        expect(timeToString({ time, format: "partial_daytime" })).toBe(
            timeToString({ time, format: "partialDaytime" })
        );
        expect(timeToString({ time, format: "short_string" })).toBe(
            timeToString({ time, format: "shortString" })
        );
        expect(
            timeToString({ time, format: "short_string", locale: "pt" })
        ).toBe(timeToString({ time, format: "shortString", locale: "pt" }));
    });

    test("An unknown format throws a RangeError (regression: it returned undefined).", () => {
        expect(() =>
            timeToString({ time: 1000, format: "unknown" as "string" })
        ).toThrow(RangeError);
    });

    test("Writes the 'string' and 'shortString' formats in the language of 'locale'.", () => {
        const time = DAY + 2 * HOUR + MINUTE + 5 * SECOND;

        expect(timeToString({ time, locale: "en" })).toBe(
            "1 day, 2 hours, 1 minute, 5 seconds"
        );
        expect(timeToString({ time, locale: "pt" })).toBe(
            "1 dia, 2 horas, 1 minuto e 5 segundos"
        );
        // the first one of the list that is supported
        expect(timeToString({ time, locale: ["xx", "pt"] })).toBe(
            "1 dia, 2 horas, 1 minuto e 5 segundos"
        );

        // the plural forms of the language (Polish has a different one for 2 to 4, and 5 or more), which 'internationalization' can't do
        expect(timeToString({ time: 2 * MINUTE, locale: "pl" })).toBe(
            "2 minuty"
        );
        expect(timeToString({ time: 5 * MINUTE, locale: "pl" })).toBe(
            "5 minut"
        );

        // the number format of the language, and its plural rules for 0 and fractions (singular in Brazilian Portuguese, plural in European Portuguese)
        expect(timeToString({ time: 1500, locale: "pt" })).toBe("1,5 segundo");
        expect(timeToString({ time: 1500, locale: "pt-PT" })).toBe(
            "1,5 segundos"
        );
        expect(timeToString({ time: 0, locale: "pt" })).toBe("0 segundo");
        expect(timeToString({ time: 0, locale: "pt-PT" })).toBe("0 segundos");
        expect(timeToString({ time: -90 * SECOND, locale: "pt" })).toBe(
            "-1 minuto e 30 segundos"
        );
        expect(timeToString({ time, units: 2, locale: "pt" })).toBe(
            "1 dia e 2 horas"
        );

        // the 'daytime' formats don't have words to translate
        expect(timeToString({ time, format: "daytime", locale: "pt" })).toBe(
            timeToString({ time, format: "daytime" })
        );
    });

    test("With a 'locale', it's the same text as 'Intl.DurationFormat'.", () => {
        type DurationFormat = new (
            locale: string,
            options: { style: string }
        ) => { format(duration: object): string };
        const DurationFormat = (
            Intl as unknown as { DurationFormat?: DurationFormat }
        ).DurationFormat;

        // it's in Node.js 23 or newer
        expect(DurationFormat).toBeDefined();

        const times = [
            { days: 3, hours: 0, minutes: 12, seconds: 0 },
            { days: 0, hours: 1, minutes: 1, seconds: 1 },
            { days: 0, hours: 0, minutes: 0, seconds: 42 },
            { days: 1, hours: 23, minutes: 59, seconds: 59 },
        ];

        for (const locale of ["en", "pt", "de", "pl", "ja", "ar", "fr"]) {
            for (const { days, hours, minutes, seconds } of times) {
                const time =
                    days * DAY +
                    hours * HOUR +
                    minutes * MINUTE +
                    seconds * SECOND;
                // without the zero units (which it shows as '0 hours')
                const duration = Object.fromEntries(
                    Object.entries({ days, hours, minutes, seconds }).filter(
                        ([, value]) => value > 0
                    )
                );

                expect(timeToString({ time, locale })).toBe(
                    new DurationFormat!(locale, { style: "long" }).format(
                        duration
                    )
                );
                expect(
                    timeToString({ time, locale, format: "shortString" })
                ).toBe(
                    new DurationFormat!(locale, { style: "narrow" }).format(
                        duration
                    )
                );
            }
        }
    });
});

describe("properties", () => {
    const formats = fc.constantFrom(
        "daytime",
        "partialDaytime",
        "string",
        "shortString"
    ) as fc.Arbitrary<"daytime" | "partialDaytime" | "string" | "shortString">;

    test("The 'daytime' format is read back as the same time.", () => {
        fc.assert(
            fc.property(
                fc.integer({ min: 0, max: 1000 * 24 * 3600 }),
                (seconds) => {
                    const time = seconds * SECOND;
                    const match = /^(?:(\d+) )?(\d{2}):(\d{2}):(\d{2})$/.exec(
                        timeToString({ time, format: "daytime" })
                    );

                    expect(match).not.toBeNull();
                    const [, days = "0", hours, minutes, secondsText] = match!;
                    expect(
                        Number(days) * DAY +
                            Number(hours) * HOUR +
                            Number(minutes) * MINUTE +
                            Number(secondsText) * SECOND
                    ).toBe(time);
                }
            )
        );
    });

    test("A negative time is the same text with a minus sign, and the 'string' formats show at most 'units' units.", () => {
        fc.assert(
            fc.property(
                // in hundredths of a second, so it doesn't round to zero
                fc.integer({ min: 1, max: 10 ** 9 }).map((value) => value * 10),
                formats,
                fc.integer({ min: 0, max: 4 }),
                fc.constantFrom(undefined, "en", "pt", "de"),
                (time, format, units, locale) => {
                    const text = timeToString({ time, format, units, locale });

                    expect(
                        timeToString({ time: -time, format, units, locale })
                    ).toBe(`-${text}`);

                    if (format === "string" || format === "shortString") {
                        const shown = text.match(/\d+([.,]\d+)?/g)!.length;

                        expect(shown).toBeLessThanOrEqual(
                            units >= 1 ? units : 4
                        );
                    }
                }
            )
        );
    });
});
