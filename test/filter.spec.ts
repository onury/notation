/* eslint camelcase:0, max-lines-per-function:0, consistent-return:0, max-statements:0, max-lines:0, max-len:0 */

import { Notation } from '../src/core/Notation.js';
import type { UnknownObject } from '../src/types.js';
import { utils } from '../src/utils.js';

const notate = Notation.create;

const o = {
  name: 'onur',
  age: 36,
  account: {
    id: 15,
    tags: 20,
    likes: ['movies', '3d', 'programming', 'music']
  },
  billing: {
    account: {
      id: 121,
      credit: 300,
      balance: -293
    }
  },
  company: {
    name: 'pilot co',
    address: {
      city: 'istanbul',
      country: 'TR',
      location: {
        lat: 34.123123,
        lon: 30.123123
      }
    },
    account: {
      id: 33,
      taxNo: 12345
    },
    limited: true,
    notDefined: undefined,
    nuller: null,
    zero: 0
  }
};

describe('Notation#filter()', () => {
  test('#filter()', () => {
    // var glob = create;
    const nota = notate(o).clone();
    // console.log('value ---:', nota.value);
    const globs = ['!company.limited', 'billing.account.credit', 'company.*', 'account.id'];
    const filtered = nota.filter(globs).value;
    // console.log('filtered ---:', filtered);

    expect(filtered.company.name).toBeDefined();
    expect(filtered.company.address).toBeDefined();
    expect(filtered.company.limited).toBeUndefined();
    expect(filtered.account.id).toBeDefined();
    expect(filtered.account.likes).toBeUndefined();
    expect(filtered.billing.account.credit).toBeDefined();

    // original object should not be modified
    // console.log(JSON.stringify(o, null, '  '));
    expect(o.company.name).toBeDefined();
    expect(o.company.limited).toBeDefined();
    expect(o.account.id).toBeDefined();

    const assets = {
      model: 'Onur',
      phone: { brand: 'Apple', model: 'iPhone' },
      car: { brand: 'Ford', model: 'Mustang' }
    };
    const n = notate(assets);
    const m1 = n.filter('*').value;
    const m2 = n.filter('*.*').value;
    const m3 = n.filter('*.*.*').value;
    expect(m1.model).toBeDefined();
    expect(m1.phone.model).toBeDefined();
    expect(m2.model).toBeDefined();
    expect(m2.phone.model).toBeDefined();
    expect(m3.model).toBeDefined();
    expect(m3.phone.model).toBeDefined();
    expect(Object.keys(m3).length).toEqual(3);

    // globs.push('*');
    // nota.filter(globs);
  });

  test('#filter() » 2nd level wildcard', () => {
    const data = {
      model: 'Onur',
      phone: { brand: 'Apple', model: 'iPhone' },
      car: { brand: 'Ford', model: 'Mustang' }
    };
    expect(notate(data).filter('phone.*').value).toEqual({ phone: data.phone });
  });

  test('#filter() » negated object', () => {
    const data = {
      name: 'Onur',
      phone: { brand: 'Apple', model: 'iPhone' },
      car: { brand: 'Ford', model: 'Mustang' }
    };
    const globs = ['*', '!phone'];
    const filtered = notate(data).filter(globs).value;
    expect(filtered.name).toEqual(data.name);
    expect(filtered.phone).toBeUndefined();
    expect(filtered.car).toBeDefined();
    // console.log(filtered);
    // console.log(data);
  });

  test('#filter() » normal and negated of the same (negated should win)', () => {
    const data = { prop: { id: 1, x: true }, y: true };
    // we have the same glob both as negated and normal. negated should win.
    let globs = ['prop.id', '!prop.id'];
    let filtered = notate(data).filter(globs).value;
    expect(filtered.prop).toBeUndefined();
    expect(filtered.y).toBeUndefined();
    // add wildcard
    globs = ['!prop.id', 'prop.id', '*'];
    filtered = notate(data).filter(globs).value;
    expect(utils.type(filtered.prop)).toEqual('object');
    expect(filtered.prop.id).toBeUndefined();
    expect(filtered.prop.x).toEqual(true);
    expect(filtered.y).toEqual(data.y);
  });

  test('#filter() » with/out wildcard', () => {
    const data = { name: 'Onur', id: 1 };
    // we have no wildcard '*' here.
    let globs = ['!id'];
    // should filter as `{}`
    let filtered = notate(data).filter(globs).value;
    expect(utils.type(filtered)).toEqual('object');
    expect(Object.keys(filtered).length).toEqual(0);
    // add wildcard
    globs = ['*', '!id'];
    filtered = notate(data).filter(globs).value;
    expect(filtered.name).toEqual(data.name);
    expect(filtered.id).toBeUndefined();
    // no negated (id is duplicate in this case)
    globs = ['*', 'id'];
    filtered = notate(data).filter(globs).value;
    expect(filtered.name).toEqual(data.name);
    expect(filtered.id).toEqual(data.id);
  });

  test('#filter() » wildcards', () => {
    const data = {
      x: {
        y: { z: 1 },
        a: { b: 2 }
      },
      c: 3,
      d: {
        e: { f: 4, g: { i: 5 } }
      }
    };

    const filter = (globs: string[]): Notation => notate(structuredClone(data)).filter(globs);
    let result: UnknownObject;

    const check1 = (): void => {
      expect(result.x.y.z).toEqual(1);
      expect(result.x.a.b).toEqual(2);
      expect(result.c).toBeUndefined();
      expect(result.d).toBeUndefined();
    };

    // these should be treated the same:
    // 'x.*.*' === 'x.*' === 'x'

    result = filter(['x.*.*']).value;
    check1();
    result = filter(['x.*']).value;
    check1();
    result = filter(['x']).value;
    check1();

    // these should NOT be treated the same:
    // '!x.*.*' !== '!x.*' !== '!x'

    result = filter(['*', '!x.*.*']).value;
    // console.log(result);
    expect(utils.type(result.x)).toEqual('object');
    expect(utils.type(result.x.y)).toEqual('object');
    expect(utils.type(result.x.a)).toEqual('object');
    expect(Object.keys(result.x.y).length).toEqual(0);
    expect(Object.keys(result.x.a).length).toEqual(0);
    expect(result.c).toEqual(3);
    expect(utils.type(result.d)).toEqual('object');

    result = filter(['*', '!x.*']).value;
    expect(utils.type(result.x)).toEqual('object');
    expect(Object.keys(result.x).length).toEqual(0);
    expect(result.c).toEqual(3);
    expect(utils.type(result.d)).toEqual('object');

    result = filter(['*', '!x']).value;
    // console.log('!x\t', result);
    expect(result.x).toBeUndefined();
    expect(result.c).toEqual(3);
    expect(utils.type(result.d)).toEqual('object');

    result = filter(['*']).value;
    // expect(JSON.stringify(result)).toEqual(JSON.stringify(data));
    expect(result).toEqual(data);
    // console.log('*\t', result);

    result = filter(['*', '!*']).value;
    expect(result).toEqual({});

    // console.log(JSON.stringify(data, null, '  '));

    result = filter(['*', '!*.*.*']).value;
    // console.log('!*.*.*\n', JSON.stringify(result, null, '  '));
    expect(utils.type(result.x)).toEqual('object');
    expect(utils.type(result.x.y)).toEqual('object');
    expect(Object.keys(result.x.y).length).toEqual(0);
    expect(utils.type(result.x.a)).toEqual('object');
    expect(Object.keys(result.x.a).length).toEqual(0);
    expect(utils.type(result.d.e)).toEqual('object');
    expect(Object.keys(result.d.e).length).toEqual(0);
    expect(result.c).toEqual(3);

    result = filter(['*', '!*.*']).value;
    // console.log('!*.*\n', JSON.stringify(result, null, '  '));
    expect(utils.type(result.x)).toEqual('object');
    expect(Object.keys(result.x).length).toEqual(0);
    expect(utils.type(result.d)).toEqual('object');
    expect(Object.keys(result.d).length).toEqual(0);
    expect(result.c).toEqual(3);
  });

  test('#filter() » other', () => {
    const globs = [
      '*',
      '!box',
      'box.model.*',
      '!bValid.*',
      '!sto.p2m',
      '!sto.contact.*',
      '!sto.partners.*',
      '!sto.powOp.*'
    ];
    const data = {
      id: 'TR001',
      box: {
        model: { code: 'N22', description: 'Normal 22 kVA' },
        supplier: 'EFA',
        router: { brandModel: 'TELT 104' },
        connection: { operator: 'VODA', method: '3G' }
      },
      bValid: {
        method: 'OP',
        comment: '',
        date: 'Mon Nov 18 2013 15:41:43 GMT+0200 (EET)'
      }
    };
    const originalClone = utils.cloneDeep(data);

    const filtered = notate(data).filter(globs).value;
    expect(filtered.box.model).toBeDefined();
    expect(filtered.box.router).toBeUndefined(); // "!box"
    expect(filtered.bValid).toEqual({}); // "!validation.*"
    expect(data).toEqual(originalClone);
  });

  test('#filter() » bracket', () => {
    expect(notate([{ x: 1 }]).filter(['*']).value).toEqual([{ x: 1 }]);
    expect(notate([{ x: 1 }]).filter(['[*]']).value).toEqual([{ x: 1 }]);

    const obj = [{ x: 1, y: [2, 3, { z: 4 }] }, [1, 2, 3], { 'my-prop': [4, 5] }];

    // [0].x.* is invalid since x is not an object but a number
    expect(() => notate(obj).filter(['[*]', '![0].x.*'])).toThrow();

    const globs = ['[*]', '![0].x', '![0].y[1]', '![0].y[2].z', '![2]["my-prop"][0]'];
    const filtered = notate(obj).filter(globs).value;

    // `[0].y[2]` is still the item it was in the source, though `[0].y[1]` is gone
    expect(filtered[0].y).toEqual([2, {}]);
    expect(filtered[0].x).toBeUndefined();
    expect(filtered[1]).toEqual([1, 2, 3]);
    expect(filtered[2]['my-prop']).toEqual([5]);
  });

  test('#filter() » bracket 2', () => {
    let filtered: UnknownObject;

    const obj = [
      [1, 2, 3],
      [4, 5, [[6]]],
      [7, 8]
    ];

    let globs = ['[*]', '![*][1]', '![0][1]', '![0][2]', '![1][2][0]'];
    filtered = notate(obj).filter(globs).value;
    expect(filtered[0].length).toEqual(1);

    filtered = notate([0, 1, 2]).filter(['[*]', '![2]', '![0]']).value;
    expect(filtered).toEqual([1]);

    filtered = notate([0, 1, [2, 3], 4, 5]).filter(['[*]', '![2][*]']).value;
    expect(filtered).toEqual([0, 1, [], 4, 5]);

    filtered = notate([0, 1, [2, 3, 4], 5, 6]).filter(['[*]', '![2][1]']).value;
    expect(filtered).toEqual([0, 1, [2, 4], 5, 6]);

    filtered = notate(filtered).filter(['[*]', '![1]', '![4]']).value;
    expect(filtered).toEqual([0, [2, 4], 5]);

    filtered = notate([0, 1, [2, 3, 4], 5, [6, 7, 8], 9]).filter(['[*]', '![*][1]']).value;
    expect(filtered).toEqual([0, 1, [2, 4], 5, [6, 8], 9]);

    filtered = notate([0, 1, [2, 3, 4, 1], 5, [3, 6, 7, 8], 9]).filter(['[*]', '![*][*]']).value;
    expect(filtered).toEqual([0, 1, [], 5, [], 9]);

    filtered = notate([0, 1, [2, 3, 4], 5, [{ x: 1 }], [6, 7], [8, [9, 10]]]).filter([
      '[*]',
      '![*][*]'
    ]).value;
    expect(filtered).toEqual([0, 1, [], 5, [], [], []]);

    filtered = notate([0, 1, [2, [3]], 4]).filter(['[*]', '![2][1][*]']).value;
    expect(filtered).toEqual([0, 1, [2, []], 4]);

    filtered = notate([0, 1, [2, [3, [5], 6]], 4]).filter(['[*]', '![2][*][1][*]']).value;
    expect(filtered).toEqual([0, 1, [2, [3, [], 6]], 4]);

    filtered = notate([0, 1, [2, [[null], [5], 6]], [4]]).filter(['[*]', '![2][*][*][*]']).value;
    expect(filtered).toEqual([0, 1, [2, [[], [], 6]], [4]]);

    filtered = notate([0, 1, [2], [null], null, [undefined], undefined]).filter([
      '[*]',
      '![*][*]'
    ]).value;
    expect(filtered).toEqual([0, 1, [], [], null, [], undefined]);

    filtered = notate([{ x: [3] }]).filter(['[*]', '![0].x[*]']).value;
    expect(filtered).toEqual([{ x: [] }]);

    filtered = notate([{ x: [{ y: 1 }, { z: 2, y: 3 }] }]).filter(['[*]', '![0].x[*].y']).value;
    expect(filtered).toEqual([{ x: [{}, { z: 2 }] }]);

    const obj2 = [{ x: [{ y: 1 }, { z: 2, y: 3 }] }];
    globs = ['[*]', '![0].x[*].y.*'];
    // expect no change bec. no y is object
    expect(notate(obj2).filter(globs).value).toEqual(obj2);
    // same should throw in strict mode
    filtered = (): UnknownObject => notate(obj2, { strict: true }).filter(globs).value;
    expect(filtered).toThrow();

    const obj3 = [{ x: [{ y: { a: 1 } }, { z: 2, y: { b: 3, c: 4 } }] }];
    filtered = notate(obj3, { strict: true }).filter(globs).value;
    expect(filtered).toEqual([{ x: [{ y: {} }, { z: 2, y: {} }] }]);

    const obj4 = [{ x: [{ y: [1] }, { z: 2, y: [3, 4] }] }];
    filtered = notate(obj4).filter(globs).value;
    // expect no change bec. no y is object
    expect(filtered).toEqual(obj4);

    const obj5 = [{ x: [{ y: [1] }, { z: 2, y: [3, 4] }] }];
    filtered = notate(obj5).clone().filter(globs).value;
    // expect no change bec. no y is object
    expect(filtered).toEqual(obj5);

    globs = ['[*]', '![0].x[*].y[*]'];
    filtered = notate(obj5).clone().filter(globs).value;
    expect(filtered).toEqual([{ x: [{ y: [] }, { z: 2, y: [] }] }]);

    filtered = notate({ x: null }).filter(['*', '!x[*]']).value;
    expect(filtered).toEqual({ x: [] });
    filtered = notate({ x: undefined }).filter(['*', '!x[*]']).value;
    expect(filtered).toEqual({ x: [] });

    // the glob wildcard determines the empty value ({} or []) in non-strict
    // mode
    filtered = notate({ x: null }).filter(['*', '!x.*']).value;
    expect(filtered).toEqual({ x: {} });
    filtered = notate({ x: undefined }).filter(['*', '!x.*']).value;
    expect(filtered).toEqual({ x: {} });

    // should throw for null & undefined in strict mode
    filtered = (): UnknownObject =>
      notate({ x: null }, { strict: true }).filter(['*', '!x[*]']).value;
    expect(filtered).toThrow();
    filtered = (): UnknownObject =>
      notate({ x: undefined }, { strict: true }).filter(['*', '!x[*]']).value;
    expect(filtered).toThrow();
    filtered = (): UnknownObject =>
      notate({ x: null }, { strict: true }).filter(['*', '!x.*']).value;
    expect(filtered).toThrow();
    filtered = (): UnknownObject =>
      notate({ x: undefined }, { strict: true }).filter(['*', '!x.*']).value;
    expect(filtered).toThrow();

    // should always throw on critical type-mismatch (regardless of strict mode)
    filtered = (): UnknownObject => notate({ x: 'string' }).filter(['*', '!x.*']).value;
    expect(filtered).toThrow();
    filtered = (): UnknownObject => notate({ x: true }).filter(['*', '!x[*]']).value;
    expect(filtered).toThrow();
  });

  test('#filter() » bracket 3', () => {
    const obj = {
      a: { x: 1, y: 2 },
      b: { x: 3, y: 4 }
    };
    let filtered;

    const expected = { a: { x: 1 }, b: { x: 3 } };
    filtered = notate(obj).filter('*.x').value;
    expect(filtered).toEqual(expected);
    filtered = notate(obj).filter('*["x"]').value;
    expect(filtered).toEqual(expected);
    filtered = notate(obj).filter("*['x']").value;
    expect(filtered).toEqual(expected);

    const obj2 = { 'x.y': { z: 1 }, x: { y: { z: 2 } } };
    filtered = notate(obj2).filter('["x.y"].z').value;
    expect(filtered).toEqual({ 'x.y': { z: 1 } });
    const nota = notate(obj2);
    expect(nota.filter('x.y.z').value).toEqual({ x: { y: { z: 2 } } });
    expect(nota.filter('x.y.z').value).toEqual(nota.filter('x').value);

    const obj3 = { a: [1], b: 2, c: [3, 4], 'd.e': 5 };
    filtered = notate(obj3).filter(['c[1]', '["d.e"]', 'a[*]']).value;
    // c[1] will create sparse array which is normal
    expect(filtered).toEqual({ a: [1], c: [undefined, 4], 'd.e': 5 });
  });

  test('#filter() » never mutates or shares the source when the first glob is not a wildcard', () => {
    const cases: Array<[string[], UnknownObject]> = [
      [['profile.*', '!profile.secret'], { profile: { name: 'x' } }],
      [['profile', '!profile.secret'], { profile: { name: 'x' } }],
      [['list', '!list[0]'], { list: [{ b: 2 }] }]
    ];
    cases.forEach(([globs, expected]) => {
      const source = {
        id: 1,
        profile: { name: 'x', secret: 's' },
        list: [{ a: 1 }, { b: 2 }]
      };
      const before = utils.cloneDeep(source);
      const filtered = notate(source).filter(globs).value as UnknownObject;
      expect(filtered).toEqual(expected);
      expect(source).toEqual(before);
      // the result is a copy: changing it never reaches the source
      Object.values(filtered).forEach((v) => {
        expect(Object.values(source)).not.toContain(v);
      });
    });
  });
  test('#filter() » a wildcard glob copies a Date leaf instead of sharing it', () => {
    const d = new Date(0);
    const filtered = notate({ a: { d } }).filter(['*.d']).value as any;
    expect(filtered.a.d).toEqual(d);
    expect(filtered.a.d).not.toBe(d);
  });

  test('#filter() » an empty object or array is a value like any other', () => {
    const data = () => ({ a: { x: {} }, b: { x: [] }, c: { x: 1 }, d: {} });
    expect(notate(data()).filter(['*.x']).value).toEqual({
      a: { x: {} },
      b: { x: [] },
      c: { x: 1 }
    });
    expect(notate(data()).filter(['a.x']).value).toEqual({ a: { x: {} } });
    expect(notate(data()).filter(['*', '!*.x']).value).toEqual({ a: {}, b: {}, c: {}, d: {} });
    expect(notate(data()).filter(['*', '!a.x', '!d']).value).toEqual({
      a: {},
      b: { x: [] },
      c: { x: 1 }
    });
  });

  test('#filter() » globs for an object do not pass an array, and vice versa', () => {
    const list = [{ id: 1, password: 'x' }];
    const filter = (data: any, globs: string[]) => notate(data).filter(globs).value;
    expect(() => filter(list, ['*', '!password'])).toThrow(
      'Integrity failed. The source is an array but the globs are for an object: ["*","!password"]'
    );
    expect(() => filter(list, ['*', '!*.password'])).toThrow('The source is an array');
    expect(() => filter({ a: 1 }, ['[*]', '![*].a'])).toThrow('The source is an object');
    expect(() => filter({ a: 1 }, ['[*]', '![0]'])).toThrow('The source is an object');
    expect(filter(list, ['[*]', '![*].password'])).toEqual([{ id: 1 }]);
    // nothing is excluded, or nothing is included
    expect(filter(list, ['*'])).toEqual(list);
    expect(filter(list, ['*', 'id'])).toEqual(list);
    expect(filter(list, ['id', '!password'])).toEqual([]);
    expect(filter(list, ['*', '!*'])).toEqual([]);
    expect(filter({ a: 1 }, ['[0]'])).toEqual({});
  });

  test('#filter() » a value of a class with a type tag is kept as it is, by a wildcard too', () => {
    class Decimal {
      d = [1];
      e = 0;
      get [Symbol.toStringTag](): string {
        return 'Decimal';
      }
    }
    const amount = new Decimal();
    const data = [{ id: 1, amount, secret: 's' }];
    expect(notate(data).filter(['[*]', '![*].*.*', '![*].secret']).value).toEqual([
      { id: 1, amount }
    ]);
    expect(notate(data).filter(['[*]', '![*].*.*']).value[0].amount).toBe(amount);
    expect(() => notate(data).filter(['[*]', '![*].amount.d'])).toThrow('Cannot exclude a part');
  });

  test('#filter() » an excluded array item leaves no hole, even if no glob includes it', () => {
    const filter = (globs: string[], restrictive = false) =>
      notate({ l: [{ x: 1 }, { x: 2 }] }).filter(globs, { restrictive }).value;
    expect(filter(['l[1].x', '!l[0]'])).toEqual({ l: [{ x: 2 }] });
    expect(filter(['l[1].x', '!l[0]'], true)).toEqual({ l: [{ x: 2 }] });
    expect(filter(['l[*].x', '!l[0]'], true)).toEqual({ l: [{ x: 2 }] });
    // the more specific glob includes it again
    expect(filter(['l[*].x', '!l[0]'])).toEqual({ l: [{ x: 1 }, { x: 2 }] });
    expect(filter(['l[1].x'])).toEqual({ l: [undefined, { x: 2 }] });
  });

  test('#filter() » a `__proto__` key in the data is left out', () => {
    const data = () =>
      JSON.parse('{"n":1,"__proto__":{"isAdmin":true,"x":2},"a":{"__proto__":{"x":1}}}');
    const filter = (globs: string[]): any => notate(data()).filter(globs).value;
    for (const globs of [['*', '!isAdmin'], ['*'], ['__proto__'], ['*', '!*.isAdmin'], ['*.x']]) {
      const result = filter(globs);
      expect(Object.hasOwn(result, '__proto__')).toBe(false);
      expect(result.isAdmin).toBeUndefined();
      // copied, as code does, it sets no prototype either
      expect(Object.assign({}, result).isAdmin).toBeUndefined();
      expect({ ...result }.isAdmin).toBeUndefined();
    }
    expect(filter(['*'])).toEqual({ n: 1, a: {} });
    expect(Object.hasOwn(notate(data()).clone().value, '__proto__')).toBe(false);
    // also one that is not enumerable, by its name
    const hidden = Object.defineProperty({ n: 1 }, '__proto__', { value: { isAdmin: true } });
    const result: any = notate({ h: hidden }).filter(['h.__proto__', 'h.n']).value;
    expect(Object.hasOwn(result.h, '__proto__')).toBe(false);
    expect(Object.assign({}, result.h).isAdmin).toBeUndefined();
  });

  test('#filter() » strict: what should be emptied has to be there, if the list holds it', () => {
    const filter =
      (data: any, ...globs: string[]) =>
      () =>
        notate(data, { strict: true }).filter(globs).value;
    expect(filter({ a: {} }, '*', '!a.b.*')).toThrow("Cannot set empty object for 'a.b'");
    expect(filter({ a: {} }, '*', '!a.b[*]')).toThrow("Cannot set empty array for 'a.b'");
    expect(filter({ a: {} }, 'a', '!a.b.*')).toThrow("type of 'undefined'");
    expect(filter({ a: {} }, '*', '!a.b.c')()).toEqual({ a: {} });
    expect(filter({ a: {} }, '*', '!*.b.*')()).toEqual({ a: {} });
    expect(filter({ a: {} }, '*', '!a', '!a.b.*')()).toEqual({});
    expect(filter({ a: {}, c: 1 }, 'c', '!a.b.*')()).toEqual({ c: 1 });
    expect(filter({ a: {} }, 'a', '!*')()).toEqual({ a: {} });
  });

  test('#filter() » the source is checked as it is now, not as it was', () => {
    const flat = () => notate([{ a: 1, password: 2 }] as any).flatten();
    expect(flat().filter(['*', '!["[0].password"]']).value).toEqual({ '[0].a': 1 });
    expect(() => flat().filter(['[*]', '![0].password'])).toThrow('The source is an object');
  });

  describe('#filter() » a value that is not plain data: an error, a function, a Map etc.', () => {
    class Custom extends Error {
      get token(): string {
        return 't';
      }
    }
    class Tagged {
      get [Symbol.toStringTag](): string {
        return 'Tagged';
      }
    }
    class Plain {
      id = 1;
      get hash(): string {
        return 'h';
      }
    }
    const values = (): Record<string, any> => ({
      error: new TypeError('text'),
      custom: new Custom('text'),
      map: new Map(),
      fn: () => 1,
      promise: Promise.resolve(),
      tagged: new Tagged(),
      url: new URL('http://u:p@h.com'),
      bytes: new Uint8Array([1]),
      text: new String('ab')
    });
    const filter = (data: any, ...globs: string[]): any => notate(data).filter(globs).value;
    const refused =
      /^Integrity failed for glob '.+'. Cannot exclude a part of a value which has a type of '\w+'/;

    test('it is shared as it is, unless a glob excludes something in it: that is refused', () => {
      Object.entries(values()).forEach(([key, v]) => {
        const loop: any = { a: 1 };
        loop.loop = loop; // it may well be circular
        const own = { secret: 1, ok: 2, deep: { list: [{ id: 1 }], plain: new Plain(), loop } };
        const data = { [key]: Object.assign(v, own), n: 1 };
        for (const path of [
          'secret',
          'deep',
          'deep.list',
          'deep.list[0]',
          'deep.list[*].id',
          'deep.list.length',
          'deep.plain.hash',
          'deep.loop.loop.a'
        ]) {
          expect(() => filter(data, '*', `!${key}.${path}`), `${key}.${path}`).toThrow(refused);
        }
        for (const path of [
          'other',
          'secret.x',
          'deep.other.x',
          'deep.list[1]',
          'deep[0]',
          'deep.*[5]'
        ]) {
          expect(filter(data, '*', `!${key}.${path}`)[key], `${key}.${path}`).toBe(v);
        }
        // after a wildcard, its own data by name; no wildcard looks into it
        expect(() => filter(data, '*', '!*.secret')).toThrow(refused);
        expect(() => filter(data, '*', '!*.deep.list[0].id')).toThrow(refused);
        // in plain data it holds, a wildcard does
        expect(() => filter(data, '*', '!*.deep.*.id')).toThrow(refused);
        expect(filter(data, '*', `!${key}.*.list`, `!${key}[*].x`)[key]).toBe(v);
        const hidden = [
          '!*.name',
          '!*.message',
          '!*.length',
          '!*.size',
          '!*.*.hash',
          '!*[*]',
          '!*.*.*[3]'
        ];
        expect(filter(data, '*', ...hidden)[key]).toBe(v);
        expect(filter(data, '*', '!*[0]', '!*.*[1]')[key]).toBe(v);
        expect(filter(data, '*', '!*.*')[key]).toBe(v);

        // it can be left out, or in part be included as a plain object
        expect(filter(data, '*', `!${key}`)).toEqual({ n: 1 });
        expect(filter(data, '*', `!${key}`, `${key}.ok`)).toEqual({ [key]: { ok: 2 }, n: 1 });
        const part = filter(data, `${key}.ok`, `${key}.deep.plain`)[key];
        expect(part).toEqual({ ok: 2, deep: { plain: { id: 1 } } });
        expect(part.deep.plain.hash).toBeUndefined();
        expect(v.secret).toBe(1);
      });
    });

    test('what can be read from it by its exact path counts, inherited or not', () => {
      const v = values();
      for (const path of [
        'error.message',
        'error.stack',
        'custom.token',
        'map.size',
        'fn.name',
        'url.password',
        'bytes[0]',
        'text.length'
      ]) {
        expect(() => filter(v, '*', `!${path}`), path).toThrow(refused);
      }
      const code = { e: Object.assign(new Error('x'), { code: 'E1', none: null }) };
      expect(() => filter(code, '*', '!e.code.*')).toThrow(refused);
      expect(filter(code, '*', '!e.none.*', '!e.other.*').e).toBe(code.e);
      expect(() => filter(v, '*', '!error.message')).toThrow(
        "Integrity failed for glob '!error.message'. Cannot exclude a part of a value which has a type of 'error'. Exclude it all, or include only the parts of it that are needed."
      );
    });

    test('a property that is not enumerable is included by its exact path, if nothing excludes it', () => {
      const cause = { token: 1, b: 2 };
      const data = {
        error: new Error('text', { cause }),
        save: () => 1,
        user: { name: 'x', id: 1 }
      };
      expect(filter(data, 'error.message', 'save.name')).toEqual({
        error: { message: 'text' },
        save: { name: 'save' }
      });
      expect(filter(data, '*.name', '*.message')).toEqual({ user: { name: 'x' } });
      expect(filter(data, 'error.cause', '!*.cause.token')).toEqual({ error: { cause: { b: 2 } } });
      expect(filter(data, 'error.cause', '!*.*.token')).toEqual({ error: { cause: { b: 2 } } });
      // and only what includes it by its exact path includes what is in it
      expect(filter(data, 'error.cause.b', 'error.*.token')).toEqual({
        error: { cause: { b: 2 } }
      });
      expect(filter(data, 'error.cause.b', '*.*.token', '*.cause')).toEqual({
        error: { cause: { b: 2 } }
      });
      expect(filter(data, 'error.cause.b', 'error.cause.*')).toEqual({ error: { cause } });
      const strictly = (...globs: string[]) =>
        notate(data).filter(globs, { restrictive: true }).value;
      expect(strictly('error.message', '!*.message')).toEqual({ error: {} });
      expect(strictly('error.message', 'user.id', '!*.*')).toEqual({ error: {}, user: {} });
    });

    test('an array is one whatever its type tag, and has only its items', () => {
      class List extends Array {
        get [Symbol.toStringTag](): string {
          return 'List';
        }
      }
      const l = List.from([{ secret: 1, id: 2 }]);
      expect(filter({ l }, '*', '!l[0].secret')).toEqual({ l: [{ id: 2 }] });
      const m = filter({ m: 'pw=1'.match(/pw/) }, '*', '!m.input').m;
      expect(m).toEqual(['pw']);
      expect(m.input).toBeUndefined();
    });

    test('the items of a buffer or a text can be included by their indexes', () => {
      const data = { b: new Uint8Array([7, 8]), s: new String('ab') };
      expect(filter(data, 'b[0]', 's[0]')).toEqual({ b: [7], s: ['a'] });
      expect(filter(data, 'b[1]')).toEqual({ b: [undefined, 8] });
      expect(filter(data, 'b[*]').b).toBe(data.b); // all of it
      expect(() => filter(data, '*', '!b[0]')).toThrow(refused);
    });

    test('an item of a buffer or a text is read by its index alone', () => {
      // not by its iterator, which a class can have its own of
      class Leaky extends Uint8Array {
        *[Symbol.iterator](): ArrayIterator<number> {
          yield 9;
        }
      }
      expect(filter({ b: new Leaky([7]) }, 'b[0]')).toEqual({ b: [7] });
      // nor by walking it: this one is 4 GB long
      const huge = { [Symbol.toStringTag]: 'String', length: 2 ** 32, 0: 'x' };
      expect(filter({ h: huge }, 'h[0]')).toEqual({ h: ['x'] });
      // so a character is a UTF-16 unit, as `s[2]` reads it
      expect(filter({ s: new String('😀ab') }, 's[0]', 's[2]')).toEqual({
        s: ['\ud83d', undefined, 'a']
      });
    });

    test('other globs for a buffer leave its included items in, and its properties are kept with them', () => {
      const data = (): any => ({ v: new Uint8Array([10, 20, 30]) });
      for (const other of ['!v.foo', 'v.foo', 'v.length', '!v.*', '!*.*']) {
        expect(filter(data(), 'v[1]', other), other).toEqual({ v: [undefined, 20] });
      }
      const named = { v: Object.assign(new Uint8Array([10]), { foo: 'bar' }) };
      expect(filter(named, 'v[0]', 'v.foo')).toEqual({ v: { 0: 10, foo: 'bar' } });
      // what is removed leaves no hole, as in an array
      expect(filter(data(), 'v[0]', 'v[2]', '!v[1]')).toEqual({ v: [10, 30] });
    });

    test('an index after a wildcard does not look into a buffer or a text', () => {
      expect(filter({ v: new Uint8Array([1]) }, '*[0]')).toEqual({});
      expect(filter({ x: { w: new String('a') } }, '*.w[0]')).toEqual({});
      expect(filter({ v: [new Uint8Array([1])] }, 'v[*][0]')).toEqual({});
      expect(filter({ v: new Uint8Array([1]) }, '*["0"]')).toEqual({});
      // into an array, it does
      expect(filter({ v: [[1, 2]] }, 'v[*][0]')).toEqual({ v: [[1]] });
    });

    test('the content of a text stops at its length, and a getter is not run to find it', () => {
      const s = Object.assign(new String('a'), { 5: 'x' });
      expect(filter({ s }, 's[5]')).toEqual({});
      expect(filter({ s }, 's[0]')).toEqual({ s: ['a'] });
      let calls = 0;
      Object.defineProperty(String.prototype, 'zzGetter', {
        configurable: true,
        get() {
          calls++;
          throw new Error('run');
        }
      });
      try {
        expect(() => filter({ v: 'a' }, '*', '!v.zzGetter')).toThrow(refused);
        expect(calls).toBe(0);
      } finally {
        delete (String.prototype as any).zzGetter;
      }
      // a prototype that says it has anything can serve it too, so that's a part. and one
      // that is its own prototype doesn't hang it
      const proxy = (traps: ProxyHandler<object>) =>
        Object.setPrototypeOf(new String('a'), new Proxy(String.prototype, traps));
      const serving = proxy({ has: () => true, get: () => 'secret' });
      expect(() => filter({ serving }, '*', '!serving.zz')).toThrow(refused);
      const looped: ProxyHandler<object> = { has: () => true };
      const self = new Proxy(String.prototype, looped);
      looped.getPrototypeOf = () => self;
      const ps = Object.setPrototypeOf(new String('a'), self);
      // (an engine may read it as a plain object then, and copy it without the proxy)
      let result: any;
      try {
        result = filter({ ps }, '*', '!ps.zz');
      } catch (error) {
        expect((error as Error).message).toMatch(refused);
      }
      if (result) expect([result.ps, result.ps.zz]).toEqual([{ 0: 'a' }, undefined]);
    });

    test('a type tag whose first word is Object is that of a plain object', () => {
      const x = { [Symbol.toStringTag]: 'Object Foo', inner: { secret: 1, id: 2 } };
      expect(filter({ x }, '*', '!x.*.secret')).toEqual({ x: { inner: { id: 2 } } });
      expect(filter({ x }, '*', '!*.*.secret')).toEqual({ x: { inner: { id: 2 } } });
    });

    test('an instance with an empty type tag is copied as a plain object', () => {
      class Blank {
        id = 1;
        get [Symbol.toStringTag](): string {
          return '';
        }
      }
      const data = { b: new Blank() };
      for (const result of [filter(data, '*'), notate(data).clone().value]) {
        expect(result.b).not.toBe(data.b);
        expect(result.b).toEqual({ id: 1 });
        result.b.id = 2;
        expect(data.b.id).toBe(1);
      }
    });

    test('a method that every buffer has is not a part of this one, but a getter is', () => {
      const v = Buffer.from('x');
      expect(filter({ v }, '*', '!v.map', '!v.toString').v).toBe(v);
      // the pool it's in, with other buffers
      expect(() => filter({ v }, '*', '!v.buffer')).toThrow(refused);
    });

    test('the arguments of a call are its items', () => {
      const args = (function (..._: unknown[]) {
        return arguments;
      })('a', 'b');
      expect(filter({ args }, 'args[1]')).toEqual({ args: [undefined, 'b'] });
      expect(() => filter({ args }, '*', '!args[0]')).toThrow(refused);
    });

    test('a date or a regular expression is copied, without what it was given', () => {
      const d = Object.assign(new Date(0), { secret: 1 });
      const r = Object.assign(/a/g, { secret: 1 });
      const result = filter({ d, r }, '*', '!d.secret', '!*.secret');
      expect(result).toEqual({ d: new Date(0), r: /a/g });
      expect([result.d.secret, result.r.secret]).toEqual([undefined, undefined]);
    });

    test('an instance of a class is copied as a plain object, without its getters', () => {
      const { p } = filter({ p: new Plain() }, '*', '!p.hash');
      expect(p).toEqual({ id: 1 });
      expect(p.hash).toBeUndefined();
      expect(Object.getPrototypeOf(p)).toBe(Object.prototype);
    });
  });

  test('#filter() » a trailing wildcard after a key with a line break', () => {
    const data = { 'a\nb': 5, c: 5, d: { 'a\nb': {} } };
    expect(notate(data).filter(["['a\nb'].*", 'c.*', "d['a\nb'].*"]).value).toEqual(data);
    expect(notate({ 'a\nb': { x: 1, y: 2 } }).filter(["['a\nb'].*", '!*.x']).value).toEqual({
      'a\nb': { y: 2 }
    });
  });

  test('#filter() » what has no properties of its own to look into is kept as a whole', () => {
    const bytes = new Uint8Array([1, 2]);
    const map = new Map([['a', 1]]);
    const text = new String('ab');
    const data = { a: { bytes, map, text, date: new Date(0), fn: () => 1 } };
    const { a } = notate(data).filter(['*', '!*.*.*']).value as any;
    expect(a.bytes).toBe(bytes);
    expect(a.map).toBe(map);
    expect(a.text).toBe(text);
    expect(a.date).toEqual(new Date(0));
    expect(a.fn).toBe(data.a.fn);
  });

  test('#filter() » a property that is not enumerable is included only by its name', () => {
    const data = Object.defineProperty({ a: 1 } as any, 'hidden', { value: { x: 1, y: 2 } });
    const filter = (globs: string[], restrictive = false): any =>
      notate({ o: data }).filter(globs, { restrictive }).value;
    expect(filter(['*', '!o.b'])).toEqual({ o: { a: 1 } });
    expect(filter(['*', '!o.hidden'])).toEqual({ o: { a: 1 } });
    expect(filter(['*', 'o.hidden.x'])).toEqual({ o: { a: 1, hidden: { x: 1 } } });
    expect(filter(['o.hidden.x'])).toEqual({ o: { hidden: { x: 1 } } });
    expect(filter(['o.hidden', '!o.hidden.x'])).toEqual({ o: { hidden: { y: 2 } } });
    expect(filter(['o.hidden', '!o'], true)).toEqual({});
  });

  test('#filter() » the characters of a string are its items, as those of a `String`', () => {
    const filter = (globs: string[]) => notate({ a: 'secret' }).filter(globs).value;
    expect(filter(['a[0]'])).toEqual({ a: ['s'] });
    expect(filter(['a[1]', 'a[9]'])).toEqual({ a: [undefined, 'e'] });
    expect(filter(['a[0][0]'])).toEqual({ a: [['s']] });
    expect(filter(['a.length'])).toEqual({ a: { length: 6 } });
    expect(filter(['*[0]', 'a.at'])).toEqual({});
    // and a part of it can't be taken out
    const refused =
      /^Integrity failed for glob '.+'. Cannot exclude a part of a value which has a type of 'string'/;
    expect(() => filter(['*', '!a[0]'])).toThrow(refused);
    expect(() => filter(['a', '!a.length'])).toThrow(refused);
    // a method every string has is not a part of this one: the value can be a string in
    // one record and an object in the next
    expect(filter(['*', '!a.link', '!a.at', '!a[9]', '!*[0]', '!*.length'])).toEqual({
      a: 'secret'
    });
    expect(() => filter(['*', '!a.*'])).toThrow("Cannot set empty object for 'a'");
  });

  test('#filter() » `preserveIndices`', () => {
    const filter = (data: any, globs: string[]): any =>
      notate(data, { preserveIndices: true }).filter(globs).value;
    const result = filter([0, 1, 2], ['[*]', '![1]', '![2]']);
    expect(result).toHaveLength(3);
    expect(Object.keys(result)).toEqual(['0']);
    expect(Object.keys(filter({ x: [0, 1, 2] }, ['x[*]', '!x[0]']).x)).toEqual(['1', '2']);
  });

  test('#filter() » only the glob as it is given throws for a value it can not empty', () => {
    const filter = (data: any, globs: string[], strict = false): any =>
      notate(data, { strict }).filter(globs).value;
    expect(filter({ p: 's' }, ['p', '!*.*'])).toEqual({ p: 's' });
    expect(() => filter({ p: 's' }, ['p', '!p.*'])).toThrow(
      "Integrity failed for glob '!p.*'. Cannot set empty object for 'p' which has a type of 'string'."
    );
    expect(() => filter({ p: {} }, ['p', '!p[*]'])).toThrow("Cannot set empty array for 'p'");
    // what is held of `p` is a part that can't be in an array
    expect(filter({ p: { x: 1 } }, ['p.x', '!p[*]'])).toEqual({ p: { x: 1 } });
    // `!p.*` adds nothing to `!*.*`, strict or not
    expect(filter({ p: [1] }, ['*', '!*.*', '!p.*'])).toEqual({ p: [1] });
    expect(filter({ p: [1] }, ['*', '!*.*', '!p.*'], true)).toEqual({ p: [1] });
    expect(filter({}, ['*', '!p', '!p.x.*'], true)).toEqual({});
    expect(filter({}, ['a', '!p.x.*'], true)).toEqual({});
    expect(() => filter({ p: 's' }, ['*', '!*.*'], true)).toThrow('Integrity failed');
    expect(filter({ p: {}, q: [1] }, ['*', '!*.*'], true)).toEqual({ p: {}, q: [1] });
    expect(() => filter({ p: {} }, ['*', '!p.x.*'], true)).toThrow("type of 'undefined'");
    expect(() => filter({ p: {} }, ['*', '!p.x[*]'], true)).toThrow('Cannot set empty array');
    expect(filter({ p: {} }, ['*', '!*.x.*'], true)).toEqual({ p: {} });
  });

  test('#filter() » restrictive: an excluded object leaves nothing behind', () => {
    const data = { secret: { billing: { id: 1 }, hr: { id: 2 } }, ok: { a: { id: 3 } } };
    const filter = (globs: string[]) => notate(data).filter(globs, { restrictive: true }).value;
    expect(filter(['*', '*.*.id', '!secret'])).toEqual({ ok: data.ok });
    expect(filter(['*.*.id', '!secret'])).toEqual({ ok: data.ok });
    expect(filter(['*.*.id', '!secret.hr.*'])).toEqual({
      secret: { billing: { id: 1 }, hr: {} },
      ok: data.ok
    });
  });

  describe('#filter() » a wildcard glob over a source with keys that are not identifiers (#47)', () => {
    const source = () => ({
      name: 'Fred',
      'prop/1': 1,
      items: [
        { brand: 'Apple', model: 'iPhone' },
        { brand: 'Samsung', model: 'S26' }
      ]
    });

    test('an array wildcard glob keeps the special key', () => {
      const filtered = notate(source()).filter(['*', '!name', '!items[*].brand']).value;
      expect(filtered).toEqual({
        'prop/1': 1,
        items: [{ model: 'iPhone' }, { model: 'S26' }]
      });
    });

    test('an object wildcard glob reaches into a special key', () => {
      const src = { 'a/b': { y: 1, z: 2 }, 'c-d': { y: 3 }, x: { y: 4, z: 5 } };
      expect(notate(src).filter(['*', '!*.y']).value).toEqual({
        'a/b': { z: 2 },
        'c-d': {},
        x: { z: 5 }
      });
      expect(notate(src).filter(['*.z']).value).toEqual({ 'a/b': { z: 2 }, x: { z: 5 } });
    });

    test('nested special keys, numeric keys and keys with quotes', () => {
      const src = {
        'a/b': { 'c/d': { keep: 1, drop: 2 }, '1': { drop: 3 } },
        "it's": [{ drop: 4, keep: 5 }],
        'say "hi"': { drop: 6 }
      };
      expect(notate(src).filter(['*', '!*.*.drop', '!["it\'s"][*].drop', '!*.drop']).value).toEqual(
        {
          'a/b': { 'c/d': { keep: 1 }, '1': {} },
          "it's": [{ keep: 5 }],
          'say "hi"': {}
        }
      );
    });

    test('a negated special key with a wildcard elsewhere', () => {
      const filtered = notate(source()).filter(['*', "!['prop/1']", '!items[*].brand']).value;
      expect(filtered).toEqual({ name: 'Fred', items: [{ model: 'iPhone' }, { model: 'S26' }] });
    });

    test('an empty-string key', () => {
      expect(notate({ '': { a: 1 } }).filter(['*.a']).value).toEqual({ '': { a: 1 } });
      expect(notate({ '': { a: 1, b: 2 }, x: 1 }).filter(['*', '!*.b']).value).toEqual({
        '': { a: 1 },
        x: 1
      });
      expect(notate({ '': 1, x: 2 }).filter(['*', "!['']"]).value).toEqual({ x: 2 });
    });

    test('keys holding a quote followed by a bracket', () => {
      ['x\'"]y', 'a"]b', "a']b", "a'].b", 'q"].r'].forEach((key) => {
        const src = { [key]: { a: 1, b: 2 }, z: { b: 3 } };
        expect(notate(src).filter(['*', '!*.b']).value).toEqual({ [key]: { a: 1 }, z: {} });
      });
    });

    test('a key that can be written in neither quote', () => {
      const src = { 'x\'].y"].z': { ssn: 1, a: 2 }, ok: { ssn: 3 } };
      expect(notate(src).filter(['*', '!*.ssn']).value).toEqual({
        'x\'].y"].z': { a: 2 },
        ok: {}
      });
    });

    test('a glob with a key that has a single quote in it, after a wildcard', () => {
      const src = () => ({ u: { a: { k: { "it's": 1, b: 2 } } }, w: { "it's": 3 } });
      expect(notate(src()).filter(['*', '!*["it\'s"]']).value).toEqual({ ...src(), w: {} });
      expect(notate(src()).filter(['*', "!['u'].*['k'][\"it's\"]"]).value).toEqual({
        ...src(),
        u: { a: { k: { b: 2 } } }
      });
      expect(notate([{ "it's": 1 }]).filter(['[*]', '![*]["it\'s"]']).value).toEqual([{}]);
    });

    test('a key with a line break', () => {
      expect(notate({ 'a\nb': { a: 1, b: 2 } }).filter(['*', '!*.b']).value).toEqual({
        'a\nb': { a: 1 }
      });
    });

    test('each() still gives the raw keys', () => {
      const notations: string[] = [];
      notate({ 'a/b': { x: 1 } }).each((n) => {
        notations.push(n);
      });
      expect(notations).toEqual(['a/b.x']);
    });
  });
});
