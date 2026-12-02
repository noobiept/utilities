[**Utilities**](../README.md)

***

[Utilities](../README.md) / Dialog

# Class: Dialog

Defined in: [source/dialog/dialog.ts:84](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L84)

Create a dialog window with the given message.
Can be a modal (forces user interaction) or not.

Usage:

    const dialog = new Dialog({
        title: 'the title',
        body: 'the body'
    });
    dialog.open();

There's some basic styling available, that you can import in case there's no need for custom styling (may require to setup a css/style loader on your build configuration).

    import "@drk4/utilities/dialog.css";

For assistive technologies, the dialog has the `dialog` role (and `aria-modal` when it's modal), named after its title and described by its body.

## Constructors

### Constructor

> **new Dialog**(`args`): `Dialog`

Defined in: [source/dialog/dialog.ts:102](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L102)

#### Parameters

##### args

[`DialogArgs`](../interfaces/DialogArgs.md)

#### Returns

`Dialog`

## Properties

### body

> `readonly` **body**: `HTMLElement`

Defined in: [source/dialog/dialog.ts:87](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L87)

***

### buttons?

> `readonly` `optional` **buttons?**: `HTMLElement`

Defined in: [source/dialog/dialog.ts:88](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L88)

***

### container

> `readonly` **container**: `HTMLElement`

Defined in: [source/dialog/dialog.ts:85](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L85)

***

### title

> `readonly` **title**: `HTMLElement`

Defined in: [source/dialog/dialog.ts:86](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L86)

## Methods

### close()

> **close**(): `void`

Defined in: [source/dialog/dialog.ts:421](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L421)

Remove the dialog from the page.

#### Returns

`void`

***

### isOpened()

> **isOpened**(): `boolean`

Defined in: [source/dialog/dialog.ts:443](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L443)

Check if the dialog is opened or not.

#### Returns

`boolean`

***

### open()

> **open**(): `void`

Defined in: [source/dialog/dialog.ts:393](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L393)

Add the dialog to the page.

#### Returns

`void`

***

### setBody()

> **setBody**(`content`): `void`

Defined in: [source/dialog/dialog.ts:475](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L475)

Change the body of the dialog.
A string is set as plain text — pass an `HTMLElement` if you need HTML content.

#### Parameters

##### content

`string` \| `HTMLElement`

#### Returns

`void`

***

### setTitle()

> **setTitle**(`content`): `void`

Defined in: [source/dialog/dialog.ts:462](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L462)

Change the title of the dialog.
A string is set as plain text — pass an `HTMLElement` if you need HTML content.

#### Parameters

##### content

`string` \| `HTMLElement`

#### Returns

`void`

***

### toggle()

> **toggle**(): `void`

Defined in: [source/dialog/dialog.ts:450](https://github.com/noobiept/utilities/blob/9f2937e26f95900a0bf7ab0c9e68cbe9941afa62/source/dialog/dialog.ts#L450)

Toggle between the open/close state.

#### Returns

`void`
