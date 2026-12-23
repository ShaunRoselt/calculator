// IDs are permanent. They also identify Steam definitions and artwork.
const definitions = [
  ['First Steps', 'Complete your first calculation.', 'calculations'],
  ['Getting Started', 'Complete 10 calculations.', 'calculations', 10],
  ['Number Cruncher', 'Complete 100 calculations.', 'calculations', 100],
  ['Mathematician', 'Complete 1,000 calculations.', 'calculations', 1000],
  ['Human Calculator', 'Complete 10,000 calculations.', 'calculations', 10000],
  ['Calculation Machine', 'Complete 100,000 calculations.', 'calculations', 100000],
  ['Basic Knowledge', 'Use all four basic operations in Standard.', 'operators', 4],
  ['Chain Reaction', 'Evaluate 10 operations in one Scientific expression.'],
  ['Nothing to See Here', 'Get a result of zero.'],
  ['Millionaire', 'Get a result of 1,000,000.'],
  ['Big Brain', 'Complete a Scientific calculation.', 'scientific'],
  ['Back to Your Roots', 'Calculate a square root.'],
  ['Power User', 'Raise a number to a power greater than 10 with xʸ.'],
  ['Easy as Pi', 'Use the π key in Scientific.'],
  ['Naturally', 'Use Euler’s number in Scientific.'],
  ['Trigonometry 101', 'Calculate sine, cosine and tangent.', 'trig', 3],
  ['Log It', 'Calculate a logarithm.'],
  ['Factorial Frenzy', 'Calculate the factorial of 10 or more.'],
  ['Full Circle', 'Try degrees, radians and gradians in Scientific.', 'angles', 3],
  ['Mad Scientist', 'Complete 100 Scientific calculations.', 'scientific', 100],
  ['Draw the Line', 'Plot your first graph.', 'plots'],
  ['Straight to the Point', 'Graph a straight line such as 2*x+1.'],
  ['Having a Ball', 'Graph a parabola such as x^2.'],
  ['Making Waves', 'Plot a sine or cosine function.'],
  ['Crossing Paths', 'Show two different graphs together.', 'visible', 2],
  ['Graph Detective', 'Turn on graph tracing.'],
  ['Colourful Mathematics', 'Choose a graph colour.'],
  ['Organised Chaos', 'Show five different graphs together.', 'visible', 5],
  ['Graph Artist', 'Plot 25 different expressions.', 'plots', 25],
  ['Master of Curves', 'Plot 100 different expressions.', 'plots', 100],
  ['Hello World', 'Complete a Programmer calculation.', 'programmer'],
  ['There Are 10 Types of People', 'Calculate in binary.'],
  ['Hex Appeal', 'Calculate in hexadecimal.'],
  ['Octopus', 'Calculate in octal.'],
  ['All Your Base', 'Calculate in all four bases.', 'bases', 4],
  ['Bit by Bit', 'Use AND, OR or XOR in a calculation.'],
  ['Shifting Gears', 'Calculate with both left and right shifts.', 'shifts', 2],
  ['Byte Me', 'Try all four programmer word sizes.', 'sizes', 4],
  ['A Change of Units', 'Convert between different units.', 'converters'],
  ['World Traveller', 'Use 10 different currencies.', 'currencies', 10],
  ['Absolute Zero', 'Convert −273.15 °C to kelvin.'],
  ['Going the Distance', 'Convert kilometres to miles.'],
  ['Time Traveller', 'Find the difference between two distinct dates.'],
  ['A Century Apart', 'Compare dates at least 100 years apart.'],
  ['Universal Translator', 'Use all 13 converter categories.', 'converters', 13],
  ['Make It Yours', 'Change the theme.', 'themes'],
  ['Chameleon', 'Switch to 10 different themes.', 'themes', 10],
  ['Polyglot', 'Try three languages.', 'languages', 3],
  ['The Explorer', 'Visit all five calculators and 13 converters.', 'modes', 18],
  ['Roselt Legend', 'Unlock every other achievement.', 'earned', 99],
  ['Lift Off', 'Complete 25 additions in Standard.', '+', 25],
  ['Dive Deeper', 'Complete 25 subtractions in Standard.', '-', 25],
  ['Double Trouble', 'Complete 25 multiplications in Standard.', '*', 25],
  ['Divide and Conquer', 'Complete 25 divisions in Standard.', '/', 25],
  ['On Sale', 'Use the percentage key in Standard.'],
  ['Below Zero', 'Calculate a negative result.'],
  ['Halfway There', 'Calculate exactly one half.'],
  ['Fair and Square', 'Square a number with x².'],
  ['Flip Side', 'Calculate a reciprocal.'],
  ['Equal Opportunity', 'Complete calculations in Standard, Scientific and Programmer.', 'mathModes', 3],
  ['On Air', 'Calculate a sine.'],
  ['Solar Orbit', 'Calculate a cosine.'],
  ['On a Tangent', 'Calculate a tangent.'],
  ['Third Dimension', 'Calculate a cube root.'],
  ['Natural Rhythm', 'Use the natural logarithm.'],
  ['Lucky Pair', 'Calculate 12 in Standard.'],
  ['Stargazer', 'Zoom in or out with the graph controls.'],
  ['Under the Microscope', 'Open analysis for a graph.'],
  ['Robot Apprentice', 'Complete 50 Programmer calculations.', 'programmer', 50],
  ['Circuit Breaker', 'Flip a bit in Programmer.'],
  ['Memory Keeper', 'Store a value using MS.', 'stores'],
  ['Filing Cabinet', 'Store 10 values using MS.', 'stores', 10],
  ['Clean Slate', 'Clear a nonempty memory list with MC.'],
  ['Oops!', 'Undo 10 calculator actions.', 'undos', 10],
  ['Second Thoughts', 'Redo a calculator action.'],
  ['On the Clipboard', 'Paste a value into the calculator.'],
  ['Cut and Copy', 'Copy a calculator value.'],
  ['From the Archives', 'Recall a history entry.'],
  ['Open Book', 'Recall a stored memory.'],
  ['Treasure Trove', 'Store 100 values using MS.', 'stores', 100],
  ['Weigh In', 'Convert a weight or mass.'],
  ['Fill It Up', 'Convert a volume.'],
  ['Fully Charged', 'Convert energy units.'],
  ['Speed Demon', 'Convert a speed.'],
  ['Data Centre', 'Convert data storage units.'],
  ['Under Pressure', 'Convert pressure units.'],
  ['Light It Up', 'Convert power units.'],
  ['Surveyor', 'Convert area units.'],
  ['Clockwork', 'Convert time units.'],
  ['Shopping Abroad', 'Convert between two currencies.'],
  ['The Answer to Everything', 'Calculate 6 × 7 in Standard.'],
  ['Nice', 'Get a result of 69.'],
  ['Lucky Find', 'Get a result of 420.'],
  ['Elite Hacker', 'Get a result of 1337.'],
  ['It’s Over 9000!', 'Calculate 9000 + 1 in Standard.'],
  ['Computer Says No', 'Try dividing by zero in Standard.'],
  ['Old School', 'Get a result of 80085.'],
  ['Calculatorception', 'Calculate 1 + 1 in Scientific.'],
  ['The Golden Ratio', 'Calculate the golden ratio to at least eight decimal places.'],
  ['South African Pride', 'Use the South Africa theme while converting rand.']
];

