const { test, describe } = require('node:test');
const assert = require('node:assert');
const { sum } = require('../src/math');

describe('math', () => {
  test('sum adds two numbers', () => {
    assert.strictEqual(sum(2, 3), 5);
  });
});

