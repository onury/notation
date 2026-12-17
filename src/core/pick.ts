import type { Collection, UnknownObject } from '../types.js';
import { utils } from '../utils.js';
import { NotationError } from './NotationError.js';

/** What a wildcard note stands for: any object key (`*`) or any index (`[*]`). */
export const ANY_KEY = Symbol('*');
export const ANY_INDEX = Symbol('[*]');

type Key = string | number;

/** A glob as `pick()` reads it. */
export interface IParsedGlob {
  /** The glob string, for error messages. */
  glob: string;
  isNegated: boolean;
  /** The note of each level: a key, an index or one of the wildcards. */
  notes: (Key | symbol)[];
}

export interface IPickOptions {
  restrictive: boolean;
  strict: boolean;
  preserveIndices: boolean;
}

/** What the globs read so far say about a value. */
interface IDecision {
  /**
   * Whether it's held (`true`) or excluded (`false`); `undefined` if no glob
   * covers it.
   */
  isHeld: boolean | undefined;
  /** Whether a glob that is not negated covers it, be it overruled or not. */
  isIncluded: boolean;
}

/** Stands for no value: nothing includes it. */
const NONE = Symbol('none');
/** Stands for no value: a negated glob takes away what another one includes. */
const REMOVED = Symbol('removed');

const UNDECIDED: IDecision = { isHeld: undefined, isIncluded: false };

export const isWildcard = (note: Key | symbol): boolean => typeof note === 'symbol';

/** Whether the glob is for a source that is an array, e.g. `[*].x`. */
export const isForArray = ({ notes }: IParsedGlob): boolean =>
  notes[0] === ANY_INDEX || typeof notes[0] === 'number';

function matches(note: Key | symbol, key: Key): boolean {
  if (note === ANY_KEY) return typeof key === 'string';
  if (note === ANY_INDEX) return typeof key === 'number';
  return note === key;
}

/**
 * Builds a copy of the source that has only what the given globs hold.
 *
 * The source is walked once, from the root, and each value is decided on by the last
 * glob that covers it. Nothing is ever removed, neither from the source nor from the
 * result: what is not held is just not put there. The walk goes no deeper than the
 * globs do; whatever is below that is copied or left out as a whole.
 * @private
 *
 * @param source - Source object or array.
 * @param globs - Globs in reading order, from the least to the most specific.
 * @param isHeld - Whether the source is held as a whole, except what the globs say.
 */
