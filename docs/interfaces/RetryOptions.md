[**Utilities**](../README.md)

***

[Utilities](../README.md) / RetryOptions

# Interface: RetryOptions

Defined in: [source/async/async.ts:157](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L157)

## Properties

### attempts

> **attempts**: `number`

Defined in: [source/async/async.ts:159](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L159)

Total number of attempts (including the first one). Must be >= 1 (a fraction is rounded down).

***

### backoff?

> `optional` **backoff?**: `number`

Defined in: [source/async/async.ts:163](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L163)

Multiplier applied to `delay` after each failed attempt. Defaults to 1 (constant delay).

***

### delay?

> `optional` **delay?**: `number`

Defined in: [source/async/async.ts:161](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L161)

Milliseconds to wait between attempts. Defaults to 0 (immediate retry).

***

### onError?

> `optional` **onError?**: (`error`, `attempt`) => `void`

Defined in: [source/async/async.ts:165](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L165)

Called with the error and the (1-indexed) attempt number after each failure.

#### Parameters

##### error

`unknown`

##### attempt

`number`

#### Returns

`void`

***

### signal?

> `optional` **signal?**: `AbortSignal`

Defined in: [source/async/async.ts:167](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L167)

Stops retrying: the promise rejects with the signal's reason (an `AbortError` `DOMException` by default), right away (without waiting for an attempt that is still running, give the signal to `fn` as well to cancel it).
