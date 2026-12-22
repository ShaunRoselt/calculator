import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { analyzeGraphExpression, createGraphEvaluator, sineProfile } from '../scripts/logic.js';
import { useLoadedTranslations } from '../scripts/i18n.js';

const en = JSON.parse(readFileSync(new URL('../assets/i18n/en.json', import.meta.url)));
useLoadedTranslations('en', en, en);
const cas = {};
runInNewContext(readFileSync(new URL('../assets/vendor/nerdamer/bundle.js', import.meta.url), 'utf8'), cas);
globalThis.nerdamer = cas.nerdamer;

test('degree and DMS conversions preserve minute boundaries and reject 60 seconds', () => {
  const toDegrees = createGraphEvaluator('degrees(x)', 'RAD');
  const toDms = createGraphEvaluator('dms(x)', 'RAD');
  for (const d of [0, 1, 2, 9, 90, 12345]) {
    for (let m = 0; m < 60; m++) {
      for (const sign of [1, -1]) {
        const decimal = sign * (d + m / 60);
        const dms = sign * (d + m / 100);
        assert.equal(toDegrees(dms) + 0, decimal + 0);
        assert.equal(toDms(decimal) + 0, dms + 0);
      }
    }
  }
  assert.equal(toDegrees(2.3), 2.5);
  assert.equal(toDegrees(-9.2), -9 - 1 / 3);
  assert.equal(toDms(1.2), 1.12);
  assert.ok(Math.abs(toDegrees(2.30595) - (2.5 + 59.5 / 3600)) < 1e-14);
  for (const invalid of [2.306, -2.306, 2.6, 2.2999999999999994]) {
    assert.equal(toDegrees(invalid), null);
  }
});

test('sideways graphs accept implicit products with the independent variable y', () => {
  for (const formula of ['2y+3', '2*y+3', '2(y)+3', '2Y+3', '2e0y+3']) {
    assert.equal(createGraphEvaluator(formula, 'RAD', 'y')(-10), -17, formula);
  }
  assert.equal(createGraphEvaluator('sin(2y)', 'DEG', 'y')(45), 1);
  assert.equal(createGraphEvaluator('yesterday(y)', 'RAD', 'y')(45), null);
  assert.equal(createGraphEvaluator('2y+3', 'RAD')(5), null);
});

function analyse(formula, angle = 'RAD') {
  const { items, error } = analyzeGraphExpression(formula, angle);
  assert.equal(error, null);
  return Object.fromEntries(items.map(item => [item.title, item.values ?? item.rows]));
}

test('positive exponentials approach zero without touching the axis', () => {
  for (const formula of ['2^x', 'e^(-x)', '10^x', '0.25^x', 'exp(-x)', '3^(4*x-2)']) {
    const result = analyse(formula);
    assert.deepEqual(result.Range, ['y ∈ (0, ∞)']);
    assert.deepEqual(result['x-intercept'], ['No x-intercepts']);
    assert.deepEqual(result.Maxima, ['No maxima']);
  }
  assert.equal(analyse('0.25^(-x)').Monotonicity[0].direction, 'Increasing');
  assert.equal(analyse('0.25^x').Monotonicity[0].direction, 'Decreasing');
  assert.deepEqual(analyse('3^(4*x-2)')['y-intercept'], ['y ≈ 0.11111111']);
});

test('logistic range, intercepts and asymptotes preserve the sign of the exponent', () => {
  const logistic = analyse('6/(2+2^(3x-2))');
  assert.deepEqual(logistic.Range, ['y ∈ (0, 3)']);
  assert.deepEqual(logistic['Inflection points'], ['(1, 1.5)']);
  assert.deepEqual(logistic['Horizontal asymptotes'], ['y = 3 as x → −∞', 'y = 0 as x → ∞']);
  assert.deepEqual(analyse('1/(1+exp(-x))')['Horizontal asymptotes'], ['y = 0 as x → −∞', 'y = 1 as x → ∞']);
});

test('a linear denominator splits the domain at the pole, including between samples', () => {
  const result = analyse('1/(2*x+1)');
  assert.deepEqual(result.Domain, ['x ∈ (-∞, -0.5) ∪ (-0.5, ∞)']);
  assert.deepEqual(result.Range, ['y ∈ (-∞, 0) ∪ (0, ∞)']);
  assert.deepEqual(result.Minima, ['No minima']);
  assert.deepEqual(result.Maxima, ['No maxima']);
  assert.deepEqual(result.Monotonicity.map(row => row.expression), ['(-∞, -0.5)', '(-0.5, ∞)']);
  assert.deepEqual(analyse('1/(x^2+1)').Range, ['y ∈ (0, 1]']);
});