export function pick(
  source: Collection,
  globs: IParsedGlob[],
  isHeld: boolean,
  options: IPickOptions
): Collection {
  const { restrictive, strict, preserveIndices } = options;
  // negated globs with a trailing wildcard, the value of which is in the result.
  const emptied = new Set<IParsedGlob>();
  // whether the walk is in an object that is not cloned; see `share()`.
  let isShared = false;

  /** Reads the globs that end at the current level, on top of the ones before. */
  function decide(ending: IParsedGlob[], before: IDecision): IDecision {
    let { isHeld, isIncluded } = before;
    ending.forEach((g) => {
      // when restrictive, nothing overrules a negated glob.
      if (!restrictive || isHeld !== false) isHeld = !g.isNegated;
      if (!g.isNegated) isIncluded = true;
    });
    return { isHeld, isIncluded };
  }

  /**
   * Gets what is held of the given value.
   * @param live - Globs that match the keys up to this value.
   * @param depth - Number of those keys.
   */
  function visit(
    value: unknown,
    live: IParsedGlob[],
    depth: number,
    before: IDecision
  ): unknown | typeof NONE | typeof REMOVED {
    const decision = decide(
      live.filter((g) => g.notes.length === depth),
      before
    );
    const deeper = live.filter((g) => g.notes.length > depth);
    const result = build(value, deeper, depth, decision);
    if (!isValue(result)) return result;
    return empty(value, result, deeper, depth, decision);
  }

  function build(
    value: unknown,
    deeper: IParsedGlob[],
    depth: number,
    decision: IDecision
  ): unknown | typeof NONE | typeof REMOVED {
    const none = decision.isIncluded ? REMOVED : NONE;
    if (!decision.isHeld && !deeper.some((g) => !g.isNegated)) return none;
    const kind = kindOf(value);
    if (deeper.length > 0 && kind !== 'whole') {
      if (decision.isHeld && kind !== 'plain')
        return share(value as object, deeper, depth, decision);
      const result = Array.isArray(value)
        ? pickItems(value, deeper, depth, decision)
        : pickProps(value as UnknownObject, deeper, depth, decision);
      return result ?? none;
    }
    if (!decision.isHeld) return none;
    return isShared && kind !== 'whole' ? value : utils._cloneDeep(value);
  }

  function child(
    value: unknown,
    key: Key,
    deeper: IParsedGlob[],
    depth: number,
    decision: IDecision
  ): unknown | typeof NONE | typeof REMOVED {
    const live = deeper.filter((g) => matches(g.notes[depth], key));
    return visit(value, live, depth + 1, decision);
  }

  /** Gets an object with the held properties; `undefined` if it should not be there. */
  function pickProps(
    object: UnknownObject,
    deeper: IParsedGlob[],
    depth: number,
    decision: IDecision
  ): UnknownObject | undefined {
    const result: UnknownObject = {};
    let isReached = decision.isHeld === true;
    propsOf(object, deeper, depth).forEach(({ key, globs, isHidden, isInherited }) => {
      if (isInherited) return;
      // a property that is not enumerable is not data, unless a glob asks for it.
      if (isHidden && !globs.some((g) => !g.isNegated)) return;
      const before = isHidden && decision.isHeld ? UNDECIDED : decision;
      const value = child(object[key], key, globs, depth, before);
      if (isValue(value)) utils.setOwn(result, key, value);
      isReached ||= isReaching(value, decision);
    });
    return isReached ? result : undefined;
  }

  /** Gets an array with the held items; `undefined` if it should not be there. */
  function pickItems(
    list: unknown[],
    deeper: IParsedGlob[],
    depth: number,
    decision: IDecision
  ): unknown[] | undefined {
    const result: unknown[] = [];
    let isReached = decision.isHeld === true;
    let shift = 0;
    list.forEach((item, index) => {
      const value = child(item, index, deeper, depth, decision);
      // an item that is removed leaves no hole behind, one that no glob asks for does:
      // `x[1]` is still the second item of `x`.
      if (isValue(value)) result[index - shift] = value;
      else if (value === REMOVED && !preserveIndices) shift++;
      isReached ||= isReaching(value, decision);
    });
    if (!isReached) return undefined;
    // keep the holes at the end too
    if (decision.isHeld) result.length = list.length - shift;
    return result;
  }

  /**
   * Whether the value is held with everything in it, as far as the globs reach: then,
   * it can be shared as it is.
   */
  function isWhole(value: unknown, live: IParsedGlob[], depth: number, before: IDecision): boolean {
    const decision = decide(
      live.filter((g) => g.notes.length === depth),
      before
    );
    if (!decision.isHeld) return false;
    const deeper = live.filter((g) => g.notes.length > depth);
    if (deeper.length === 0) return true;
    // `!x.*` takes all that is in `x`; it's for `empty()` to tell if it's something else.
    const isEmptied = (g: IParsedGlob): boolean =>
      g.isNegated && isTrailing(g, depth) && (utils.isCollection(value) || strict || isExact(g));
    if (deeper.some(isEmptied)) return false;
    if (Array.isArray(value)) {
      return value.every((item, index) => {
        const globs = deeper.filter((g) => matches(g.notes[depth], index));
        return isWhole(item, globs, depth + 1, decision);
      });
    }
    // a date is copied without the properties it may have been given
    if (kindOf(value) === 'whole') return Object(value) !== value;
    return propsOf(value as object, deeper, depth).every(({ key, globs, isInherited }) => {
      if (isInherited) return false;
      const reaching = globs.filter((g) => matches(g.notes[depth], key));
      return isWhole((value as UnknownObject)[key], reaching, depth + 1, decision);
    });
  }

  /**
   * An object of any other type is not cloned, so it's shared with the source as it is;
   * unless something in it is excluded. Then, an error is copied without that. Anything
   * else (a function, a `Map`) is more than its properties, so it can't be.
   */
  function share(
    object: object,
    deeper: IParsedGlob[],
    depth: number,
    decision: IDecision
  ): unknown {
    const changed = propsOf(object, deeper, depth).filter(({ key, globs, isInherited }) => {
      if (isInherited) return true;
      const live = globs.filter((g) => matches(g.notes[depth], key));
      return !isWhole((object as UnknownObject)[key], live, depth + 1, decision);
    });
    if (changed.length === 0) return object;

    const inherited = changed.find((prop) => prop.isInherited);
    if (inherited || kindOf(object) !== 'error') {
      const { key } = inherited ?? changed[0];
      throw new NotationError(
        `Integrity failed. Cannot exclude '${key}' from a value which has a type of '${utils.type(object)}'.`
      );
    }
    const wasShared = isShared;
    isShared = true;
    const result = copyError(object as Error, (props) => {
      changed.forEach(({ key, globs, isHidden }) => {
        const value = child((object as UnknownObject)[key], key, globs, depth, decision);
        const prop = { value, enumerable: !isHidden, writable: true, configurable: true };
        if (isValue(value)) utils.setOwn(props, key, prop);
        else delete props[key];
      });
    });
    isShared = wasShared;
    return result;
  }

  /**
   * `!x.*` leaves `x` empty. This checks whether `x` is something that can be.
   */
  function empty(
    value: unknown,
    result: unknown,
    deeper: IParsedGlob[],
    depth: number,
    decision: IDecision
  ): unknown {
    let emptyValue = result;
    deeper.forEach((g) => {
      if (!g.isNegated || !isTrailing(g, depth)) return;
      const last = g.notes[depth];
      emptied.add(g);
      const type = utils.type(value);
      const expected = last === ANY_KEY ? 'object' : 'array';
      // if only a part of it is held, that part says what it is. and a glob that another
      // one makes redundant says nothing.
      if (type === expected || !decision.isHeld || isRedundant(g)) return;
      // when there are other wildcards, it's only for the values it can be for.
      if (!isExact(g) && (!strict || utils.isCollection(value))) return;
      if (utils.isset(value) || strict) throw integrityError(g, expected, type);
      emptyValue = last === ANY_KEY ? {} : [];
    });
    return emptyValue;
  }

  /** Whether a looser negated glob already says the same: `!*.*` for `!x.*`. */
  const isRedundant = (g: IParsedGlob): boolean =>
    globs.some(
      (other) =>
        other !== g &&
        other.isNegated &&
        other.notes.length === g.notes.length &&
        covers(other.notes, g.notes)
    );

  const root = isHeld ? { isHeld, isIncluded: true } : UNDECIDED;
  const result = visit(source, globs, 0, root);
  if (strict) {
    globs.forEach((g) => {
      const depth = g.notes.length - 1;
      const parent = g.notes.slice(0, -1);
      if (!g.isNegated || depth === 0 || !isTrailing(g, depth) || emptied.has(g)) return;
      if (!isExact(g) || isRedundant(g)) return;
      // there is no such value, though the globs hold it.
      const covering = globs.filter((other) => covers(other.notes, parent));
      if (!decide(covering, root).isHeld) return;
      throw integrityError(g, g.notes[depth] === ANY_KEY ? 'object' : 'array', 'undefined');
    });
  }
  return isValue(result) ? (result as Collection) : Array.isArray(source) ? [] : {};
}

