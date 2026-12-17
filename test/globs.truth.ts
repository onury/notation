/**
 *  Random glob lists, and what each of them holds, worked out here per notation
 *  and without the library; so that its reading can be checked against it.
 */

/** Deterministic random number generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const KEYS = ['a', 'b', 'c'];
const LIST = ['list', 'list[*]', 'list[0]', 'list[1]', 'list[*].a', 'list[1].a', 'list[2].b.a'];

/** An object; each leaf has its own notation as the value. */
export function source(): any {
  const tree = (depth: number, path: string): unknown =>
    depth === 0
      ? path
      : Object.fromEntries(KEYS.map((k) => [k, tree(depth - 1, path ? `${path}.${k}` : k)]));
  const list = [0, 1, 2].map((i) => ({ a: `list[${i}].a`, b: { a: `list[${i}].b.a` } }));
  return { ...(tree(3, '') as object), list };
}

export const leaves = (value: unknown): string[] =>
  typeof value === 'object' && value !== null
    ? Object.values(value).flatMap(leaves)
    : [String(value)];

/** Some keys of the glob in bracket notation, which says the same. */
function quote(glob: string, random: () => number): string {
  return glob.replace(/(^|\.)([abc])\b/g, (note, _dot, key) => {
    const r = random();
    return r < 0.1 ? `["${key}"]` : r < 0.2 ? `['${key}']` : note;
  });
}

/** A random list of up to 5 globs. */
export function globs(random: () => number): string[] {
  const pick = (list: string[]): string => list[(random() * list.length) | 0];
  const glob = (): string =>
    random() < 0.25
      ? pick(LIST)
      : Array.from({ length: 1 + ((random() * 3) | 0) }, () =>
          random() < 0.25 ? '*' : pick(KEYS)
        ).join('.');
  const list = Array.from({ length: 1 + ((random() * 4) | 0) }, () => {
    return (random() < 0.35 ? '!' : '') + quote(glob(), random);
  });
  return random() < 0.3 ? ['*', ...list] : list;
}

// without quotes: `x["y"]` is the same as `x.y`
const notes = (glob: string): string[] =>
  (glob.replace('!', '').match(/\[[^\]]+\]|[^.[]+/g) ?? []).map((n) =>
    n.replace(/^\[(["'])(.*)\1\]$/, '$2')
  );

function covers(glob: string, notation: string): boolean {
  const [a, b] = [notes(glob), notes(notation)];
  const covered = (note: string, i: number): boolean =>
    note === b[i] || note === (b[i][0] === '[' ? '[*]' : '*');
  return a.length <= b.length && a.every(covered);
}

/** A trailing wildcard says nothing more on a glob that is not negated. */
const trim = (glob: string): string =>
  glob[0] === '!' ? glob : glob.replace(/(\.\*|\[\*\])+$/, '');

/**
 * Whether the list holds the notation. The last glob to cover it decides, in this
 * order: more levels, then less wildcards, then the one that is not negated. Only
 * the exact negated of a glob wins over it.
 */
export function holds(globList: string[], notation: string): boolean {
  const list = globList.map(trim);
  const id = (g: string): string => notes(g).join('/');
  const negated = list.filter((g) => g[0] === '!').map(id);
  const rank = (g: string): number =>
    notes(g).length * 100 -
    notes(g).filter((n) => /^(\*|\[\*\])$/.test(n)).length * 10 +
    (g[0] === '!' ? 0 : 1);
  const last = list
    .filter((g) => covers(g, notation) && (g[0] === '!' || !negated.includes(id(g))))
    .sort((a, b) => rank(a) - rank(b))
    .pop();
  return last !== undefined && last[0] !== '!';
}

/** Same, in restrictive mode: a negated glob removes every match. */
export function holdsStrictly(globList: string[], notation: string): boolean {
  const covering = globList.map(trim).filter((g) => covers(g, notation));
  return covering.length > 0 && covering.every((g) => g[0] !== '!');
}
