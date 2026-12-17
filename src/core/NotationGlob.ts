/* eslint-disable max-lines */

import { utils } from '../utils.js';
import type { INotationGlobInspection } from './INotationGlobInspection.js';
import { Notation } from './Notation.js';
import { NotationError } from './NotationError.js';
import { ANY_INDEX, ANY_KEY, type IParsedGlob } from './pick.js';

// http://www.linfo.org/wildcard.html
// http://en.wikipedia.org/wiki/Glob_%28programming%29
// http://en.wikipedia.org/wiki/Wildcard_character#Computing

// created test @ https://regex101.com/r/U08luj/2
// a quoted key ends at the first closing quote and bracket that is followed
// by the end, a dot or a bracket, so `['a']['b']` splits into two notes while
// `['a']b']` stays one. `[\s\S]` lets a key hold a line break.
// ! negation should be removed first
const reMATCHER =
  /(\[(\d+|\*|"[\s\S]*?"(?=\](?:$|[.[]))|'[\s\S]*?'(?=\](?:$|[.[])))\]|[a-z$_][a-z$_\d]*|\*)/gi;
// what a `*` matches in a regexp: a key in JS variable syntax or in
// quoted bracket notation (`['prop/1']`). quotes are escaped (\x22, \x27)
// so the quote-aware lookaheads in toRegExp() are not thrown off.
// it never runs past its own closing quote and bracket, so it matches one note.
const sreKEY_BRACKET =
  '\\[(?:\\x27(?:(?!\\x27\\])[\\s\\S])*\\x27|\\x22(?:(?!\\x22\\])[\\s\\S])*\\x22)\\]';
const sreJsVAR = '[a-z$_][a-z$_\\d]*';
const reJsVAR = /[a-z$_][a-z$_\d]*/i;
// array index or wildcard, or object bracket notation
const sreBRACKET = '\\[(\\d+|\\*|"[\\s\\S]*"|\'[\\s\\S]*\')\\]';
const reBRACKET = /\[(\d+|\*|"[\s\S]*"|'[\s\S]*')\]/;
// created test @ https://regex101.com/r/mC8unE/3
// /^!?(\*|[a-z$_][a-z$_\d]*|\[(\d+|".*"|'.*'|`.*`|\*)\])(\[(\d+|".*"|'.*'|`.*`|\*)\]|\.[a-z$_][a-z$_\d]*|\.\*)*$/i
const reVALIDATOR = new RegExp(
  '^' +
    '!?(' + // optional negation, only in the front
    '\\*' + // wildcard star
    '|' + // OR
    sreJsVAR + // JS variable syntax
    '|' + // OR
    sreBRACKET + // array index or wildcard, or object bracket notation
    ')' + // exactly once
    '(' +
    sreBRACKET + // followed by same
    '|' + // OR
    '\\.' +
    sreJsVAR + // dot, then JS variable syntax
    '|' + // OR
    '\\.\\*' + // dot, then wildcard star
    ')*' + // (both) may repeat any number of times
    '$',
  'i'
);

const { re } = utils;
const ERR_INVALID = 'Invalid glob notation: ';

/**
 * `NotationGlob` is a utility for validating, comparing and sorting
 * dot-notation globs.
 *
 * You can use {@link http://www.linfo.org/wildcard.html|wildcard} stars `*`
 * and negate the notation by prepending a bang `!`. A star will include all
 * the properties at that level and a negated notation will be excluded.
 *
 * @example
 * // for the following object;
 * { name: 'John', billing: { account: { id: 1, active: true } } };
 *
 * 'billing.account.*'  // represents value `{ id: 1, active: true }`
 * 'billing.account.id' // represents value `1`
 * '!billing.account.*' // represents value `{ name: 'John' }`
 * 'name' // represents `'John'`
 * '*' // represents the whole object
 *
 * @example
 * const glob = new NotationGlob('billing.account.*');
 * glob.test('billing.account.id'); // true
 */
export class NotationGlob {
  private _: {
    glob: string;
    absGlob: string;
    isNegated: boolean;
    regexp?: RegExp;
    notes: string[];
    parent?: string | null;
  };

  /**
   * Constructs a `NotationGlob` object with the given glob string.
   * @param glob - Notation string with globs.
   *
   * @throws {NotationError} - If given notation glob is invalid.
   */
  constructor(glob: string) {
    const ins = NotationGlob._inspect(glob);
    const notes = NotationGlob.split(ins.absGlob);
    this._ = {
      ...ins,
      notes,
      // below props will be set at first getter call
      parent: undefined, // don't set to null
      regexp: undefined
    };
  }

  // --------------------------------
  // INSTANCE PROPERTIES
  // --------------------------------

  /**
   * Gets the normalized glob notation string.
   */
  get glob(): string {
    return this._.glob;
  }

  /**
   * Gets the absolute glob notation without the negation prefix `!` and
   * redundant trailing wildcards.
   */
  get absGlob(): string {
    return this._.absGlob;
  }

