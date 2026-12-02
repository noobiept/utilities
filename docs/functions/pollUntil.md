[**Utilities**](../README.md)

***

[Utilities](../README.md) / pollUntil

# Function: pollUntil()

> **pollUntil**\<`T`\>(`check`, `options`): `Promise`\<`T`\>

Defined in: [source/async/async.ts:236](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L236)

Calls `check` repeatedly until it returns a truthy value (which is then returned),
or until `timeout` is exceeded (rejects with `TimeoutError`). A `check` that rejects/throws stops the polling, with its error.

`check` gets an `AbortSignal` that aborts when `pollUntil` gives up on it (when the time runs out, with the `TimeoutError` as the reason,
or `options.signal` aborts), so what it does can be canceled as well (a `fetch()` request, for example):

    const job = await pollUntil(
        (signal) => fetch(url, { signal }).then((response) => response.json()).then((job) => job.done && job),
        { interval: 1000, timeout: 60000 }
    );

## Type Parameters

### T

`T`

## Parameters

### check

(`signal`) => `false` \| `T` \| `Promise`\<`false` \| `T` \| `null` \| `undefined`\> \| `null` \| `undefined`

### options

[`PollOptions`](../interfaces/PollOptions.md)

## Returns

`Promise`\<`T`\>
