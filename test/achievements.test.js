import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { achievements, achievementSets, progress, record } from '../scripts/achievements.js';
import { CONVERTER_MODE_TO_CATEGORY, NAVIGATION_GROUPS } from '../scripts/config.js';

const fresh = () => ({unlocked: {}, values: {}});
const result = (expression, value, mode = 'standard', base = 'DEC') =>
  ({expression, result: value, mode, base});

test('the Steam schema has 100 unique IDs and names, including ten spoilers', () => {
  assert.equal(achievements.length, 100);
  for (const key of ['api','name','id']) assert.equal(new Set(achievements.map(a => a[key])).size, 100);
  assert.equal(achievements.filter(a => a.secret).length, 10);
});

test('a repeated result advances progress without changing the date or sending a second unlock', () => {
  const data = fresh();
  const answer = result('6 × 7', '42');
  assert.deepEqual(record(data, 'result', answer, 100).map(i => i.id), [1,91]);
  const restored = JSON.parse(JSON.stringify(data));
  assert.deepEqual(record(restored, 'result', answer, 200), []);
  assert.equal(restored.unlocked[91], 100);
  assert.equal(progress(restored, achievements[1]), 2);
  assert.equal(restored.unlocked[2], undefined);
  assert.equal(JSON.stringify(data).includes(answer.expression), false);
});

test('conversion, graph and collection progress count distinct items', () => {
  const data = fresh();
  const convert = { category: 'Temperature', fromUnit: 'Celsius', toUnit: 'Kelvin', fromValue: '-273.15', toValue: '0' };
  record(data, 'convert', {...convert,toValue:''});
  assert.deepEqual(data.unlocked,{});
  record(data, 'convert',convert);
  assert.ok(data.unlocked[41]);
  record(data, 'convert', {category:'Length',fromUnit:'Kilometers',toUnit:'Miles',
    fromValue:'1\u202f609.344',toValue:'1\u202f000'});
  assert.ok(data.unlocked[42]);
  for (const expression of ['x^2','x ^ 2','x²']) record(data, 'plot', {expression,visible:1});
  assert.equal(data.values.plots.length, 1);
  assert.ok(data.unlocked[23]);
  assert.equal(data.unlocked[25],undefined);
  record(data,'date',{mode:'difference',from:'2025-05-01',to:'1925-05-02'});
  assert.equal(data.unlocked[44],undefined);
  record(data,'date',{mode:'difference',from:'2025-05-01',to:'1925-05-01'});
  assert.ok(data.unlocked[44]);
});

test('every challenge can be earned and the completion award comes last', () => {
  const data = fresh();
  const run = (type, e) => record(data,type,e,10);
  for (const [key,list] of Object.entries({
    themes: Array.from({length:10},(_,i)=>String(i)),
    languages: ['en','fr','de'], modes: NAVIGATION_GROUPS.flatMap(g=>g.modes),
    angles:['DEG','RAD','GRAD'], sizes:['BYTE','WORD','DWORD','QWORD']
  })) for (const item of list) run(key,item);
  for (const action of ['sqrt','square','reciprocal','sin','cos','tan','factorial','cbrt','ln']) run('unary',{action,operand:10});
  for (const id of [14,15,26,27,55,67,68,70,73,75,76,77,78,79,96]) run('hit',id);
  for (let i=0;i<100;i++) {
    run('stores');
    run('undos');
    run('plot',{expression:['2*x+1','x^2','sin(x)'][i] ?? 'x+'+i,visible:5});
    run('result',result('1+1',2,'scientific'));
    run('result',result(['1 AND 1','1 << 1','1 >> 1'][i%3],1,'programmer',['BIN','OCT','DEC','HEX'][i%4]));
    run('result',result('1 '+['+','−','×','÷'][i%4]+' 1',12));
  }
  for (const n of [0,1000000,-1,.5,69,420,1337,80085,1.61803398875]) run('result',result('1 + 2',n));
  run('result',result('6 × 7',42));
  run('result',result('9 000 + 1',9001));
  run('result',result('2 ^ 12'+' + 1'.repeat(10),4106,'scientific'));
  run('date',{mode:'difference',from:'1900-01-01',to:'2020-01-01'});
  const convert = (category,fromUnit,toUnit,fromValue=1)=>run('convert',{category,fromUnit,toUnit,fromValue,toValue:2,theme:'south-africa'});
  for (const category of Object.values(CONVERTER_MODE_TO_CATEGORY)) convert(category,'a','b');
  convert('Temperature','Celsius','Kelvin',-273.15);
  convert('Length','Kilometers','Miles');
  for (let i=0;i<10;i++) convert('Currency','ZAR',String(i));
  data.values.calculations = 9998;
  run('result', result('1 + 2', 3));
  run('result', result('1 + 2', 3));
  assert.deepEqual(achievements.filter(item=>!data.unlocked[item.id]).map(item=>item.name), ['Calculation Machine','Roselt Legend']);
  data.values.calculations = 99999;
  assert.deepEqual(run('result',result('1 + 2',3)).map(a=>a.id), [6,50]);
});

test('every Steam achievement has its own 256px square PNG', () => {
  const icons = new Set();
  for (const { api } of achievements) {
    const png = readFileSync(new URL('../assets/achievements/' + api + '_ACHIEVED.png', import.meta.url));
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a', api);
    assert.equal(png.readUInt32BE(16), 256, api);
    assert.equal(png.readUInt32BE(20), 256, api);
    icons.add(png.toString('base64'));
  }
  assert.equal(icons.size, achievements.length);
});

test('each achievement appears in exactly one Steam set', () => {
  assert.equal(new Set(achievementSets.map(set => set.id)).size, 8);
  const ids = achievementSets.flatMap(set => set.members).sort((a,b) => a - b);
  assert.deepEqual(ids, achievements.map(item => item.id));
  for (const item of achievements) assert.equal(item.secret, item.setId === 8);
});

test('hiding the menu never interrupts local progress or unlocks', async t => {
  const storage = new Map();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) }
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });

  const view = await import('../scripts/Views/Achievements.js?local');
  const calculate = () => view.track('result', result('6 × 7', 42));
  assert.equal(view.showAchievementsInMenu, false);
  calculate();
  view.toggleAchievementMenu();
  const key = 'calculator-achievements-v1';
  const earned = storage.get(key);
  assert.deepEqual(Object.keys(JSON.parse(earned).unlocked), ['1', '91']);
  const reloaded = await import('../scripts/Views/Achievements.js?reload');
  assert.equal(reloaded.showAchievementsInMenu, true);
  reloaded.toggleAchievementMenu();
  reloaded.track('result', result('2 + 3', 5));
  assert.equal(JSON.parse(storage.get(key)).values.calculations, 2);
  const disabled = await import('../scripts/Views/Achievements.js?disabled');
  assert.equal(disabled.showAchievementsInMenu, false);
  disabled.toggleAchievementMenu();
  disabled.track('result', result('3 − 3', 0));
  assert.equal(JSON.parse(storage.get(key)).values.calculations, 3);
  assert.ok(JSON.parse(storage.get(key)).unlocked[9]);
});