  /**
   * Specifies whether this glob is negated with a `!` prefix.
   */
  get isNegated(): boolean {
    return this._.isNegated;
  }

  /**
   * Represents this glob in regular expressions. It's case-insensitive, while
   * `.test()` and filtering are not.
   * Note that the negation prefix (`!`) is ignored, if any.
   */
  get regexp(): RegExp {
    // setting on first call instead of in constructor, for performance
    // optimization.
    this._.regexp = this._.regexp || NotationGlob.toRegExp(this.absGlob);
    return this._.regexp;
  }

  /**
   * List of notes (levels) of this glob notation. Note that trailing,
   * redundant wildcards are removed from the original glob notation.
   */
  get notes(): string[] {
    return this._.notes;
  }

  /**
   * Gets the first note of this glob notation.
   */
  get first(): string {
    return this.notes[0];
  }

  /**
   * Gets the last note of this glob notation.
   */
  get last(): string {
    return this.notes[this.notes.length - 1];
  }

  /**
   * Gets the parent notation (up to but excluding the last note) from the
   * glob notation string. Note that initially, trailing/redundant wildcards
   * are removed.
   *
   * @example
   * const glob = NotationGlob.create;
   * glob('first.second.*').parent;   // "first.second"
   * glob('*.x.*').parent;            // "*" ("*.x.*" normalizes to "*.x")
   * glob('*').parent;                // null (no parent)
   */
  get parent(): string | null {
    // setting on first call instead of in constructor, for performance
    // optimization.
    if (this._.parent === undefined) {
      this._.parent =
        this.notes.length > 1 ? this.absGlob.slice(0, -this.last.length).replace(/\.$/, '') : null;
    }

    return this._.parent;
  }

  // --------------------------------
  // INSTANCE METHODS
  // --------------------------------

  /**
   * Checks whether the given notation value matches the source notation
   * glob.
   *
   * @param {String} notation - The notation string to be tested. Cannot have
   * any globs.
   *
   * @throws {NotationError} - If given `notation` is not valid or contains
   * any globs.
   *
   * @example
   * const glob = new NotationGlob('!prop.*.name');
   * glob.test("prop.account.name"); // true
   */
  test(notation: string): boolean {
    if (!Notation.isValid(notation)) {
      throw new NotationError(`Invalid notation: '${notation}'`);
    }
    // return this.regexp.test(notation);
    return NotationGlob._covers(this, notation);
  }

  /**
   * Specifies whether this glob notation can represent (or cover) the given
   * glob notation. Note that negation prefix is ignored, if any.
   *
   * @param glob - Glob notation string, glob notes array or a `NotationGlob`
   * instance.
   *
   * @example
   * const glob = NotationGlob.create;
   * glob('*.y').covers('x.y')      // true
   * glob('x[*].y').covers('x[*]')  // false
   */
  covers(glob: string | string[] | NotationGlob): boolean {
    // join into a glob string if given is an array of notes
    const glb = Array.isArray(glob) ? NotationGlob.join(glob) : glob;
    return NotationGlob._covers(this, glb);
  }

  /**
   * Gets the intersection of this and the given glob notations. When
   * restrictive, if any one of them is negated, the outcome is negated.
   * Otherwise, only if both of them are negated, the outcome is negated.
   *
   * @param glob - Second glob to be used.
   * @param [restrictive=false] - Whether the intersection should be negated
   * when one of the globs is negated.
   * @returns - Intersection notation if any; otherwise `null`.
   *
   * @example
   * const glob = NotationGlob.create;
   * glob('x').intersect('*.y')            // 'x.y'
   * glob('x.y').intersect('!*.y')         // 'x.y'
   * glob('x.y').intersect('!*.y', true)   // '!x.y'
   */
  intersect(glob: string, restrictive: boolean = false): string | null {
    return NotationGlob._intersect(this.glob, glob, restrictive);
  }

  // --------------------------------
  // STATIC MEMBERS
  // --------------------------------

  /**
   * Basically constructs a new `NotationGlob` instance with the given glob
   * string.
   *
   * @param glob - The source notation glob.
   *
   * @example
   * const glob = NotationGlob.create(strGlob);
   * // equivalent to:
   * const glob = new NotationGlob(strGlob);
   */
  static create(glob: string): NotationGlob {
    return new NotationGlob(glob);
  }

  // Created test at: https://regex101.com/r/tJ7yI9/4
  /**
   * Validates the given notation glob.
   *
   * @param glob - Notation glob to be validated.
   */
  static isValid(glob: string): boolean {
    return typeof glob === 'string' && reVALIDATOR.test(glob);
  }

  /**
   * Validates the given glob note.
   *
   * @param note - Note to be validated.
   */
  static isValidNote(note: string): boolean {
    return typeof note === 'string' && (note === '*' || reJsVAR.test(note) || reBRACKET.test(note));
  }