test('rational curves distinguish removable holes, limits and actual extrema', () => {
  const hole = analyse('(x^2-1)/(x-1)');
  assert.deepEqual(hole.Domain, ['x ∈ (-∞, 1) ∪ (1, ∞)']);
  assert.deepEqual(hole.Range, ['y ∈ (-∞, 2) ∪ (2, ∞)']);
  assert.deepEqual(hole['Vertical asymptotes'], ['No vertical asymptotes']);
  assert.deepEqual(hole.Minima, ['No minima']);
  assert.deepEqual(hole['x-intercept'], ['x = -1']);
  assert.deepEqual(analyse('x^2/(x^2+1)').Range, ['y ∈ [0, 1)']);
  assert.deepEqual(analyse('x/(x+1)').Range, ['y ∈ (-∞, 1) ∪ (1, ∞)']);
  const symmetric = analyse('(x^2+9)/x');
  assert.deepEqual(symmetric.Range, ['y ∈ (-∞, -6] ∪ [6, ∞)']);
  assert.deepEqual(symmetric.Minima, ['(3, 6)']);
  assert.deepEqual(symmetric.Maxima, ['(-3, -6)']);
  assert.deepEqual(analyse('3/((x-2)^2+3)')['Inflection points'], ['(1, 0.75)', '(3, 0.75)']);
});

test('flat extrema are distinguished from stationary inflections', () => {
  assert.deepEqual(analyse('x^10').Minima, ['(0, 0)']);
  assert.deepEqual(analyse('x^11')['Inflection points'], ['(0, 0)']);
  assert.deepEqual(analyse('x^7-2*x')['Inflection points'], ['(0, 0)']);
  assert.deepEqual(analyse('x^5-x').Minima, ['(0.6687403, -0.53499224)']);
});

test('zero sets of steps and cancelled terms are intervals', () => {
  for (const [fn, roots] of [['floor', 'x ∈ [0, 1)'], ['ceil', 'x ∈ (-1, 0]']]) {
    const result = analyse(fn + '(x)');
    assert.deepEqual(result['x-intercept'], [roots]);
    assert.deepEqual(result.Range, ['y ∈ ℤ']);
    assert.deepEqual(result['Oblique asymptotes'], ['No oblique asymptotes']);
  }
  assert.deepEqual(analyse('x-x')['x-intercept'], ['x ∈ ℝ']);
  assert.deepEqual(analyse('sin(x)-sin(x)+1').Range, ['y ∈ [1, 1]']);
});

test('bounded waves use the midline and the angle unit for both roots and period', () => {
  assert.deepEqual(analyse('sin(x)^2').Period, ['T = π']);
  assert.deepEqual(analyse('2*cos(3*x)^2-1', 'DEG').Period, ['T = 60']);
  assert.deepEqual(analyse('cos(x)^2', 'GRAD').Period, ['T = 200']);
  assert.deepEqual(analyse('sin(x)+0.5')['x-intercept'], ['-π/6 + 2nπ', '7π/6 + 2nπ']);
  assert.deepEqual(analyse('sin(x)+1')['x-intercept'], ['3π/2 + 2nπ']);
  assert.deepEqual(analyse('sin(x)+2')['x-intercept'], ['No x-intercepts']);
  assert.deepEqual(analyse('3*sin(x)+4*cos(x)').Range, ['y ∈ [-5, 5]']);
  assert.deepEqual(analyse('sin(x)+cos(x)').Parity, ['Neither']);
});

test('the sine quotient has a removable hole, the product has a real zero', () => {
  const quotient = analyse('sin(x)/x');
  assert.deepEqual(quotient.Domain, ['x ∈ (-∞, 0) ∪ (0, ∞)']);
  assert.deepEqual(quotient.Range, ['y ∈ [-0.21723363, 1)']);
  assert.deepEqual(quotient['x-intercept'], ['nπ, n ≠ 0']);
  assert.ok(quotient.Minima.includes('(4.49340946, -0.21723363)'));
  assert.ok(quotient['Inflection points'].includes('(2.08157598, 0.41908806)'));
  assert.ok(quotient.Monotonicity.every(row => !row.expression.includes('∞')));
  assert.deepEqual(analyse('-2*sin(3*x)/x').Range, ['y ∈ (-6, 1.30340177]']);
  assert.deepEqual(analyse('sin(x)/x', 'DEG').Range, ['y ∈ [-0.00379144, 0.01745329)']);
  const product = analyse('x*sin(x)');
  assert.ok(product.Minima.includes('(0, 0)'));
  assert.deepEqual(product.Range, ['y ∈ ℝ']);
  assert.ok(product.Maxima.includes('(2.02875784, 1.81970574)'));
});

