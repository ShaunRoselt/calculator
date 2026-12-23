// Shared by the standalone graph check and the full HUD build.
import { readFileSync } from 'node:fs';
import { analyzeGraphExpression, sineProfile } from '../../../scripts/logic.js';
import { useLoadedTranslations } from '../../../scripts/i18n.js';

export function mathData() {
  const en = JSON.parse(readFileSync(new URL('../../../assets/i18n/en.json', import.meta.url)));
  // The closed forms for the base trig and log functions are invariant for
  // each angle unit. Use the same interval notation as the shared analyser.
  const sineProfiles = [sineProfile(false), sineProfile(true), sineProfile(false, true),
    sineProfile(true, true), sineProfile(false, false, true)];
  useLoadedTranslations('en',en,en);
  const elementary={};
  for(const angle of ['DEG','RAD','GRAD']){
    for(const fn of ['sin','cos','tan','sec','csc','cot','ln','log']){
      const formula=fn+'(x)';
      const {items}=analyzeGraphExpression(formula,angle);
      elementary[angle+formula]=items.map(item=>
        item.values?.join(' · ')??item.rows.map(row=>row.expression+' '+row.direction).join(' · '));
    }
  }
  // Reproduce the shared JS factorial's binary64 rounding after each step.
  // All 171 finite results fit in the map without a long frame on 170!.
  let value=1;
  const factorials=Array.from({length:171},(_,n)=>String(value*=n||1));
  // At a quarter turn the last bit of the converted angle determines
  // whether a reciprocal is finite. Keep the binary64 values for the axes.
  const quadrants={};
  for(const [angle,half] of Object.entries({DEG:180,GRAD:200,RAD:Math.PI})){
    for(let i=1;i<=64;i++){
      const input=i*half/2;
      const radians=angle==='RAD'?input:input*Math.PI/half;
      const sin=Math.sin(radians),cos=Math.cos(radians),tan=Math.tan(radians);
      quadrants[angle+input]=Object.fromEntries(Object.entries({sin,cos,tan,csc:1/sin,sec:1/cos,cot:1/tan})
        .map(([k,v])=>[k,String(v)]));
    }
  }
  return { elementary, sineProfiles, factorials, quadrants };
}
