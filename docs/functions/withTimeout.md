[**Utilities**](../README.md)

***

[Utilities](../README.md) / withTimeout

# Function: withTimeout()

> **withTimeout**\<`T`\>(`task`, `ms`, `options?`): `Promise`\<`T`\>

Defined in: [source/async/async.ts:86](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L86)

Resolves with the value of `task` if it settles before `ms` elapses,
otherwise rejects with a `TimeoutError`. An `Infinity` timeout never rejects.

`task` is either a promise, or a function that returns one (or a value). The function gets an `AbortSignal`
that aborts when the time runs out (with the `TimeoutError` as the reason) or `options.signal` aborts,
so what it does can be canceled as well (a `fetch()` request, for example):

    const response = await withTimeout((signal) => fetch(url, { signal }), 5000);

The third argument can also be just the `TimeoutError` message.

## Type Parameters

### T

`T`

## Parameters

### task

`PromiseLike`\<`T`\> \| ((`signal`) => `T` \| `PromiseLike`\<`T`\>)

### ms

`number`

### options?

`string` \| [`WithTimeoutOptions`](../interfaces/WithTimeoutOptions.md) = `{}`

## Returns

`Promise`\<`T`\>
