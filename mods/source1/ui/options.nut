theme <- 0
picker <- ""
query <- ""
keyboard <- false
choices <- []
choiceLabels <- {}
listTop <- 0
optionOffset <- 0
doc <- ""
documentTop <- 0
documentHeight <- 618
documentStep <- 19
function palette(){return themes[theme][1]}
function applyTheme(i){
    theme=i
    local p=palette()
    paper=p[0];ink=p[1];dim=p[2];accent=p[10]
}
function themed(color){
    local colors=themes[0][1]
    for(local i=0;i<=11;i++)if(colors[i]==color)return palette()[i]
    if(color=="31 32 36" || color=="44 48 58")return palette()[11]
    return color
}
function phrase(id,l,cy,size,width,color,z,lang=null){
    local table=locales[lang==null?language:lang][2]
    if(!(id in table))return false
    drawRun(table[id],l,cy,size,width,color,z)
    return true
}
function shapedText(run,l,cy,scale,color,z,semibold){
    if(run[0]=="")return
    local metrics=wordMetrics[run[0]],factor=z*scale*metrics[0]
    local px=l-2*scale,py=floor(cy+6*scale+0.5)-(18-run[3]-metrics[1])*scale
    layer(run[0],run[1],px,py,z,factor,color)
    // Preserve joins and combining marks. Widen a complete shaped run
    // by a fraction of a pixel for the semibold collection result.
    if(semibold)layer(run[0],run[1],px-0.65*scale,py,z,factor,color,202)
}
function drawRun(index,l,cy,size,width,color,z,semibold=false){
    local run=phrases[index],scale=size/16.0
    if(scale*run[2]>width)scale=width.tofloat()/run[2]
    shapedText(run,l,cy,scale,color,z,semibold)
    return true
}
// The graph popup centers one caption per button. Measure the translated
// run without its two transparent pixels on each side. Scale both parts
// together so a long translation still leaves space for the actual value.
function graphCaption(key,value,size,w){
    local run=phrases[locales[language][2]["graph_"+key]]
    local number=textShape(value,"type",false)
    local gap=glyphMap.type[" "][1]*(key=="lineThickness"?2:3)
    local advance=(run[2]-4)/16.0+gap+number[0]
    if(advance*size>w)size=w/advance
    local margin=(w-advance*size)*0.5
    return {run=run,number=number,size=size,margin=margin,numberX=w-margin-number[0]*size}
}
// Date patterns are authored by the shared Intl formatter. Keep punctuation,
// local digits and full shaped words intact when inserting dynamic fields.
function patternRuns(key,fields){
    local runs=[]
    foreach(part in locales[language][5].patterns[key]){
        if(typeof part=="integer")runs.append(part)
        else foreach(index in fields[part])runs.append(index)
    }
    return runs
}
function numberRuns(value,count=false){
    // Intl formats calendar fields. The app inserts duration counts
    // directly into translations as ordinary decimal numbers.
    local cal=locales[language][5],runs=[],numbers=count?cal.counts:cal.digits
    foreach(c in value)runs.append(c==45?cal.minus:numbers[c-48])
    return runs
}
function dateFields(raw,style,fields,prefix=""){
    local cal=locales[language][5],parts=calendarParts(raw,cal)
    fields[prefix+"year"]<-numberRuns(parts[0].tostring())
    fields[prefix+"day"]<-numberRuns(format("%02d",parts[2]))
    fields[prefix+"month"]<-[cal.months[style=="result"?"weekday":style][parts[1]]]
    if(style=="result")fields.weekday<-[cal.weekday[dateDays(raw)%7]]
}
function dateRuns(raw,style){
    local fields={}
    dateFields(raw,style,fields)
    return patternRuns(style,fields)
}
function visualDuration(numbers,context="duration",total=0,raw=null){
    local fields={},index=0,weight=1
    foreach(i,n in numbers){
        if(n || i==3)fields["n"+i]<-numberRuns(n.tostring(),true)
        index+=(n==0?0:n==1?1:2)*weight
        weight*=3
    }
    if(total)fields.total<-numberRuns(total.tostring(),true)
    if(raw!=null)dateFields(raw,"short",fields)
    return patternRuns(context+index,fields)
}
function durationRuns(numbers){
    local runs=[],cal=locales[language][5]
    if(cal.rtl)return visualDuration(numbers)
    foreach(i,n in numbers){
        if(!n)continue
        if(runs.len())runs.append(cal.comma)
        local key=["year","month","week","day"][i]+(n==1?"_one":"_other")
        foreach(id in patternRuns(key,{count=numberRuns(n.tostring(),true)}))runs.append(id)
    }
    return runs.len()?runs:patternRuns("day_other",{count=numberRuns("0",true)})
}
function runWidth(runs){
    local pixels=0.0
    foreach(id in runs)pixels+=phrases[id][2]-4
    return pixels
}
function drawRuns(runs,l,cy,size,w,color,z,right=false,semibold=false){
    local pixels=runWidth(runs)
    local scale=size/16.0
    if(pixels*scale>w)scale=w.tofloat()/pixels
    if(right)l+=w-pixels*scale
    foreach(id in runs){
        local run=phrases[id]
        shapedText(run,l,cy,scale,color,z,semibold)
        l+=(run[2]-4)*scale
    }
    return true
}
// The trigger fits its current label, with 11px padding on both sides,
// a 9px gap and a 15px calendar icon. The translated month, year and
// day can all change width between selections.
function drawDateTrigger(id,l,t){
    local raw=id=="date_edit_from"?s.a:id=="date_edit_to"?s.b:s.baseDate
    local runs=dateRuns(raw,"long")
    local width=0.0
    foreach(index in runs)width+=dateWidths[index]
    // Chromium rounds each label up to the next 1/64 layout pixel
    // before rounding the button's outer edges to screen pixels.
    local w=clamp(floor(ceil(width*64)/64.0+0.5),384).tointeger()
    target(id,l,t,w+46,34,0.14)
    drawRuns(runs,l+11,t+17.5,17,w+1,ink,0.12)
    icon(l+20+w,t+10,"date-picker",15,0.12)
}
// Each switch extends through its translated status, including
// the same nine pixels of horizontal padding on each side as the HUD.
function drawSwitchLabel(box,l,t,size,z,enabled){
    local index=locales[language][2][enabled?"enabled":"disabled"]
    local width=locales[language][9][enabled?0:1]
    local paint=themes[theme][8].preferences[1]
    target(box[0],box[1],box[2],l+width-box[1],box[4]-box[2],0.14)
    layer("preference",1,l,t,0.16,0.16,paint[0],paint[1])
    inlineBand(l+10,t,width-20,22,paint[0],0.16,paint[1])
    layer("preference",2,l+width-10,t,0.16,0.16,paint[0],paint[1])
    drawRun(index,l+9,t+11,size,width,paint[2],z)
}
function drawDateOperation(l,t){
    local cursor=l.tofloat()
    foreach(group in ["add","subtract"]){
        local id="date_mode_"+group,index=locales[language][2][id+"_label"]
        cursor+=ceil(dateWidths[index]*64)/64.0+40
        local w=floor(cursor+0.5).tointeger()-l
        target(id,l,t,w,28,0.14)
        layer("radio",s.subtract==(group=="subtract")?1:0,l+8,t+6,0.12,0.12,white)
        drawRun(index,l+32,t+14.5,17,w-32,ink,0.12)
        l+=w
    }
}
// Scale both parts together. In RTL the number sits on the right, but
// its drawing area must still leave room for the translated unit.
function unitAmountLayout(value,index,size,rtl,available){
    local number=textShape(value,size==17?"bold":"type",false)
    local digits=number[0]*size,unit=phrases[index][2]*size/16.0
    local gap=5
    if(unit+digits+gap>available){
        local ratio=(available-gap)/(unit+digits)
        unit*=ratio;digits*=ratio
    }
    local left=available-unit-digits-gap
    return {number=number,numberX=rtl?available-digits:left,numberWidth=digits,
        unitX=rtl?left:available-unit,unitWidth=unit}
}
function drawUnitAmount(value,index,cy,size,color,rtl,available){
    local row=unitAmountLayout(value,index,size,rtl,available)
    drawRun(index,1648+row.unitX,cy,size,row.unitWidth,color,0.124,size==17)
    label(1648+row.numberX,cy,row.number,size,row.numberWidth,"left",color,0.124,size==17?600:400)
}
// As in the shared app, a history entry keeps the language and calendar
// format it had when recorded, even when the user changes the UI language.
function dateHistoryRuns(data,answer){
    local title,result,cal=locales[language][5]
    if(data.shiftDate){
        local numbers=[data.years.tointeger(),data.months.tointeger(),0,data.days.tointeger()]
        local key=data.subtract?"subtractFrom":"addTo"
        if(cal.rtl)title=visualDuration(numbers,key,0,data.baseDate)
        else title=patternRuns(key,{date=dateRuns(data.baseDate,"short"),duration=durationRuns(numbers)})
        result=dateRuns(answer,"result")
    }else{
        if(cal.rtl){
            local fields={}
            dateFields(data.a,"short",fields,"a")
            dateFields(data.b,"short",fields,"b")
            title=patternRuns("differenceBetween",fields)
        }else title=patternRuns("differenceBetween",{from=dateRuns(data.a,"short"),to=dateRuns(data.b,"short")})
        local total=abs(dateDays(data.a)-dateDays(data.b))
        if(total>=7 && cal.rtl)return [title,visualDuration(answer,"detail",total)]
        result=total?durationRuns(answer):[locales[language][2].date_same]
        if(total>=7){
            local detail=durationRuns([0,0,0,total])
            result.append(cal.open)
            foreach(id in detail)result.append(id)
            result.append(cal.close)
        }
    }
    return [title,result]
}
errorKeys <- {["Invalid input"]="invalid",["Cannot divide by zero"]="divide",
    ["Cannot modulo by zero"]="moduloZero",["Invalid operation"]="invalidOperation",
    ["Overflow"]="overflow",["Result too large"]="overflow"}
