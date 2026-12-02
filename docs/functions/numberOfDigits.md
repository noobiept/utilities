[**Utilities**](../README.md)

***

[Utilities](../README.md) / numberOfDigits

# Function: numberOfDigits()

> **numberOfDigits**(`theNumber`): `number`

Defined in: [source/number/number.ts:65](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/number/number.ts#L65)

Returns the number of digits in a number (as it's written in full, so `1e21` has 22 digits and `1e-7`, which is `0.0000001`, has 8).
It doesn't consider the minus signal, nor the dot (in floats) as a digit.

## Parameters

### theNumber

`number`

## Returns

`number`