  /**
   * Specifies whether the given glob notation includes any valid wildcards
   * (`*`) or negation bang prefix (`!`).
   *
   * @param glob - Glob notation to be checked.
   */
  static hasMagic(glob: string): boolean {
    return (
      NotationGlob.isValid(glob) &&
      (glob[0] === '!' || _countWildcards(NotationGlob.split(glob)) > 0)
    );
  }

  /**
   * Gets a regular expressions instance from the given glob notation.
   * Note that the bang `!` prefix will be ignored if the given glob is negated
   * and that the expression is case-insensitive.
   *
   * @param glob - Glob notation to be converted.
   *
   * @returns - A `RegExp` instance from the glob.
   *
   * @throws {NotationError} - If given notation glob is invalid.
   */
  static toRegExp(glob: string): RegExp {
    // note by note, so that a star (or a quote) in a quoted key is just a character.
    const g = NotationGlob.split(glob)
      .map((note, index) => {
        // `[*]` always represents array index e.g. `[1]`.
        if (note === '[*]') return '\\[\\d+\\]';
        // a key in bracket notation takes no dot: `*.y` matches both `x.y` and
        // `['prop/1'].y`.
        if (note === '*') return `(?:${index > 0 ? '\\.' : ''}${sreJsVAR}|${sreKEY_BRACKET})`;
        const name = utils.pregQuote(note).replace(/\\\?/g, '.');
        return note[0] === '[' || index === 0 ? name : `\\.${name}`;
      })
      .join('');

    return new RegExp('^' + g + '(?:[\\[\\.].+|$)', 'i');
    // it should either end ($) or continue with a dot or bracket. So for
    // example, `company.*` will produce
    // `/^company(?:\.[a-z$_][a-z$_\d]*|\[(?:\x27.*?\x27|\x22.*?\x22)\])(?:[\[\.].+|$)/`
    // which will match `company.name`, `company['zip-code']` and
    // `company.address.street` but will not match `some.company.name`.
    // Also `!password` will not match `!password_reset`.
  }

  /**
   * Splits the given glob notation string into its notes (levels). Note that
   * this will exclude the `!` negation prefix, if it exists.
   *
   * @param glob - Glob notation string to be splitted.
   * @param [normalize=false] - Whether to remove trailing, redundant
   * wildcards.
   *
   * @returns - A string array of glob notes (levels).
   *
   * @throws {NotationError} - If given glob notation is invalid.
   *
   * @example
   * NotationGlob.split('*.list[2].prop')  // ['*', 'list', '[2]', 'prop']
   * // you can get the same result from the .notes property of a NotationGlob instance.
   */
  static split(glob: string, normalize: boolean = false): string[] {
    if (!NotationGlob.isValid(glob)) {
      throw new NotationError(`${ERR_INVALID} '${glob}'`);
    }
    const neg = glob[0] === '!';
    // trailing wildcards are redundant only when not negated
    const g = !neg && normalize ? utils.removeTrailingWildcards(glob) : glob;
    /* istanbul ignore next -- `|| []` is defensive: `glob` already passed isValid(). */
    return g.replace(/^!/, '').match(reMATCHER) || [];
  }

  /**
   * Joins the given notes into a glob notation.
   *
   * No negation is allowed in `notes` array.
   *
   * @param notes - Array of notes.
   * @param [normalize=false] - Whether to remove trailing wildcards.
   *
   * @returns - A string of glob notation.
   *
   * @throws {NotationError} - If given notes are invalid.
   */
  static join(notes: string[], normalize: boolean = false): string {
    let glob = '';
    notes.forEach((note: string, index: number) => {
      if (note === '*' || reJsVAR.test(note)) {
        glob += index > 0 ? `.${note}` : note;
      } else if (reBRACKET.test(note)) {
        glob += note;
      } else {
        throw new NotationError(`Invalid note: '${glob}'`);
      }
    });

    // trailing wildcards are redundant only when not negated. Since we
    // don't allow negation in notes array here, it's user's responsibility
    // to `normalize` or not.
    return normalize ? utils.removeTrailingWildcards(glob) : glob;
  }

