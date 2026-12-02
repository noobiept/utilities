[**Utilities**](../README.md)

***

[Utilities](../README.md) / Timeout

# Class: Timeout

Defined in: [source/timeout/timeout.ts:6](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/timeout/timeout.ts#L6)

Call a function after a certain time has passed, like `setTimeout()` (but a delay longer than about 24.8 days works too, and an `Infinity` one never calls it).

## Constructors

### Constructor

> **new Timeout**(): `Timeout`

#### Returns

`Timeout`

## Methods

### clear()

> **clear**(): `void`

Defined in: [source/timeout/timeout.ts:28](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/timeout/timeout.ts#L28)

Cancels the timeout.

#### Returns

`void`

***

### isActive()

> **isActive**(): `boolean`

Defined in: [source/timeout/timeout.ts:37](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/timeout/timeout.ts#L37)

Returns whether the timeout is active or not.

#### Returns

`boolean`

***

### start()

> **start**(`functionToCall`, `interval`): `void`

Defined in: [source/timeout/timeout.ts:13](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/timeout/timeout.ts#L13)

Starts the timeout. If there was an active timeout already, that one is canceled.

#### Parameters

##### functionToCall

() => `void`

##### interval

`number`

#### Returns

`void`
