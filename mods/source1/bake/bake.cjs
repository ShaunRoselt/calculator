// Read the shared HUD at build time. Only the BSP is needed by players.
const { app } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { createRenderer } = require('../preview/renderer.cjs');
const { render, work } = createRenderer(path.resolve(process.argv[2]));
const dir = path.join(work, 'chamber');
fs.mkdirSync(dir, {recursive:true});

// Resolve the same selectors as the shared HUD, including the special Light
// class and themes whose keys have independent lettering and two colour stops.
function readThemes(themes) {
  const root=document.querySelector('.CalculatorRoot'), saved=root.className;
  const sample=document.createElement('div');
  root.append(sample);
  const make=(classes,parent=sample,tag='button')=>{
    const item=document.createElement(tag);
    item.className=classes;
    parent.append(item);
    return item;
  };
  const keys=['Default','Function','Operator','Equals','Function','Digit'].map((kind,i)=>{
    const button=make('Key '+kind,i===4?make('Standard',sample,'div'):sample);
    return [button,make('ButtonText',button,'label')];
  });
  const text=make('',sample,'label'), note=make('Note',sample,'label');
  const compact=make('Compact'), selected=make('Selected'), card=make('OverlayCard');
  const base=make('BaseButton Selected');
  const baseText=make('BaseValue',base,'label');
  const bitIndex=make('BitPosition',sample,'label');
  const bitColors=['Flat BitButton','Flat BitButton On'].map(kind=>make('ButtonText',make(kind),'label'));
  const nav=make('Navigation',sample,'div'), settings=make('SettingsCard');
  const heading=make('NavigationGroup',nav,'label');
  const item=make('Flat NavigationItem GlyphLabel',nav);
  const current=make('Flat NavigationItem GlyphLabel Selected',nav);
  const itemText=make('ButtonText',item,'label'), currentText=make('ButtonText',current,'label');
  const symbol=make('PreferenceSymbol',settings,'label'), status=make('TogglePill',settings,'label');
  const link=make('ButtonText',make('SettingsLink'),'label');
  const picker=make('OverlayCard',make('SettingsPicker'));
  const display=make('DisplayPanel'), option=make('Compact',make('ScientificOptions'));
  const radius=node=>parseFloat(getComputedStyle(node).borderTopLeftRadius);
  const rgb=value=>value.match(/[\d.]+/g).slice(0,3).join(' ');
  const opacity=value=>Math.round(255*Number(value.match(/[\d.]+/g)[3]??1));
  const alpha=node=>opacity(getComputedStyle(node).backgroundColor);
  const bg=node=>rgb(getComputedStyle(node).backgroundColor);
  const fg=node=>rgb(getComputedStyle(node).color);
  try {
    return themes.map(({id})=>{
      const name=id==='system'?'dark':id;
      root.className='CalculatorRoot Theme_'+name+(name==='light'?' Light':'');
      const paint=keys.map(([button,label])=>{
        const css=getComputedStyle(button);
        // The Light rule replaces the equals gradient in Panorama. In
        // Chromium its opaque colour sits under the inherited gradient.
        const stops=name==='light'?null:css.backgroundImage.match(/rgba?\([^)]+\)/g);
        const start=stops?.[0]||css.backgroundColor;
        const end=stops?.at(-1)||start;
        return [rgb(start),rgb(end),fg(label),opacity(start),opacity(end)];
      });
      const line=rgb(getComputedStyle(selected).borderTopColor);
      // The base row has its own selection rule. The active bit colour
      // is independent of the accent in several high-contrast themes.
      const edge=getComputedStyle(base);
      const programmer={fill:bg(base),opacity:alpha(base),edge:rgb(edge.borderTopColor),
        inset:parseFloat(edge.borderTopWidth),baseColor:fg(baseText),position:fg(bitIndex),bits:bitColors.map(fg)};
      const colors=[bg(root),fg(text),fg(note),paint[0][0],paint[1][0],paint[2][0],
        paint[3][0],paint[3][2],bg(compact),bg(selected),line,bg(card)];
      const preferences=[symbol,status].map(node=>[bg(node),alpha(node),fg(node)]);
      // Navigation has its own selected style, including a border in some themes.
      const active=getComputedStyle(current);
      const menu={opacity:alpha(nav),fill:bg(current),fillOpacity:alpha(current),
        edge:rgb(active.borderLeftColor),inset:parseFloat(active.borderLeftWidth),
        heading:fg(heading),normal:fg(itemText),selected:fg(currentText)};
      return {colors,paint,programmer,preferences,menu,navigation:bg(nav),panel:bg(settings),picker:bg(picker),
        windowOpacity:alpha(root),panelOpacity:alpha(settings),link:fg(link),
        keyRadius:radius(keys[0][0]),displayRadius:radius(display),option:bg(option)};
    });
  } finally {
    sample.remove();
    root.className=saved;
  }
}

