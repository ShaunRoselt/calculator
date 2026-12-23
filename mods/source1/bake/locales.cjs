// Draw complete runs in Chromium, preserving shaping and bidi order even
// though the game VM has no Unicode font or text shaping API.
function rasterize(strings) {
  const canvas=document.createElement('canvas');
  canvas.height=24;
  const ctx=canvas.getContext('2d');
  return strings.map(text=>{
    ctx.font='16px Selawik, sans-serif';
    // Retain fractional advances. Rounding every digit independently
    // adds several pixels to a full date or translated History entry.
    const width=Math.min(1792,Math.round(ctx.measureText(text).width*64)/64+4);
    canvas.width=Math.ceil(width/16)*16;
    ctx.font='16px Selawik, sans-serif';
    ctx.fillStyle='white';
    ctx.textAlign='left';
    ctx.fillText(text,2,18,width-4);
    return [width,canvas.toDataURL('image/png').split(',')[1]];
  });
}

// A scaled 16px advance misses font fallback and hinting at 13px,
// especially for Arabic scripts. Measure the actual styled control.
function measureRepeatLabels(translations) {
  const sample=document.querySelector('#settings_repeat_label').cloneNode(false);
  sample.removeAttribute('id');
  sample.style.cssText='position:absolute;width:max-content';
  document.querySelector('.CalculatorRoot').append(sample);
  try {
    return translations.map(text=>{
      sample.textContent=text;
      return Math.round(sample.getBoundingClientRect().width);
    });
  } finally {
    sample.remove();
  }
}

// The positions of adjacent menus depend on shaped text, icon spacing
// and the width limits in the graph editor. Measure those as one row.
function measureToolbars(translations) {
  const results=translations.map(()=>({}));
  for(const [mode,selector] of [['scientific','.ScientificOperatorToolbar'],
    ['programmer','.ScientificOperatorToolbar'],['graphing','.GraphGroupToolbar']]){
    calculator.press('navigation');
    calculator.press('mode_'+mode);
    const buttons=[...document.querySelectorAll(selector+' .GlyphLabel')].filter(b=>b.clientWidth);
    if(buttons.length!==(mode==='graphing'?3:2))throw Error('Missing toolbar for '+mode);
    const row=buttons.map(button=>[button,button.querySelector('img'),button.querySelector('label')]);
    for(const [i,words] of translations.entries()){
      for(const [,,label] of row){
        if(!words[label.id])throw Error('Missing '+label.id+' in language '+i);
        label.textContent=words[label.id];
      }
      for(const [button,icon,label] of row){
        const bounds=button.getBoundingClientRect(),text=label.getBoundingClientRect();
        if(bounds.right>innerWidth || !text.width)throw Error('Toolbar overflow at '+button.id+' in language '+i);
        results[i][button.id]=[Math.round(bounds.left),Math.round(bounds.right),Math.round(icon.getBoundingClientRect().left)];
        results[i][label.id]=[Math.round(text.left),Math.round(text.right)];
      }
    }
  }
  return results;
}

// Read the actual line breaks after the shared HUD has reserved space for
// its scrollbar. A fixed character count changes both wrapping and page size.
function measureDocuments(names) {
  calculator.press('navigation');
  calculator.press('mode_settings');
  const result = {};
  const range = document.createRange();
  for (const name of names) {
    calculator.press('settings_link_' + name);
    const body = document.querySelector('#settings_document .DocumentLines');
    body.scrollTop = 0;
    const lines = [];
    for (const node of body.children) {
      if (!node.clientHeight) continue;
      const text = node.textContent;
      let row = '', top, offset = 0;
      for (const c of text) {
        range.setStart(node.firstChild, offset);
        offset += c.length;
        range.setEnd(node.firstChild, offset);
        const y = range.getBoundingClientRect().top;
        if (row && y !== top) {
          lines.push(row.trim());
          row = '';
        }
        top = y;
        row += c;
      }
      lines.push(row.trim());
    }
    // Empty paragraphs use a nonbreaking space and occupy one line too.
    if (!lines.length || body.clientHeight !== 618 ||
        body.scrollHeight !== Math.max(body.clientHeight, lines.length * 19)) {
      throw Error('Unexpected Settings document layout for ' + name +
        ' at ' + body.clientHeight + '/' + body.scrollHeight + 'px with ' + lines.length + ' lines');
    }
    result[name] = lines;
    calculator.press('document_close');
  }
  return result;
}

