[**Utilities**](../README.md)

***

[Utilities](../README.md) / sleep

# Function: sleep()

> **sleep**(`ms`, `options?`): `Promise`\<`void`\>

Defined in: [source/async/async.ts:47](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L47)

Returns a promise that resolves after `ms` milliseconds (an `Infinity` delay never resolves).
It can be canceled with an `AbortSignal`.

## Parameters

### ms

`number`

### options?

[`SleepOptions`](../interfaces/SleepOptions.md) = `{}`

## Returns

`Promise`\<`void`\>