test('all tabulated sine features have the expected local behaviour', () => {
  for (const quotient of [false, true]) {
    const { turns, bends } = sineProfile(quotient);
    const f = x => quotient ? Math.sin(x) / x : x * Math.sin(x);
    const curvature = x => f(x + 0.001) + f(x - 0.001) - 2 * f(x);
    for (const [x, y] of turns) {
      assert.ok(Math.abs(y - f(x)) < 1e-12);
      assert.ok((y - f(x - 0.001)) * (y - f(x + 0.001)) > 0);
    }
    for (const [x, y] of bends) {
      assert.ok(Math.abs(y - f(x)) < 1e-12);
      assert.ok(curvature(x - 0.01) * curvature(x + 0.01) < 0);
    }
  }
});

test('scaled curves retain their domain and extrema outside the sampling window', () => {
  assert.deepEqual(analyse('sqrt(x-100)').Domain, ['x ∈ [100, ∞)']);
  assert.deepEqual(analyse('sqrt(2-3*x)-4')['x-intercept'], ['x ≈ -4.66666667']);
  assert.deepEqual(analyse('x^6-1').Minima, ['(0, -1)']);
  assert.deepEqual(analyse('(x-100)^2').Monotonicity.at(-1), { expression: '(100, ∞)', direction: 'Increasing' });
  assert.deepEqual(analyse('abs(x^2-2)').Minima, ['(-1.41421356, 0)', '(1.41421356, 0)']);
  assert.equal(analyse('abs(x+1)+abs(x-1)').Monotonicity[1].direction, 'Constant');
  assert.deepEqual(analyse('ln(x^2+1)')['Inflection points'], ['(-1, 0.69314718)', '(1, 0.69314718)']);
  assert.deepEqual(analyse('e^(-x^2)').Range, ['y ∈ (0, 1]']);
  assert.deepEqual(analyse('e^(-x^2)')['x-intercept'], ['No x-intercepts']);
  assert.deepEqual(analyse('-2^x').Range, ['y ∈ (-∞, 0)']);
  assert.deepEqual(analyse('1/(x^3-1)')['x-intercept'], ['No x-intercepts']);
  assert.deepEqual(analyse('1/(x+2)+3')['x-intercept'], ['x ≈ -2.33333333']);
  assert.deepEqual(analyse('x^3/(x^2+1)')['Inflection points'], ['(-1.73205081, -1.29903811)', '(0, 0)', '(1.73205081, 1.29903811)']);
});

test('principal intervals, limits and periodic points use the selected angle unit', () => {
  assert.deepEqual(analyse('acos(2*x)', 'DEG').Domain, ['x ∈ [-0.5, 0.5]']);
  assert.deepEqual(analyse('acos(2*x)', 'GRAD').Range, ['y ∈ [0, 200]']);
  assert.deepEqual(analyse('atan(2*x)', 'DEG').Range, ['y ∈ (-90, 90)']);
  assert.deepEqual(analyse('sinh(2*x)').Domain, ['x ∈ ℝ']);
  assert.deepEqual(analyse('2*tanh(x)').Range, ['y ∈ (-2, 2)']);
  assert.deepEqual(analyse('abs(sin(x))').Period, ['T = π']);
  assert.deepEqual(analyse('tan(x)^2', 'DEG').Period, ['T = 180']);
  assert.deepEqual(analyse('cos(x)^3').Range, ['y ∈ [-1, 1]']);
  assert.equal(analyse('sin(x)^3')['Inflection points'].length, 5);
  assert.deepEqual(analyse('sin(x)+cos(2*x)').Range, ['y ∈ [-2, 1.125]']);
  assert.deepEqual(analyse('sin(x)*cos(x)').Range, ['y ∈ [-0.5, 0.5]']);
  assert.deepEqual(analyse('sin(x)+x')['Oblique asymptotes'], ['No oblique asymptotes']);
});

test('odd wave products reflect extrema and keep the pole of cosine divided by x', () => {
  assert.deepEqual(analyse('cos(x)/x')['Vertical asymptotes'], ['x = 0']);
  for (const expr of ['x*cos(x)', 'x^2*sin(x)']) {
    const graph = analyse(expr);
    assert.deepEqual(graph['Vertical asymptotes'], ['No vertical asymptotes']);
    assert.ok(graph['Inflection points'].includes('(0, 0)'));
  }
  for (const [quotient, cosine, squared] of [[false, true, false], [true, true, false], [false, false, true]]) {
    const profile = sineProfile(quotient, cosine, squared);
    const fn = x => (cosine ? Math.cos(x) : Math.sin(x)) * x ** (quotient ? -1 : squared ? 2 : 1);
    for (const [x, y] of profile.turns) {
      assert.ok(Math.abs(fn(x) - y) < 1e-10);
      assert.ok((fn(x - 0.001) - y) * (fn(x + 0.001) - y) > 0);
    }
    const curvature = x => fn(x + 0.001) + fn(x - 0.001) - 2 * fn(x);
    for (const [x] of profile.bends) {
      assert.ok(curvature(x - 0.01) * curvature(x + 0.01) < 0);
    }
  }
});
