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

  it('respects operator precedence, unary minus vs exponentiation, and right-associative powers', () => {
    expect(evaluateMathExpression('2 + 3 * 4', {})).toBe(14);
    expect(evaluateMathExpression('2 ^ 3 ^ 2', {})).toBe(512);
    expect(evaluateMathExpression('-x^2', { x: 3 })).toBe(-9);
    expect(evaluateMathExpression('(-x)^2', { x: 3 })).toBe(9);
    expect(evaluateMathExpression('2^-3', {})).toBeCloseTo(0.125);
    expect(evaluateMathExpression('-2^3^2', {})).toBe(-512);
    expect(evaluateMathExpression('-5 + round(3.14159, 2)', {})).toBeCloseTo(-1.86);
  });

  it('supports extended calculus and hyperbolic functions for iui:math-plot', () => {
    expect(evaluateMathExpression('log2(8) + cbrt(27) + sign(-4)', {})).toBeCloseTo(5);
    expect(evaluateMathExpression('asin(1) / pi', {})).toBeCloseTo(0.5);
    expect(evaluateMathExpression('tanh(0) + cosh(0)', {})).toBeCloseTo(1);
    expect(evaluateMathExpression('a * exp(-d * x) * cos(w * x)', { a: 2, d: 0.5, w: 0, x: 0 })).toBeCloseTo(2);
  });

  it('rejects arbitrary JS injection attempts', () => {
    expect(() => evaluateMathExpression('window.alert(1)', {})).toThrow();
    expect(() => evaluateMathExpression('process.exit(1)', {})).toThrow();
  });
});
