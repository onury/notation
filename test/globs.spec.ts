import { Notation } from '../src/core/Notation.js';
import { NotationGlob } from '../src/core/NotationGlob.js';
import * as truth from './filter.truth.js';
import { globs, holds, holdsStrictly, leaves, rng, source } from './globs.truth.js';

const { normalize, union } = NotationGlob;
const filter = (data: any, list: string[], restrictive = false): any =>
  Notation.create(data).filter(list, { restrictive }).value;

describe('what a glob list holds', () => {
  const user = () => ({ id: 1, meta: { profile: { name: 'n', ssn: 's' }, other: 1 } });

  test('a negated glob under a re-included one is kept', () => {
    const list = ['*', '!meta', 'meta.profile', '!meta.profile.ssn'];
    expect(normalize(list)).toEqual(list);
    expect(filter(user(), list)).toEqual({ id: 1, meta: { profile: { name: 'n' } } });
    expect(normalize(['*', '!a', 'a.*.c', '!a.b.c'])).toEqual(['*', '!a', 'a.*.c', '!a.b.c']);
  });

  test('a duplicate does not take another glob out', () => {
    expect(normalize(['*', 'a.x', '!a', '!a'])).toEqual(['*', '!a', 'a.x']);
    expect(normalize(['*', 'a.b.c', '*', '*'])).toEqual(['*']);
  });

  test('a glob and its negated are the same, however they are written', () => {
    const data = { a: { b: 'secret' } };
    expect(filter(data, ['*', 'a.b', '!a["b"]'])).toEqual({ a: {} });
    expect(filter(data, ['*', 'a["b"]', "!a['b']"])).toEqual({ a: {} });
    expect(filter([1, 2, 3], ['[*]', '[1]', '![01]'])).toEqual([1, 3]);
    expect(normalize(['a.b', 'a["b"]', "a['b']"])).toEqual(['a.b']);
    expect(union(['*', '!a.b'], ['a["b"]'])).toEqual(['*']);
    // a quoted star is a key, and a quoted number is not an index
    expect(normalize(['a["*"]', '!a.*'])).toEqual(['a["*"]']);
    expect(normalize(['a["1"]', '!a[1]'])).toEqual(['a["1"]']);
  });

  test('filter(): nothing is emptied where there is nothing', () => {
    expect(filter({ a: {} }, ['*', '!a.b[*]'])).toEqual({ a: {} });
    expect(filter({ a: 'x' }, ['a', '!a.b.*'])).toEqual({ a: 'x' });
    expect(filter({ a: { b: null } }, ['*', '!a.b.*'])).toEqual({ a: { b: {} } });
    const strict = Notation.create({ a: {} }, { strict: true });
    expect(() => strict.filter(['*', '!a.b.*'])).toThrow('Integrity failed');
  });

  test('wildcards that overlap in part do not recurse endlessly', () => {
    expect(normalize(['b', '*.b', '!b.*.b'])).toEqual(['b', '*.b', '!b.*.b']);
    expect(normalize(['*.*.c.x', '*.b.*.x', '!z.b.c.x'])).toEqual([
      '*.*.c.x',
      '*.b.*.x',
      '!z.b.c.x'
    ]);
    const levels = Array.from({ length: 12 }, (_, i) => `${'*.'.repeat(i)}a`);
    expect(normalize([...levels, '!z'])).toContain(levels[11]);
  });

  test('a negated glob takes its part of each glob before it, and no more', () => {
    expect(normalize(['x', '!*.y'])).toEqual(['x', '!x.y']);
    expect(normalize(['x', '!*.y', 'x.y'])).toEqual(['x']);
    expect(normalize(['x', 'z', '!*.y', 'x.y'])).toEqual(['x', 'z', '!z.y']);
    expect(normalize(['x', '!*.y', 'x.y.z'])).toEqual(['x', '!*.y', 'x.y.z']);
    // equally specific: the one that is not negated wins
    expect(normalize(['!c.*', '*.c'])).toEqual(['*.c']);
    expect(filter({ a: { x: 1, y: 2 } }, ['*', '!a.*', '*.x'])).toEqual({ a: { x: 1 } });
    // less wildcards: more specific
    expect(filter({ a: { p: { x: 1 }, q: { x: 2 } } }, ['*.*.x', '!a.p.*'])).toEqual({
      a: { p: {}, q: { x: 2 } }
    });
    // nothing to take it from
    expect(normalize(['!c', 'c.a'])).toEqual(['c.a']);
    expect(normalize(['!*.*', '*.a'])).toEqual(['*.a']);
    expect(normalize(['b', '*.a', '!*.*'])).toEqual(['b', '*.a', '!*.*']);
    expect(normalize(['!a', '!b.*'])).toEqual([]);
  });

  test('a key wildcard and an index do not overlap', () => {
    expect(normalize(['a.*.c', '!a[0].c'])).toEqual(['a.*.c']);
    expect(normalize(['a[*].c', '!a.*.c'])).toEqual(['a[*].c']);
  });

  test('restrictive: a negated glob removes every match', () => {
    expect(normalize(['*.x.y', '!a'], true)).toEqual(['*.x.y', '!a.x.y']);
    expect(normalize(['*', '!a', 'a.b'], true)).toEqual(['*', '!a']);
    expect(normalize(['*', '*.*.id', '!secret'], true)).toEqual(['*', '!secret']);
    expect(filter({ a: { x: { y: 1 } }, b: { x: { y: 2 } } }, ['*.x.y', '!a'], true)).toEqual({
      b: { x: { y: 2 } }
    });
  });

  test('union() holds what either list does, and nothing else', () => {
    expect(union(['*', '!meta'], ['meta.profile', '!meta.profile.ssn'])).toEqual([
      '*',
      '!meta',
      'meta.profile',
      '!meta.profile.ssn'
    ]);
    expect(union(['*', '!a.x'], ['a'])).toEqual(['*']);
    expect(union(['*', '!*.x'], ['a'])).toEqual(['*', '!*.x', 'a.x']);
    // `*.a.*` is in the first one, but as a glob it would take `c.a` in too
    const u = union(['*', '!c'], ['*', '!*.a.*', '!c', 'a.*']);
    expect(filter({ a: { a: 1 }, c: { a: 2 } }, u)).toEqual({ a: { a: 1 } });
    expect(union(['*', '!a'], ['*', '!a.x'])).toEqual(['*', '!a.x']);
    expect(union(['a', '!a.x'], ['b', '!b.x'])).toEqual(['a', 'b', '!a.x', '!b.x']);
  });

  test('filter(): a negated glob never puts back what another one removed', () => {
    const data = () => ({ a: { x: 1 }, list: [{ a: 1 }], s: 2 });
    expect(filter(data(), ['*', '!list', '!*.*'])).toEqual({ a: {}, s: 2 });
    expect(filter(data(), ['*', '!s', '!*[*]'])).toEqual({ a: { x: 1 }, list: [] });
    expect(filter({ a: { b: 1, c: 2 }, d: 3 }, ['*', '!a.b', '!*.*.x'])).toEqual({
      a: { c: 2 },
      d: 3
    });
  });

  test('filter(): an index refers to the item in the source, whatever is removed', () => {
    const items = () => ({ items: [0, 1, 2].map((i) => ({ a: `a${i}`, b: `b${i}` })) });
    expect(filter(items(), ['*', '!items[0]', '!items[1].a'])).toEqual({
      items: [{ b: 'b1' }, { a: 'a2', b: 'b2' }]
    });
    expect(filter(items(), ['*', '!items[0]', '!items[2]'])).toEqual({
      items: [{ a: 'a1', b: 'b1' }]
    });
    // put back, at its own place
    expect(filter(items(), ['*', '!items[0]', 'items[0].b'])).toEqual({
      items: [{ b: 'b0' }, { a: 'a1', b: 'b1' }, { a: 'a2', b: 'b2' }]
    });
    expect(filter([[1, 2], 3, [4]], ['[*]', '![1]', '![2][*]'])).toEqual([[1, 2], []]);
    // a hole of the source's own is left alone
    expect(filter({ a: [1, , 3] }, ['*', '!a[0]']).a).toHaveLength(2);
  });

  test('normalize(), filter() and union() over random lists', () => {
    const all = leaves(source()).sort();
    const count = { lists: 0, fullUnion: 0 };
    // a negated `x.*` throws where the data has no object at `x`
    const read = (list: string[], restrictive = false): string[] | undefined => {
      try {
        return leaves(filter(source(), list, restrictive)).sort();
      } catch (error) {
        expect(String(error)).toMatch(/Integrity failed for glob|Cannot set string key/);
        return undefined;
      }
    };
    for (let seed = 1; seed <= 1500; seed++) {
      const random = rng(seed * 7919);
      const [a, b] = [globs(random), globs(random)];
      const label = JSON.stringify({ seed, a, b });
      const held = all.filter((n) => holds(a, n));

      const normalized = normalize(a);
      expect(
        all.filter((n) => holds(normalized, n)),
        label
      ).toEqual(held);
      expect(normalize(normalized), label).toEqual(normalized);
      expect(read(a) ?? held, label).toEqual(held);
      const strictly = all.filter((n) => holdsStrictly(a, n));
      expect(read(a, true) ?? strictly, label).toEqual(strictly);

      // a union may hold less, where no list can say it all
      const both = all.filter((n) => holds(a, n) || holds(b, n));
      const united = union(a, b);
      const left = all.filter((n) => holds(united, n));
      expect(
        left.filter((n) => !both.includes(n)),
        label
      ).toEqual([]);
      count.lists++;
      if (left.length === both.length) count.fullUnion++;
    }
    expect(count.fullUnion / count.lists).toBeGreaterThan(0.97);
  });

  test('filter() over random data: any key, empty values, nulls, errors and hidden properties', () => {
    const count = { mismatches: 0, filled: 0, strictThrows: 0 };
    for (let seed = 1; seed <= 5000; seed++) {
      const random = rng(seed * 104729);
      const keys = truth.someKeys(random);
      const data = truth.data(random, 3, keys);
      const list = truth.globs(random, Array.isArray(data), keys);
      const text = list.map((g) => g.text);
      const restrictive = random() < 0.4;
      const preserveIndices = random() < 0.3;
      const run = (strict: boolean): any =>
        Notation.create(data, { strict, preserveIndices }).filter(text, { restrictive }).value;
      const before = truth.describe(data);
      const label = JSON.stringify({ seed, text, restrictive, preserveIndices, before });
      let expected: any;
      try {
        expected = truth.expected(data, list, restrictive, preserveIndices);
      } catch (error) {
        if (error instanceof truth.Ambiguous) continue;
        if (!(error instanceof truth.Mismatch)) throw error;
        count.mismatches++;
        expect(() => run(false), label).toThrow('Integrity failed');
        expect(() => run(true), label).toThrow('Integrity failed');
        continue;
      }
      expect(truth.describe(run(false)), label).toStrictEqual(truth.describe(expected));
      if (Object.keys(expected).length > 0) count.filled++;
      // strict: the same, or an error
      let strictly: any;
      try {
        strictly = run(true);
      } catch (error) {
        // only for something to be emptied that can't be
        expect(String(error), label).toContain('Integrity failed for glob');
        expect(
          text.some((g) => /^!.+(\.\*|\[\*\])$/.test(g)),
          label
        ).toBe(true);
        strictly = expected;
        count.strictThrows++;
      }
      expect(truth.describe(strictly), label).toStrictEqual(truth.describe(expected));
      expect(truth.describe(data), label).toStrictEqual(before);
    }
    expect(count.mismatches).toBeGreaterThan(50);
    expect(count.strictThrows).toBeLessThan(800);
    expect(count.filled).toBeGreaterThan(3000);
  });
});
