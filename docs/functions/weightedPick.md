[**Utilities**](../README.md)

***

[Utilities](../README.md) / weightedPick

# Function: weightedPick()

> **weightedPick**\<`T`\>(`items`, `weights`): `T` \| `undefined`

Defined in: [source/random/random.ts:36](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/random/random.ts#L36)

Returns a random item picked according to the given weights.
`items` and `weights` are matched by index — higher weight means more likely.

Negative (and `NaN`) weights are treated as 0. An `Infinity` weight wins over the finite ones (the pick is between the items with an `Infinity` weight).
If the lengths differ, the shorter one wins.
Returns `undefined` if there's nothing to pick from or the total weight is 0.

## Type Parameters

### T

`T`

## Parameters

### items

readonly `T`[]

### weights

readonly `number`[]

## Returns

`T` \| `undefined`
