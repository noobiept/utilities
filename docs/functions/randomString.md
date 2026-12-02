[**Utilities**](../README.md)

***

[Utilities](../README.md) / randomString

# Function: randomString()

> **randomString**(`length`, `alphabet?`): `string`

Defined in: [source/string/string.ts:117](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/string/string.ts#L117)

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