// --------------------------------
// HELPERS
// --------------------------------

const isValue = (result: unknown): boolean => result !== NONE && result !== REMOVED;

/**
 * Whether an object or array should be there for what is got of one of its values:
 * also when that is removed, unless it's excluded itself.
 */
const isReaching = (result: unknown, parent: IDecision): boolean =>
  isValue(result) || (result === REMOVED && parent.isHeld !== false);

/** Whether the glob ends with a wildcard right below the given level: `!x.*` for `x`. */
const isTrailing = (g: IParsedGlob, depth: number): boolean =>
  g.notes.length === depth + 1 && isWildcard(g.notes[depth]);

/** Whether there is no wildcard in the glob, but the last note. */
const isExact = (g: IParsedGlob): boolean => !g.notes.slice(0, -1).some(isWildcard);

/** Whether the first glob covers the second, both as notes. */
const covers = (a: IParsedGlob['notes'], b: IParsedGlob['notes']): boolean =>
  a.length <= b.length &&
  a.every((note, i) => note === b[i] || (!isWildcard(b[i]) && matches(note, b[i] as Key)));

/**
 * What can be done with a value:
 * - `plain`: an object or array. It's cloned, so it can have any part of the original.
 * - `error`: it's shared with the source, or copied without what is excluded.
 * - `other`: any other object, or a function. It can only be shared.
 * - `whole`: a primitive, or a date or regular expression. There is nothing in it.
 */