  /**
   * Compares two given notation globs and returns an integer value as a
   * result. This is generally used to sort glob arrays. Loose globs (with
   * stars especially closer to beginning of the glob string) and globs
   * representing the parent/root of the compared property glob come first.
   * Verbose/detailed/exact globs come last. (`* < *.abc < abc`).
   *
   * For instance; `store.address` comes before `store.address.street`. So
   * this works both for `*, store.address.street, !store.address` and `*,
   * store.address, !store.address.street`. For cases such as `prop.id` vs
   * `!prop.id` which represent the same property; the negated glob comes
   * last.
   *
   * @param globA - First notation glob to be compared.
   * @param globB - Second notation glob to be compared.
   *
   * @returns - Returns `-1` if `globA` comes first, `1` if `globB` comes
   * first and `0` if equivalent priority.
   *
   * @throws {NotationError} - If either `globA` or `globB` is invalid glob
   * notation.
   *
   * @example
   * const { compare } = NotationGlob;
   * compare('*', 'info.user')               // -1
   * compare('*', '[*]')                     // 0
   * compare('info.*.name', 'info.user')     // 1
   */
  static compare(globA: string, globB: string): number {
    // trivial case, both are exactly the same!
    // or both are wildcard e.g. `*` or `[*]`
    if (globA === globB || (re.WILDCARD.test(globA) && re.WILDCARD.test(globB))) return 0;

    const a = new NotationGlob(globA);
    const b = new NotationGlob(globB);

    // Check depth (number of levels)
    if (a.notes.length === b.notes.length) {
      // check and compare if these are globs that represent items in the
      // "same" array. if not, this will return 0.
      const aIdxCompare = NotationGlob._compareArrayItemGlobs(a, b);
      // we'll only continue comparing if 0 is returned
      if (aIdxCompare !== 0) return aIdxCompare;

      // the one with a wildcard is looser
      const hasWildA = _countWildcards(a.notes) > 0;
      const hasWildB = _countWildcards(b.notes) > 0;
      if (hasWildA === hasWildB) {
        // check for negation
        if (!a.isNegated && b.isNegated) return -1;
        if (a.isNegated && !b.isNegated) return 1;
        // both are negated or neither are, return alphabetical
        return a.absGlob < b.absGlob ? -1 : a.absGlob > b.absGlob ? 1 : 0;
      }
      return hasWildA ? -1 : 1;
    }

    return a.notes.length < b.notes.length ? -1 : 1;
  }

  /**
   * Sorts the notation globs in the given array by their priorities. Loose
   * globs (with stars especially closer to beginning of the glob string);
   * globs representing the parent/root of the compared property glob come
   * first. Verbose/detailed/exact globs come last. (`* < *.y < x.y`).
   *
   * For instance; `store.address` comes before `store.address.street`. For
   * cases such as `prop.id` vs `!prop.id` which represent the same property;
   * the negated glob wins (comes last).
   *
   * Note that this is not exactly the order of precedence in filtering: there,
   * a glob with less wildcards decides over one with more. See `.normalize()`.
   *
   * @param globList - The notation globs array to be sorted. The passed
   * array reference is modified.
   * @returns - Logically sorted globs array.
   *
   * @example
   * NotationGlob.sort(['!prop.*.name', 'prop.*', 'prop.id']) // ['prop.*', 'prop.id', '!prop.*.name'];
   */
  static sort(globList: string[]): string[] {
    return globList.sort(NotationGlob.compare);
  }

  /**
   * Normalizes the given notation globs array by removing duplicate or
   * redundant items, eliminating extra verbosity (also with intersection
   * globs) and returns a priority-sorted globs array.
   *
   * <ul>
   * <li>If any exact duplicates found, all except first is removed.
   * <br />example: `['car', 'dog', 'car']` normalizes to `['car', 'dog']`.</li>
   * <li>If both normal and negated versions of a glob are found, negated wins.
   * <br />example: `['*', 'id', '!id']` normalizes to `['*', '!id']`.</li>
   * <li>If a glob is covered by another, it's removed.
   * <br />example: `['car.*', 'car.model']` normalizes to `['car']`.</li>
   * <li>If a negated glob is covered by another glob, it's kept; also when a
   * looser negated glob covers it but one between the two includes it again.
   * <br />example: `['*', '!car', 'car.model', '!car.model.id']` normalizes as is.</li>
   * <li>If a negated glob is not covered by another, it's replaced with its
   * intersections with the others.
   * <br />example: `['car.*', '!*.model']` normalizes as to `['car', '!car.model']`.</li>
   * <li>In restrictive mode; if a glob is covered by another negated glob, it's removed.
   * Otherwise, it's kept.
   * <br />example: `['*', '!car.*', 'car.model']` normalizes to `['*', '!car']` if restrictive.</li>
   * </ul>
   *
   * When two globs match the same notation, the more specific one decides: the one
   * with more levels, then the one with less wildcards. If they are equal in both,
   * the one that is not negated does; e.g. `['*', '!a.*', '*.x']` includes `a.x`.
   *
   * @param globList - Notation globs array to be normalized.
   * @param [restrictive=false] - Whether negated items strictly remove every
   * match. Note that, regardless of this option, if any item has an exact
   * negated version; non-negated is always removed.
   *
   * @throws {NotationError} - If any item in globs list is invalid.
   *
   * @example
   * const { normalize } = NotationGlob;
   * normalize(['*', '!id', 'name', '!car.model', 'car.*', 'id', 'name']); // ['*', '!id', '!car.model']
   * normalize(['!*.id', 'user.*', 'company']); // ['company', 'user', '!company.id', '!user.id']
   * normalize(['*', 'car.model', '!car.*']); // ["*", "!car.*", "car.model"]
   * // restrictive normalize:
   * normalize(['*', 'car.model', '!car.*'], true); // ["*", "!car.*"]
   */
  static normalize(globList: string | string[], restrictive: boolean = false): string[] {
    const { _covers, _overlap, _prune, _readingSort, _unique, _validate } = NotationGlob;

    const globs = _readingSort(_unique(_validate(globList)));
    const positives = globs.filter((g) => g[0] !== '!');
    const negated = globs.filter((g) => g[0] === '!');

    if (restrictive) {
      // a negated glob removes every match, also of a more specific positive:
      // remove the ones it covers, and spell out the overlap with the others. one that
      // another positive covers says nothing here.
      const list = positives
        .filter((p) => !negated.some((n) => _covers(n, p)))
        .filter((p) => !positives.some((other) => other !== p && _covers(other, p)))
        .flatMap((p) => [p, ...negated.map((n) => _overlap(n, p))]);
      return _prune(_unique(list));
    }

    // replace a negated glob that no positive covers with what it takes from the
    // positives before it; e.g. ['x', '!*.y'] => ['x', '!x.y']. the ones after it
    // win; if one of them has only a part of that, the negated glob is kept.
    const list = globs.flatMap((g, index) => {
      if (g[0] !== '!' || positives.some((p) => _covers(p, g))) return [g];
      const before = positives.filter((p) => globs.indexOf(p) < index);
      const after = positives.filter((p) => globs.indexOf(p) > index);
      const overlaps = before
        .map((p) => _overlap(g, p))
        .filter((o) => o && !after.some((p) => _covers(p, o)));
      return overlaps.some((o) => after.some((p) => _overlap(p, o))) ? [g] : overlaps;
    });
    return _prune(_unique(list));
  }

