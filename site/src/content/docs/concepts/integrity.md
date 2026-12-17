---
title: Data Integrity
description: The two integrity rules that make filtering throw instead of producing wrong data.
---

Notation prefers a loud failure over a silently wrong result. Two integrity
checks guard [filtering](/notation/concepts/filtering/) and
[glob normalization](/notation/concepts/globs/).

## Glob List Integrity

A single glob list can't mix **object** and **array** notations at the root —
the root implies one source type, never both.

```js
NotationGlob.normalize(['[*]', '!x.y']);
// » throws NotationError — root is both array ([*]) and object (x.y)
```

`[*]` says the source is an array, while `!x.y` says `x` is an object property
of the root — only one can be true.

The list has to fit the source too. `!password` is a property of an object, so it
would never match anything in an array:

```js
const users = [{ id: 1, password: 'x' }];
Notation.create(users).filter(['*', '!password']);
// » throws NotationError — the source is an array but the globs are for an object

Notation.create(users).filter(['[*]', '![*].password']).value;
// » [{ id: 1 }]
```

This is about a list that starts from the whole source (`*` or `[*]`). One that only
names what to include, e.g. `['id', '!password']`, finds nothing in an array.

:::caution[Only the root is checked]
Further down, a glob that doesn't fit the data matches nothing, without an error.
`!users.password` is for one object at `users`; if that turns out to be an array, the
passwords stay in. When you can't be sure of the shape (a request body can have
either), exclude both:

```js
const globs = ['*', '!users.password', '!users[*].password'];
```
:::

## Glob vs. Value Integrity

A negated glob with a trailing wildcard (`!x.*`) means *empty `x`'s contents but
keep `x`*. That only makes sense if `x` is actually a container. When the value's
type contradicts the glob, `filter()` throws.

```js
Notation.create({ x: { y: 1 } }).filter(['*', '!x.*']).value;
// » { x: {} }   ✓  x is an object, emptied as expected
```

But if `x` isn't an object:

```js
Notation.create({ x: 1 }).filter(['*', '!x.*']).value;
// » throws NotationError — can't empty a Number with "!x.*"
```

The value `1` is a `Number`, so it can't be reduced to `{}`. To remove it
outright, drop the trailing wildcard:

```js
Notation.create({ x: 1 }).filter(['*', '!x']).value;
// » {}
```

## Values That Aren't Plain Data

Objects and arrays are copied, and an instance of a class becomes a plain object, unless
its type tag (`Symbol.toStringTag`) names another type than `Object`, as a `Decimal`'s does.
Anything else, such as an `Error`, a function, a `Map` or a `URL`, is put in the result
as it is. There is no safe way to take something out of one, so `filter()` throws if a
glob excludes a part of it:

```js
const data = { id: 1, error: new Error('Wrong password: 1234') };
Notation.create(data).filter(['*', '!error.message']);
// » throws NotationError

Notation.create(data).filter(['*', '!error']).value;   // leave it all out
// » { id: 1 }
Notation.create(data).filter(['id', 'error.message']).value;   // include a part of it
// » { id: 1, error: { message: 'Wrong password: 1234' } }
```

The same goes for a string, a buffer and a `String`: their items can be included by their
indexes (`token[0]` over `{ token: 'secret' }` gives `{ token: ['s'] }`), but excluding one (`!token[0]`) throws.
A method that every string or buffer has is not a part of one, so `!profile.link` is fine
where `profile` is a string in one record and an object in the next.

A property that isn't enumerable (the `message` of an error, the `name` of a function)
isn't data, so a wildcard doesn't reach it: `error.message` does, `*.message` doesn't.
Nor does a wildcard look into such a value itself: `!*.*` leaves a `Decimal` as it is.

Globs are about paths. If the same object is in the data twice, exclude it at both.

:::tip
Reach for `!x` to **remove** a property, and `!x.*` to **empty** it. Mixing them
up against the wrong value type is the usual cause of an integrity error.
:::

A `null` or `undefined` value becomes the empty value the glob stands for: `{}`
for `!x.*` and `[]` for `!x[*]`. [Strict mode](/notation/concepts/options/)
tightens this further and throws for these too, and where there is no `x` at all.
