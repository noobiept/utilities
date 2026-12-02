[**Utilities**](../README.md)

***

[Utilities](../README.md) / slugify

# Function: slugify()

> **slugify**(`str`): `string`

Defined in: [source/string/string.ts:23](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/string/string.ts#L23)

Converts a string to a URL-friendly slug.
Lowercases, strips diacritics (and writes letters like `ß`, `æ` or `ł` as `ss`, `ae` or `l`), collapses non-alphanumerics into single hyphens, and trims edges.
Other scripts (like Greek, Cyrillic, or Chinese) aren't transliterated, so they're dropped.

## Parameters

### str

`string`

## Returns

`string`