const phrases = {
  date_difference:'date.results.difference',date_same:'date.results.sameDates',date_shift:'date.results.date',
  converter_reference_label:'converter.aboutEqualTo',currency_crypto_label:'converter.currency.includeCryptocurrencies',
  currency_status:'converter.currency.status.mockNote',
  science_2_label:'calculator.scientific.trigonometry',science_3_label:'calculator.scientific.function',
  programmer_bitwise_label:'programmer.bitwise',programmer_shift_label:'programmer.bitShift',
  graph_options_title:'graph.options',graph_group_trig_label:'graph.groups.trigonometry',
  graph_group_function_label:'graph.groups.function',graph_group_inequality_label:'graph.groups.inequalities',
  graph_theme_label:'graph.theme',graph_picker_title:'graph.theme',graph_empty:'graph.enterExpression',
  graph_solid:'graph.lineStyle.solid',graph_dash:'graph.lineStyle.dash',graph_dot:'graph.lineStyle.dot',
  graph_matchAppTheme:'graph.matchAppTheme',no_matches:'landingPage.menus.noMatches',
  moduloZero:'errors.cannotModuloByZero',invalidOperation:'errors.invalidProgrammerOperation',
  invalid:'errors.invalidInput',overflow:'errors.overflow',divide:'errors.cannotDivideByZero',
  search_currency:'converter.currency.search',search_themes:'settings.appearance.searchThemes',
  search_language:'settings.language.search',
  collection_history_label:'history.title',collection_memory_label:'memory.title',
  history_empty:'history.empty',memory_empty:'memory.empty',
  settings_preferences_title:'settings.preferences.group',settings_preferences_description:'settings.preferences.description',
  settings_about_heading:'settings.about.group',settings_theme_title:'settings.appearance.themeTitle',
  settings_theme_description:'settings.appearance.themeDescription',settings_language_title:'settings.language.title',
  settings_language_description:'settings.language.description',settings_repeat_title:'settings.calculation.repeatEqualsTitle',
  settings_repeat_description:'settings.calculation.repeatEqualsDescription',settings_link_readme_label:'settings.links.readme',
  settings_link_release_label:'settings.links.releaseNotes',settings_link_license_label:'settings.links.license',
  settings_link_feedback_label:'settings.feedback',enabled:'settings.calculation.enabled',disabled:'settings.calculation.disabled',
  system:'settings.appearance.system',date_field_from:'date.from',date_field_to:'date.to',
  date_mode_add_label:'date.add',date_mode_subtract_label:'date.subtract',date_field_years:'date.years',
  date_field_months:'date.months',date_field_days:'date.days',date_mode_difference_label:'date.mode.difference',
  date_mode_shift_label:'date.mode.shift',
};
async function languagesForGame(page,languages,modes,units,rateStamp,{options,calendars}){
  for(const key of ['domain','range','xIntercept','yIntercept','minima','maxima','inflectionPoints',
    'verticalAsymptotes','horizontalAsymptotes','obliqueAsymptotes','parity','period','monotonicity',
    'analysisNotSupported','analysisCouldNotBePerformed','variableIsNotX',
    'xInterceptNone','yInterceptNone','minimaNone','maximaNone','inflectionNone',
    'verticalAsymptotesNone','horizontalAsymptotesNone','obliqueAsymptotesNone','parityUnknown',
    'parityOdd','parityEven','parityNeither','monotonicityConstant','monotonicityIncreasing',
    'monotonicityDecreasing','monotonicityError','featureTooComplexPlural','periodicityNotPeriodic'])phrases['analysis_'+key]='graph.analysis.'+key;
  for(const key of ['xMin','xMax','yMin','yMax','lineThickness','backToFunctionList'])
    phrases['graph_'+key]='graph.'+key;
  const english=require('../../../assets/i18n/en.json');
  const indices=new Map(languages.map((item,i)=>[item.value,i]));
  const strings=new Map();
  const ref=str=>{
    if(!strings.has(str))strings.set(str,strings.size);
    return strings.get(str);
  };
  const lookup=(obj,key)=>key.split('.').reduce((value,k)=>value?.[k],obj);
  for(const mode of modes)phrases['mode_'+mode+'_label']='modes.'+mode+'.label';
  const {dateTemplates,compileDateLayouts,measureDates,joinMonthSuffix}=require('./date-layout.cjs');
  const bidi=[];
  const tables=languages.map(({value,label,searchText})=>{
    const source=require('../../../assets/i18n/'+value+'.json');
    const t=key=>lookup(source,key)??lookup(english,key);
    const table={};
    for(const [id,key] of Object.entries(phrases)){
      if(typeof t(key)==='string'){
        const dropdown=/^(science_[23]|programmer_(bitwise|shift)|graph_(theme|group_.*))_label$/.test(id);
        table[id]=ref(t(key)+(dropdown?' ▾':''));
      }
    }
    for(const key of ['calculator','converter']){
      table['navigation_group_'+key]=ref(t('navigation.groups.'+key).toUpperCase());
    }
    table.currency_timestamp=ref(t('converter.currency.updated').replace('{timestamp}',rateStamp));
    table.currency_kind=ref(t('converter.currency.cryptocurrency'));
    const labels={};
    for(const [mode,rows] of Object.entries(units)){
      const names=mode==='currency'?source.currencies?.names:source.units?.labels;
      labels[mode]=rows.map(([name])=>ref(names?.[name]||name));
    }
    const {digits,styles:sourceStyles,rtl,calendar:system,starts,minus}=calendars[value];
    const styles={...sourceStyles,long:joinMonthSuffix(sourceStyles.long)};
    // Strings refer to dynamic fields. Integers index complete, shaped runs.
    const calendar={digits:digits.map(ref),counts:Array.from('0123456789',ref),rtl,system,patterns:{},months:{},weekday:styles.weekday.weekdays.map(ref)};
    if(starts)Object.assign(calendar,{starts,minus:ref(minus)});
    for(const [kind,style] of Object.entries(styles)){
      calendar.months[kind]=style.months.map(ref);
      const pattern=style.pattern.map(({type,value})=>type==='literal'?ref(value):type);
      calendar.patterns[kind]=pattern;
    }
    // The calculator's result adds a comma after the weekday and spaces
    // between the other date fields regardless of local date punctuation.
    const fields=styles.weekday.pattern.map(p=>p.type).filter(t=>t!=='literal'&&t!=='weekday');
    calendar.patterns.result=['weekday',ref(', '),fields[0],ref(' '),fields[1],ref(' '),fields[2]];
    const template=text=>text.split(/(\{\w+\})/).filter(Boolean)
      .map(piece=>piece.startsWith('{')?piece.slice(1,-1):ref(piece));
    if(rtl)bidi.push({calendar,rows:dateTemplates(styles,t)});
    for(const key of ['differenceBetween','addTo','subtractFrom']){
      calendar.patterns[key]=template(t('date.history.'+key));
    }
    for(const unit of ['day','week','month','year']){
      for(const plural of ['one','other']){
        calendar.patterns[unit+'_'+plural]=template(t('date.duration.'+unit+'.'+plural));
      }
    }
    for(const key of ['from','to'])table['editor_'+key]=ref(t('date.'+key)+' (YYYYMMDD)');
    calendar.comma=ref(', ');
    calendar.open=ref(' (');
    calendar.close=ref(')');
    table.settings_link_source_label=ref(['prefix','link','suffix'].map(k=>t('settings.contribute.'+k)).join(' '));
    const menu=options[value].filter(item=>indices.has(item.value));
    const selected=menu.find(item=>item.value===value)?.label??label;
    table.settings_language_label=ref(selected);
    const byLanguage=menu.map(item=>[indices.get(item.value),ref(item.label)]);
    // The chamber has an A-Z keyboard. Keep the searchable Latin form
    // separate from the shaped text, which retains the original accents.
    const latin=text=>text.toLowerCase().normalize('NFKD').replace(/[^\x20-\x7e]/g,'').trim();
    const currencySearch=units.currency.map(([name,,,crypto])=>{
      const label=latin(source.currencies?.names?.[name]||name);
      return ((label===latin(name)?'':label)+(crypto?' '+latin(t('converter.currency.cryptocurrency')):'')).trim();
    });
    return [value,latin(searchText),table,labels,selected,calendar,byLanguage,currencySearch,latin(t('graph.matchAppTheme'))];
  });
  await compileDateLayouts(page,bidi,ref);
  // The document viewer shares the text atlas with translated labels.
  // One sprite per line keeps long pages within the viewmodel budget.
  const {documents:source}=await import('../../panorama/documents.js');
  const names=JSON.stringify(Object.keys(source));
  const documents=await page.executeJavaScript('('+measureDocuments.toString()+')('+names+')');
  const plain=lines=>lines.join(' ').replace(/\s+/g,' ').trim();
  for(const [name,lines] of Object.entries(documents)){
    if(plain(lines)!==plain(source[name]))throw Error('Incomplete Settings document: '+name);
    documents[name]=lines.map(line=>line?ref(line):null);
  }
  const images=[];
  const labels=[...strings.keys()];
  const dateWidths=await measureDates(page,tables,labels);
  const statuses=tables.map(([, ,table])=>[labels[table.enabled],labels[table.disabled]]);
  const widths=await page.executeJavaScript('('+measureRepeatLabels.toString()+')('+JSON.stringify(statuses.flat())+')');
  const toolbarLabels=tables.map(([, ,table])=>Object.fromEntries(Object.entries(table)
    .filter(([id])=>/^(science_[23]|programmer_(bitwise|shift)|graph_group_.*)_label$/.test(id))
    .map(([id,index])=>[id,labels[index]])));
  const bars=await page.executeJavaScript('('+measureToolbars.toString()+')('+JSON.stringify(toolbarLabels)+')');
  tables.forEach((table,i)=>table.push(widths.slice(2*i,2*i+2),bars[i]));
  for(let i=0;i<labels.length;i+=200){
    const group=JSON.stringify(labels.slice(i,i+200));
    images.push(...await page.executeJavaScript('('+rasterize.toString()+')('+group+')'));
  }
  return {tables,images,documents,dateWidths};
}
module.exports={languagesForGame};
