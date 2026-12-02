[**Utilities**](../README.md)

***

[Utilities](../README.md) / PollOptions

# Interface: PollOptions

Defined in: [source/async/async.ts:215](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L215)

## Properties

### interval

> **interval**: `number`

Defined in: [source/async/async.ts:217](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L217)

Milliseconds between checks.

***

### signal?

> `optional` **signal?**: `AbortSignal`

Defined in: [source/async/async.ts:221](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L221)

Stops polling: the promise rejects with the signal's reason (an `AbortError` `DOMException` by default), and the signal given to the running `check` aborts.

***

### timeout

> **timeout**: `number`

Defined in: [source/async/async.ts:219](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L219)

Total milliseconds before giving up and rejecting with a `TimeoutError` (including a check that is still running). The last check is at the deadline. Use `Infinity` to never give up.
