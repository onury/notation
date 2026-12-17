/* eslint camelcase:0, max-lines-per-function:0, consistent-return:0, max-statements:0, max-lines:0, max-len:0 */

import { runInNewContext } from 'node:vm';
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

  test('#filter() » a `__proto__` key in the data is just a key', () => {
    const data = () => JSON.parse('{"n":1,"__proto__":{"isAdmin":true,"x":2}}');
    const filter = (globs: string[]): any => notate(data()).filter(globs).value;
    const all = filter(['*', '!isAdmin']);
    expect(all.isAdmin).toBeUndefined();
    expect(Object.getPrototypeOf(all)).toBe(Object.prototype);
    expect(Object.keys(all)).toEqual(['n', '__proto__']);
    expect(JSON.stringify(filter(['*', '!__proto__']))).toBe('{"n":1}');
    expect(JSON.stringify(filter(['*', '!*.isAdmin']))).toBe('{"n":1,"__proto__":{"x":2}}');
    expect(JSON.stringify(filter(['__proto__.x']))).toBe('{"__proto__":{"x":2}}');
    expect(filter(['*']).isAdmin).toBeUndefined();
  });

  test('#filter() » an object that is not cloned is shared, or copied without what is excluded', () => {
    const error = Object.assign(new TypeError('no'), {
      config: { token: 't', url: 'u', nested: { a: 1 } },
      code: 1
    });
    (error.config as any).self = error; // it may well be circular
    (error.config as any).loop = error.config;
    const data = { e: error, n: 1 };
    const filter = (globs: string[]): any => notate(data).filter(globs).value;

    expect(filter(['*', '!n']).e).toBe(error);
    expect(filter(['*', '!*.missing']).e).toBe(error);
    expect(filter(['*', '!e.config.missing']).e).toBe(error);

    const { e } = filter(['*', '!e.config.token']);
    expect(e).toBeInstanceOf(TypeError);
    expect(e.message).toBe('no');
    expect(e.code).toBe(1);
    expect(Object.keys(e.config)).toEqual(['url', 'nested', 'self', 'loop']);
    // what stays is still the source's own
    expect(e.config.nested).toBe(error.config.nested);
    expect(Object.getOwnPropertyDescriptor(e, 'config')).toMatchObject({
      enumerable: true,
      writable: true,
      configurable: true
    });
    expect(Object.getOwnPropertyDescriptor(e, 'message')?.enumerable).toBe(false);
    // two globs, only one of which reaches in
    expect(filter(['*', '!e.config.token', '!e.other.x']).e.config).not.toHaveProperty('token');
    expect(Object.keys(e)).toEqual(['config', 'code']);
    e.config.url = 'changed';
    e.config = 1;

    expect(filter(['*', '!*.config']).e).not.toHaveProperty('config');
    expect(filter(['*', '!e.config']).e).toBeInstanceOf(TypeError);
    // not enumerable: only by its name
    expect(Object.hasOwn(filter(['*', '!e.message']).e, 'message')).toBe(false);
    expect(() => filter(['*', '!e.*'])).toThrow("type of 'error'");
    // a part of it makes a plain object
    expect(filter(['e.code', 'e.message'])).toEqual({ e: { code: 1, message: 'no' } });
    expect(filter(['*.code'])).toEqual({ e: { code: 1 } });
    expect(filter(['*.missing'])).toEqual({});
    expect(filter(['*.code', '!*.code'])).toEqual({});

    expect(error.message).toBe('no');
    expect(error.config.token).toBe('t');
    expect(error.config.url).toBe('u');
  });

  test("#filter() » what is left of an excluded object is never the source's own", () => {
    const inner = Object.assign(new Error('db password'), { code: 'E1' });
    const err = Object.assign(new Error('top'), { inner });
    const filter = (data: any, globs: string[]): any => notate(data).filter(globs).value;

    const { inner: left } = filter({ err }, ['*', '!err.inner', 'err.inner.code']).err;
    expect(left).toEqual({ code: 'E1' });
    expect(left).not.toBeInstanceOf(Error);
    expect(left.message).toBeUndefined();

    class User {
      id = 1;
      get hash(): string {
        return 'secret';
      }
    }
    const e = Object.assign(new Error('x'), { user: new User(), cfg: { [Symbol('s')]: 1 } });
    const only = filter({ e }, ['*', '!e.user', 'e.user.id']).e.user;
    expect(only).toEqual({ id: 1 });
    expect(only.hash).toBeUndefined();
    const { cfg } = filter({ e }, ['*', '!e.cfg.*']).e;
    expect(Reflect.ownKeys(cfg)).toEqual([]);
    expect(
      filter({ e: Object.assign(new Error('x'), { cfg: null }) }, ['*', '!e.cfg.*']).e.cfg
    ).toEqual({});
  });

  test('#filter() » an array in an object that is not cloned', () => {
    const list = [{ id: 1, s: 1 }, { id: 2, s: 2 }, [3, 4]];
    const e = Object.assign(new Error('x'), { list, n: 1 });
    const filter = (...globs: string[]): any => notate({ e }).filter(['*', ...globs]).value.e;
    expect(filter('!e.list[1].s').list).toEqual([{ id: 1, s: 1 }, { id: 2 }, [3, 4]]);
    expect(filter('!e.list[0].s', '!e.list[2][0]').list).toEqual([{ id: 1 }, { id: 2, s: 2 }, [4]]);
    expect(filter('!e.list[*].s').list).toEqual([{ id: 1 }, { id: 2 }, [3, 4]]);
    expect(filter('!e.list[0]').list).toEqual([{ id: 2, s: 2 }, [3, 4]]);
    expect(filter('!e.list[*]').list).toEqual([]);
    expect(filter('!e.list[2][*]', '!e.n').list).toEqual([list[0], list[1], []]);
    // nothing in it is excluded: still the source's own
    expect(filter('!e.list[5]', '!e.list[0].x', '!e.list[0][0]')).toBe(e);
    expect(filter('!e.n').list).toBe(list);
    expect(list).toHaveLength(3);
    expect(list[1]).toEqual({ id: 2, s: 2 });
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

  test('#filter() » an error is copied as a real one, and can be filtered again', () => {
    const e = Object.assign(new TypeError('no', { cause: 'c' }), {
      config: { token: 't', url: 'u' }
    });
    const once = notate({ e }).filter(['*', '!e.config.token']).value as any;
    const twice = notate(once).filter(['*', '!e.config.url']).value as any;
    for (const copy of [once.e, twice.e]) {
      expect(copy).not.toBe(e);
      expect(copy).toBeInstanceOf(TypeError);
      expect(Object.prototype.toString.call(copy)).toBe('[object Error]');
      expect([copy.message, copy.cause, copy.stack]).toEqual(['no', 'c', e.stack]);
    }
    expect(twice.e.config).toEqual({});
    const bare = new Error('x');
    const { b } = notate({ b: bare }).filter(['*', '!b.stack']).value as any;
    expect(b.stack).toBeUndefined();
    expect(b.message).toBe('x');
    delete bare.stack;
    const copy = (notate({ b: Object.assign(bare, { x: 1 }) }).filter(['*', '!b.x']).value as any)
      .b;
    expect(Object.hasOwn(copy, 'stack')).toBe(false);
  });

  test('#filter() » nothing can be excluded from a value that can not be copied', () => {
    class Tagged {
      get [Symbol.toStringTag](): string {
        return 'Tagged';
      }
    }
    const values = {
      map: new Map(),
      fn: () => 1,
      promise: Promise.resolve(),
      tagged: new Tagged(),
      url: new URL('http://h.com'),
      bytes: new Uint8Array([1]),
      text: new String('ab')
    };
    Object.entries(values).forEach(([key, v]) => {
      const data = { [key]: Object.assign(v, { secret: 1, ok: 2 }) };
      const filter = (globs: string[]): any => notate(data).filter(globs).value;
      for (const globs of [
        ['*', `!${key}.secret`],
        ['*', '!*.secret']
      ]) {
        expect(() => filter(globs)).toThrow(
          /^Integrity failed. Cannot exclude 'secret' from a value which has a type of '\w+'.$/
        );
      }
      // a buffer's keys are its content
      if (key === 'bytes' || key === 'text') expect(filter(['*', '!*.*'])[key]).toBe(v);
      else expect(() => filter(['*', '!*.*'])).toThrow("Cannot exclude 'secret'");
      // it's there as a whole, not at all, or in part as a plain object
      expect(filter(['*', `!${key}.other`])[key]).toBe(v);
      expect(filter(['*', `!${key}`])).toEqual({});
      expect(filter([`${key}.ok`])).toEqual({ [key]: { ok: 2 } });
    });
  });

  test('#filter() » what is not data is only reached by its exact path', () => {
    const save = (): number => 1;
    const error = new Error('pw');
    const data = { user: { name: 'x', id: 1 }, save, error };
    const filter = (...globs: string[]): any => notate(data).filter(globs).value;
    // every function has a name and a length, every error a message
    expect(filter('*', '!*.name', '!*.length', '!*.message')).toEqual({
      user: { id: 1 },
      save,
      error
    });
    expect(filter('*.name')).toEqual({ user: { name: 'x' } });
    expect(filter('*.message')).toEqual({});
    expect(filter('error.message', 'save.name')).toEqual({
      error: { message: 'pw' },
      save: { name: 'save' }
    });
    expect(() => filter('*', '!save.name')).toThrow("Cannot exclude 'name'");
  });

  test('#filter() » an excluded message is not in the stack either', () => {
    const e = Object.assign(new Error('password=1'), { code: 1 });
    const { e: copy } = notate({ e }).filter(['*', '!e.message']).value as any;
    expect(copy).toBeInstanceOf(Error);
    expect(copy.message).toBe('');
    expect(String(copy.stack)).not.toContain('password');
    expect(copy.code).toBe(1);
    expect(e.stack).toContain('password');
  });

  test('#filter() » a getter of the prototype can not be excluded, so it throws', () => {
    class Custom extends Error {
      get token(): string {
        return 't';
      }
    }
    const data = {
      url: new URL('http://u:p@h.com'),
      map: new Map(),
      e: new Custom('x'),
      in: Object.assign(new Error('x'), { map: new Map() })
    };
    const filter = (...globs: string[]) => notate(data).filter(globs).value as any;
    expect(() => filter('*', '!url.password')).toThrow(
      "Cannot exclude 'password' from a value which has a type of 'url'."
    );
    expect(() => filter('*', '!map.size')).toThrow("Cannot exclude 'size'");
    expect(() => filter('*', '!e.token')).toThrow("Cannot exclude 'token'");
    expect(() => filter('*', '!in.map.size')).toThrow("Cannot exclude 'size'");
    // none that is not a getter, not there, or behind a wildcard
    expect(filter('*', '!map.get', '!map.other', '!map.__proto__', '!*.size').map).toBe(data.map);
    expect(filter('url.password')).toEqual({});
    expect(filter('url.ok', 'e.ok', '!url.password', '!e.token')).toEqual({});
    expect(filter('*', '!url')).not.toHaveProperty('url');
    // an instance of a class is copied as a plain object, without its getters
    class Plain {
      id = 1;
      get hash(): string {
        return 'h';
      }
    }
    const { p } = notate({ p: new Plain() }).filter(['*', '!p.hash']).value as any;
    expect(p).toEqual({ id: 1 });
    expect(p.hash).toBeUndefined();
  });

  test('#filter() » an array or an error with a type tag is still one', () => {
    class List extends Array {
      get [Symbol.toStringTag](): string {
        return 'List';
      }
    }
    class Failure extends Error {
      token = 't';
      code = 2;
      get [Symbol.toStringTag](): string {
        return 'Failure';
      }
    }
    const l = List.from([{ secret: 1, id: 2 }]);
    expect(notate({ l }).filter(['*', '!l[0].secret']).value).toEqual({ l: [{ id: 2 }] });
    const { e } = notate({ e: new Failure('x') }).filter(['*', '!e.token']).value as any;
    expect(e).toBeInstanceOf(Failure);
    expect([e.message, e.code, e.token]).toEqual(['x', 2, undefined]);
    // one from another realm
    const other = runInNewContext("Object.assign(new Error('x'), { token: 't' })");
    const { o } = notate({ o: other }).filter(['*', '!o.token']).value as any;
    expect(Object.prototype.toString.call(o)).toBe('[object Error]');
    expect([o.message, o.token]).toEqual(['x', undefined]);
  });

  test('#filter() » a date in an error is copied without what it was given', () => {
    const d = Object.assign(new Date(0), { secret: 1 });
    const e = Object.assign(new Error('x'), { d, s: 'text' });
    const copy = (notate({ e }).filter(['*', '!e.d.secret']).value as any).e;
    expect(copy.d).toEqual(new Date(0));
    expect(copy.d.secret).toBeUndefined();
    expect((notate({ e }).filter(['*', '!e.s.x']).value as any).e).toBe(e);
  });

  test('#filter() » the source is checked as it is now, not as it was', () => {
    const flat = () => notate([{ a: 1, password: 2 }] as any).flatten();
    expect(flat().filter(['*', '!["[0].password"]']).value).toEqual({ '[0].a': 1 });
    expect(() => flat().filter(['[*]', '![0].password'])).toThrow('The source is an object');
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

  test('#filter() » a string is not an array', () => {
    const filter = (globs: string[]) => notate({ a: 'secret' }).filter(globs).value;
    expect(filter(['*', '!a[0]'])).toEqual({ a: 'secret' });
    expect(filter(['*', '!a.length'])).toEqual({ a: 'secret' });
    expect(filter(['a[0]'])).toEqual({});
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
