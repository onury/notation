/**
 *  Random data and glob lists, and what `filter()` should give for them, worked out
 *  here value by value and without the library.
 */

type Key = string | number;
const KEY = Symbol('*');
const INDEX = Symbol('[*]');

/** A glob as notes, next to the string it's written as. */
export interface IGlob {
  isNegated: boolean;
  notes: (Key | symbol)[];
  text: string;
}

const KEYS = ['a', 'b', "it's", 'a"]b', "x'].y", '', '__proto__', 'a/b', '1', '*', 'name'];
/** Not enumerable; of an error and of a function. */
const HIDDEN = ['message', 'name'];
const fn = Object.defineProperty(() => 1, 'name', { value: 'fn' });
const VALUES = [1, 's', null, undefined, false, fn];

type Random = () => number;
const pick = <T>(random: Random, list: T[]): T => list[(random() * list.length) | 0];

/** A few keys, so that the globs often find something in the data. */
export const someKeys = (random: Random): string[] =>
  Array.from({ length: 4 }, () => pick(random, KEYS));

/** A random value: an object, an array, an error (each may be empty) or a primitive. */
export function data(random: Random, depth: number, names = KEYS, isRoot = true): any {
  const r = isRoot ? 0.5 + random() / 2 : random();
  if (depth === 0 || r < 0.25) return pick(random, VALUES);
  const size = isRoot ? 2 + ((random() * 3) | 0) : (random() * 4) | 0;
  if (r < 0.5 || (isRoot && r > 0.9)) {
    return Array.from({ length: size }, () => data(random, depth - 1, names, false));
  }
  const isError = !isRoot && random() < 0.2;
  const object = isError ? new TypeError('text') : {};
  if (isError && random() < 0.6) {
    const value = data(random, depth - 1, names, false);
    Object.defineProperty(object, 'message', { value, configurable: true, writable: true });
  }
  Array.from({ length: size }, () => pick(random, names)).forEach((key) => {
    const value = data(random, depth - 1, names, false);
    Object.defineProperty(object, key, {
      value,
      enumerable: true,
      writable: true,
      configurable: true
    });
  });
  return object;
}

function write(random: Random, note: Key | symbol, isFirst: boolean): string {
  if (note === INDEX) return '[*]';
  if (typeof note === 'number') return `[${note}]`;
  if (note === KEY) return isFirst ? '*' : '.*';
  const key = note as string;
  if (/^[a-z]+$/.test(key) && random() < 0.7) return isFirst ? key : `.${key}`;
  // the quote that does not end the key early
  const quotes = [`"`, `'`].filter((q) => !key.includes(`${q}]`));
  const q = pick(random, quotes);
  return `[${q}${key}${q}]`;
}

/** A random list of up to 5 globs. */
export function globs(random: Random, isForArray: boolean, names = KEYS): IGlob[] {
  const key = (): Key | symbol =>
    random() < 0.3 ? KEY : random() < 0.25 ? pick(random, HIDDEN) : pick(random, names);
  const index = (): Key | symbol => (random() < 0.4 ? INDEX : (random() * 3) | 0);
  const glob = (): IGlob => {
    const notes = Array.from({ length: 1 + ((random() * 3) | 0) }, (_, i) =>
      (i === 0 ? isForArray : random() < 0.3) ? index() : key()
    );
    const isNegated = random() < 0.45;
    const text = notes.map((n, i) => write(random, n, i === 0)).join('');
    return { isNegated, notes, text: (isNegated ? '!' : '') + text };
  };
  const list = Array.from({ length: 1 + ((random() * 4) | 0) }, glob);
  const root = isForArray ? INDEX : KEY;
  const all = { isNegated: false, notes: [root], text: isForArray ? '[*]' : '*' };
  return random() < 0.6 ? [all, ...list] : list;
}

const rootNote = (source: any): symbol => (Array.isArray(source) ? INDEX : KEY);
const isWild = (note: Key | symbol): boolean => typeof note === 'symbol';
const covers = (notes: (Key | symbol)[], path: Key[]): boolean =>
  notes.length <= path.length &&
  notes.every((n, i) => n === path[i] || n === (typeof path[i] === 'number' ? INDEX : KEY));

/** Whether there is something at the rest of the path, from the given level on. */
function has(source: any, notes: IGlob['notes'], level: number): boolean {
  if (level === notes.length) return true;
  const isPrimitive =
    (typeof source !== 'object' || source === null) && typeof source !== 'function';
  // `!x.*` for an `x` that is there, but can't be emptied
  const isEmptied = level === notes.length - 1 && isWild(notes[level]);
  if (isEmptied && isPrimitive && !notes.slice(0, level).some(isWild)) return source != null;
  const isText = typeof source === 'string';
  if (isPrimitive && !isText) return false;
  const value = isText ? Object(source) : source;
  const note = notes[level];
  const isList = Array.isArray(value);
  const isExact = !notes.slice(0, level).some(isWild);
  // the characters of a text are its content: only its exact path is to them, and then
  // to what can be read (`length`, `__proto__`) but a method of every text
  if (isText) {
    if (!isExact || isWild(note) || !((note as Key) in value)) return false;
    const isPart = Object.hasOwn(value, note as Key) || typeof value[note as Key] !== 'function';
    return isPart && has(value[note as Key], notes, level + 1);
  }
  const own = isList ? [...value.keys()] : Object.keys(value).filter((k) => k !== '__proto__');
  // a wildcard doesn't look into an error or a function, only plain data
  const isPlain = isList || Object.prototype.toString.call(value) === '[object Object]';
  if (isWild(note) && !isPlain) return false;
  if (isWild(note))
    return (note === INDEX) === isList && own.some((k) => has(value[k], notes, level + 1));
  if (typeof note === 'number' && !isList) return false;
  // by its exact path, anything that can be read
  const isThere = isExact ? (note as Key) in value : Object.keys(value).includes(String(note));
  return isThere && has(value[note as Key], notes, level + 1);
}

