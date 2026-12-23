// Development fixture only. The shared analyser computes every expected row.
import { mathData } from '../bake/math-data.mjs';
import { readFileSync } from 'node:fs';
import { analyzeGraphExpression } from '../../../scripts/logic.js';
import { useLoadedTranslations } from '../../../scripts/i18n.js';

// Load the same vendored UMD build as the Panorama bundle.
import { runInNewContext } from 'node:vm';
const source = readFileSync(new URL('../../../assets/vendor/nerdamer/bundle.js', import.meta.url), 'utf8');
const cas = {};
runInNewContext(source, cas);
globalThis.nerdamer = cas.nerdamer;
if (!globalThis.nerdamer?.solve) throw Error('Missing graph solver');
const en = JSON.parse(readFileSync(new URL('../../../assets/i18n/en.json', import.meta.url)));
useLoadedTranslations('en', en, en);
const rows = [];
function record(formula, angle) {
  if (rows.some(([name, unit]) => name === formula && unit === angle)) return;
  const {items, error} = analyzeGraphExpression(formula, angle);
  if (error) throw Error(formula + ' ' + error);
  const values = items.map(item => item.values?.join(' · ') ??
    item.rows.map(({expression, direction}) => expression + ' ' + direction).join(' · '));
  if (values.length === 12) values.splice(11, 0, '');
  if (values.length !== 13) throw Error(formula);
  rows.push([formula, angle, values]);
}
const explore = process.argv.includes('--explore');
for (const angle of explore ? [] : ['RAD', 'DEG', 'GRAD']) {
  const phase = {RAD:'pi/6', DEG:'30', GRAD:'50'}[angle];
  for (const fn of ['sin', 'cos', 'tan', 'sec', 'csc', 'cot']) {
    record(fn + '(x)', angle);
    record('2' + fn + '(3x)', angle);
    record('-3*' + fn + '(2*x-' + phase + ')', angle);
    record(fn + '(-x+' + phase + ')/2', angle);
  }
  for (const expr of ['ln(x)', 'log(x)', 'cos(0.5x-2)', 'sin(x/3)', 'sin(x+1)', '3*tan(2*(x+1))']) {
    record(expr, angle);
  }
}
for (const expr of explore ? [] : ['x', 'x^2', 'x^3', 'x^2-2', '(x-1)^3', 'x^3-3*x', 'x^3-x',
  '-x^2+2*x+4', '(2*x-3)^2', 'x^2+x-1', 'x^2+2*x', 'x^3+1', '3*x+1', '2x', '1/3*x',
  'x^4-2*x^2', 'x^3-2', 'x^2-10000', '(x-0.1)^2', 'x^2+2.5*x-1.5', '-x^2', 'x^4', 'x^2+2*x+1', '1/x', '2*x+1', '3*x-1',
  'abs(x)', 'sqrt(x)', 'pi', '3*4', '0', 'asin(0.5)', 'cos(x+pi/2)', 'sin(2*x+pi)', 'sin(3*x+pi/4)/2']) {
  record(expr, 'RAD');
}
// Domain edges, removable holes, one-sided limits, sloping asymptotes,
// curvature and inverse functions need more than a plot of the central area.
const boundaries = [
  '1/x^2', '1/(x^2+1)', '1/(x^2-1)', 'x^2/(x^2+1)', 'x/(x+1)', '(2*x-3)/(x+1)', '(x^2-1)/(x-1)', '(x^2+1)/x',
  '(x^2-2*x+1)/(x-2)', 'sqrt(x+1)', 'sqrt(x-1)', 'sqrt(4-x^2)', 'sqrt(x^2+1)',
  'abs(2*x-4)', 'abs(x+1)', 'abs(x)-2', 'abs(x^2-1)', 'x^0.5', 'ln(x+1)',
  'log(2*x)', 'ln(x-1)', 'ln(x^2)', 'asin(x)', 'acos(x)', 'atan(x)', 'sinh(x)',
  'cosh(x)', 'tanh(x)', 'asinh(x)', 'acosh(x)', 'atanh(x)', 'x^2+1', 'x^2-1'
];
// Preserve the original 54-case report and run all its cases in the game.
boundaries.push('1/(x-1)', '1/(2*x+1)', 'x^5', 'x^6', 'x^7-2*x', 'x^10',
    '2^x', 'e^x', '10^x', 'e^(-x)', 'sin(x)+1', 'cos(x)-1', 'sin(x)^2',
    'sin(x)+cos(x)', 'sin(x)/x', 'x*sin(x)', '1/(1+e^(-x))', 'floor(x)',
    'ceil(x)', '0*x', '0*x+1');