  /**
   * Gets a copy of the given globs, each one trimmed and without redundant trailing
   * wildcards.
   * @private
   *
   * @param globList - Glob, or globs array.
   *
   * @throws {NotationError} - If any item in globs list is invalid or the list is for
   * both an object and an array.
   */
  private static _validate(globList: string | string[]): string[] {
    const original = utils.ensureArray<string>(globList);
    const inspected = original.map(NotationGlob._inspect);
    // e.g. ['x.y.z', '[1].x', 'c'] » impossible! the tested source cannot
    // be both an array and an object.
    if (inspected.some((g) => g.isArrayGlob !== inspected[0].isArrayGlob)) {
      throw new NotationError(
        `Integrity failed. Cannot have both object and array notations for root level: ${JSON.stringify(original)}`
      );
    }
    return inspected.map((g) => g.glob);
  }

  /**
   * Gets the given globs as `Notation#filter()` reads them, in reading order.
   * @private
   *
   * @param globList - Glob, or globs array.
   */
  static _parse(globList: string | string[]): IParsedGlob[] {
    const { _readingSort, _unique, _validate, split } = NotationGlob;
    return _readingSort(_unique(_validate(globList))).map((glob) => ({
      glob,
      isNegated: glob[0] === '!',
      notes: split(glob).map((note) => {
        if (note === '*') return ANY_KEY;
        return note === '[*]' ? ANY_INDEX : utils.normalizeNote(note);
      })
    }));
  }

  /**
   * Gets a sorted copy of the given globs, without duplicates (and empty items),
   * and without the positives that have an exact negated (negated wins when
   * normalized); e.g. ['*', 'a', '!a'] => ['*', '!a']
   *
   * Globs are compared by what they stand for, since a note can be written in more
   * than one way; e.g. `x.y`, `x['y']` and `x["y"]` are the same.
   * @private
   *
   * @param globList - Globs array.
   */
  private static _unique(globList: string[]): string[] {
    const key = (glob: string): string =>
      JSON.stringify(
        // a wildcard is not the same as a (quoted) star
        NotationGlob.split(glob).map((n) => (re.WILDCARD.test(n) ? [n] : utils.normalizeNote(n)))
      );
    const positives = new Map<string, string>();
    const negated = new Map<string, string>();
    globList.filter(Boolean).forEach((glob) => {
      const globs = glob[0] === '!' ? negated : positives;
      const id = key(glob);
      if (!globs.has(id)) globs.set(id, glob);
    });
    negated.forEach((_glob, id) => {
      positives.delete(id);
    });
    return NotationGlob.sort([...positives.values(), ...negated.values()]);
  }

  /**
   * Sorts a copy of the given globs in the order they are read: the last one that
   * covers a notation decides whether the list holds it.
   *
   * A glob with more levels comes after one with less; then one with less
   * wildcards after one with more. So any glob comes after the ones that cover it.
   * When two that overlap are equal in both, the one that is not negated wins:
   * it's explicitly defined; e.g. ['*', '!a.*', '*.x'] holds `a.x`. (This is where
   * it differs from `.sort()`.)
   * @private
   *
   * @param globList - Globs array, without exact negated ones.
   */
  static _readingSort(globList: string[]): string[] {
    const rank = (glob: string): number[] => {
      const notes = NotationGlob.split(glob);
      return [notes.length, -_countWildcards(notes), glob[0] === '!' ? 0 : 1];
    };
    return globList
      .map((glob) => ({ glob, rank: rank(glob) }))
      .sort((a, b) => {
        const i = a.rank.findIndex((value, index) => value !== b.rank[index]);
        return i < 0 ? 0 : a.rank[i] - b.rank[i];
      })
      .map((item) => item.glob);
  }