function localized(id,l,cy,size,w,color,z){
    if(id=="unit_from_label" || id=="unit_to_label")
        return drawRun(locales[language][3][mode][id=="unit_from_label"?s.from:s.to],l,cy,size,w,color,z)
    if(id=="settings_language_label")return phrase(id,l,cy,size,500,color,z)
    if(locales[language][0]=="en")return false
    // The shaped run has two transparent pixels on either side.
    if(id in locales[language][10])return phrase(id,l,cy,size,w+4,color,z)
    if(id==mode+"_display" && s.error in errorKeys){
        local index=locales[language][2][errorKeys[s.error]],span=phrases[index][2]*28/16.0
        return drawRun(index,l+(span<w?w-span:0),cy,28,w,color,z)
    }
    if(id=="editor_title" && editField!="today"){
        local key=mode=="graphing"?"graph_"+editField:editField=="b"?"editor_to":
            editField=="baseDate" || editField=="a"?"editor_from":"date_field_"+editField
        return phrase(key,l,cy,size,599,color,z)
    }
    if(id=="calendar_month")
        return drawRuns(dateRuns(compactDate(atMonth(calendarMonth)),"month"),l,cy,size,236,color,z)
    if(id=="date_result" && (s.shiftDate || s.a!=s.b)){
        try{
            if(s.shiftDate){
                local raw=dateAnswer()
                drawRuns(dateRuns(withoutHyphens(raw),"result"),l,cy,size,1500,color,z)
            }else{
                drawRuns(durationRuns(dateAnswer(true)),l,cy,size,1500,color,z)
                local total=abs(dateDays(s.a)-dateDays(s.b))
                if(total>=7)drawRuns(durationRuns([0,0,0,total]),l,cy+28,15,900,dim,z)
            }
            return true
        }catch(e){return false}
    }
    if(id=="graph_thickness_label" || starts(id,"graph_bound_")){
        local key=id=="graph_thickness_label"?"lineThickness":id.slice(12,16)
        local value=key=="lineThickness"?s.thickness.tostring():graphNumber(s.bounds[key])
        local row=graphCaption(key,value,size,w)
        shapedText(row.run,l+row.margin,cy,row.size/16.0,color,z,false)
        label(l+row.numberX,cy,row.number,row.size,w-row.numberX,"left",color,z)
        return true
    }
    if(id=="mode_title")return phrase("mode_"+mode+"_label",l,cy,size,1300,color,z)
    if(id=="date_mode_toggle_label")id=s.shiftDate?"date_mode_shift_label":"date_mode_difference_label"
    if(id=="date_result_title")id=s.shiftDate?"date_shift":"date_difference"
    if(id=="date_result" && !s.shiftDate && s.a==s.b)id="date_same"
    if(id=="date_field_baseDate")id="date_field_from"
    if(id=="date_mode_toggle_label" || id=="date_mode_shift_label" || id=="date_mode_difference_label")w=201
    if(starts(id,"mode_"))w=201
    else if(starts(id,"navigation_group_"))w=240
    else if(starts(id,"settings_"))w=1540
    else if(starts(id,"date_field"))w=106
    return phrase(id,l,cy,size,w,color,z)
}
function meta(row){
    return row[4]+(row[5]=="" || row[4]==row[5]?"":" · "+row[5])
}
function equivalentNumber(value){
    if(value.find(".")==null)return localNumber(formatted(displayDigits(value)))
    local places=starts(mag(value),"0.")?4:2
    if(tail(value)=="5" && fraction(mag(value))[1]==places+1)value=binaryRound(value)
    return localNumber(formatted(basic(value,"/","1",places)))
}
function converterReference(){
    local rows=units[mode], a=rows[s.from],b=rows[s.to]
    if(mode=="currency")return "1 "+a[4]+" = "+localNumber(formatted(displayDigits(convertUnits("1",a,b))))+" "+b[4]
    // The shared HUD derives this row from the first amount. When the
    // reverse calculation has grouped it, that HUD hides the optional row.
    if(s.fromCalculated && amount(0).find(" ")!=null)return ""
    local value=s.field?s.other:s.value,result=""
    foreach(name in mode=="time"?["Years","Weeks","Days"]:[""]){
        foreach(i,row in rows){
            if(i==s.from || i==s.to || (name!="" && row[0]!=name))continue
            local v=convertUnits(value,a,row)
            if(result!="")result+="   "
            result+=equivalentNumber(v)+" "+row[4]
            break
        }
    }
    return result
}
function filterOptions(){
    choices=[]
    listTop=0
    optionOffset=0
    if(picker=="language"){
        choiceLabels={}
        foreach(item in locales[language][6]){
            local i=item[0]
            if(query!="" && locales[i][1].find(query.tolower())==null)continue
            choices.append(i)
            choiceLabels[i]<-item[1]
        }
        return
    }
    local options=picker=="themes" || picker=="graphTheme"?themes:units[mode]
    foreach(i,row in options){
        if(picker=="units" && !s.crypto && row[3])continue
        local search=picker=="units"?row[0]+" "+row[4]+" "+row[5]:row[0]+" "+themeSearch[i]
        if(picker=="graphTheme" && i==0)search=locales[language][8]+" match-app"
        if(query!="" && picker=="units" && mode=="currency")search+=" "+locales[language][7][i]
        if(query!="" && search.tolower().find(query.tolower())==null)continue
        choices.append(i)
    }
}
function openPicker(kind){
    picker=kind;page="picker";query="";keyboard=kind=="graphTheme";filterOptions()
}
function listSize(){
    if(picker=="themes")return 4
    if(picker=="graphTheme")return pickerRows
    return picker=="language"?8:9
}
function scrollingChoices(){return page=="picker" && picker!="graphTheme"}
function choiceContent(){
    if(picker=="themes")return ((choices.len()+3)/4)*464
    return picker=="language"?choices.len()*42:choices.len()*32+16
}
function choiceLimit(){
    local limit=choiceContent()-pickerBodyHeight()
    return limit>0?limit:0
}
function documentLimit(){
    local end=documents[doc].len()*documentStep-documentHeight
    return end>0?end:0
}
function scrollOptions(delta,byRow=false){
    if(page=="document"){
        local step=byRow?documentStep:documentHeight-documentStep
        documentTop=clamp(documentTop+delta*step,documentLimit()).tointeger()
        return
    }
    if(scrollingChoices()){
        local pitch=picker=="language"?42:32
        local amount=picker=="themes"?(keyboard?440:464):byRow?pitch:8*pitch
        optionOffset=clamp(optionOffset+delta*amount,choiceLimit()).tointeger()
        return
    }
    local count=choices.len(),n=listSize()
    local last=count>n?count-n:0
    if(page=="picker" && picker=="graphTheme" && count>0)
        last=((count-1)/n)*n
    listTop=clamp(listTop+n*delta,last).tointeger()
}
function pickerKey(id){
    if(id=="picker_background")return
    if(id=="prev" || id=="next" || id=="picker_prev" || id=="picker_next"){
        scrollOptions(id=="next" || id=="picker_next"?1:-1)
        return
    }
    if(id=="picker_close" || id=="picker_dismiss_scrim" || id=="dismiss"){
        page=modePage()
        return
    }
    if(id=="picker_search_toggle"){
        keyboard=!keyboard
        if(scrollingChoices())optionOffset=clamp(optionOffset,choiceLimit()).tointeger()
        return
    }
    if(starts(id,"picker_") && !starts(id,"picker_option_")){
        if(id=="picker_reset")query=""
        else if(id=="picker_backspace"){if(query.len())query=cut(query)}
        else if(query.len()<30 && (id=="picker_space" || starts(id,"picker_letter_")))
            query+=id=="picker_space"?" ":tail(id)
        else return
        filterOptions()
        return
    }
    if(starts(id,"scroll_option_") || starts(id,"theme_option_") || starts(id,"picker_option_")){
        local index=id.slice(starts(id,"theme_option_")?13:14).tointeger()
        if(starts(id,"picker_option_"))index+=listTop
        if(index>=choices.len())return
        local i=choices[index]
        if(picker=="language"){
            awardCollect("languages",language)
            language=i
            awardCollect("languages",i)
        }
        else if(picker=="themes"){
            if(theme!=i)awardCollect("themes",i)
            applyTheme(i)
        }
        else if(picker=="graphTheme"){s.graphTheme=i;page=modePage();return}
        else {
            if(choice)s.to=i
            else s.from=i
            recordConversion(choice)
            s.reset=false
        }
    }
    page=mode
}
function themeStrips(key,index,px,py,count,first,end,z,color,width){
    // Spread the first and last texel centres across width - 1 pixels,
    // keeping the vertical centre fixed as the width is corrected.
    local scale=z*(width-1.0)/width,dy=4.0/width
    local start=first>py?(first-py)/8:0
    for(local j=start;j<count && py+j*8<end;j++)
        layer(key,index+j,px,py+j*8+dy,z,scale,color)
}
function drawThemeOption(pos,px,py,first,end){
    local i=choices[pos],selected=theme==i
    local top=py<first?first:py,bottom=py+452>end?end:py+452
    if(bottom<=top)return
    target("theme_option_"+pos,px,top,226,bottom-top,0.065)
    themeStrips("themeCard",selected?57:0,px,py,57,first,end,0.078,white,228)
    // Each preview already includes a pixel of clearance for the thin
    // border. The selected card has a two-pixel border.
    local inset=selected?1:0
    themeStrips("previews"+(i/5),(i%5)*46,px+19,py+68+inset,46,first,end,0.071,white,192)
    if(py+68<=first || py+12>=end)return
    local name=themes[i][0],length=0
    local translated=i==0 && locales[language][0]!="en",key="system"
    if(translated)length=phrases[locales[language][2][key]][2]*1.125
    else for(local j=0;j<name.len();j++){
        local c=name.slice(j,j+1)
        length+=c in glyphMap.bold?glyphMap.bold[c][1]*18:10
    }
    local caption=i==0
    local extra=clamp(floor(length+0.5)-32,selected?104:120).tointeger()
    local frame=extra/8, offset=extra%8, width=32+extra
    local index=(frame+(caption?16:0))*7, strips=caption?7:5
    // Overlap two opaque shapes to give the header a one-pixel width
    // increment without packing a separate texture for every title.
    themeStrips("themeHeader",index,px+13+inset,py+12,strips,first,end,0.062,"7 16 22",180)
    if(offset)themeStrips("themeHeader",index,px+13+inset+offset,py+12,strips,first,end,0.062,"7 16 22",180)
    local cy=py+31+inset
    if(cy>=first+4 && cy<=end-4){
        if(translated)phrase(key,px+25+inset,cy,18,width+0.5,white,0.055)
        else label(px+25+inset,cy,name,18,width+0.5,"left",white,0.055,700)
    }
    if(caption && py+52>=first+4 && py+52<=end-4)
        label(px+25+inset,py+50+inset,themes[1][0],13,width,"left",white,0.055)
}
function drawSearch(layout,offset,key,shift=0){
    foreach(row in layers[layout]){
        local id=row[0],px=row[1],py=row[2]+offset,w=row[3]-px,h=row[4]-row[2]
        if(id=="picker_search_toggle"){
            target(id,px,py,w,h,0.065)
            rect(px,py,w,h,palette()[8],0.073)
            if(layout=="picker")outline(px,py,w,h,"83 181 235",0.071,136)
            else outline(px,py,w,h,theme==lightTheme?"0 0 0":white,0.069,theme==lightTheme?24:20)
            if(query=="")phrase(key,px+11,py+h/2,14,w-22,ink,0.055)
            else label(px+11,py+h/2,query,14,w-22,"left",ink,0.055)
        }
        if(!keyboard)continue
        py+=shift
        if(id=="picker_filter"){
            local center=px+w*0.5
            if(query==""){
                local size=phrases[locales[language][2][key]][2]*15/16.0
                phrase(key,center-size/2,py+h/2,15,330,dim,0.055)
            }else label(center-160,py+h/2,query,15,320,"center",dim,0.055)
        }
        if(row[6]!="key" || (!starts(id,"picker_letter_") && id!="picker_space" &&
            id!="picker_backspace" && id!="picker_reset"))continue
        local value=id=="picker_space"?"Space":id=="picker_backspace"?"⌫":id=="picker_reset"?"Clear search":tail(id)
        button(id,px,py,w,h,value,false,layout=="graph_themes"?17:14)
    }
}
function graphPickerPage(){return (1+listTop/pickerRows)+" / "+((choices.len()+pickerRows-1)/pickerRows)}
// The graph uses the eight-row option list with its own pagination.
function drawGraphPicker(){
    rect(0,0,1920,1080,"8 10 14",0.093,188)
    target("picker_dismiss_scrim",0,0,1920,1080,0.09)
    foreach(row in layers.graph_themes){
        local id=row[0],px=row[1],py=row[2],w=row[3]-px,h=row[4]-py
        if(id=="OverlayCard"){
            target("picker_background",px,py,w,h,0.087)
            rect(px,py,w,h,palette()[11],0.085)
            outline(px,py,w,h,accent,0.083)
        }else if(id=="picker_title"){
            if(locales[language][0]=="en")label(px,py+h/2,"Theme",30,620,"left",ink,0.055)
            else phrase("graph_picker_title",px,py+h/2,30,620,ink,0.055)
        }
        else if(row[6]=="key" && starts(id,"picker_option_")){
            local index=listTop+id.slice(14).tointeger()
            if(index>=choices.len())continue
            local item=choices[index]
            button(id,px,py,w,h,"")
            if(item==0 && locales[language][0]=="en")label(px+10,py+h/2,"Match app theme",17,w-20,"left",ink,0.055)
            else if(item==0)phrase("graph_matchAppTheme",px+10,py+h/2,17,w-20,ink,0.055)
            else label(px+10,py+h/2,themes[item][0],17,w-20,"left",ink,0.055)
        }else if(id=="picker_prev" || id=="picker_next" || id=="picker_close"){
            local inactive=(id=="picker_prev" && !listTop) || (id=="picker_next" && listTop+pickerRows>=choices.len())
            button(id,px,py,w,h,"")
            label(px,py+h/2,id=="picker_prev"?"‹":id=="picker_next"?"›":"Close",17,w,"center",ink,0.055,400,inactive?inactiveAlpha:255)
        }else if(id=="picker_page"){
            if(choices.len())label(px,py+h/2,graphPickerPage(),15,375,"left",dim,0.055)
            else phrase("no_matches",px,py+h/2,15,375,dim,0.055)
        }
    }
    drawSearch("graph_themes",0,"search_themes")
}
// The search field stays put. Results can shrink to a single row, and
// the empty message replaces the list completely when nothing matches.
function pickerBodyHeight(){
    local n=choices.len()
    if(!n)return 34
    if(picker=="themes")return keyboard?440:556
    if(picker=="language")return n>=8?336:n*42
    return n>=9?296:n*32+16
}
function drawPickerPanel(left,top,width,height){
    local key="picker"+width,last=top+height-16
    local light=theme==lightTheme && width!=360
    local tint=light?"0 0 0":white,opacity=width==360?18:light?32:21
    local fill=palette()[17]
    foreach(j,py in [top,last]){
        layer(key,j*2,left,py,0.084,0.084,fill)
        layer(key,3+j,left,py,0.082,0.082,tint,opacity)
    }
    for(local py=top+16;py<last;py+=16)
        layer(key,1,left,py+16>last?last-16:py,0.084,0.084,fill)
    for(local py=top+16;py<last;py+=64){
        local frame=last-py>=64?63:last-py-1
        layer("pickerSide",frame,left,py,0.082,0.082,tint,opacity)
        layer("pickerSide",frame,left+width-1,py,0.082,0.082,tint,opacity)
    }
    target("picker_background",left,top,width,height,0.081)
}
function choiceBand(px,py,w,h,full,tint,z,opacity=255){
    if(h==full){rect(px,py,w,h,tint,z,opacity);return}
    for(local line=0;line<h;line+=4)
        layer("choice"+w,h-line>=4?3:h-line-1,px,py+line,z,z,tint,opacity)
}
function drawPicker(){
    targets=[]
    if(picker=="graphTheme"){drawGraphPicker();return}
    local gallery=picker=="themes", settings=picker=="language"
    local currency=picker=="units" && mode=="currency"
    local left=gallery || settings?103:14
    local top=gallery?259:settings?388:currency?(choice?419:231):(choice?734:497)
    local body=pickerBodyHeight()
    local height=body+(gallery?72:settings?64:currency?44:2)
    if(keyboard)height+=currency?155:147
    local width=gallery?980:settings?1766:360
    drawPickerPanel(left,top,width,height)
    target("dismiss",left+width,top,40,32,0.079)
    if(gallery)drawSearch("theme_keyboard",0,"search_themes",body-440)
    else if(settings)drawSearch("language_keyboard",0,"search_language",body-336)
    else if(currency)drawSearch("picker",top-231,"search_currency",body-296)
    local start=top+(gallery?59:settings?56:currency?51:9)
    if(!choices.len()){
        local run=locales[language][2].no_matches
        local span=clamp(phrases[run][2]*15/16.0,width-24)
        drawRun(run,left+(width-span)*0.5,top+(gallery?76:settings?72:60),15,span,dim,0.054)
        return
    }
    if(gallery){
        for(local j=optionOffset/464*4;j<choices.len();j++){
            local py=start+(j/4)*464-optionOffset
            if(py>=start+body)break
            drawThemeOption(j,left+13+(j%4)*236,py,start,start+body)
        }
        // The selected preview's extra inset can leave seven pixels
        // above the viewport or five below. Keep its masks behind the
        // search outline and the card headers.
        foreach(py in [start-7,start+body+1])
            layer("galleryMask",-1,left+13,py,0.070,0.070,palette()[17])
        foreach(py in [start-4,start+body])
            layer("galleryMask",-1,left+13,py,0.053,0.053,palette()[17])
        scrollTrack("options",left+959,start,body,choiceContent(),optionOffset,choiceLimit(),"prev","next",0.067,4)
    }else{
        local px=left+(settings?11:13),w=settings?1734:324,h=settings?40:30
        local first=start-(settings?1:8),end=first+body,last=choiceLimit()
        if(!last)w+=10
        // Clip the targets to the same list rectangle as the shared HUD.
        // Converter lists have 8px of padding at both ends.
        local index=optionOffset>start-first?(optionOffset-start+first)/(h+2):0
        for(local j=index;j<choices.len();j++){
            local i=choices[j],py=start+(h+2)*j-optionOffset
            if(py>=end)break
            local t=py<first?first:py,b=py+h>end?end:py+h
            if(b<=t)continue
            target("scroll_option_"+j,px,t,w,b-t,0.065)
            local selected=(settings?language:choice?s.to:s.from)==i
            if(selected){
                local light=settings && theme==lightTheme
                choiceBand(px,t,w,b-t,h,light?"15 108 189":white,0.074,light?24:20)
                choiceBand(px,t,3,b-t,h,accent,0.069)
            }else if(theme>1 && theme!=lightTheme)choiceBand(px,t,w,b-t,h,palette()[8],0.074)
            if(py+h/2<first+8 || py+h/2>end-8)continue
            if(selected)px+=3
            if(settings)drawRun(choiceLabels[i],px+15,py+20,16,w-30,ink,0.055)
            else{
                drawRun(locales[language][3][mode][i],px+10,py+15,14,w-(currency?124:26),ink,0.055)
                if(currency){
                    local row=units[mode][i]
                    if(row[3]){
                        local kind=locales[language][2].currency_kind
                        local span=clamp(phrases[kind][2]*0.75,75)
                        label(px+w-124,py+15,row[4]+" ·",12,111-span,"right",dim,0.055)
                        drawRun(kind,px+w-10-span,py+15,12,span,dim,0.055)
                    }else label(px+w-110,py+15,meta(row),12,100,"right",dim,0.055)
                }
            }
            if(selected)px-=3
        }
        scrollTrack("options",left+width-(settings?17:9),first,body,choiceContent(),optionOffset,last,"prev","next",0.067)
    }
}
function drawDocument(){
    targets=[]
    rect(0,0,1920,1080,"8 10 14",0.093,188)
    rect(560,162,800,756,palette()[11],0.085)
    outline(560,162,800,756,accent,0.083)
    if(doc=="source")label(585,205,"Roselt Calculator",30,745,"left",ink,0.055)
    else phrase("settings_link_"+doc+"_label",585,205,30,745,ink,0.055)
    local lines=documents[doc],last=documentLimit()
    scrollTrack("document",1327,237,documentHeight,documentStep*lines.len(),documentTop,last,
        "prev","next",0.067)
    for(local i=documentTop/documentStep;i<lines.len();i++){
        local y=i*documentStep-documentTop
        if(y>=documentHeight)break
        if(lines[i]!=null)drawRun(lines[i],585,246.5+y,16,last?744:754,ink,0.078)
    }
    // Clip partial lines to the same viewport as the scrolling HUD.
    if(last){
        rect(578,217,764,20,palette()[11],0.075)
        rect(578,855,764,20,palette()[11],0.075)
    }
    button("document_close",930,857,60,34,"Close",false,17)
}
