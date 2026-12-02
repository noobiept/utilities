[**Utilities**](../README.md)

***

[Utilities](../README.md) / WithTimeoutOptions

# Interface: WithTimeoutOptions

Defined in: [source/async/async.ts:67](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L67)

## Properties

### message?

> `optional` **message?**: `string`

Defined in: [source/async/async.ts:69](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L69)

The message of the `TimeoutError`.

***

### signal?

> `optional` **signal?**: `AbortSignal`

Defined in: [source/async/async.ts:71](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L71)

Stops waiting: the promise rejects with the signal's reason (an `AbortError` `DOMException` by default), and the signal given to `task` aborts.
