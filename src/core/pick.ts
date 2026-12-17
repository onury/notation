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
// object types that are copied as a whole (or referenced), never looked into.
const reWHOLE = /^(date|regexp|symbol|string|number|boolean|bigint)$/;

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
  // number of the values removed from the ones that are otherwise held.
  let removed = 0;
  // negated globs with a trailing wildcard, the value of which is in the result.
  const emptied = new Set<IParsedGlob>();
  // whether the walk is in an object that is not cloned; see `copyWithout()`.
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
    if (deeper.length > 0 && utils.isCollection(value)) {
      const result = Array.isArray(value)
        ? pickItems(value, deeper, depth, decision)
        : pickProps(value as UnknownObject, deeper, depth, decision);
      return result ?? none;
    }
    if (deeper.length > 0 && isObject(value)) {
      if (decision.isHeld) return copyWithout(value, deeper, depth, decision);
      return pickProps(value as UnknownObject, deeper, depth, decision) ?? none;
    }
    if (!decision.isHeld) return none;
    return isShared ? value : utils._cloneDeep(value);
  }

  function child(
    value: unknown,
    key: Key,
    deeper: IParsedGlob[],
    depth: number,
    decision: IDecision
  ): unknown | typeof NONE | typeof REMOVED {
    const live = deeper.filter((g) => matches(g.notes[depth], key));
    const result = visit(value, live, depth + 1, decision);
    if (result === REMOVED) removed++;
    return result;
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
    const add = (key: string, globs: IParsedGlob[], before: IDecision): void => {
      const value = child(object[key], key, globs, depth, before);
      if (isValue(value)) utils.setOwn(result, key, value);
      isReached ||= isReaching(value, decision);
    };
    Object.keys(object).forEach((key) => {
      add(key, deeper, decision);
    });
    // others are not data, unless a glob asks for one by its name.
    const named = deeper.filter((g) => isHidden(object, g.notes[depth]));
    new Set(named.filter((g) => !g.isNegated).map((g) => g.notes[depth] as string)).forEach(
      (key) => {
        add(key, named, decision.isHeld === false ? decision : UNDECIDED);
      }
    );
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
   * An object of any other type (e.g. an `Error`) is not cloned, so it's shared with
   * the source as it is; unless something in it is excluded. Then, it's a copy of the
   * same type, without that.
   */
  function copyWithout(
    object: object,
    deeper: IParsedGlob[],
    depth: number,
    decision: IDecision
  ): unknown {
    const props: PropertyDescriptorMap = Object.getOwnPropertyDescriptors(object);
    const keys = Object.keys(props).filter((key) =>
      deeper.some(({ notes }) =>
        props[key].enumerable ? matches(notes[depth], key) : notes[depth] === key
      )
    );
    const removedBefore = removed;
    const wasShared = isShared;
    isShared = true;
    keys.forEach((key) => {
      const count = removed;
      const value = child((object as UnknownObject)[key], key, deeper, depth, decision);
      if (!isValue(value)) delete props[key];
      else if (removed > count) {
        const { enumerable } = props[key];
        utils.setOwn(props, key, { value, enumerable, writable: true, configurable: true });
      }
    });
    isShared = wasShared;
    return removed > removedBefore ? Object.create(Object.getPrototypeOf(object), props) : object;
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
      const last = g.notes[depth];
      if (!g.isNegated || g.notes.length !== depth + 1 || !isWildcard(last)) return;
      emptied.add(g);
      const type = utils.type(value);
      const expected = last === ANY_KEY ? 'object' : 'array';
      // if only a part of it is held, that part says what it is.
      if (type === expected || !decision.isHeld) return;
      // when there are other wildcards, it's only for the values it can be for.
      const isExact = !g.notes.slice(0, depth).some(isWildcard);
      if (!isExact && (!strict || utils.isCollection(value))) return;
      if (utils.isset(value) || strict) throw integrityError(g, expected, type);
      emptyValue = last === ANY_KEY ? {} : [];
    });
    return emptyValue;
  }

  const result = visit(source, globs, 0, isHeld ? { isHeld, isIncluded: true } : UNDECIDED);
  if (strict) {
    globs.forEach((g) => {
      const last = g.notes[g.notes.length - 1];
      if (!g.isNegated || g.notes.length < 2 || !isWildcard(last) || emptied.has(g)) return;
      if (g.notes.slice(0, -1).some(isWildcard)) return;
      throw integrityError(g, last === ANY_KEY ? 'object' : 'array', 'undefined');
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

/** Whether the value is an object of a type that is not cloned but can be looked into. */
function isObject(value: unknown): value is object {
  return (
    ((typeof value === 'object' && value !== null) || typeof value === 'function') &&
    !reWHOLE.test(utils.type(value)) &&
    !ArrayBuffer.isView(value)
  );
}

/** Whether the object has an own property by that name, which is not enumerable. */
const isHidden = (object: object, note: Key | symbol): boolean =>
  typeof note === 'string' && Object.getOwnPropertyDescriptor(object, note)?.enumerable === false;

function integrityError(g: IParsedGlob, expected: string, type: string): NotationError {
  const notation = g.glob.slice(1).replace(/(\.\*|\[\*\])$/, '');
  return new NotationError(
    `Integrity failed for glob '${g.glob}'. Cannot set empty ${expected} for '${notation}' which has a type of '${type}'.`
  );
}