// Set IDs are assigned in Steamworks for app 4597760. Preserve them on export.
export const achievementSets = [
  { id: 1, name: 'Milestones', members: [1, 2, 3, 4, 5, 6, 49, 50, 60] },
  { id: 2, name: 'Arithmetic', members: [7, 9, 10, 51, 52, 53, 54, 55, 56, 57, 58, 59, 66] },
  { id: 3, name: 'Scientific', members: [8, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 61, 62, 63, 64, 65] },
  { id: 4, name: 'Graphing', members: [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 67, 68] },
  { id: 5, name: 'Programmer', members: [31, 32, 33, 34, 35, 36, 37, 38, 69, 70] },
  { id: 6, name: 'Dates and Conversions', members: [39, 40, 41, 42, 43, 44, 45, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90] },
  { id: 7, name: 'Tools and Personalisation', members: [46, 47, 48, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80] },
  { id: 8, name: 'Secrets', members: [91, 92, 93, 94, 95, 96, 97, 98, 99, 100] }
];

export const achievementFilters = ['All', 'Unlocked', 'Locked'];
export const achievementIcons = ['achievements', 'standard', 'scientific', 'graphing', 'programmer', 'date', 'settings', 'secret'];
export const achievementPreference = 'Show Achievements in the menu. Progress is tracked even when hidden.';
export const achievementStorageKey = 'calculator-achievements-v1';
export const achievementMenuKey = 'calculator-achievements-enabled';

export const achievements = definitions.map(([name, description, key, goal = 1], index) => ({
  id: index + 1, api: 'RC_' + String(index + 1).padStart(3, '0'),
  setId: achievementSets.find(set => set.members.includes(index + 1)).id,
  name, description, key: key ?? String(index + 1), goal, secret: index >= 90
}));

export function progress(data, item) {
  if (data.unlocked[item.id]) return item.goal;
  const value = data.values[item.key];
  return Math.min(item.goal, Array.isArray(value) ? value.length : Number(value) || 0);
}

// Keep only a bounded fingerprint of distinct plots, never expressions or results.
function fingerprint(text) {
  let hash = 0;
  for (const letter of text) hash = (Math.imul(hash, 31) + letter.charCodeAt(0)) >>> 0;
  return hash;
}

