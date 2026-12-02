[**Utilities**](../README.md)

***

[Utilities](../README.md) / PollOptions

# Interface: PollOptions

Defined in: [source/async/async.ts:120](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L120)

## Properties

### interval

> **interval**: `number`

Defined in: [source/async/async.ts:122](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L122)

Milliseconds between checks.

***

### timeout

> **timeout**: `number`

Defined in: [source/async/async.ts:124](https://github.com/noobiept/utilities/blob/a798fc194dcf4f50425942ebd8add28fcad11d1e/source/async/async.ts#L124)

Total milliseconds before giving up and rejecting with a `TimeoutError` (including a check that is still running). The last check is at the deadline. Use `Infinity` to never give up.
