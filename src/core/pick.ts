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
    if (!decision.isHeld && hasContent(value))
      return pickContent(value, deeper, depth, decision) ?? none;
    const kind = kindOf(value);
    if (decision.isHeld && kind === 'other') return refuseParts(value, deeper, depth);
    // a text is held as it is too. (`!x.*` for it is an integrity error, below)
    if (decision.isHeld && typeof value === 'string') {
      return refuseParts(
        value,
        deeper.filter((g) => !isTrailing(g, depth)),
        depth
      );
    }
    if (deeper.length > 0 && kind !== 'whole') {
      const result = Array.isArray(value)
        ? pickItems(value, deeper, depth, decision)
        : pickProps(value as UnknownObject, deeper, depth, decision);
      return result ?? none;
    }
    return decision.isHeld ? utils._cloneDeep(value) : none;
  }

  /**
   * Gets what is held of a buffer or a text, a part of which is included. Its items are
   * read by the indexes the globs name by their exact path, one by one: never by walking
   * it, which takes as long as it is long, and runs whatever iterator it has. When a
   * glob also includes a property by its name, it's an object that has both.
   */
  function pickContent(
    value: unknown,
    deeper: IParsedGlob[],
    depth: number,
    decision: IDecision
  ): Collection | undefined {
    const object = Object(value) as UnknownObject;
    const list: unknown[] = [];
    deeper.forEach((g) => {
      const index = g.notes[depth];
      // (only its content: a number key past its length is just a property)
      const isItem = typeof index === 'number' && index < Number(object.length);
      if (isItem && isExactTo(g, depth) && index in object) {
        list[index] = object[index];
      }
    });
    // (the items are for the globs with an index, the properties for those with a name)
    const items = pickItems(list, deeper, depth, decision);
    const props = pickProps(object, deeper, depth, decision);
    if (!items || !props) return items ?? props;
    const result: UnknownObject = {};
    items.forEach((item, index) => {
      result[index] = item;
    });
    Object.keys(props).forEach((key) => {
      utils.setOwn(result, key, props[key]);
    });
    return result;
  }

  /**
   * Gets a value that is not cloned as it is. An object is the source's own, and there
   * is more to it than its properties (a getter of its class, the text in the stack of
   * an error); a text can't be changed. So there is no safe way to take something out
   * of it.
   */
  function refuseParts(value: unknown, deeper: IParsedGlob[], depth: number): unknown {
    const g = deeper.find((glob) => glob.isNegated && reaches(value, glob, depth));
    if (!g) return value;
    throw new NotationError(
      `Integrity failed for glob '${g.glob}'. Cannot exclude a part of a value which has a type of '${utils.type(value)}'. Exclude it all, or include only the parts of it that are needed.`
    );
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
    const add = (key: string, globs: IParsedGlob[], before: IDecision): void => {
      const value = child(object[key], key, globs, depth, before);
      if (isValue(value)) utils.setOwn(result, key, value);
      isReached ||= isReaching(value, decision);
    };
    keysOf(object, deeper, depth).forEach((key) => {
      add(key, deeper, decision);
    });
    // a property that is not enumerable is not data, unless a glob includes it by its
    // exact path. then, anything that excludes it counts; and only what includes it by
    // its exact path.
    hiddenKeysOf(object, deeper, depth).forEach((key) => {
      const globs = deeper.filter((g) => g.isNegated || isExactTo(g, depth + 1));
      add(key, globs, decision.isHeld ? UNDECIDED : decision);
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
      // (also one that a glob excludes, though none includes it)
      const isExcluded = deeper.some(
        (g) => g.isNegated && g.notes.length === depth + 1 && matches(g.notes[depth], index)
      );
      if (isValue(value)) result[index - shift] = value;
      else if ((value === REMOVED || isExcluded) && !preserveIndices) shift++;
      isReached ||= isReaching(value, decision);
    });
    if (!isReached) return undefined;
    // keep the holes at the end too
    if (decision.isHeld) result.length = list.length - shift;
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

/** Whether there is no wildcard in the glob up to the given level. */
const isExactTo = (g: IParsedGlob, depth: number): boolean =>
  !g.notes.slice(0, depth).some(isWildcard);

/** Whether there is no wildcard in the glob, but the last note. */
const isExact = (g: IParsedGlob): boolean => isExactTo(g, g.notes.length - 1);

/** Whether the first glob covers the second, both as notes. */
const covers = (a: IParsedGlob['notes'], b: IParsedGlob['notes']): boolean =>
  a.length <= b.length &&
  a.every((note, i) => note === b[i] || (!isWildcard(b[i]) && matches(note, b[i] as Key)));

/**
 * What can be done with a value:
 * - `plain`: an object or array. It's cloned, so it can have any part of the original.
 * - `whole`: a primitive, a date or a regular expression. There is nothing in it.
 * - `other`: any other object, or a function. It can only be shared.
 */
function kindOf(value: unknown): 'plain' | 'whole' | 'other' {
  if (Object(value) !== value) return 'whole';
  const type = utils.type(value);
  if (type === 'date' || type === 'regexp') return 'whole';
  return type === 'object' || type === 'array' ? 'plain' : 'other';
}

/**
 * Whether the indexes of the value are its content: the bytes of a buffer, the
 * characters of a text, the arguments of a call.
 */
const hasContent = (value: unknown): boolean => {
  if (typeof value === 'string') return true;
  if (Object(value) !== value) return false;
  const type = utils.type(value);
  return ArrayBuffer.isView(value) || type === 'string' || type === 'arguments';
};

const isEnumerable = (object: object, key: string): boolean =>
  Object.prototype.propertyIsEnumerable.call(object, key);

/**
 * Gets the keys of an object's data, that the globs can reach. Those of a buffer or a
 * text are its content, so only the ones a glob names by its exact path.
 */
function keysOf(object: object, globs: IParsedGlob[], depth: number): string[] {
  if (!hasContent(object)) return utils.dataKeys(object);
  const names = new Set(globs.filter((g) => isExactTo(g, depth)).map((g) => g.notes[depth]));
  return [...names].filter((n): n is string => typeof n === 'string' && isEnumerable(object, n));
}

/** Gets the keys that are not enumerable but included by the exact path of a glob. */
function hiddenKeysOf(object: object, globs: IParsedGlob[], depth: number): Set<string> {
  const keys = new Set<string>();
  globs.forEach((g) => {
    const key = g.notes[depth];
    if (g.isNegated || typeof key !== 'string' || key === '__proto__') return;
    if (!Object.hasOwn(object, key) || isEnumerable(object, key)) return;
    if (isExactTo(g, depth)) keys.add(key);
  });
  return keys;
}

/**
 * Whether there is something in the value at the path of the glob, from the given level
 * on. By its exact path, that is anything that can be read, inherited or not. With a
 * wildcard before, only what is data: every function has a `name`.
 */
function reaches(value: unknown, g: IParsedGlob, depth: number): boolean {
  // `!x.*` for an `x` that can't be emptied (an integrity error elsewhere)
  const isEmptying = depth === g.notes.length - 1 && isWildcard(g.notes[depth]);
  if (isEmptying && isExact(g) && Object(value) !== value) return utils.isset(value);
  // the characters of a text are its content
  const object = (typeof value === 'string' ? Object(value) : value) as UnknownObject;
  if (Object(object) !== object) return false;
  const note = g.notes[depth];
  // (what is at the end of the path is not read: a getter would run)
  const isIn = (key: Key): boolean =>
    depth + 1 === g.notes.length || reaches(object[key], g, depth + 1);
  // a wildcard doesn't look into what isn't plain data, as a `Decimal` or a `Map`
  if (isWildcard(note) && kindOf(object) !== 'plain') return false;
  if (note === ANY_INDEX) return Array.isArray(object) && object.some((_, index) => isIn(index));
  if (note === ANY_KEY) return !Array.isArray(object) && keysOf(object, [], depth).some(isIn);
  const key = note as Key;
  const isNamed = isExactTo(g, depth);
  // an index is not the key of an object, be it a number or not
  if (typeof key === 'number' && !Array.isArray(object) && !hasContent(object)) return false;
  // and the indexes of a buffer are its content, which no wildcard is for
  if (!isNamed && hasContent(object) && /^\d+$/.test(String(key))) return false;
  return (isNamed ? isPartOf(object, key) : isEnumerable(object, String(key))) && isIn(key);
}

/** How far up a prototype chain to look, so that a proxy that is its own can't hang it. */
const MAX_PROTOTYPES = 64;

/**
 * Whether the object has something at the key that can be read, inherited or not. Of a
 * buffer or a text, that's not a method it has as every other one does: excluding
 * `x.link` is fine where `x` is a text in one record and an object in the next.
 */
function isPartOf(object: UnknownObject, key: Key): boolean {
  if (!(key in object)) return false;
  if (!hasContent(object) || Object.hasOwn(object, key)) return true;
  // found by its descriptor, so that a getter doesn't run. where none says what it is
  // (a proxy can serve what no prototype has), it is one: excluding it throws.
  let proto = Object.getPrototypeOf(object);
  for (let i = 0; i < MAX_PROTOTYPES && proto !== null; i++) {
    const own = Object.getOwnPropertyDescriptor(proto, key);
    if (own) return typeof own.value !== 'function';
    proto = Object.getPrototypeOf(proto);
  }
  return true;
}

function integrityError(g: IParsedGlob, expected: string, type: string): NotationError {
  const notation = g.glob.slice(1).replace(/(\.\*|\[\*\])$/, '');
  return new NotationError(
    `Integrity failed for glob '${g.glob}'. Cannot set empty ${expected} for '${notation}' which has a type of '${type}'.`
  );
}
