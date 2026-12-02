[**Utilities**](../README.md)

***

[Utilities](../README.md) / RetryOptions

# Interface: RetryOptions

Defined in: [source/async/async.ts:71](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L71)

## Properties

### attempts

> **attempts**: `number`

Defined in: [source/async/async.ts:73](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L73)

Total number of attempts (including the first one). Must be >= 1 (a fraction is rounded down).

***

### backoff?

> `optional` **backoff?**: `number`

Defined in: [source/async/async.ts:77](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L77)

Multiplier applied to `delay` after each failed attempt. Defaults to 1 (constant delay).

***

### delay?

> `optional` **delay?**: `number`

Defined in: [source/async/async.ts:75](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L75)

Milliseconds to wait between attempts. Defaults to 0 (immediate retry).

***

### onError?

> `optional` **onError?**: (`error`, `attempt`) => `void`

Defined in: [source/async/async.ts:79](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L79)

Called with the error and the (1-indexed) attempt number after each failure.

#### Parameters

##### error

`unknown`

##### attempt

`number`

#### Returns

`void`