export function record(data, type, event, now = Date.now()) {
  const v = data.values;
  const hit = id => { if (id) v[id] = 1; };
  const add = key => { v[key] = Math.min(100000, (v[key] || 0) + 1); };
  function collect(key, value, max = 100) {
    const list = v[key] ??= [];
    if (value != null && list.length < max && !list.includes(value)) list.push(value);
  }
  if (type === 'result') {
    const { mode, expression, result, base } = event;
    add('calculations');
    add(mode);
    collect('mathModes', mode);
    const n = Number(String(result).replace(/[,\s]/g, ''));
    hit(({ 0: 9, 1000000: 10, 0.5: 57, 69: 92, 420: 93, 1337: 94, 80085: 97 })[n]);
    if (n < 0) hit(56);
    if (Math.abs(n - (1 + Math.sqrt(5)) / 2) <= 5e-9) hit(99);
    const expr = expression.replace(/[,\s]/g, '').replaceAll('×', '*').replaceAll('÷', '/').replaceAll('−', '-');
    if (mode === 'standard') {
      const op = expression.split(' ')[1];
      const key = ({ '+': '+', '−': '-', '×': '*', '÷': '/' })[op];
      if (key) { collect('operators', key); add(key); }
      if (expr === '6*7') hit(91);
      if (expr === '9000+1') hit(95);
      if (n === 12) hit(66);
    } else if (mode === 'scientific') {
      if ((expr.match(/[+*/^-]/g) || []).length >= 10) hit(8);
      if (Number(expr.match(/\^\(?(\d+(?:\.\d+)?)/)?.[1]) > 10) hit(13);
      if (expr === '1+1') hit(98);
    } else if (mode === 'programmer') {
      collect('bases', base);
      hit(({ BIN: 32, HEX: 33, OCT: 34 })[base]);
      if (/\b(AND|OR|XOR)\b/.test(expression)) hit(36);
      if (/[<>]{2}/.test(expression)) collect('shifts', expression.includes('<<') ? 'left' : 'right');
    }
  } else if (type === 'unary') {
    const { action, operand } = event;
    hit(({ sqrt: 12, square: 58, reciprocal: 59, sin: 61, cos: 62, tan: 63, cbrt: 64, ln: 65 })[action]);
    if (['sin','cos','tan'].includes(action)) collect('trig', action);
    if (['ln','log'].includes(action)) hit(17);
    if (action === 'factorial' && operand >= 10) hit(18);
  } else if (type === 'plot') {
    const expr = event.expression.toLowerCase().replace(/\s/g, '').replaceAll('²', '^2').replaceAll('**','^');
    collect('plots', fingerprint(expr));
    v.visible = Math.max(v.visible || 0, event.visible);
    if (/^[+-]?(?:[\d.]+\*?)?x(?:[+-][\d.]+)?$/.test(expr)) hit(22);
    if (/^[+-]?(?:[\d.]+\*?)?x\^2(?:[+-](?:[\d.]+\*?)?x)?(?:[+-][\d.]+)?$/.test(expr)) hit(23);
    if (/\b(sin|cos)\(/.test(expr)) hit(24);
  } else if (type === 'date') {
    const [from, to] = [event.from, event.to].sort();
    if (event.mode === 'difference' && from && to && from !== to) {
      hit(43);
      const anniversary = new Date(from);
      anniversary.setUTCFullYear(anniversary.getUTCFullYear() + 100);
      if (new Date(to) >= anniversary) hit(44);
    }
  } else if (type === 'convert') {
    const {category, fromUnit, toUnit, fromValue, toValue, theme} = event;
    // Converted amounts can contain narrow spaces between groups of digits.
    const valid = x => {
      const digits = String(x).replace(/[,\s]/g, '');
      return digits !== '' && Number.isFinite(Number(digits));
    };
    if (fromUnit === toUnit || !valid(fromValue) || !valid(toValue)) return [];
    collect('converters', category);
    hit(({Mass:81, Volume:82, Energy:83, Speed:84, Data:85, Pressure:86, Power:87, Area:88, Time:89, Currency:90})[category]);
    if (fromUnit === 'Celsius' && toUnit === 'Kelvin' && Number(fromValue) === -273.15) hit(41);
    if (fromUnit === 'Kilometers' && toUnit === 'Miles') hit(42);
    if (category === 'Currency') {
      for (const unit of [fromUnit, toUnit]) {
        collect('currencies', unit, 10);
        if (theme === 'south-africa' && /rand|ZAR/i.test(unit)) hit(100);
      }
    }
  } else if (type === 'hit') hit(event);
  else if (['stores', 'undos'].includes(type)) add(type);
  else if (['themes', 'languages', 'sizes', 'angles', 'modes'].includes(type)) collect(type, event);

  const unlocked = [];
  function earn(item) {
    if (!data.unlocked[item.id] && progress(data, item) >= item.goal) {
      data.unlocked[item.id] = now;
      unlocked.push(item);
    }
  }
  for (const item of achievements) if (item.id !== 50) earn(item);
  v.earned = Object.keys(data.unlocked).length;
  earn(achievements[49]);
  return unlocked;
}
