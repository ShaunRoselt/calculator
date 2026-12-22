mode <- "standard"
page <- "standard"
sessions <- {}
undoList <- []
redoList <- []
s <- null
repeatEquals <- true
// Both keypads and the command sheet edit the same numeric text. Round
// only when using the operand, never while the user is still entering it.
numberEntryLength <- 128
function fitsNumber(text){
    return text.len()<=numberEntryLength+(starts(text,"-") || starts(text,"+")?1:0)
}
previousMode <- "standard"
choice <- 0
radices <- {DEC=10,HEX=16,OCT=8,BIN=2}

function freshState(){
    return {value="0", pending="", left="0", last="", rhs="", expr="", reset=true,
        history=[], memory=[], tab="history", offset=0, error="", shift=false, hyp=false,
        angle="DEG", fe=false, radix="DEC", width=64, stack=[], tight={}, readout="", done=false, percent=false,
        field=0, other="", fromCalculated=false, crypto=true, graphTheme=0, from=0, to=1, a=referenceDate, b=referenceDate, baseDate=referenceDate, years="0", months="0", days="0", shiftDate=false, subtract=false,
        bounds=defaultBounds(),trace=false,traceX=null,graphOptions=false,panel="",bitsOpen=false,bitScroll=0,
        lines=[newLine(0)],graphTop=0,active=0,style=-1,cursor=0,graphAngle="RAD",thickness=2,analysis=false}
}
function snapshot(state=null){
    if(state==null)state=s
    local save=clone state
    save.history=clone state.history
    save.memory=clone state.memory
    save.stack=clone state.stack
    save.tight=clone state.tight
    save.bounds=clone state.bounds
    save.lines=[]
    foreach(row in state.lines)save.lines.append(clone row)
    return save
}
// A drawer or a command sheet can cover a view without changing its keys.
// Mode changes restore each calculator's own selection and open controls.
function modePage(){
    if(s.panel!="")return s.panel
    if(mode=="scientific" && s.shift)return "scientific_shift"
    if(mode=="programmer" && s.bitsOpen)return "programmer_bits"
    if(mode=="graphing" && s.graphOptions)return "graph_options"
    return mode
}
function closePanel(){
    if(s.panel!="")s.panel=""
    else if(page=="graph_options")s.graphOptions=false
    page=modePage()
}
function resetUnits(){
    s.value=mode=="currency"?"0":"1"
    s.field=0;s.from=0;s.to=1;s.reset=false;s.error="";s.readout="";s.fromCalculated=false
    if(mode=="currency"){
        foreach(i,unit in units.currency){
            if(unit[4]=="USD")s.from=i
            if(unit[4]=="EUR")s.to=i
        }
    }
    s.other=converterValue()
}
function activate(name){
    local changed=name!=mode || !(name in sessions)
    if(name=="settings" || name=="achievements"){
        if(mode!="settings" && mode!="achievements")previousMode=mode
        if(name=="achievements")awardTop=0
    }else awardCollect("modes",name)
    mode=name
    if(!(mode in sessions))sessions[mode] <- {state=freshState()}
    s=sessions[mode].state
    s.tab="history";s.offset=0
    page=modePage()
    if(changed && mode in units)resetUnits()
}
// Store only the changed mode. The timeline itself spans modes, so a
// navigation click or opening a picker does not consume an undo step.
function differs(a,b){
    if(typeof a!=typeof b)return true
    if(typeof a=="array" || typeof a=="table"){
        if(a.len()!=b.len())return true
        foreach(k,v in a)if((typeof b=="table" && !(k in b)) || differs(v,b[k]))return true
        return false
    }
    return a!=b
}
function rememberChange(name,before){
    if(name!=mode || !canPaste())return
    foreach(k,v in before){
        if(k=="offset" || k=="graphTop" || k=="tab" || k=="style" || k=="bitScroll")continue
        if(differs(v,s[k])){
            undoList.append([mode,before,mode])
            if(undoList.len()>100)undoList.remove(0)
            redoList=[]
            return
        }
    }
}
function restore(back){
    local a=back?undoList:redoList,b=back?redoList:undoList
    if(!canPaste() || !a.len())return
    if(back)awardAdd("undos")
    else awardHit(75)
    local item=a.pop()
    // The changed calculator and the view before Undo can be different.
    // Redo must restore both, even with an intervening mode change.
    local changed=sessions[item[0]]
    b.append([item[0],snapshot(changed.state),mode])
    changed.state=item[1]
    activate(item[2])
}
function record(title,value,restoreData=null,translation=null,expression=null){
    awardResult(title)
    if(s.history.len()){
        local previous=s.history[0]
        // The shared calculator compares expressions before formatting.
        // A typed * and the repeat operator × look identical in History.
        local previousText=mode=="scientific" && previous.len()>3?previous[3]:previous[0]
        if(previousText==(expression==null?title:expression) && previous[1]==value && (mode!="programmer" || previous[2]==s.value) &&
            (restoreData==null || !differs(previous[3],translation)))return false
    }
    if(s.history.len()>=60)s.history.pop()
    local row=[title,value]
    if(restoreData!=null){row.append(restoreData);row.append(translation)}
    if(mode=="programmer" || mode=="standard" || mode=="scientific")row.append(s.value)
    if(expression!=null && expression!=title)row.append(expression)
    s.history.insert(0,row)
    s.offset=0
    return true
}
function setValue(v){
    s.readout=""
    s.value=v
    s.reset=true
    s.error=""
}
function clearAll(){
    s.left="0";s.pending="";s.last="";s.expr="";s.stack=[];s.tight={};s.done=false;s.percent=false
    setValue("0")
}
function combine(a,op,b){
    if(mode=="standard" && op=="/" && b=="0")awardHit(96)
    if(mode=="programmer")return programmer(a,op,b,s.width)
    if(mode=="standard")return scientificBinary(a,op,b)
    return calculate(a,op,b)
}
function precedence(op){
    if(op=="^" || op=="root" || op=="logbase")return 3
    if(op=="*" || op=="/" || op=="mod")return 2
    return 1
}
function operand(){
    if(mode!="standard")return s.value
    local v=binaryRound(s.value)
    if(!s.percent)return v
    if(s.pending=="+" || s.pending=="-")v=combine(s.left,"*",v)
    return combine(v,"/","100")
}
function finish(equals){
    local value=operand()
    if(s.pending==""){
        if(!equals || !repeatEquals || !s.done || s.last=="")return
        s.left=value;s.pending=s.last;value=s.rhs
    }
    local op=s.pending
    local left=mode=="programmer"?progString(s.left,s.radix):formatted(displayDigits(s.left))
    local right=mode=="programmer"?progString(value,s.radix):s.percent?formatted(displayDigits(binaryRound(s.value)))+"%":formatted(displayDigits(value))
    s.expr=left+" "+opText(op)+" "+right+(mode=="programmer"?" =":"")
    s.last=op;s.rhs=value
    setValue(combine(s.left,op,value))
    s.pending="";s.percent=false;s.done=equals
    if(equals)record(s.expr,primaryDisplay())
}
function operate(op){
    if(s.pending!="" && (!s.reset || s.percent || s.done))finish(false)
    s.left=mode=="standard"?binaryRound(s.value):s.value
    local number=mode=="programmer"?progValue(s.radix):formatted(displayDigits(s.left))
    if(mode=="standard" && s.reset && s.readout=="")s.readout=number
    s.reset=true;s.pending=op;s.last="";s.done=false;s.percent=false
    s.expr=number+" "+opText(op)
}
function progValue(radix){return progString(s.value,radix)}
function progString(value,radix){
    local raw=radix=="DEC"?mag(value):encode(mag(value),radices[radix])
    return (sign(value)?"-":"")+grouped(raw,radix=="HEX" || radix=="BIN"?4:3)
}
function numeric(action,v){
    local previous=s.expr
    try{evaluateKey(action,v)}catch(err){
        clearAll()
        s.expr=previous
        s.error=err.tostring()
    }
}
function evaluateKey(action,v) {
    if(s.error!="")clearAll()
    if(mode=="scientific"){scientificInput(action,v);return}
    if(mode=="standard" && !s.reset && s.readout!="" && editPastedNumber(action,v))return
    if(action=="digit" || action=="decimal"){
        if(mode=="programmer" && (digits.find(v)==null || digits.find(v)>=radices[s.radix]))return
        s.readout=""
        if(s.reset){
            if(s.pending==""){s.last="";if(mode!="programmer")s.expr=""}
            s.value="0";s.reset=false;s.percent=false;s.done=false
        }
        if(mode=="programmer"){
            local radix=radices[s.radix], d=digits.find(v)
            if(d==null || d>=radix)return
            local n=times(mag(s.value),radix,d)
            s.value=signed(bitsOf(sign(s.value)?negate(n):n,s.width))
        }else if(action=="decimal"){
            if(s.value.find(".")==null && fitsNumber(s.value+"."))s.value+="."
        }else if(fitsNumber(s.value+v)){
            s.value=s.value=="0"?v:s.value+v
        }
    }else if(action=="backspace"){
        if(s.reset)return
        if(mode=="programmer"){
            local raw=primaryDisplay()
            s.readout=raw.len()>1?cut(raw):"0"
            if(s.readout=="-")s.readout="0"
            local digitsOnly="",text=mag(s.readout)
            foreach(i,c in text)if(c!=32)digitsOnly+=text.slice(i,i+1)
            s.value=(sign(s.readout)?"-":"")+decode(digitsOnly,radices[s.radix])
            return
        }
        local text=s.value
        text=cut(text)
        if(text=="" || text=="-" || text=="-0")text="0"
        s.value=text
    }else if(action=="clear-entry" || action=="clear"){
        if(mode=="programmer" && s.pending=="")s.expr=""
        s.done=false;s.percent=false;s.last="";setValue("0");s.reset=false
    }else if(action=="clear-all")clearAll()
    else if(action=="negate" || action=="toggle-sign"){
        s.readout=""
        if(s.done && s.pending==""){s.expr="";s.last=""}
        s.value=mode=="programmer"?signed(bitsOf(negate(s.value),s.width)):negate(s.value);s.percent=false
    }
    else if(action=="constant")setValue(v=="pi"?"3.14159265358979":"2.71828182845905")
    else if(action=="operator")operate(v)
    else if(action=="equals")finish(true)
    else if(action=="percent" && s.pending!=""){
        awardHit(55)
        s.percent=true;s.reset=true;s.done=false;s.last=""
        s.expr=formatted(displayDigits(s.left))+" "+opText(s.pending)+" "+formatted(displayDigits(binaryRound(s.value)))+"%"
    }else if(action=="standard-unary"){
        local current=binaryRound(s.value)
        s.expr=unaryText(v,displayDigits(current))
        local result=binaryRound(unary(v,current,s.angle))
        awardUnary(v,current)
        // In the shared calculator only a standalone unary result becomes
        // the accumulator. A pending operator reads the displayed number.
        setValue(s.pending==""?result:displayDigits(result))
        s.last="";s.done=true;s.percent=false
        record(s.expr,primaryDisplay())
    }
}
function recallValue(value){
    s.last="";s.percent=false
    if(mode=="programmer")value=signed(bitsOf(value,s.width))
    if(mode=="standard" && s.pending=="")s.expr=""
    setValue(value);s.done=true
    if(mode=="scientific"){
        local stack=s.stack
        if(stack.len() && !isOperator(stack[stack.len()-1])){
            local depth=0
            do{
                local token=stack.pop()
                if(token==")")depth++
                if(token=="(")depth--
            }while(depth>0 && stack.len())
        }
        s.done=!stack.len()
        appendOperand(stack,value)
        s.expr=expressionText()
        if(s.done)s.stack=[]
    }
}
// The decimal memory list stores formatNumber's digits. Programmer memory
// holds a signed integer and applies the active word size only on recall.
function adjustMemory(index,subtract){
    if(s.error!="" || index>=s.memory.len())return
    local old=s.memory[index],op=subtract?"-":"+"
    if(mode=="programmer")s.memory[index]=basic(old,op,s.value)
    else s.memory[index]=displayDigits(binaryRound(basic(binaryRound(old),op,binaryRound(s.value))))
}
function memoryKey(i){
    if(i==0){if(s.memory.len())awardHit(73);s.memory=[]}
    else if(s.error!="")return
    else if(i==1){if(s.memory.len()){awardHit(79);recallValue(s.memory[0])}}
    else if(i==4){
        awardAdd("stores")
        s.memory.insert(0,mode=="programmer"?s.value:displayDigits(binaryRound(s.value)))
        if(s.memory.len()>20)s.memory.pop()
    }
    else {
        if(!s.memory.len())s.memory.append("0")
        adjustMemory(0,i==3)
    }
    s.offset=0
}
// Standard and the converters round each arithmetic operation to binary64.
// Preserve the exact value here. Only shorten it when formatting a field.
function binaryRound(v){
    if(v.find(".")==null && v.len()<=15)return v
    return operandDecimal(v,true)
}
function unitScale(v,factor,divide){
    if(factor=="1" || v=="0")return v
    // Two binary64 operands have at most 53 significand bits each.
    // Keep enough decimal places to distinguish a quotient near a midpoint.
    local result=divide?binaryQuotient(v,factor):basic(v,"*",factor)
    return binaryRound(result)
}
function convertUnits(value,a,b){
    local v=binaryRound(value)
    if(mode=="temperature"){
        local zero=unitConstants.kelvinOffset
        if(a[4]=="°F")v=unitScale(unitScale(binaryRound(sub(v,"32")),"5",false),"9",true)
        else if(a[4]=="K")v=binaryRound(sub(v,zero))
        if(b[4]=="°F")v=binaryRound(add(unitScale(unitScale(v,"9",false),"5",true),"32"))
        else if(b[4]=="K")v=binaryRound(add(v,zero))
        return v
    }
    if(mode=="angle" && a[4]=="rad")v=unitScale(unitScale(v,"180",false),unitConstants.pi,true)
    else v=unitScale(v,a[2],a[1])
    if(mode=="angle" && b[4]=="rad")return unitScale(unitScale(v,unitConstants.pi,false),"180",true)
    return unitScale(v,b[2],!b[1])
}
function displayDigits(v){
    if(starts(mag(v),"0.000000") || (v.len()>15 && v.find(".")==null))return operandDecimal(v)
    return significant(v)
}
function converterValue(){
    local rows=units[mode], a=rows[s.from], b=rows[s.to]
    return displayDigits(s.field==1?convertUnits(s.value,b,a):convertUnits(s.value,a,b))
}
function recordConversion(source=null){
    local rows=units[mode],id=mode=="currency"?4:0
    // Changing a unit recalculates from that side, independently of the
    // keypad's active field. History restores the active field as well.
    if(source==null)source=s.field
    if(source==s.field)s.other=converterValue()
    else s.value=displayDigits(convertUnits(s.other,rows[source?s.to:s.from],rows[source?s.from:s.to]))
    s.fromCalculated=source==1
    local left=amount(0),right=amount(1)
    local saved=[s.from,s.to,s.field,s.value,left,right,s.crypto,s.fromCalculated]
    local translated=null
    if(mode!="currency" && locales[language][0]!="en"){
        local names=locales[language][3][mode]
        translated=[names[s.from],names[s.to],locales[language][5].rtl]
    }
    record(left+" "+rows[s.from][id],right+" "+rows[s.to][id],saved,translated)
}
function convert(id){
    if(id=="value_from" || id=="value_to"){
        local field=id=="value_from"?0:1
        if(field!=s.field){local old=s.value;s.value=s.other;s.other=old;s.field=field;s.reset=false}
    }else if(id=="unit_from" || id=="unit_to"){
        choice=id=="unit_from"?0:1
        openPicker("units")
    }else if(id=="currency_crypto"){
        s.crypto=!s.crypto
        if(!s.crypto){
            if(units.currency[s.from][3])s.from=0
            if(units.currency[s.to][3])s.to=1
        }
        recordConversion()
    }else if(id in keys){
        local key=keys[id]
        s.reset=false
        numeric(key[0],key[1])
        recordConversion()
    }
}
function sciencePanel(){
    return s.hyp?(s.shift?"science_inv_hyp":"science_hyp"):(s.shift?"science_inv":"science_trig")
}
function clearCaption(){return s.error=="" && s.expr=="" && primaryDisplay()=="0"?"C":"CE"}
function scienceKey(id){
    awardCollect("angles",s.angle)
    local trig=s.panel!="" && s.panel!="science_func"
    if(id=="science_2" || id=="science_3"){
        local closing=id=="science_2"?trig:s.panel=="science_func"
        if(id=="science_3" || closing)s.hyp=false
        s.panel=closing?"":id=="science_2"?sciencePanel():"science_func"
        page=modePage()
        return
    }
    if(id=="scientific_key_0" || id=="science_shift" || id=="science_hyp"){
        if(id=="science_hyp")s.hyp=!s.hyp
        else s.shift=!s.shift
        if(trig)s.panel=sciencePanel()
        page=modePage()
        return
    }
    local functions=s.panel=="science_func"
    s.panel=""
    if(id=="science_0"){
        s.angle=s.angle=="DEG"?"RAD":s.angle=="RAD"?"GRAD":"DEG"
        awardCollect("angles",s.angle)
    }
    else if(id=="science_1"){s.readout="";s.fe=!s.fe}
    else if(id=="scientific_key_3"){
        if(clearCaption()=="C"){s.shift=false;s.hyp=false}
        clearAll();s.fe=false
    }
    else if(starts(id,"science_option_")){
        local row=functions?4:(s.shift?1:0)+(s.hyp?2:0)
        local op=science[row][id.slice(15).tointeger()]
        numeric("scientific-unary",op)
    }else if(id in keys){
        local k=keys[id]
        local index=id.slice(15).tointeger()
        if(s.shift && index%5==0)k=[index==15 || index==25?"operator":"scientific-unary",
            ["","cube","cbrt","root","pow2","logbase","powe"][index/5]]
        numeric(k[0],k[1])
    }
    page=modePage()
}
function programKey(id){
    awardCollect("sizes",s.width)
    if(starts(id,"base_") || id=="programmer_word" || starts(id,"bit_"))s.readout=""
    if(starts(id,"base_"))s.radix=id.slice(5)
    else if(id=="programmer_word"){
        s.bitScroll=0
        s.width=s.width==8?64:s.width/2
        awardCollect("sizes",s.width)
        s.value=signed(bitsOf(s.value,s.width))
        s.left=signed(bitsOf(s.left,s.width))
        if(s.rhs!="")s.rhs=signed(bitsOf(s.rhs,s.width))
    }else if(id=="programmer_bits_open" || id=="programmer_keys_open"){
        s.bitsOpen=id=="programmer_bits_open";page=modePage()
    }
    else if(id=="programmer_bitwise")page=page=="programmer_ops"?modePage():"programmer_ops"
    else if(id=="programmer_shift")page=page=="programmer_shift"?modePage():"programmer_shift"
    else if(starts(id,"bitwise_")){
        page=modePage()
        local op=["and","or","xor","nand","nor","not"][id.slice(8).tointeger()]
        if(op=="not"){
            s.expr="NOT "+progValue(s.radix)
            setValue(programmer(s.value,"not","0",s.width));s.done=true;s.last=""
            record(s.expr,progValue(s.radix))
        }
        else operate(op)
    }else if(starts(id,"programmer_shift_")){
        page=modePage();operate(id=="programmer_shift_left"?"lsh":"rsh")
    }else if(id=="bits_start" || id=="bits_end"){
        s.bitScroll=id=="bits_start"?0:180
    }else if(starts(id,"bit_")){
        local bit=id.slice(4).tointeger()
        if(bit<s.width){
            awardHit(70)
            s.value=programmer(s.value,"xor",decode("1"+zeros(bit),2),s.width)
            s.done=false;s.reset=false
        }
    }else if(id in keys){
        local k=keys[id];numeric(k[0],k[1])
    }
}
function press(id){
    if(page=="picker"){pickerKey(id);return}
    if(page=="document"){
        if(id=="prev" || id=="next")scrollOptions(id=="next"?1:-1)
        else if(id=="document_close")page=mode
        return
    }
    if(id=="settings_theme" || id=="settings_language"){openPicker(id=="settings_theme"?"themes":"language");return}
    if(starts(id,"settings_link_")){doc=id.slice(14);documentTop=0;page="document";return}
    if(id=="clear_history")id="clear_list"
    if(page=="editor"){editorKey(id);return}
    if(page=="calendar"){calendarKey(id);return}
    if(id=="navigation"){page=page=="menu"?modePage():"menu";return}
    if(id=="navigation_close" || id=="navigation_scrim" || id=="dismiss"){page=modePage();return}
    if(id=="mode_achievements" && !showAwards)return
    if(id=="settings_achievements"){
        showAwards=!showAwards
        awardFilter="All";awardOpen={};awardTop=0
        return
    }
    if(mode=="achievements" && starts(id,"award_")){awardKey(id);return}
    if(starts(id,"mode_")){activate(id.slice(5));return}
    if(id=="settings_toggle_preferences"){prefs=!prefs;return}
    if(id=="settings_toggle_about"){about=!about;return}
    if(id=="settings_back"){activate(previousMode);return}
    if(id=="repeat" || id=="settings_repeat"){repeatEquals=!repeatEquals;return}
    if(id=="collection_memory" || id=="collection_history"){
        s.tab=id.slice(11);s.offset=0;return
    }
    if(id=="list_prev" || id=="list_next"){
        scrollCollection((id=="list_next"?1:-1)*(928/collectionStep()))
        return
    }
    if(starts(id,"memory_")){
        local i=id.slice(id.find("_",7)+1).tointeger()
        if(i>=s.memory.len())return
        if(starts(id,"memory_clear")){s.memory.remove(i);scrollCollection(0)}
        else adjustMemory(i,starts(id,"memory_subtract"))
        return
    }
    if(id=="clear_list"){s[s.tab]=[];s.offset=0;return}
    if(starts(id,"collection_item_")){
        local i=id.slice(16).tointeger()
        if(i<s[s.tab].len()){
            awardHit(s.tab=="memory"?79:78)
            if(mode=="date"){
                if(s.history[i].len()>2)foreach(k,v in s.history[i][2])s[k]=v
                s.panel="";page=mode
                return
            }
            if(mode in units){
                local data=s.history[i][2]
                s.from=data[0];s.to=data[1];s.field=data[2];setValue(data[3]);s.other=converterValue()
                s.crypto=data[6];s.fromCalculated=s.field==1 || data[7];s.reset=false
                return
            }
            if(s.tab=="memory"){recallValue(s.memory[i]);return}
            local value=s.history[i][2]
            clearAll()
            s.expr=s.history[i][0]
            setValue(mode=="programmer"?signed(bitsOf(value,s.width)):value)
            s.done=true
        }
        return
    }
    if(id.find("_memory_")!=null)memoryKey(tail(id).tointeger())
    else if(mode=="scientific")scienceKey(id)
    else if(mode=="programmer")programKey(id)
    else if(mode=="graphing")graphKey(id)
    else if(mode=="date")dateKey(id)
    else if(mode in units)convert(id)
    else if(id in keys){local k=keys[id];numeric(k[0],k[1])}
}
