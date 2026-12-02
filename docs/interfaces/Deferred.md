[**Utilities**](../README.md)

***

[Utilities](../README.md) / Deferred

# Interface: Deferred\<T\>

Defined in: [source/async/async.ts:49](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L49)

## Type Parameters

### T

`T`

## Properties

### promise

> **promise**: `Promise`\<`T`\>

Defined in: [source/async/async.ts:50](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L50)

***

### reject

> **reject**: (`reason?`) => `void`

Defined in: [source/async/async.ts:52](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L52)

#### Parameters

##### reason?

`unknown`

#### Returns

`void`

***

### resolve

> **resolve**: (`value`) => `void`

Defined in: [source/async/async.ts:51](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L51)

#### Parameters

##### value

`T` \| `PromiseLike`\<`T`\>

#### Returns

`void`