function kindOf(value: unknown): 'plain' | 'error' | 'other' | 'whole' {
  if ((typeof value !== 'object' || value === null) && typeof value !== 'function') return 'whole';
  if (value instanceof Error) return 'error';
  const type = utils.type(value);
  if (type === 'object' || type === 'array') return 'plain';
  if (type === 'date' || type === 'regexp') return 'whole';
  return type === 'error' ? 'error' : 'other';
}

interface IProp {
  key: string;
  /** Globs that can reach it. */
  globs: IParsedGlob[];
  /** Whether it's not enumerable. */
  isHidden: boolean;
  /** Whether it's a getter of the prototype, which a glob excludes. */
  isInherited: boolean;
}

/**
 * Gets the properties of an object that the globs can reach. These are the ones that
 * are its own and enumerable. Any other is not data (every function has a `name`), so
 * it's only reached by a glob that has no wildcard up to its name.
 */
function propsOf(object: object, deeper: IParsedGlob[], depth: number): IProp[] {
  const isPlain = kindOf(object) === 'plain';
  const named = deeper.filter((g) => typeof g.notes[depth] === 'string');
  const names = new Set(named.map((g) => g.notes[depth] as string));
  // the keys of a buffer (or a `String`) are its content.
  const hasContent = ArrayBuffer.isView(object) || utils.type(object) === 'string';
  const keys = hasContent
    ? [...names].filter((key) => Object.prototype.propertyIsEnumerable.call(object, key))
    : Object.keys(object);
  const props: IProp[] = keys.map((key) => {
    names.delete(key);
    return { key, globs: deeper, isHidden: false, isInherited: false };
  });
  names.forEach((key) => {
    const globs = named.filter((g) => !g.notes.slice(0, depth).some(isWildcard));
    const isReached = globs.some((g) => g.notes[depth] === key);
    if (isReached && Object.hasOwn(object, key)) {
      props.push({ key, globs, isHidden: true, isInherited: false });
    } else if (!isPlain && isReached && hasGetter(object, key)) {
      const isExcluded = globs.some((g) => g.isNegated && g.notes[depth] === key);
      if (isExcluded) props.push({ key, globs, isHidden: true, isInherited: true });
    }
  });
  return props;
}

/** Whether a prototype of the object has a getter for the key, as a `Map` for `size`. */
function hasGetter(object: object, key: string): boolean {
  const proto = Object.getPrototypeOf(object);
  // that one has `__proto__`
  if (!proto || proto === Object.prototype) return false;
  return Boolean(Object.getOwnPropertyDescriptor(proto, key)?.get) || hasGetter(proto, key);
}

/** Gets a real copy of the error, of the same type, with its own properties once changed. */
function copyError(error: Error, change: (props: PropertyDescriptorMap) => void): Error {
  const props: PropertyDescriptorMap = Object.getOwnPropertyDescriptors(error);
  // it may be an accessor that only works on the original
  if (props.stack) {
    props.stack = { value: error.stack, enumerable: false, writable: true, configurable: true };
  }
  const { message } = props;
  change(props);
  // the message is in the stack, too
  if (props.message !== message) delete props.stack;
  const copy = new Error();
  delete copy.stack;
  Object.setPrototypeOf(copy, Object.getPrototypeOf(error));
  return Object.defineProperties(copy, props);
}

function integrityError(g: IParsedGlob, expected: string, type: string): NotationError {
  const notation = g.glob.slice(1).replace(/(\.\*|\[\*\])$/, '');
  return new NotationError(
    `Integrity failed for glob '${g.glob}'. Cannot set empty ${expected} for '${notation}' which has a type of '${type}'.`
  );
}