  /**
   * Removes the redundant globs from the given list: the ones that decide nothing
   * the globs read before them did not.
   *
   * A glob is redundant if the last one to cover it has the same sign, unless one
   * with the opposite sign overlaps it in part: for that part, it still matters.
   * @private
   *
   * @param globList - Sorted globs array.
   */
  private static _prune(globList: string[]): string[] {
    const { _covers, _readingSort } = NotationGlob;
    const kept: { glob: string; isNegated: boolean; bare: NotationGlob }[] = [];
    _readingSort(globList).forEach((glob) => {
      const isNegated = glob[0] === '!';
      // negated, so that trailing wildcards are kept as they are.
      const bare = new NotationGlob(`!${_abs(glob)}`);
      let isDecided = isNegated;
      let isContested = false;
      kept.forEach((k) => {
        const isSame = k.isNegated === isNegated;
        if (_covers(k.bare, bare)) {
          isDecided = isSame;
        } else if (!isSame && !isContested) {
          isContested = NotationGlob._overlapNotes(k.bare.notes, bare.notes) !== null;
        }
      });
      if (!isDecided || isContested) kept.push({ glob, isNegated, bare });
    });
    return NotationGlob.sort(kept.map((k) => k.glob));
  }

  /**
   * Gets the negated glob for what both of the given globs cover; or an empty
   * string if they have nothing in common.
   * @private
   *
   * @param globA - First glob to be used.
   * @param globB - Second glob to be used.
   */
  private static _overlap(globA: string, globB: string): string {
    // both negated, so that trailing wildcards are kept as they are.
    return NotationGlob._intersect(`!${_abs(globA)}`, `!${_abs(globB)}`) || '';
  }

  /**
   * Gets the union from the given couple of glob arrays and returns a new
   * array of globs. It holds what either of them does; less, if that can't be
   * written as a list, but never more.
   *
   * Note that each negated glob of one list is checked against each one of the
   * other, so two long lists of negated wildcards can make a much longer union.
   * <ul>
   * <li>If the exact same element is found in both
   * arrays, one of them is removed to prevent duplicates.
   * <br />example: `['*', '!id'] ∪ ['*', '!id']` unites to `['*', '!id']`</li>
   * <li>If any non-negated item is covered by a glob in the same
   * or other array, the redundant item is removed.
   * <br />example: `['*', 'name'] ∪ ['email']` unites to `['*']`</li>
   * <li>If one of the arrays contains a negated equivalent of an
   * item in the other array, the negated item is removed.
   * <br />example: `['!id'] ∪ ['id']` unites to `['id']`</li>
   * <li>If any item covers/matches a negated item in the other array,
   * the negated item is removed.
   * <br />example #1: `['!user.id'] ∪ ['user.*']` unites to `['user']`
   * <br />example #2: `['*'] ∪ ['!password']` unites to `['*']`
   * </li>
   * </ul>
   *
   * @param globsA - First array of glob strings.
   * @param globsB - Second array of glob strings.
   * @param [restrictive=false] - Whether negated items strictly remove every
   * match. This option is used when pre-normalizing each glob list and
   * normalizing the final union list; so what is still negated in the union
   * also removes from what the other list holds.
   *
   * @example
   * const a = ['user.*', '!user.email', 'car.model', '!*.id'];
   * const b = ['!*.date', 'user.email', 'car', '*.age'];
   * const { union } = NotationGlob;
   * union(a, b)     // ['car', 'user', '*.age', '!car.date', '!user.id']
   */
  static union(globsA: string[], globsB: string[], restrictive: boolean = false): string[] {
    const { normalize, _covers, _holds, _overlap, _readingSort } = NotationGlob;

    const listA = _readingSort(normalize(globsA, restrictive));
    const listB = _readingSort(normalize(globsB, restrictive));

    if (listA.length === 0) return NotationGlob.sort(listB);
    if (listB.length === 0) return NotationGlob.sort(listA);

    const isHeld = (glob: string): boolean => _holds(listA, glob) || _holds(listB, glob);
    const negated = [listA, listB].map((list) => list.filter((g) => g[0] === '!'));
    const positives = [...listA, ...listB].filter((g) => g[0] !== '!');

    // a positive glob, and the part of it one list still holds where the other
    // one does not.
    const held = new Set(positives);
    positives.forEach((p) => {
      negated.flat().forEach((n) => {
        const overlap = _covers(p, n) ? '' : _overlap(p, n);
        // (without trailing wildcards, as `x.*` is read as `x` when not negated)
        if (overlap && isHeld(overlap)) held.add(utils.removeTrailingWildcards(_abs(overlap)));
      });
    });

