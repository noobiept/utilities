[**Utilities**](../README.md)

***

[Utilities](../README.md) / SleepOptions

# Interface: SleepOptions

Defined in: [source/async/async.ts:38](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L38)

## Properties

### signal?

> `optional` **signal?**: `AbortSignal`

Defined in: [source/async/async.ts:40](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L40)

Stops waiting: the promise rejects with the signal's reason (an `AbortError` `DOMException` by default).