function layout(name, steps) {
  steps.forEach(calculator.press);
  const el = id => document.getElementById(id);
  const boxes=[], layers=[];
  const area = ({menu:'.Drawer',editor:'#number_editor',editor_invalid:'#number_editor',calendar:'#date_calendar',
    picker:'#option_picker',themes:'#option_picker',theme_keyboard:'#option_picker',graph_themes:'#option_picker',
    language_keyboard:'#option_picker',document:'#settings_document'})[name]||'#root';
  for(const n of document.querySelectorAll(area+' *')){
    const s=getComputedStyle(n), r=n.getBoundingClientRect();
    // Include the rows reached by scrolling the QWORD grid in the map.
    const bitRow=name==='programmer_bits' && n.closest('.BitGroup');
    if(!r.width || !r.height || (r.top>=1080 && !bitRow) || s.visibility==='hidden'||s.opacity==='0')continue;
    const [l,t,b,d]=[r.left,r.top,r.right,r.bottom].map(Math.round);
    const bounds=[l,t,b,d];
    const id=n.id||n.classList[0];
    if(n.matches('button'))boxes.push([id,...bounds]);
    const group=n.closest('.ScientificOptions,.GraphFunctionPopup,.DateModeMenu,.DateCalendarCard,.GraphSettingsPopup')?1:0;
    const color = value=>value.match(/[0-9.]+/g).slice(0,3).join(' ');
    const key=n.closest('.Key');
    const style=!key?-1:key.matches('.Equals')?3:key.matches('.Function')?(name==='standard'?4:1):
      key.matches('.Operator')?2:key.matches('.Digit')?5:0;
    if(n.matches('label')){
      // Preserve subpixel text positions, but keep the hit boxes snapped
      // to the pixel grid. Labels inside a key can start between pixels.
      const ink = key ? [r.left, r.top, r.right, r.bottom] : bounds;
      if(n.matches('.NavigationGroup')){
        ink[0]+=parseFloat(s.paddingLeft);
        ink[2]-=parseFloat(s.paddingRight);
      }
      layers.push([id,...ink,group,'type',n.textContent,parseFloat(s.fontSize),
        color(s.color),Number(s.fontWeight),s.textAlign]);
      if(key)layers.at(-1).push(style);
    }else if(n.matches('img')){
      layers.push([n.closest('button')?.id||id,...bounds,group,'icon',n.src.split('/').pop().split('.')[0]]);
    }else if(n.matches('button')||s.backgroundColor!=='rgba(0, 0, 0, 0)'){
      const fill=n.matches('.Equals')?'83 181 235':s.backgroundColor==='rgba(0, 0, 0, 0)'?'':color(s.backgroundColor);
      layers.push([id,...bounds,group,n.matches('button')?'key':'box',fill]);
      if(key===n)layers.at(-1).push(style);
    }
  }
  return {boxes,layers,title:el('mode_title').textContent};
}

