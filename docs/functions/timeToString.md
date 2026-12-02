[**Utilities**](../README.md)

***

[Utilities](../README.md) / timeToString

# Function: timeToString()

> **timeToString**(`args`): `string`

Defined in: [source/time\_to\_string/time\_to\_string.ts:79](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/time_to_string/time_to_string.ts#L79)

Converts a time (in milliseconds) to a string (with the number of days/hours...).
The units available are: day/hour/minute/second.

There's 4 possible display formats.

- daytime:
    `dd hh:mm:ss` or `hh:mm:ss` (where d=day, h=hour, m=minute, s=second)

- partial_daytime:
     `ss`, `mm:ss`, `hh:mm:ss` or "dd hh:mm:ss", depending on the time value.

- string:
    `(d) days (h) hours (m) minutes (s) seconds`

- short_string:
   `(d)d (h)h (m)m (s)s`

The number of `units` can limit the number of units shown in the string/short_string formats (days/hours, or hours/minutes or minutes/seconds, and not days/hours/minutes for example (for a `units` with value 2)).

The display string can be internationalized with the `internationalization` argument (when using the `string` or `short_string`).

A negative time is shown with a minus sign (for example `-00:01:30`, or `-1 minute 30 seconds`).

Throws a `RangeError` for an unknown `format`.

Defaults:
    units: undefined (shows all non-zero if format is type `string` or `short_string`)
    format: string

## Parameters

### args

[`TimeToStringArgs`](../interfaces/TimeToStringArgs.md)

## Returns

`string`