    // and what neither of them holds of these: only what both leave out.
    const union = new Set(held);
    const leaveOut = (overlap: string): void => {
      if (overlap && !isHeld(overlap)) union.add(overlap);
    };
    held.forEach((p) => {
      const [inA, inB] = negated.map((list) => list.map((n) => _overlap(p, n)).filter(Boolean));
      [...inA, ...inB].forEach(leaveOut);
      for (const a of inA) for (const b of inB) leaveOut(_overlap(a, b));
    });
    return normalize([...union], restrictive);
  }

  /**
   * Checks whether the given list holds (what is covered by) the given glob: the
   * last one that covers it decides.
   * @private
   *
   * @param globList - Normalized globs, in reading order.
   * @param glob - Glob to be checked, regardless of its sign.
   */
  private static _holds(globList: string[], glob: string): boolean {
    const covering = globList.filter((g) => NotationGlob._covers(`!${_abs(g)}`, `!${_abs(glob)}`));
    return covering.length > 0 && covering[covering.length - 1][0] !== '!';
  }

  /**
   * Used by static `_covers()`
   * @private
   */
  private static _coversNote(a: string, b: string): boolean {
    if (!a || !b) return false; // glob e.g.: [2] does not cover [2][1]
    const bIsArr = re.ARRAY_GLOB_NOTE.test(b);
    // obj-wildcard a will cover b if not array
    if (a === '*') return !bIsArr;
    // arr-wildcard a will cover b if array
    if (a === '[*]') return bIsArr;
    // seems, a is not wildcard so,
    // if b is wildcard (obj or arr) won't be covered
    if (re.WILDCARD.test(b)) return false;
    // normalize both and check for equality
    // e.g. x.y and x['y'] are the same
    return utils.normalizeNote(a) === utils.normalizeNote(b);
  }

  /**
   * Used by static `_covers()`
   * @private
   */
  private static _matchesNote(a: string, b: string): boolean {
    if (!a || !b) return true; // glob e.g.: [2][1] matches [2] and vice-versa.
    return NotationGlob._coversNote(a, b) || NotationGlob._coversNote(b, a);
  }

  /**
   * Specifies whether first glob notation can represent (or cover) the
   * second.
   * @private
   *
   * @param globA - Source glob notation string or inspection result object
   * or `NotationGlob` instance.
   * @param globB - Glob notation string or inspection result object or
   * `NotationGlob` instance.
   * @param [match=false]  Check whether notes match instead of `globA`
   * covers `globB`.
   *
   * @example
   * const { covers } = NotationGlob;
   * covers('*.y', 'x.y')        // true
   * covers('x.y', '*.y')        // false
   * covers('x.y', '*.y', true)  // true
   * covers('x[*].y', 'x[*]')    // false
   */
  private static _covers(
    globA: string | NotationGlob,
    globB: string | NotationGlob,
    match: boolean = false
  ): boolean {
    const a = typeof globA === 'string' ? new NotationGlob(globA) : globA;
    const b = typeof globB === 'string' ? new NotationGlob(globB) : globB;

    /* istanbul ignore next -- `a`/`b` are normalized to NotationGlob above, so `.notes` is always set. */
    const notesA = a.notes || NotationGlob.split(a.absGlob);
    /* istanbul ignore next -- see above. */
    const notesB = b.notes || NotationGlob.split(b.absGlob);

    if (!match) {
      // !x.*.* does not cover !x.* or x.* bec. !x.*.* ≠ x.* ≠ x
      // x.*.* covers x.* bec. x.*.* = x.* = x
      if (a.isNegated && notesA.length > notesB.length) return false;
    }

    let covers = true;
    const fn = match ? NotationGlob._matchesNote : NotationGlob._coversNote;
    for (let i = 0; i < notesA.length; i++) {
      if (!fn(notesA[i], notesB[i])) {
        covers = false;
        break;
      }
    }
    return covers;
  }

  /**
   * Gets the intersection notation of two glob notations. When restrictive,
   * if any one of them is negated, the outcome is negated. Otherwise, only
   * if both of them are negated, the outcome is negated.
   * @private
   *
   * @param globA - First glob to be used.
   * @param globB - Second glob to be used.
   * @param [restrictive=false] - Whether the intersection should be negated
   * when one of the globs is negated.
   *
   * @returns - Intersection notation if any; otherwise `null`.
   *
   * @example
   * _intersect('!*.y', 'x.*', false)     // 'x.y'
   * _intersect('!*.y', 'x.*', true)      // '!x.y'
   */
  private static _intersect(
    globA: string,
    globB: string,
    restrictive: boolean = false
  ): string | null {
    // const bang = restrictive
    //     ? (globA[0] === '!' || globB[0] === '!' ? '!' : '')
    //     : (globA[0] === '!' && globB[0] === '!' ? '!' : '');

    const notesA = NotationGlob.split(globA, true);
    const notesB = NotationGlob.split(globB, true);

    let bang;
    if (restrictive) {
      bang = globA[0] === '!' || globB[0] === '!' ? '!' : '';
    } else {
      if (globA[0] === '!' && globB[0] === '!') {
        bang = '!';
      } else {
        bang =
          (notesA.length > notesB.length && globA[0] === '!') ||
          (notesB.length > notesA.length && globB[0] === '!')
            ? '!'
            : '';
      }
    }

    const notes = NotationGlob._overlapNotes(notesA, notesB);
    return notes && bang + utils.joinNotes(notes);
  }

