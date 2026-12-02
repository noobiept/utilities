[**Utilities**](../README.md)

***

[Utilities](../README.md) / truncate

# Function: truncate()

> **truncate**(`str`, `length`, `ellipsis?`): `string`

Defined in: [source/string/string.ts:45](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/string/string.ts#L45)

Truncates `str` so the result is at most `length` characters long.
The ellipsis (default `"..."`) is included in the length budget. If the input
already fits, it's returned unchanged.

The length is in UTF-16 code units (like `str.length`), and a character that takes two of them (like an emoji) is never cut in half,
so the result can be one shorter than `length`.

## Parameters

### str

`string`

### length

`number`

### ellipsis?

`string` = `"..."`

## Returns

`string`