/** Stand for no value: not asked for, or asked for and excluded. */
const NONE = Symbol('none');
const REMOVED = Symbol('removed');

/** Thrown when the list asks to empty what can't be. */
export class Mismatch extends Error {}
/** Thrown when the rules allow more than one result. */
export class Ambiguous extends Error {}

/** What a value is made of, as data: an error with its type, message and own properties. */
export function describe(value: any): any {
  if (typeof value !== 'object' || value === null) return value;
  if (Array.isArray(value)) {
    const copy: any[] = [];
    copy.length = value.length;
    value.forEach((item, i) => {
      copy[i] = describe(item);
    });
    return copy;
  }
  const props = Object.getOwnPropertyNames(value)
    .filter((key) => !(value instanceof Error) || key !== 'stack')
    .map((key) => {
      const { enumerable } = Object.getOwnPropertyDescriptor(value, key)!;
      return [key, enumerable ? describe(value[key]) : { hidden: describe(value[key]) }];
    })
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const type = value instanceof Error ? [value.constructor.name, !!value.stack] : [];
  return { type: [Object.prototype.toString.call(value), ...type], props };
}

export function expected(
  source: any,
  globList: IGlob[],
  restrictive: boolean,
  preserveIndices: boolean
): any {
  // trailing wildcards say nothing more on a glob that is not negated
  const list = globList.map((g) => {
    const notes = g.notes.slice();
    while (!g.isNegated && notes.length > 1 && isWild(notes[notes.length - 1])) notes.pop();
    return { ...g, notes };
  });
  const isSame = (a: any[], b: any[]): boolean =>
    a.length === b.length && a.every((n, i) => n === b[i]);
  const positives = list.filter(
    (g) => !g.isNegated && !list.some((n) => n.isNegated && isSame(n.notes, g.notes))
  );
  const negated = list.filter((g) => g.isNegated);
  const rank = (g: IGlob): number =>
    g.notes.length * 100 - g.notes.filter(isWild).length * 10 + (g.isNegated ? 0 : 1);
  const best = (globs: IGlob[]): number => Math.max(-1, ...globs.map(rank));

  const build = (value: any, path: Key[], isNamed = (_g: IGlob) => true): any => {
    const plus = positives.filter((g) => covers(g.notes, path) && isNamed(g));
    const minus = negated.filter((g) => covers(g.notes, path) && isNamed(g));
    const isExcluded = minus.length > 0 && (restrictive || best(minus) > best(plus));
    // a lone wildcard is the whole source
    const isAll = path.length === 0 && positives.some((g) => isSame(g.notes, [rootNote(source)]));
    const isHeld = isAll || (plus.length > 0 && !isExcluded);
    const none = plus.length > 0 ? REMOVED : NONE;
    const isCollection = typeof value === 'object' && value !== null;
    const isError = value instanceof Error;
    const isFunction = typeof value === 'function';

    if (isHeld) {
      // `!x.*` where `x` is neither an object nor nothing
      const type = Array.isArray(value) ? INDEX : isCollection && !isError ? KEY : undefined;
      const empties = negated
        .filter((g) => g.notes.length === path.length + 1 && covers(g.notes.slice(0, -1), path))
        .filter(isNamed)
        .filter((g) => !g.notes.slice(0, -1).some(isWild))
        // unless `!*.*` already says it, which is only for the values it can be for
        .filter((g) => {
          const isLooser = (n: IGlob): boolean =>
            n.notes.length === g.notes.length &&
            n.notes[path.length] === g.notes[path.length] &&
            covers(n.notes.slice(0, -1), path);
          return !negated.some((n) => n.notes.slice(0, -1).some(isWild) && isLooser(n));
        })
        .map((g) => g.notes[path.length])
        .filter((last) => isWild(last) && last !== type);
      if (empties.length > 0) {
        if (value !== null && value !== undefined) throw new Mismatch();
        // `!x.*` and `!x[*]` both: either will do
        if (new Set(empties).size > 1) throw new Ambiguous();
        return empties[0] === KEY ? {} : [];
      }
    }
    // a text is there as it is, or what its exact indexes include
    if (typeof value === 'string') {
      if (!isHeld) return text(value, path, isNamed, isExcluded, none);
      // (but `!x.*` for it, above)
      const isPart = (g: IGlob): boolean =>
        isNamed(g) &&
        g.notes.length > path.length &&
        !(g.notes.length === path.length + 1 && isWild(g.notes[path.length])) &&
        covers(g.notes.slice(0, path.length), path);
      if (negated.some((g) => isPart(g) && has(value, g.notes, path.length))) throw new Mismatch();
      return value;
    }
    if (!isCollection && !isFunction) return isHeld ? value : none;

    // an error or a function is there as it is, or not at all
    if (isHeld && (isError || isFunction)) {
      const isPart = (g: IGlob): boolean =>
        g.notes.length > path.length && covers(g.notes.slice(0, path.length), path);
      if (negated.some((g) => isPart(g) && has(value, g.notes, path.length))) throw new Mismatch();
      return value;
    }

    // (a `__proto__` key is never copied)
    const keys: Key[] = Array.isArray(value)
      ? [...value.keys()]
      : Object.keys(value).filter((k) => k !== '__proto__');
    const items = keys.map((key) => ({ key, got: build(value[key], [...path, key], isNamed) }));
    // a hidden property is only included by its exact path
    HIDDEN.filter(
      (key) => Object.getOwnPropertyDescriptor(value, key)?.enumerable === false
    ).forEach((key) => {
      const hiddenPath = [...path, key];
      const isExact = (g: IGlob): boolean =>
        g.notes.length > path.length && hiddenPath.every((note, i) => note === g.notes[i]);
      if (!positives.some((g) => isExact(g) && isNamed(g))) return;
      const counts = (g: IGlob): boolean =>
        isNamed(g) && (g.isNegated || g.notes.length <= path.length || isExact(g));
      items.push({ key, got: build(value[key], hiddenPath, counts) });
    });
    const isThere = items.some(({ got }) => got !== NONE && (got !== REMOVED || !isExcluded));
    if (!isHeld && !isThere) return none;
    if (!Array.isArray(value)) {
      const result: any = {};
      const entries = items.filter(({ got }) => got !== NONE && got !== REMOVED);
      entries.forEach(({ key, got }) => {
        Object.defineProperty(result, key, { value: got, enumerable: true });
      });
      return result;
    }
    // what is removed leaves no hole, what is not asked for does (unless it's the last)
    const result: any[] = [];
    let index = 0;
    items.forEach(({ key, got }) => {
      // (also one that a glob excludes, though none includes it)
      const isExcludedItem = negated.some(
        (g) => g.notes.length === path.length + 1 && covers(g.notes, [...path, key])
      );
      if ((got === REMOVED || (got === NONE && isExcludedItem)) && !preserveIndices) return;
      if (got !== NONE && got !== REMOVED) result[index] = got;
      index++;
    });
    if (isHeld) result.length = index;
    return result;
  };

  /** What is held of a text that is not held as a whole: what its exact paths include. */
  const text = (
    value: string,
    path: Key[],
    isNamed: (g: IGlob) => boolean,
    isExcluded: boolean,
    none: symbol
  ): any => {
    const object = Object(value);
    const notes = [...positives, ...negated]
      .filter((g) => isNamed(g) && g.notes.length > path.length)
      .filter((g) => !g.notes.slice(0, path.length + 1).some(isWild))
      .filter((g) => covers(g.notes.slice(0, path.length), path))
      .map((g) => g.notes[path.length] as Key);
    const indexes = [...new Set(notes.filter((n): n is number => typeof n === 'number'))]
      .filter((i) => i in object)
      .sort((a, b) => a - b);
    const names = [...new Set(notes.filter((n): n is string => typeof n === 'string'))].filter(
      (n) => Object.keys(object).includes(n)
    );
    const isThere = (got: any): boolean => got !== NONE && (got !== REMOVED || !isExcluded);
    // the items, as those of an array
    const items = indexes.map((i) => ({ key: i, got: build(object[i], [...path, i], isNamed) }));
    let held: any[] | undefined;
    if (items.some(({ got }) => isThere(got))) {
      held = [];
      let shift = 0;
      items.forEach(({ key, got }) => {
        const isExcludedItem = negated.some(
          (g) => g.notes.length === path.length + 1 && covers(g.notes, [...path, key])
        );
        if (got !== NONE && got !== REMOVED) held![key - shift] = got;
        else if ((got === REMOVED || isExcludedItem) && !preserveIndices) shift++;
      });
    }
    const props = names.map((n) => ({ key: n, got: build(object[n], [...path, n], isNamed) }));
    let named: any;
    if (props.some(({ got }) => isThere(got))) {
      named = {};
      props.forEach(({ key, got }) => {
        if (got !== NONE && got !== REMOVED) named[key] = got;
      });
    }
    if (!held || !named) return held ?? named ?? none;
    const both: any = {};
    held.forEach((got, i) => {
      both[i] = got;
    });
    return Object.assign(both, named);
  };
  const isArray = Array.isArray(source);
  const result = build(source, []);
  return result === NONE || result === REMOVED ? (isArray ? [] : {}) : result;
}
