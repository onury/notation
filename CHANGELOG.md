# Notation Changelog

All notable changes to this project will be documented in this file. The format is based on [Keep a Changelog](http://keepachangelog.com/en/1.0.0/) and this project adheres to [Semantic Versioning](http://semver.org).

## Unreleased

### Fixed
- `inspectGet()` returns the right `parentIsArray` for a notation that exists. It told whether the source itself was an array, so it was `false` for `car.colors[0]`, and `true` for `[0].name`.

## 3.0.6 (2026-12-18)

### Changed
- `filter()` throws if the source is an array and the list includes all (`*`) but excludes a property of an object, or vice versa. `['*', '!password']` on an array of objects returned everything, passwords included. Use `['[*]', '![*].password']` instead. (An empty array throws too, so you'll notice before there is data.)
- `filter()` throws if the list excludes a part of a value that isn't plain data: an `Error`, a function, a `Map`, a `URL`, a string, a buffer and the like. It can't be taken out safely: a message is also in the `stack`, and a getter can't be removed. It used to be removed from the source too, or stay readable. Exclude the whole value (`!error`), or include only what is needed (`error.code`). A wildcard doesn't look into such a value (as in 3.0.5), so `!*.*` over a `Decimal` leaves it as it is; it does into plain data the value holds.
- A property that isn't enumerable, such as the message of an error, is only included by its exact path (`error.message`), and then what excludes it counts as for any other.
- `filter()` is 7 times faster at taking a field out of a list of records: with `['[*]', '![*].user.password']`, 10,000 records take 24 ms instead of 170 ms (median, Node.js 24). Lists of globs with more wildcards gain more.

### Fixed
- `filter()` builds its result in one pass over the source, taking only what the globs hold. It used to copy the source, then remove from the copy, which caused most of the below.
- `filter()` no longer lets an excluded value be read through a `__proto__` key in the source (as `JSON.parse()` can make). With `['*', '!isAdmin']`, filtering `{"__proto__": {"isAdmin": true}}` gave an object whose `isAdmin` was `true`. Such a key is now left out of what `filter()` and `clone()` return, so that copying the result (`Object.assign()`, a spread) can't set a prototype either. `set()`, `merge()`, `expand()` and `flatten()` make it an own property, never a prototype.
- `filter()` no longer changes the source when there is an object in it that isn't cloned: `!error.config` deleted `config` from the source's own `Error`. Such a value is shared with the source, so excluding a part of it now throws (see above).
- A wildcard glob now matches a value that is an empty object or array. `['*', '!*.x']` left `x` in if it was `{}` or `[]`, and `['*.x']` left it out.
- A negated wildcard glob now reaches under any key. It missed a key that holds both `']` and `"]`.
- A glob with an apostrophe in a quoted key after a wildcard (`!*["it's"]`) works. It threw, or matched nothing. This goes for `hasMagic()`, `compare()`, `sort()`, `toRegExp()` and the `regexp` getter too.
- In restrictive mode, an excluded object no longer leaves its keys behind, and `normalize()` and `union()` drop a glob that another one covers. `['*', '*.*.id', '!secret']` returned `secret` with empty objects in it (since 3.0.5).
- `filter()` and `merge()` check the source as it is, after `flatten()` has made an object of an array.
- `filter()` honors the `preserveIndices` option.
- A trailing wildcard after a quoted key with a line break in it (`['a\nb'].*`) is the same as the key alone.
- Excluding a character of a string (`!a[0]`) or an item of a buffer throws a `NotationError`, not a `TypeError`. A method every string or buffer has is not a part of one: `!a.link` leaves a string `a` as it is.
- `filter()` and `clone()` no longer throw a `TypeError` for an object whose type tag is empty. It's copied as a plain object, as one with no tag is.
- `filter()` no longer throws an integrity error for a glob that isn't in the list: `['p', '!*.*']` threw for `!p.*` if `p` was a string.

### Security
- Exclude a value at every path it's at. If the same object was in the source twice (as `config` in an Axios error), removing something from it at one path removed it at the other, as the source itself was changed.
- If you use `filter()` to strip data that others can shape (e.g. a request body), upgrade: several of the cases above returned a value that a negated glob excludes. Except for the one in restrictive mode, they are in earlier versions too, 2.x included.

## 3.0.5 (2026-12-17)

### Fixed
- `normalize()`, and so `filter()` and `union()`, no longer drops a negated glob that still matters. With `['*', '!meta', 'meta.profile', '!meta.profile.ssn']`, `filter()` kept `meta.profile.ssn`, since the looser `!meta` covers it. A duplicate could also take an unrelated glob out of the list: `['*', 'a.x', '!a', '!a']` lost `a.x`.
- `normalize()` no longer recurses until the stack overflows (`RangeError`, after seconds with a long list) when a negated glob and another one overlap in part, e.g. `['b', '*.b', '!b.*.b']`.
- `union()` holds what either list holds and nothing else. It lost nested negated globs (the union of `['*', '!meta']` and `['meta.profile', '!meta.profile.ssn']` had `ssn`), and left out what only one of the lists includes: the union of `['*', '!*.z']` and `['x']` now has `x.z`. Where no list can say it all, it holds less.
- `filter()` with a negated wildcard glob no longer puts back what another glob removed: `['*', '!list', '!*.*']` returned `list`.
- `filter()` takes an array index as the one in the source. Removing `items[0]` shifted the rest, so a `!items[1].a` next to it missed its item and hit the next one.
- `filter()` no longer adds an empty object or array where there is nothing to empty: `!a.b.*` over `{ a: 'x' }` turned `a` into `{ b: {} }`.
- Globs that are the same but written differently (`a.b`, `a['b']`, `a["b"]`) are now seen as duplicates.
- In restrictive mode, a duplicate no longer lets an excluded value through: `['*', '*', '!a']` kept `a`.
- Between two globs with the same number of levels, the one with fewer wildcards is now consistently the more specific one: `['*.*.x', '!a.p.*']` no longer includes `a.p.x`. If that is equal too, the one that is not negated wins, as before.

### Changed
- `normalize()` is many times faster on long lists.

### Security
- If you use `filter()` to strip data, check the lists that match the cases above: they returned fields that a negated glob excludes.
- Some lists hold more than before, as their globs say. A `*` is for a key, so it no longer takes anything from an array item: `['list[0]', '!*.*.ssn']` now includes `list[0].ssn`; to exclude it, use `!*[*].ssn`. And with `['*', 'a', '!*']`, `a` is included.

## 3.0.4 (2026-12-10)

### Fixed
- `filter()` handles three kinds of keys that 3.0.3 got wrong under a wildcard glob, and a negated glob now reaches into them:
  - An empty-string key (`''`) is kept as is. 3.0.3 turned `{ '': { a: 1 } }` filtered by `*.a` into `{ undefined: { a: 1 } }`, and `!*.b` never removed `b` from under it.
  - A key holding a quote followed by a bracket (e.g. `x'"]y` or `a"]b`) stays whole. 3.0.3 cut it short, so `!*.b` kept `b` under it.
  - A key holding a line break works like any other; it threw `Invalid glob notation` as #47 did.
- A notation or glob with such a key in bracket notation (e.g. `["a"]b"]`) is one note again in `get()`, `split()` and the rest; 3.0.3 split it at the first quote and bracket.
- `NotationGlob.toRegExp()` and the `regexp` getter: the bracketed key a `*` matches no longer runs across notes, so `*.y` no longer matches `['a'].x['b'].y`.

## 3.0.3 (2026-12-09)

### Fixed
- `filter()` no longer throws `Invalid glob notation` when a glob has a wildcard (e.g. `items[*].brand` or `*.y`) and the source has a key that is not a valid identifier (e.g. `'prop/1'`, `'a-b'`, `'1'`). Such keys are now kept, and wildcards reach into them. Reported in [#47](https://github.com/onury/notation/issues/47).
- `Notation.split()` and `NotationGlob.split()` now split side-by-side quoted keys (`['a/b']['c/d']`) into separate notes instead of one.
- A glob wildcard (`*`) in the regexp from `NotationGlob.toRegExp()` and the `regexp` getter now matches a key in bracket notation, e.g. the one for `*.y` matches `['prop/1'].y`. `NotationGlob#test()` already did, and through the split fix above it no longer matches `*.y` against `['a'].x['b'].y`.

## 3.0.2 (2026-11-14)

### Fixed
- `filter()` no longer mutates the source object. When the first glob was not a wildcard (e.g. `['profile.*', '!profile.secret']`), matched values were copied by reference and the negated paths were then removed from the source itself. The result is now always a deep copy, as documented. Reported via [accesscontrol#153](https://github.com/onury/accesscontrol/issues/153).

## 3.0.1 (2026-06-23)

### Added
- Now exports the public type interfaces: `INotationOptions`, `INotationFilterOptions`, `INotationInspection` and `INotationGlobInspection`. These were already part of the public method signatures; exporting them makes the types directly importable and documents them in the API reference.

## 3.0.0 (2026-06-15)

### Changed
- **Breaking**: ESM now.
- **Breaking**: Requires Node v20 and above.
- **Breaking**: `Notation.Error` is removed, use `NotationError` instead.
- **Breaking**: `Notation.Glob` is removed, use `NotationGlob` instead.
- **Breaking**: `NotationGlob#levels` is removed, use `NotationGlob#notes` instead.
- **Breaking**: `Notation#eachLevel()` is removed, use `Notation#eachNote()` instead.
- **Breaking**: `Notation#aggregate()` is removed, use `Notation#expand()` instead.
- **Breaking**: `Notation#delete()` is removed, use `Notation#remove()` instead.
- **Breaking**: `Notation#renote()` is removed, use `Notation#rename()` instead.
- **Breaking**: `Notation#copyToNew()` is removed, use `Notation#extract()` instead.
- **Breaking**: `Notation#moveToNew()` is removed, use `Notation#extrude()` instead.
- **Breaking**: `Notation.countLevels()` is removed, use `Notation.countNotes()` instead.
- **Breaking**: Now ships an `exports` map; only the package root (`notation`) and `package.json` are importable (no deep imports into `lib/`).
- Re-written in TypeScript.
- Modernized the toolchain: **TypeScript 6**, ESM-only build via `tsc` (no bundler).
- Switched testing + coverage to **Vitest** (from Jest/ts-jest + c8); coverage uses the istanbul provider.
- Switched linting + formatting to **Biome** (from ESLint).
- Switched CI to **GitHub Actions** (from Travis).
- Dropped dev dependencies no longer needed: `jest`, `ts-jest`, `c8`, `eslint`, `lodash`, `pkgroll`.
- Shared config via `tsconfig-oy` and `biome-config-oy`.

### Fixed
- An issue with `Notation#eachValue()` method where bracket notation was ignored.
- An issue with `Notation#set()` method where we get i.e. `TypeError: Cannot set x of undefined` when working with sparse arrays.
- An issue with `Notation#filter()` method where in some cases, value was set for the level notation instead of given notation.
- An issue with `Notation#normalize()` method where in some cases, intersections were ignored.


## 2.0.0 (2020-09-04)

This is a big major release with lots of **improvements** and some **breaking changes**. Please read the changes below and re-run your application tests after you upgrade to v2.

### Added
- **Array index notation** and **object bracket notation** support. This brings ability to manipulate arrays with indexes and objects with non-standard property names (keys). See documentation for more info.
- **`strict: boolean`** class option that specifies whether to throw when a notation path does not exist on the source. (Note that `#inspectGet()` and `#inspectRemove()` methods are exceptions). It's recommended to set this to `true` and prevent silent failures if you're working with sensitive data. Regardless of `strict` option, it will always throw on invalid notation syntax or other crucial failures.
- **`restrictive: boolean`** option for `Notation`**`#filter()`** instance method that specifies whether negated items strictly remove *every match*. Note that, regardless of this option; if any item has an exact negated version; non-negated is always removed. Default is `false`. This option is also available for **`.normalize()`** and **`.union()`** static methods of `Notation.Glob` class. For example; `['*', 'name', 'car.model', '!car.*']` will normalize to `['*', '!car.*', 'car.model']`. In `restrictive` mode, it will normalize to `['*', '!car']`.
- `Notation`**`.join()`** static method for joining given notes into a notation string.
- `Notation`**`.split()`** static method for splitting given regular notation into a notes array.
- `Notation.Glob`**`.split()`** static method for splitting given glob notation into a notes array.
- `Notation.Glob`**`#intersect()`** instance method for checking whether current glob has any intersection  with the given glob/notation.
- `Notation.Glob`**`#covers()`** instance method for checking whether given glob covers another specific glob.
- Ability to "insert" array item at given index via `Notation#set()` method; instead of overwriting only.
- 100% full test **coverage**.

### Changed
- **Breaking** » (For browser) dropped support for IE 10 and below. 
- **Breaking** » (For Node) dropped support for Node v8 and below (might still work though). 
- **Breaking** » `Notation` is a **named export** now. (Meaning require or import within curly brackets. e.g. `const { Notation } = require('notation')`) 
- **Breaking** » Now that **bracket-notation** support is added, there will be some changed behaviour. Notation that has an array value is now also notated with a bracket-index for each item, instead of only the key (array name) itself. e.g. `prop1.prop2[3]`
- **Breaking** » Improved notation and glob validation. Now we strictly validate each note of a notation against **EcmaScript variable syntax**, array index notation and object bracket notation. For example:
    - `x[y]`, `x.1`, `x.y-z`, `x.@` are incorrect and will never match. 
    - `x["y"]`, `x['1']`, `x["y-z"]`, `x["@"]` are correct. 
    - `x.*` is valid (wildcard) for glob notation but invalid (object property) as regular notation.
    - `x[*]` is valid (wildcard) for glob notation but invalid (array index) as regular notation.
    - `x['*']` just indicates a property/key (star), not a wildcard. Valid regular notation.
- When an element is removed from an array; that item will be **emptied** and indices will be **preserved** (and will NOT shift). e.g.
    ```js
    Notation.create([0, 1, 2]).remove('[1]').value
    // will return [0, (empty), 2]
    ```
    The empty item can be treated as `undefined` in the sparse array result above. Set `preserveIndices` option to `false` to change this behavior.
    ```js
    const options = { preserveIndices: false };
    Notation.create([0, 1, 2], options).remove('[1]').value
    // will return [0, 2]
    ```
- **Breaking** » Changed/improved **normalization** and **union** logic. Also now, introducing (linear) intersections within normalization and (cross) intersections within union. An **intersection** glob is only produced when needed. For example; previously, `['!*.y', 'x']` would normalize as is but this had side-effects when union'ed with another glob list. Now it normalizes to `['x', '!x.y']`. Notice that in this example, intersection glob `'!x.y'` is added and `'!*.y'` is removed. See documentation for more.
- **Breaking** » All levels of **negated globs** are now respected. For example; when an object is filtered with `['*', '!x.*']`, the `x` property would be completely removed. Now, `x` will be emptied instead (i.e. `{}`) due to explicit trailing wildcard star. To completely remove the `x` property; filtering globs should be `['*', '!x']`.
- Passing `undefined` as the source object will now throw. This prevents accidental empty initialization. To initialize a `Notation` instance with a new empty object, just omit the argument or explicitly define it. e.g. `new Notation()` or `new Notation({})`.
- **Breaking** » `#inspectGet()` method of `Notation` class is renamed to `#inspectGet()` for compatibility with Node.js version 10+. See [DEP0079](https://nodejs.org/api/deprecations.html#deprecations_dep0079_custom_inspection_function_on_objects_via_inspect).
- Improved collection deep cloning.
- Updated globs comparison/sort logic.

### Removed
- **Breaking** » Instance method `Notation#eachKey()` (alias of `#each()`) is removed. Now that bracket (and array) notation support is added, this name is misleading. (Now, "each" indicates each key and/or index.)

### Fixed
- In some cases, when an empty string or invalid notation is passed, it would silently fail.
- An issue with `Notation.Glob.normalize()` where it would throw `RangeError: Maximum call stack size exceeded` when a glob list had both object and array notations for root level.
- An issue with `Notatin.Glob.union()` where less restrictive `globA` would be removed incorrectly when `globB` had multiple trailing wildcards and both globs were negated.
- An issue with `Notation.Glob.normalize()` where some redundant non-negated globs were not removed.
- When `Notation` throws an error, `error instanceof Notation.Error` would return `false`. Fixed.

*Thanks to [@marcinkumorek](https://github.com/marcinkumorek) and [@BenoitRanque](https://github.com/BenoitRanque) for their help.*

## 1.3.6 (2018-02-24)  

### Fixed
- An issue with `Notation.Glob.toRegExp()` method that would cause some globs to be cleared out incorrectly when `.normalize()`d. e.g. `"!password"` would match `"!password_reset"` and get removed the later. Fixes [#7](https://github.com/onury/notation/issues/7).

## 1.3.5 (2017-10-04)  

### Changed
- Redundant, negated globs are also removed when normalized. Fixes [#5](https://github.com/onury/notation/issues/5).
- Minor revisions.

### Fixed
- Shifted index issue with `Notation.Glob.normalize(array)`.
- `countNotes()` method.

## 1.3.0 (2017-09-30)  

### Added
- `Notation.Glob.normalize(array)` static method.
- `Notation.Glob.toRegExp(glob)` static method.
- `Notation.countNotes(notation)` convenience method.

### Changed
- Completely re-wrote `Notation.Glob.union()` static method. `sort` (`boolean`) argument is removed (the output is now always sorted.)
- Union output is now properly normalized, duplicates and redundant globs are removed, etc...
- Improved glob validation.

### Fixed
- Array mutation issue. Fixes [#2](https://github.com/onury/notation/issues/2).
- An issue where a glob with wildcard is not properly union'ed. Fixes [#3(https://github.com/onury/notation/issues/3). 
- An issue where negated wildcards would be filtered incorrectly in some edge cases (e.g. `!*.*.*`).
- Import typo that prevents Travis builds succeed.

### Removed
- (dev) Removed dev-dependencies (Grunt and plugins) in favor of NPM scripts. Updated other dev-dependencies. Added more, comprehensive tests.

## 1.1.0 (2016-09-27)  

### Added
- `Notation#expand()` method (alias `Notation#aggregate()`).

### Changed
- Refactored `Notation#getFlat()` to `Notation#flatten()`. Returns instance (chainable) instead of source.
- `Notation#separate()` returns instance (chainable) instead of source.
- Minor revisions.

## 1.0.0 (2016-04-10)  

### Added
- initial release.
