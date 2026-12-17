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

  test('#filter() » a wildcard glob drops an empty collection the exact glob keeps', () => {
    // today's result, pinned (spike #7): the exact glob keeps `x: {}`, the wildcard does not.
    expect(notate({ k: { x: {} } }).filter(['*.x']).value).toEqual({});
    expect(notate({ k: { x: {} } }).filter(['k.x']).value).toEqual({ k: { x: {} } });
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
