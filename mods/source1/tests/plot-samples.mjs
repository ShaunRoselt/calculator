// Compare the curve itself with the shared calculator. Trace goes through
// a separate evaluator and can be correct even when the line is flat.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createGraphEvaluator } from '../../../scripts/logic.js';

// Dyadic abscissas have exactly the same value in both VMs. The decimal
// literals and intermediate results are deliberately harder to represent.
const inputs = [-10, -8, -5.375, -4, -3.125, -2, -1, -0.5, -0.03125, -0.0078125,
  -0.0009765625, 0, 0.0009765625, 0.0078125, 0.03125, 0.5, 1, 2, 3.125, 4, 5.375, 8, 10];
const expressions = new Set([
  'x*x', 'x^2', 'x^2-10', '(x+1)^2', 'x^2+x+1', 'x*x+4*x', 'x*x-4*x', 'x-1e-15',
  'x+1e-16', 'x-1e-16', '1e-38*x-x*1e-38', 'floor(x*0.1)', 'ceil(3*x/10)',
  'floor(x-1e-16)', 'ceil(x+1e-16)', 'floor(10*0.1+x)', 'floor(100*0.29+x)',
  'ceil((1000000+x)/1000000)', 'floor(1000000/(1000000+x))', '(x+1)^2-(x-1)^2',
  'sin(x)^2+cos(x)^2', 'sqrt(abs(x*x-5))', '2*(1e8+x)-2e8', '(1e8+x)^2-1e8^2-2e8*x', '1e8+x-1e8',
]);
for (const a of ['1', '5', '999', '65536', '12345', '65535', '99999', '999999', '1000000',
  '1048576', '12345678', '1e8', '1e12']) {
  for (const offset of ['x', '0.01*x', '0.001*x', '2.54*x', 'x/3', 'x/7']) {
    const left = `(${a}+${offset})`;
    const right = `(${a}-${offset})`;
    for (const expr of [
      `${left}^2-${a}^2`, `${left}*${right}-${a}*${a}`, `${left}^2-${a}^2-2*${a}*(${offset})`,
      `floor(${a}/${left})`, `ceil(${left}/${a})`, `${left}/2-${a}/2`, `sin${left}-sin(${a})`,
      `abs(${left}*${right}-${a}*${a})`, `${left}^2-${right}^2`, `${left}*${left}*${right}-${a}*${a}*${a}`,
    ]) expressions.add(expr);
  }
}

// Keep the original regression series, including its integer step boundaries.
const series = Array.from(expressions, expr => [expr, inputs]);
const boundaries = [-10, -8, -6, -4, -2, -0.5, -0.03125, -0.0078125, 0, 0.0078125, 0.03125, 0.5, 2, 4, 6, 8, 10];
for (const expr of [
  '(999999+0.001*x)*2-1999998', '2*(999999+0.001*x)-1999998', '(999999+0.001*x)/2-499999.5',
  '(999999+0.001*x)^2-999999^2', '(999999+0.001*x)*(999999-0.001*x)-999999*999999',
  'floor(2*(999999+0.001*x))-1999998', 'ceil((999999+0.001*x)/2)-499999',
  '(999999+x)*(999999-x)-999999*999999', 'x*x-4', 'x^2-4', '0.01*(99999999+x)-999999.99',
  '(999999.999+x)-999999.999', 'floor(10*0.1+x)', 'ceil(10*0.1+x)', 'ceil(100*0.01+x)',
  'floor(100*0.01+x)', 'floor(999999+0.001*x)-999999', 'ceil(999999+0.001*x)-999999',
  'ceil((999999+x)/999999)-1', 'floor(999999/(999999+x))-1',
]) series.push([expr, boundaries]);

// Compare in JavaScript to avoid rounding the reference to a Source float.
const expected = [];
const cases = [];
for (const [expr, values] of series) {
  const evaluate = createGraphEvaluator(expr, 'RAD');
  const xs = [];
  for (const x of values) {
    const y = evaluate(x);
    if (!Number.isFinite(y)) continue;
    expected.push({ expr, x, y });
    xs.push(x);
  }
  cases.push([expr, xs]);
}
const fixture = 'plotCases <- [\n' + cases.map(row => JSON.stringify(row)).join(',\n') + '\n]\n';

function localSamples(stage) {
  const folder = mkdtempSync(join(tmpdir(), 'roselt-plot-'));
  try {
    const script = join(folder, 'samples.nut');
    writeFileSync(script, fixture + `dofile(vargv[0])
      foreach(row in plotCases){
        local f=Formula(row[0],"RAD")
        foreach(x in row[1])print(format("%.13e",f.evaluate(x))+"\\n")
      }`);
    const output = execFileSync(process.env.SQUIRREL ?? 'sq', [script, join(stage, 'shared.nut')], { encoding: 'utf8' });
    return output.trim().split(/\s+/).map(Number);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function gameSamples(path) {
  const log = readFileSync(path, 'utf8');
  const rows = log.split(/\r?\n/).filter(line => line.startsWith('PLOT SAMPLES '));
  if (rows.length !== cases.length || !log.includes(`PLOT COMPLETE ${cases.length}`)) {
    throw Error('Incomplete Portal 2 graph sample log');
  }
  return rows.flatMap((line, i) => {
    const [index, ...samples] = line.slice('PLOT SAMPLES '.length).trim().split(/\s+/).map(Number);
    if (index !== i || samples.length !== cases[i][1].length) throw Error(`Incomplete graph row ${i}`);
    return samples;
  });
}

const arg = process.argv[2];
if (arg === '--fixture') {
  process.stdout.write(fixture);
} else {
  const samples = arg === '--log' ? gameSamples(process.argv[3]) : localSamples(arg ?? '.build-tools/source1/chamber');
  if (samples.length !== expected.length || samples.length === 0) throw Error('Incomplete graph sample run');
  for (const [i, { expr, x, y }] of expected.entries()) {
    const tolerance = 1e-6 * (1 + Math.abs(y));
    if (!(Math.abs(samples[i] - y) <= tolerance)) {
      throw Error(`${expr} at ${x} gave ${samples[i]}, expected ${y} within ${tolerance}`);
    }
  }
  console.log(`${samples.length} plotted values matched the web evaluator within tolerance.`);
}
