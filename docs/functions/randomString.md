[**Utilities**](../README.md)

***

[Utilities](../README.md) / randomString

# Function: randomString()

> **randomString**(`length`, `alphabet?`): `string`

Defined in: [source/string/string.ts:117](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/string/string.ts#L117)

Generates a random string of `length` characters drawn uniformly from `alphabet`.
Defaults to URL-safe alphanumerics. Returns an empty string if `length < 1` or
the alphabet is empty.

It uses `Math.random()`, which isn't cryptographically secure: don't use it for secrets (like tokens or passwords).

## Parameters

### length

`number`

### alphabet?

`string` = `DEFAULT_ALPHABET`

## Returns

`string`