async function bake() {
  const page = await render();
  const data = await import('../../panorama/layout-data.js');
  const { UNIT_CATEGORIES,CONVERTER_MODE_TO_CATEGORY,OFFLINE_CURRENCY_UPDATED_AT } = await import('../../../scripts/config.js');
  const catalog=JSON.parse(require('node:child_process').execFileSync('node',
    [require.resolve('./languages.mjs')], {maxBuffer:8*1024*1024}));
  const layouts = {}, units={};
  for(const [mode,category] of Object.entries(CONVERTER_MODE_TO_CATEGORY)){
    if(mode==='currency'){
      units[mode]=catalog.currencies.map(c=>[c.name,true,c.unitsPerUsd,c.type==='crypto',c.code,c.symbol]);
      continue;
    }
    units[mode]=UNIT_CATEGORIES[category].map(unit=>{
      const offset=unit.toBase(0), scale=unit.toBase(1)-offset;
      if(!Number.isFinite(scale)||!scale||!Number.isFinite(offset))throw Error('Unsupported unit '+unit.name);
      // Preserve the order of the shared conversion. Division by a rate
      // and multiplication by its rounded reciprocal can differ by one ulp.
      const divides=mode==='volume'&&scale===0.001;
      return [unit.name,divides,divides?unit.fromBase(1):scale,false,unit.symbol,''];
    });
  }
  const states=Object.fromEntries(data.modes.map(name=>[name,['navigation','mode_'+name]]));
  Object.assign(states,{
    standard:[], menu:['navigation','mode_settings','settings_achievements','settings_back','navigation'],
    achievements:['navigation','mode_settings','settings_achievements','settings_back','navigation','mode_achievements'],
    date_modes:[...states.date,'date_mode_toggle'],
    date_shift:[...states.date,'date_mode_toggle','date_mode_shift'],
    date_sub:[...states.date,'date_mode_toggle','date_mode_shift','date_mode_subtract'],
    calendar:[...states.date,'date_edit_from'],
    editor:[...states.date,'date_edit_from','calendar_enter_date'],
    editor_invalid:[...states.date,'date_edit_from','calendar_enter_date','editor_clear','editor_save'],
    document:[...states.settings,'settings_link_license'],
    picker:[...states.currency,'unit_from','picker_search_toggle'],
    themes:[...states.settings,'settings_theme'],
    theme_keyboard:[...states.settings,'settings_theme','picker_search_toggle'],
    language_keyboard:[...states.settings,'settings_language','picker_search_toggle'],
    settings_prefs:[...states.settings,'settings_toggle_about'],
    settings_about:[...states.settings,'settings_toggle_preferences'],
    settings_closed:[...states.settings,'settings_toggle_preferences','settings_toggle_about'],
    scientific_shift:[...states.scientific,'scientific_key_0'],
    science_trig:[...states.scientific,'science_2'],
    science_hyp:[...states.scientific,'science_2','science_hyp'],
    science_inv:[...states.scientific,'science_2','science_shift'],
    science_inv_hyp:[...states.scientific,'science_2','science_shift','science_hyp'],
    science_func:[...states.scientific,'science_3'],
    programmer_ops:[...states.programmer,'programmer_bitwise'],
    programmer_shift:[...states.programmer,'programmer_shift'],
    programmer_bits:[...states.programmer,'programmer_bits_open'],
    programmer_bits_short:[...states.programmer,'programmer_bits_open','programmer_word'],
    graph_trig:[...states.graphing,'graph_group_trig'],
    graph_hyp:[...states.graphing,'graph_group_trig','graph_hyp'],
    graph_function:[...states.graphing,'graph_group_function'],
    graph_inequality:[...states.graphing,'graph_group_inequality'],
    graph_options:[...states.graphing,'graph_options'],
    graph_themes:[...states.graphing,'graph_options','graph_theme'],
  });
  const keyMap={};
  for (const [mode,rows] of Object.entries({...data.keys,converter:data.converterKeypad,currency:data.currencyKeypad,graph:data.graphKeypad})) {
    rows.flat().forEach((b,i)=>{if(b)keyMap[mode+'_key_'+i]=[b.action,b.value||''];});
  }
  for(const [name,steps] of Object.entries(states)){
    await page.loadFile(path.join(work,'hud/index.html'));
    await page.executeJavaScript('document.fonts.ready.then(()=>true)');
    layouts[name]=await page.executeJavaScript('('+layout.toString()+')('+JSON.stringify(name)+','+JSON.stringify(steps)+')');
  }
  const { getSupportedLanguages } = await import('../../../scripts/i18n.js');
  const { getSettingsLanguageOptions } = await import('../../../scripts/Views/Settings.js');
  const languages=getSettingsLanguageOptions('en').filter(l=>getSupportedLanguages().some(o=>o.value===l.value));
  const themes=[{id:'system',label:'System'},...require('../../../assets/themes/data/index.json').themes];
  const palettes=await page.executeJavaScript('('+readThemes.toString()+')('+JSON.stringify(themes)+')');
  themes.forEach((theme,index)=>theme.palette=palettes[index]);
  const { mathData } = await import('./math-data.mjs');
  const { elementary, sineProfiles, factorials, quadrants } = mathData();
  // Start the Settings measurements outside the last captured modal.
  await page.loadFile(path.join(work,'hud/index.html'));
  await page.executeJavaScript('document.fonts.ready.then(()=>true)');
  const locales=await require('./locales.cjs').languagesForGame(page,languages,data.modes,units,OFFLINE_CURRENCY_UPDATED_AT,catalog);
  fs.writeFileSync(path.join(dir,'locales.json'),JSON.stringify(locales));
  fs.writeFileSync(path.join(dir,'fonts.json'),JSON.stringify(await require('./fonts.cjs')(page,layouts)));
  const science=data.scienceMenu.map(row=>row.map(item=>item[1]));
  const {graphTraceZones,graphListSize,graphColors,graphColumns,graphRows,pickerRows,
    graphVectorLayers,graphVectorSegments}=data;
  const {achievements,achievementSets,achievementFilters,achievementIcons}=data;
  fs.writeFileSync(path.join(dir,'controls.json'),JSON.stringify({layouts,keyMap,units,science,languages,
    achievements,achievementSets,achievementFilters,achievementIcons,
    themes,elementary,sineProfiles,factorials,quadrants,graphColors,graphTraceZones,graphListSize,graphColumns,
    graphRows,pickerRows,graphVectorLayers,graphVectorSegments,rateStamp:OFFLINE_CURRENCY_UPDATED_AT}));
  console.log('Captured',Object.keys(layouts).length,'layouts.');
}
bake().then(()=>app.quit()).catch(err=>{console.error(err);app.exit(1)});