  /**
   * Gets the notes of what both of the given globs (as notes) cover; `null` if
   * they have nothing in common.
   * @private
   *
   * @param notesA - Notes of the first glob.
   * @param notesB - Notes of the second glob.
   */
  private static _overlapNotes(notesA: string[], notesB: string[]): string[] | null {
    const { _coversNote } = NotationGlob;
    const notes: string[] = [];
    //   x.*  ∩  *.y   »  x.y
    // x.*.*  ∩  *.y   »  x.y.*
    // x.*.z  ∩  *.y   »  x.y.z
    //   x.y  ∩  *.b   »  (n/a)
    //   x.y  ∩  a.*   »  (n/a)
    for (let i = 0; i < Math.max(notesA.length, notesB.length); i++) {
      const a = notesA[i];
      const b = notesB[i];
      if (!b || _coversNote(b, a)) notes.push(a);
      // `*` is for a key and `[*]` for an index, they don't cover each other
      else if (!a || _coversNote(a, b)) notes.push(b);
      else return null;
    }
    return notes;
  }

  /**
   * Undocumented.
   * @private
   *
   * @param glob -
   */
  private static _inspect(glob: string): INotationGlobInspection {
    let g = glob.trim();
    if (!NotationGlob.isValid(g)) {
      throw new NotationError(`${ERR_INVALID} '${glob}'`);
    }

    const isNegated = g[0] === '!';
    // trailing wildcards are only redundant if not negated
    if (!isNegated) g = utils.removeTrailingWildcards(g);
    const absGlob = isNegated ? g.slice(1) : g;

    return {
      glob: g,
      absGlob,
      isNegated,
      // e.g. [*] or [1] are array globs. ["1"] is not.
      isArrayGlob: /^\[[^'"]/.test(absGlob)
    };
  }

  // when we remove items from an array (via e.g. filtering), we first need to
  // remove the item with the greater index so indexes of other items (that are to
  // be removed from the same array) do not shift. so below is for comparing 2
  // globs if they represent 2 items from the same array.

  // example items from same array: ![*][2] ![0][*] ![0][1] ![0][3]
  // should be sorted as ![0][3] ![*][2] ![0][1] ![0][*]
  private static _compareArrayItemGlobs(a: NotationGlob, b: NotationGlob): number {
    const reANote = re.ARRAY_GLOB_NOTE;
    // both should be negated
    if (
      !a.isNegated ||
      !b.isNegated ||
      // should be same length (since we're comparing for items in same
      // array)
      a.notes.length !== b.notes.length ||
      // last notes should be array brackets
      !reANote.test(a.last) ||
      !reANote.test(b.last) ||
      // last notes should be different to compare
      a.last === b.last
    )
      return 0;

    // negated !..[*] should come last
    if (a.last === '[*]') return 1; // b is first
    if (b.last === '[*]') return -1; // a is first

    if (a.parent && b.parent) {
      const { _covers } = NotationGlob;
      if (_covers(a.parent, b.parent, true)) {
        return _compArrIdx(a.last, b.last);
      }
      return 0;
    }
    return _compArrIdx(a.last, b.last);
  }
}

// --------------------------------
// HELPERS
// --------------------------------

// used by _compareArrayItemGlobs() for getting a numeric index from array note.
// we'll use these indexes to sort higher to lower, as removing order; to
// prevent shifted indexes.
function _idxVal(note: string): number {
  // we return -1 for wildcard bec. we need it to come last

  // below will never execute when called from _compareArrayItemGlobs
  /* istanbul ignore next */
  // if (note === '[*]') return -1;

  // e.g. '[2]' » 2
  return parseInt(note.replace(/[[\]]/, ''), 10);
}

function _compArrIdx(lastA: string, lastB: string): number {
  const iA = _idxVal(lastA);
  const iB = _idxVal(lastB);

  // below will never execute when called from _compareArrayItemGlobs
  /* istanbul ignore next */
  // if (iA === iB) return 0;

  return iA > iB ? -1 : 1;
}

// number of wildcards (`*` or `[*]`) in the given notes.
function _countWildcards(notes: string[]): number {
  return notes.filter((note) => re.WILDCARD.test(note)).length;
}

// drops the negation, if any.
function _abs(glob: string): string {
  return glob[0] === '!' ? glob.slice(1) : glob;
}