for (const expr of boundaries) record(expr, 'RAD');
if (!explore) {
  for (const angle of ['RAD', 'DEG', 'GRAD']) {
    for (const fn of [
      'sin(x)^2', '2*cos(3*x)^2-1', 'cos(x)^2', '-2*sin(3*x)+1', 'cos(x)-0.5',
      '3*sin(x)+4*cos(x)', '3*cos(2*x)-sin(2*x)', '(sin(x)+1)/2', 'sin(x)+2', 'sin(x)+0.5',
      'sin(x)-sin(x)+1', 'sin(x)/x', 'x*sin(x)', 'sin(2*x)*x', '-2*sin(3*x)/x',
      'sin(x)/(2*x)', '-x*sin(x)', 'x*sin(-x)', 'sin(-x)/x'
    ]) record(fn, angle);
  }
  for (const fn of [
    '1/(1+2^x)', '4/(1+exp(-x))', '6/(2+2^(3x-2))', '0.5^(-x)', '7^x', '0.4^x',
    '5^(-x)', 'exp(x)', 'e^(2*x+1)', '2^(3*x)', 'x^9', 'x^11', 'x^12', 'x^8', '-x^6',
    '-x^5', 'x^5-x', 'x^7+x', 'x-x', 'x-x+3', '-4/(3*x-2)', '14/(2-x)', '1/(x+0.04)', '1/(x+0.2)',
    '2/(x^2+4)', '-2/(x^2+1)', '3/((x-2)^2+3)', '-3/(x^2-4)', '2/((x-2)^2)',
    '(2*x^2+1)/(x^2+2)', '(x^2+2)/(x^2-3)', '(x^2-4)/(x+2)', '(2*x+3)/(x-2)',
    '(x^2+9)/x', '(x^2-9)/x', '(x^2+1)/(x+1)', '(x^2+2*x+1)/(x+1)', '(x^2-6*x+5)/(x-1)',
    '(3*x^2-1)/(2*x-3)', '(x^2+6*x+11)/(x^2+6*x+10)'
  ]) record(fn, 'RAD');
  // Extra domain, cusp, curvature and asymptote cases. Some extrema
  // lie beyond the plotting window, others fall between two samples.
  for (const fn of [
    'sqrt(2*x+3)', 'sqrt(3-x)', 'sqrt(9-x^2)', 'sqrt(x^2-4)', 'sqrt(1-x*x)', 'sqrt(x-5)+3', '2*sqrt(x)',
    'sqrt(abs(x))', 'sqrt(x^2)', 'sqrt(4-(x-1)^2)', 'sqrt(1+x^2)-1', 'sqrt(x)+1', 'sqrt(x-100)', 'sqrt(3*x-1)',
    'sqrt(x+0.5)', 'sqrt(-x)', 'sqrt(2*x-5)-2', 'x^1.5', 'x^(1/3)', 'sqrt(x*x-1)',
    'abs(x-0.25)', 'abs(x-3)+2', 'abs(x+2)-1', '2*abs(x)-3', '-abs(x)', 'abs(x+1)+abs(x-1)', 'abs(x^2-4)',
    'abs(x^2-2)', 'abs(3*x+1)', 'abs(x^3)', 'abs(x)^2', 'abs(sin(x))', 'abs(2*x+3)-4', 'abs(x^2-2*x)',
    'abs(x-100)', 'abs(x^2+1)', 'abs(-x)', 'abs(x-2)+1',
    'ln(2*x+1)', 'log(x-1)', 'log(x+3)', 'ln(1-x)', 'ln(2*x)', 'ln(x)+1', 'ln(abs(x))', 'ln(x^2+1)',
    'ln(1+x^2)', 'ln(-x)', 'log(x^2)', 'log(x)/log(2)', 'log(3*x-1)', 'ln(x-100)', '2^x+1', '2^x-1', '3*2^x',
    '2*e^x-1', 'exp(2*x)', 'exp(-x)', 'exp(x)-1', 'exp(x)+3', 'e^(x-1)+2', '-2^x', 'e^(-x^2)', '2^(-x)+1',
    'e^(-x)-1',
    'x^3-6*x^2+9*x', '(x-3)^4', 'x^4-5*x^2+4', 'x^4-4*x^2', 'x^4-1', 'x^5-5*x+3', 'x^6-1', 'x^3-x^2-2*x',
    '(x-100)^2', 'x^2-0.01', 'x^2-2*x+1.01', '1/(x-0.5)', '1/(x+2)+3', '2/x+1', '1/(x^2+2*x+1)', '1/(x^2-2)',
    'x/(x^2+1)', 'x/(x^2-1)', '(x^2-1)/(x+1)', '1/(x^3-1)', 'x^3/(x^2+1)', '1/(x^2+x+1)', '1/(x^2-0.01)',
    'x+1/x',
    'exp(-(x-2)^2)', 'ln((x-2)^2+3)', 'log(x^2+4)', '0.5^(x^2+1)', '1/(2*x^3+3)',
    '2*x^3/(x^2+3)', '3/(x-2)-0.5', '-(x+3)^4+16', '-2*abs(4-2*x)+3', 'sqrt(2-3*x)-4'
  ]) record(fn, 'RAD');
  for (const angle of ['RAD', 'DEG', 'GRAD']) {
    for (const fn of [
      'sin(x)+2*cos(x)', 'cos(x)^3', 'sin(x)^3', 'sin(x)*cos(x)', 'sin(x)+cos(2*x)',
      'cos(x)-sin(x)', 'sin(x)^2+cos(x)^2', 'tan(x)+1', '1/sin(x)', 'sin(2*x+1)^2',
      'asin(x/2)', 'atan(2*x)', 'tan(x)^2', 'acos(2*x)', 'cos(x)/x', 'sinh(2*x)', 'sin(x)+x',
      'x*cos(x)', '2*tanh(x)', 'x^2*sin(x)', 'abs(sin(x))', 'abs(cos(2*x))', '2/cos(2*x)',
      'cot(x)-1', 'cot(x)^2', 'sin(2*x)*sin(2*x)', 'sin(x)*cos(x)*2', 'cos(2*x)-sin(x)',
      '2*sin(x)+3*cos(2*x)', 'cos(3*x)/(2*x)', 'x*cos(-2*x)', '-2*sin(2*x)*x^2',
      'asinh(2*x)', '2*cosh(2*x)-3', 'sinh(x-1)+1', 'atan(-x)', 'acos(2*x+1)'
    ]) record(fn, angle);
  }
}
process.stdout.write(JSON.stringify(process.argv.includes('--standalone') ? { rows, data: mathData() } : rows));
