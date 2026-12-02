[**Utilities**](../README.md)

***

[Utilities](../README.md) / Deferred

# Interface: Deferred\<T\>

Defined in: [source/async/async.ts:135](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L135)

## Type Parameters

### T

`T`

## Properties

### promise

> **promise**: `Promise`\<`T`\>

Defined in: [source/async/async.ts:136](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L136)

***

### reject

> **reject**: (`reason?`) => `void`

Defined in: [source/async/async.ts:138](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L138)

#### Parameters

##### reason?

`unknown`

#### Returns

`void`

***

### resolve

> **resolve**: (`value`) => `void`

Defined in: [source/async/async.ts:137](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/async/async.ts#L137)

#### Parameters

##### value

`T` \| `PromiseLike`\<`T`\>

#### Returns

`void`
