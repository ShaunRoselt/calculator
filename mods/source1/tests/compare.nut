// Common replay for the game engine and command-line interpreter.
compared <- 0
differences <- 0
actions <- 0
counter <- 0

function compare(i,actual,expected){
    if(actual!=expected){
        printl("Difference #"+i+" "+reference[i][0]+" got ["+actual.tostring()+"] expected ["+expected.tostring()+"]\n")
        return 1
    }
    return 0
}
function flag(on){return on?"1":"0"}
function viewState(){
    local memory=flag(s.tab=="memory")
    if(mode=="standard")return memory
    if(mode=="scientific")return memory+s.angle+flag(s.fe)+flag(s.shift)+flag(s.hyp)+
        flag(s.panel!="")+(s.panel!=""?flag(s.panel=="science_func"):"")+clearCaption()
    if(mode=="programmer")return memory+(s.width==64?"QWORD":s.width==32?"DWORD":s.width==16?"WORD":"BYTE")+
        s.radix+flag(s.bitsOpen)+flag(page=="programmer_ops")+flag(page=="programmer_shift")+clearCaption()
    if(mode=="date")return flag(s.panel=="date_modes")+flag(s.shiftDate)+flag(s.subtract)
    if(mode in units)return flag(s.field==1)+(mode=="currency"?flag(s.crypto):"")
    if(mode=="graphing"){
        local option=""
        if(s.panel!=""){
            foreach(r in layers[s.panel])if(r[0]=="graph_function_0_label")option=r[7]
            if(s.shift && (s.panel=="graph_trig" || s.panel=="graph_hyp"))option+="⁻¹"
        }
        return flag(s.shift)+flag(s.hyp)+flag(s.panel!="")+option+flag(s.trace)
    }
    return ""
}
function replayBatch(limit){
  local stop=counter+limit
  while(counter<stop && counter<reference.len()){
    local i=counter++,row=reference[i]
    local id=row[0]
    if(starts(id,"!")){
        local split=id.find(" ")
        runCommand(split==null?id.slice(1):id.slice(1,split),split==null?"":id.slice(split+1))
        differences+=compare(i,page=="hidden",id=="!hidecalculator")
        compared++
    }else{
        local old=snapshot(),previous=mode
        press(id)
        if(id=="calendar_today")press("editor_save")
        rememberChange(previous,old)
    }
    actions++
    if(row.len()>31){
        local changes=row[31]
        differences+=compare(i,earned.len(),changes[0]);compared++
        for(local j=1;j<changes.len();j+=2){
            local key=changes[j],item=awardItems[key],amount=key in earned?item.goal:awardAmount(item.key)
            differences+=compare(i,"award "+key+" = "+amount,"award "+key+" = "+changes[j+1]);compared++
        }
    }
    differences+=compare(i,mode,row[1]);compared++
    differences+=compare(i,viewState(),row[29]);compared++
    if(mode=="standard" || mode=="scientific" || mode=="programmer"){
        differences+=compare(i,primaryDisplay(),row[2])
        differences+=compare(i,s.expr,row[3]);compared+=2
    }else if(mode in units){
        differences+=compare(i,amount(0),row[4])
        differences+=compare(i,amount(1),row[5])
        differences+=compare(i,converterReference(),row[21]);compared+=3
    }else if(mode=="date"){
        differences+=compare(i,dateResult(),row[6]);compared++
    }else if(mode=="settings"){
        differences+=compare(i,themes[theme][0],row[16])
        differences+=compare(i,locales[language][4],row[17]);compared+=2
    }else if(mode=="graphing"){
        differences+=compare(i,s.graphAngle,row[9])
        differences+=compare(i,s.thickness.tostring(),tail(row[10]))
        local value=entryText(0)
        differences+=compare(i,value==""?"Enter an expression":value,row[11])
        foreach(j,key in ["xMin","xMax","yMin","yMax"]){
            local label=row[j+12]
            local number=graphNumber(s.bounds[key])
            if(locales[language][0]=="en")differences+=compare(i,boundNames[key]+"   "+number,label)
            else differences+=compare(i,number,label.slice(label.find("   ")+3))
        }
        differences+=compare(i,traceLabel(),row[20])
        differences+=compare(i,page=="editor",row[22])
        local choosing=page=="picker" && picker=="graphTheme"
        differences+=compare(i,s.graphOptions,row[26])
        differences+=compare(i,themeSearch[s.graphTheme?s.graphTheme:theme?theme:1],row[27])
        differences+=compare(i,choosing,row[28]!=null)
        compared+=12
        if(choosing && row[28]!=null){
            differences+=compare(i,graphPickerPage(),row[28][0]);compared++
            for(local j=0;j<pickerRows;j++){
                local pos=listTop+j
                local title=pos>=choices.len()?"":choices[pos]?themes[choices[pos]][0]:"Match app theme"
                differences+=compare(i,title,row[28][j+1]);compared++
            }
        }
        if(page=="editor"){
            differences+=compare(i,entryTitle,row[23])
            differences+=compare(i,entry==""?"…":entry,row[24])
            differences+=compare(i,entryError,row[25])
            compared+=3
        }
        if(s.analysis){
            differences+=compare(i,graphText(analysisSource()),row[18])
            local errors={analysisNotSupported="Analysis not supported",variableIsNotX="Variable is not x",
                analysisCouldNotBePerformed="Analysis could not be performed"}
            differences+=compare(i,analyzeFormula(activeLine().plotted,s.graphAngle).len()?"":errors[analysisError()],row[19])
            compared+=2
        }
    }
    if(mode!="settings" && mode!="graphing"){
        local items=s[s.tab]
        differences+=compare(i,items.len(),row[30]);compared++
        differences+=compare(i,!items.len() || s.tab=="memory"?"":items[0][0],row[7])
        local top=!items.len()?"":s.tab=="history"?items[0][1]:mode=="programmer"?items[0]:formatted(items[0])
        differences+=compare(i,top,row[8])
        compared+=2
    }
  }
  return counter<reference.len()
}
function replayReport(){
    return actions+" controls replayed, "+analysisCounter+" analyses, "+conversionCount+" conversions, "+compared+" comparisons, "+differences+" differences."
}
conversionIndex <- 0
conversionCount <- 0
function compareConversion(){
    local row=conversionReference[conversionIndex++]
    if(mode!=row[0])activate(row[0])
    s.field=0;s.fromCalculated=false
    s.from=row[1]
    s.to=row[2]
    s.value=row[3]
    s.other=converterValue()
    conversionCount++
    foreach(j,actual in [amount(1),converterReference()]){
        compared++
        if(actual!=row[j+4]){
            printl("Difference #"+conversionCount+" "+mode+" "+s.from+" to "+s.to+" "+s.value+
                (j?" equivalents":" readout")+" got ["+actual+"] expected ["+row[j+4]+"]")
            differences++
        }
    }
    return conversionIndex<conversionReference.len()
}
// Analyse one formula per game tick, comparing all 13 fields including
// point families, missing features, intervals and directions.
analysisCounter <- 0
function compareAnalysis(){
    local row=analysisReference[analysisCounter++],values=analyzeFormula(row[0],row[1])
    foreach(i,expected in row[2]){
        local actual=i<values.len()?values[i]:"(missing)"
        compared++
        if(actual!=expected){
            printl("Difference #"+analysisCounter+" "+row[0]+" "+row[1]+" "+analysisTitles[i]+
                " got ["+actual+"] expected ["+expected+"]")
            differences++
        }
    }
    return analysisCounter<analysisReference.len()
}
