import { describe, expect, it } from 'vitest';
import { evaluateMathExpression } from './math.js';

describe('safe recursive-descent math evaluator', () => {
  it('evaluates compound interest formula accurately', () => {
    const val = evaluateMathExpression('principal * pow(1 + rate / 100, years)', {
      principal: 10000,
      rate: 5,
      years: 10,
    });
    expect(Math.round(val)).toBe(16289);
  });

  it('respects operator precedence and right-associative exponentiation', () => {
    expect(evaluateMathExpression('2 + 3 * 4', {})).toBe(14);
    expect(evaluateMathExpression('2 ^ 3 ^ 2', {})).toBe(512);
    expect(evaluateMathExpression('-5 + round(3.14159, 2)', {})).toBeCloseTo(-1.86);
  });

  it('rejects arbitrary JS injection attempts', () => {
    expect(() => evaluateMathExpression('window.alert(1)', {})).toThrow();
    expect(() => evaluateMathExpression('process.exit(1)', {})).toThrow();
  });
});
