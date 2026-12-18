// Unit tests for the start payload and virtual currency helpers; run with `yarn test-app-message`.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseStartPayloadJson } from '../src/screens/app/native-presentation-controllers/startPayload.ts';
import { describeVirtualCurrencies } from '../src/screens/app/sections/virtualCurrencies.ts';

describe('parseStartPayloadJson', () => {
  it('treats an empty input as omitted', () => {
    assert.deepEqual(parseStartPayloadJson(''), { payload: undefined });
    assert.deepEqual(parseStartPayloadJson('  \n'), { payload: undefined });
  });

  it('parses a JSON object, nested values included', () => {
    assert.deepEqual(parseStartPayloadJson('{"userName":"Ann","n":1,"x":{"y":[true,null]}}'), {
      payload: { userName: 'Ann', n: 1, x: { y: [true, null] } },
    });
    assert.deepEqual(parseStartPayloadJson('{}'), { payload: {} });
  });

  it('rejects invalid JSON', () => {
    assert.deepEqual(parseStartPayloadJson('{oops'), { error: 'not valid JSON' });
  });

  it('rejects non-object JSON', () => {
    for (const json of ['[1]', 'null', '"text"', '42', 'true']) {
      assert.deepEqual(parseStartPayloadJson(json), { error: 'expected a JSON object' });
    }
  });

  it('rejects numbers that overflow to Infinity', () => {
    assert.deepEqual(parseStartPayloadJson('{"a":{"b":1e400}}'), { error: 'non-finite number' });
  });
});

describe('describeVirtualCurrencies', () => {
  it('shows a dash when there are none', () => {
    assert.equal(describeVirtualCurrencies(undefined), '—');
    assert.equal(describeVirtualCurrencies({}), '—');
  });

  it('lists balances sorted by currency code', () => {
    assert.equal(describeVirtualCurrencies({ gems: { available: 5 }, coins: { available: 0 } }), 'coins: 0\ngems: 5');
  });
});
