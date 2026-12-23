// Compare every clickable trace zone with the calculator evaluator.
// Keep the input bounds as text so that Squirrel parses them independently.
import { createGraphEvaluator } from '../../../scripts/logic.js';
import { graphTraceZones } from '../../panorama/layout-data.js';

const rows = [];
const round = value => Number(value.toPrecision(6)).toString();
function series(angle, lo, hi, formulas) {
  for (const expression of formulas) {
    const relation = /^([xy])\s*[<>=]+\s*(.*)$/.exec(expression);
    const vertical = relation?.[1] === 'x';
    const source = relation?.[2] ?? expression;
    const evaluate = createGraphEvaluator(source, angle, vertical ? 'y' : 'x');
    const labels = Array.from({ length: graphTraceZones }, (_, i) => {
      const variable = lo + (hi - lo) * (i / (graphTraceZones - 1));
      const result = evaluate(variable);
      if (result === null) return '';
      const [x, y] = vertical ? [result, variable] : [variable, result];
      return 'x = ' + round(x) + '    y = ' + round(y);
    });
    rows.push([expression, angle, String(lo), String(hi), labels]);
  }
}

for (const angle of ['RAD', 'DEG', 'GRAD']) {
  const half = angle === 'RAD' ? Math.PI : angle === 'DEG' ? 180 : 200;
  series(angle, -2 * half, 2 * half, [
    ...['sin', 'cos', 'tan', 'sec', 'csc', 'cot'].map(fn => fn + '(x)'),
    'x=sin(y)', 'y>=cos(2*x)', 'sin(x)+cos(x)', '3*sin(x)+4*cos(x)', 'sin(x)/x',
    'x*sin(x)', 'sin(x)^2', 'cos(x)^2', 'sin(x)^2+cos(x)^2'
  ]);
  series(angle, -2, 2, ['asin(x)', 'acos(x)', 'atan(x)', 'asec(x)', 'acsc(x)', 'acot(x)']);
  series(angle, -10, 10, ['sin(x)', 'cos(x)', 'tan(x)', 'sec(x)', 'cot(x)', 'csc(x)']);
}
series('RAD', -10, 10, [
  'x', 'x^2', 'x^3-2*x+0.125', '2x^2-3(x+1)', 'x^8', 'x^(-3)', 'x=1/y', 'y<1/x',
  'x=2y+3', 'x=2*y+3', 'x=sin(2y)', 'x>=2(y)+3', 'x=2e0y+3',
  '1/(x^2+1)', '(x^2-1)/(x-1)', 'sqrt(4-x^2)', 'sqrt(x^2+1)', 'abs(x)', 'floor(x)', 'ceil(x)',
  'exp(x)', 'e^x', '2^x', '10^x', '0.5^x', '1/(1+exp(-x))', 'ln(x)', 'log(x)', 'ln(x^2)',
  'sinh(x)', 'cosh(x)', 'tanh(x)', 'sech(x)', 'csch(x)', 'coth(x)', 'asinh(x)', 'acosh(x)',
  'atanh(x)', 'asech(x)', 'acsch(x)', 'acoth(x)', '3 root x', '2 logbase (x^2)', 'x mod 3',
  'degrees(x+0.3)', 'dms(x+0.5)', 'dms(x+0.2)', 'degrees(2.306)', 'degrees(-9.2)',
  'degrees(2.30595)', 'degrees(2.2999999999999994)', 'dms(degrees(2.3))',
  '0.1+0.2-0.3', '1e-3x', '1/0', 'y', 'sqrt(-1)', 'bad(x)', 'cube(x)', 'factorial(x)'
]);
series('RAD', -0.0001, 0.0001, [
  'sin(x)', 'exp(x)-1', 'ln(x+1)', 'cos(x)-1', 'sinh(x)', 'tanh(x)', 'asinh(x)', 'atanh(x)',
  'sqrt(1+x)-1', 'x^3', '1/x^2', 'sin(x)/x', 'x mod 0.00001'
]);
series('RAD', 999998.99, 999999.01, [
  'x-999999', '3*(x-999999)', '(x-999999)^2', 'sin(x-999999)', 'cos(x-999999)', '1/(x-999999)',
  'sqrt(x-999999)', 'exp(x-999999)', 'ln(1000000-x)', 'x^2-999999^2', 'floor(x)', 'ceil(x)'
]);
process.stdout.write(JSON.stringify(rows));
