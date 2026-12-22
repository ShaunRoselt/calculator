prefs <- true
about <- true
function primaryDisplay(){
    if(s.error!="")return s.error
    if(s.readout!="")return s.readout
    if(mode=="programmer")return progValue(s.radix)
    if(mode=="scientific" && s.stack.len() && s.stack[s.stack.len()-1]=="~")return "-"
    if(s.fe)return scientificNumber(s.value)
    if(mode=="standard" && s.done)return formatted(displayDigits(s.value))
    if(mode=="scientific" && s.stack.len() && (s.value==constantValue("pi") || s.value==constantValue("e")))return formatted(s.value)
    if(mode=="scientific" && (s.done || s.reset))return scientificDisplay(s.value,s.fe)
    return s.done || (mode=="scientific" && s.reset)?formatted(s.value):s.value
}
function amount(field){
    local v=s.field==field?s.value:s.other
    return localNumber(formatted(v))
}
function localNumber(value){
    local i=value.find(".")
    return i==null?value:value.slice(0,i)+","+value.slice(i+1)
}
// The shared list has a 928px viewport, with 2px above the first
// row and 12px below the last. The end seldom falls on a row boundary.
function collectionStep(){return s.tab=="history"?63:71}
function collectionLimit(){
    local end=s[s.tab].len()*collectionStep()+14-928
    return end>0?end:0
}
function collectionWidth(){return collectionLimit()>0?247:257}
function memoryRowAtPointer(){
    if(s.tab!="memory" || page!=modePage() || y<98 || y>=1026 || x<1648 || x>=1648+collectionWidth())return -1
    local offset=(y-100+s.offset).tointeger(),row=offset/71
    if(offset<0 || row>=s.memory.len() || offset%71>=68)return -1
    local t=134+row*71-s.offset
    if(t<98 || t+34>1026)return -1
    return row
}
function showMemoryActions(row){
    local l=1473+collectionWidth(),t=134+row*71-s.offset
    foreach(i,title in ["MC","M+","M−"]){
        rect(l+i*59,t,55,34,palette()[8],0.07)
        label(l+i*59,t+17,title,17,55,"center",ink,0.055)
    }
}
function scrollCollection(delta){
    s.offset=clamp(s.offset+delta*collectionStep(),collectionLimit()).tointeger()
}
function collectionTabs(){
    local text=locales[language][2],memory=mode=="standard" || mode=="scientific" || mode=="programmer"
    local first=phrases[text.collection_history_label][2]-4
    local second=memory?phrases[text.collection_memory_label][2]-4:0
    local maxWidth=memory?234:256
    local scale=first+second>maxWidth?maxWidth.tofloat()/(first+second):1.0
    local cursor=1649.0
    foreach(name in ["history","memory"]){
        if(name=="memory" && !memory)break
        local left=floor(cursor+0.5).tointeger()
        cursor+=(name=="history"?first:second)*scale
        local width=floor(cursor+0.5).tointeger()-left
        local id="collection_"+name
        target(id,left,64,width,31,0.14)
        if(name==s.tab)inlineBand(left,92,width,3,accent,0.15)
        drawRun(text[id+"_label"],left,73.5,16*scale,width+5,ink,0.12)
        cursor+=22
    }
}
function drawHistory(){
    collectionTabs()
    local history=s.tab=="history", h=s[s.tab]
    if(!h.len()){
        if(locales[language][0]!="en" && phrase(s.tab+"_empty",1648,110,16,254,dim,0.12))return
        label(1648,110,history?"History is empty":"Memory is empty",16,256,"left",dim)
        return
    }
    local step=collectionStep(),last=collectionLimit(),w=collectionWidth()
    local compact=h.len()>6 || mode=="programmer"
    if(last>0){
        scrollTrack("collection",1912,98,928,14+h.len()*step,s.offset,last,
            "list_prev","list_next",0.14)
    }
    for(local i=s.offset/step;i<h.len();i++){
        local row=h[i], pos=100+step*i-s.offset
        if(pos>=1026)break
        local top=pos<98?98:pos,end=pos+(history?57:37)
        if(end>1026)end=1026
        if(end>top)target("collection_item_"+i,1648,top,w,end-top)
        // Sprites have no scissor rectangle. Draw each line only when
        // its center is inside the list, leaving the tabs unobstructed.
        local title=history && pos+17>=104 && pos+17<=1021
        local cy=pos+(history?39:19),result=cy>=105 && cy<=1021
        if(mode=="date" && history && row[3]!=null){
            if(title)drawRuns(row[3][0],1648,pos+17,14,w,dim,0.124,true)
            if(result)drawRuns(row[3][1],1648,cy,17,w,ink,0.124,true,true)
            continue
        }
        if(history && mode in units && row[3]!=null){
            local data=row[2],labels=row[3]
            if(title)drawUnitAmount(data[4],labels[0],pos+17,14,dim,labels[2],w)
            if(result)drawUnitAmount(data[5],labels[1],cy,17,ink,labels[2],w)
            continue
        }
        if(title)label(1648,pos+17,collectionShape(row[0],"type",14,w,compact),14,w,"right",dim)
        local value=history?row[1]:mode=="programmer"?row:formatted(row)
        if(result)label(1648,cy,collectionShape(value,"bold",17,w,compact),17,w,"right",ink,0.124,600)
        if(!history && pos+34>=98 && pos+68<=1026){
            foreach(k,id in ["clear","add","subtract"]){
                target("memory_"+id+"_"+i,1473+w+k*59,pos+34,55,34,0.064)
            }
        }
    }
    target("clear_list",1869,1032,36,36)
    icon(1879,1042,"delete",17,0.125)
}
// The bit grid repeats the same 64 position numbers and two digits on
// every redraw. Their typeface and advances are independent of the theme.
bitLabels <- []
for(local i=0;i<64;i++)bitLabels.append(textShape(i.tostring(),"type",false))
// A longer entry used to shift the keypad and History into different
// sprite slots on every digit. Draw the changing lines last so their
// length cannot invalidate the rest of the screen.
entryPages <- {}
entrySlots <- null
foreach(name in ["standard","scientific","scientific_shift"]){
    local fixed=[],entry=[]
    foreach(row in layers[name]){
        local id=row[0]
        if(id=="standard_display" || id=="standard_expression" ||
           id=="scientific_display" || id=="scientific_expression" ||
           id=="scientific_key_3_label")entry.append(row)
        else fixed.append(row)
    }
    entryPages[name] <- {fixed=fixed,entry=entry}
}
function drawPage(name,onlyPopup=false,rows=null){
    local menu=name=="menu",bits=mode=="programmer"?bitsOf(s.value,s.width):""
    local grid=name=="programmer_bits" || name=="programmer_bits_short"
    local shift=grid?(s.width==64?s.bitScroll:(32-s.width)/4*55):0
    local nav=themes[theme][8].menu
    local programmer=themes[theme][8].programmer
    local covered=page=="commands" || page=="picker" || (name=="graph_options" && page=="editor")
    local equivalent=null,switchBox=null,enabled=false
    local toolbar=locales[language][10]
    foreach(r in rows==null?layers[name]:rows){
        local id=r[0], l=r[1], t=r[2], w=r[3]-l, h=r[4]-t, popup=menu || r[5], kind=r[6], v=r[7]
        if(menu && !showAwards && starts(id,"mode_achievements"))continue
        if(mode=="graphing" && !menu){
            if(starts(id,"graph_grid") || starts(id,"graph_tick") || starts(id,"graph_entry_") || starts(id,"graph_visibility_"))continue
            if(s.analysis && l>1524 && t>49)continue
        }
        if(grid && (id=="BitPosition" || starts(id,"bit_"))){
            if(onlyPopup)continue
            local pos=id=="BitPosition"?v.tointeger():id.slice(4).tointeger()
            if(pos>=s.width)continue
            // Four bits per row, at the shared HUD's 55px pitch. A
            // smaller word uses the full width with no scrollbar.
            t-=shift
            if(kind=="key"){
                if(t+h<=376 || t>=1076)continue
                if(t<376){h-=376-t;t=376}
                if(t+h>1076)h=1076-t
                target(id,l,t,w,h,0.14)
            }else if(t<376 || t+h>1076){
                // Keep each digit in its own sprite as rows cross the clip.
                // Reassigning the rest of the grid every tick can leave
                // stale glyphs on screen, including the History text.
                if(kind=="type"){
                    for(local i=0;i<v.len() && used<slotCount;i++)hideSlot(used++)
                }
            }else{
                local position=id=="BitPosition"
                local index=position?pos:bits[s.width-pos-1]-48
                local color=position?programmer.position:programmer.bits[index]
                label(l,t+h*0.5,bitLabels[index],r[8],w+2,r[11],color,0.12)
            }
            continue
        }
        if(onlyPopup && !r[5])continue
        // An icon shares its button's ID. Keep its own size while the
        // label, hit area and next menu follow the translated text.
        if(id in toolbar){
            local box=toolbar[id]
            if(kind=="icon")l=box[2]
            else{l=box[0];w=box[1]-l}
        }
        if(name=="editor" || name=="editor_invalid" || name=="document")popup=true
        if(name=="calendar" && editField=="b")t+=83
        if(id=="calendar_today")w=76
        if(id=="date_mode_difference" || id=="date_mode_shift")v=(id=="date_mode_shift")==s.shiftDate?"52 81 100":""
        if(id=="RadioMark" || starts(id,"date_mode_add") || starts(id,"date_mode_subtract")){
            if(id=="date_mode_add")drawDateOperation(l,t)
            continue
        }
        if(starts(id,"date_edit_from") || starts(id,"date_edit_to") || starts(id,"date_edit_baseDate")){
            if(kind=="key")drawDateTrigger(id,l,t)
            continue
        }
        if(name=="calendar" && starts(id,"calendar_cell_")){
            if(kind=="type")continue
            local day=cellDate(id.slice(14).tointeger())
            if(day<1 || day>yearStart(10000))continue
            local raw=compactDate(day),selected=raw==s[editField]
            local outside=monthIndex(raw)!=calendarMonth
            target(id,l,t,w,h,0.064)
            rect(l,t,w,h,selected?palette()[9]:palette()[8],0.07)
            if(selected || raw==referenceDate){
                layer("today"+w,-1,l,t,0.068,0.068,accent)
            }
            label(l,t+h*0.5,raw.slice(6).tointeger(),14,w,"center",ink,0.055,400,outside && !selected?inactiveAlpha:255)
            continue
        }
        local bg=popup?0.075:0.16, fg=popup?0.055:0.12
        // An editor or graph theme list sits in front of the whole popup.
        if(popup && covered){bg=0.115;fg=0.105}
        if(starts(id,"collection_"))continue
        if(id=="clear_history" || id=="navigation_scrim" || id=="calendar_scrim")continue
        if(id=="settings_repeat" || id=="settings_achievements"){
            switchBox=r;enabled=id=="settings_repeat"?repeatEquals:showAwards
            continue
        }
        if(kind=="key" || kind=="box"){
            if(kind=="key")target(id,l,t,w,h,popup?0.064:0.14)
            if(id=="SwitchTrack" && switchBox!=null)v=enabled?"72 149 186":"69 71 80"
            if(id=="SwitchThumb" && switchBox!=null)l=switchBox[1]+(enabled?23:2)
            if(id=="SwitchTrack" && mode=="currency" && !s.crypto)v="72 75 84"
            if(id=="SwitchThumb" && mode=="currency" && !s.crypto)l-=15
            if(id=="Navigation"){rect(l,t,w,h,palette()[15],0.084,nav.opacity);continue}
            if(id=="SettingsCard")bg=0.204
            if(id=="PreferenceRow")bg=0.19
            // The selected trace button and its toolbar must occupy separate
            // depth planes even when their two rectangles start at the same point.
            if(id=="GraphSurfaceTools" || id=="GraphZoom")bg=0.166
            if(id=="SwitchThumb")bg=0.15
            if(id=="graph_canvas"){
                local colors=themes[s.graphTheme?s.graphTheme:theme][1]
                rect(l,t,w,h,colors[12],0.209)
                continue
            }
            if((id=="graph_trace_toggle" && s.trace) || (id=="graph_key_0" && s.shift) ||
               (id=="science_1" && s.fe) || (id=="science_hyp" && s.hyp) ||
               ((id=="scientific_key_0" || id=="science_shift") && s.shift) ||
               (id=="programmer_keys_open" && !s.bitsOpen) || (id=="programmer_bits_open" && s.bitsOpen) ||
               (id=="date_mode_shift" && s.shiftDate) || (id=="date_mode_difference" && !s.shiftDate)){
                rect(l,t,w,h,palette()[9],bg)
                outline(l,t,w,h,accent,bg-0.004)
                continue
            }
            if(id=="graph_options_panel")target("graph_options_background",l,t,w,h,0.08)
            // The calendar scrim dismisses the card only outside its bounds.
            // Its buttons sit in front of this non-interactive surface.
            if(id=="DateCalendarCard")target("calendar_background",l,t,w,h,0.08)
            if(starts(id,"graph_grid"))bg=0.19
            if(kind=="box" && popup)bg=covered?0.119:0.085
            if(starts(id,"base_")){
                if(id=="base_"+s.radix){
                    rect(l,t,w,h,programmer.fill,bg,programmer.opacity)
                    if(programmer.inset)outline(l,t,w,h,programmer.edge,bg-0.004)
                }
                continue
            }
            if(starts(id,"mode_") && menu){
                if(id=="mode_"+mode){
                    rect(l,t,w,h,nav.fill,bg,nav.fillOpacity)
                    if(nav.inset)outline(l,t,w,h,nav.edge,bg-0.004)
                }
                continue
            }
            if(kind=="key" && r.len()>8 && v==r[7]){
                keySurface(l,t,w,h,r[8],bg)
                continue
            }
            if(id=="SettingsCard" || id=="PreferenceRow" || id=="settings_theme" ||
                id=="settings_language" || id=="DateCalendarCard"){
                local focused=page=="picker" && ((id=="settings_theme" && picker=="themes") ||
                    (id=="settings_language" && picker=="language"))
                local surface=themes[theme][8],row=id=="PreferenceRow"
                rect(l,t,w,h,row?paper:palette()[16],bg,row?surface.windowOpacity:surface.panelOpacity)
                if(focused)outline(l,t,w,h,theme==lightTheme?"15 108 189":"83 181 235",bg-0.003)
                else if(theme==lightTheme)outline(l,t,w,h,"0 0 0",bg-0.003,18)
                else if(id=="DateCalendarCard")outline(l,t,w,h,white,bg-0.003,13)
                else outline(l,t,w,h,id=="PreferenceRow"?"45 46 52":"46 47 53",bg-0.003)
                continue
            }
            if(id=="OverlayCard")outline(l,t,w,h,accent,bg-0.003)
            if(popup && kind=="key" && v=="53 56 65"){
                rect(l,t,w,h,themes[theme][6],bg)
                continue
            }
            if(v=="48 49 54" && theme>1)v=palette()[16]
            if(v!="")rect(l,t,w,h,id=="SwitchThumb"?"244 244 245":themed(v),bg)
            continue
        }
        if(kind=="icon"){
            if(menu && id=="mode_"+mode)l+=nav.inset
            icon(l,t,v,w,fg)
            continue
        }
        local size=r[8],color=r[9],weight=r[10],align=r[11],alpha=255
        if(id=="converter_reference_label" || id=="converter_reference"){
            if(equivalent==null)equivalent=converterReference()
            if(equivalent=="")continue
        }
        color=r.len()>12?themes[theme][4][r[12]][2]:themed(color)
        if(menu && starts(id,"navigation_group_"))color=nav.heading
        if(menu && starts(id,"mode_")){
            local selected=id=="mode_"+mode+"_label"
            color=selected?nav.selected:nav.normal
            if(selected)l+=nav.inset
        }
        if(starts(id,"settings_link_"))color=themes[theme][8].link
        if(id=="settings_repeat_label" || id=="settings_achievements_label"){
            drawSwitchLabel(switchBox,l,t,size,fg,enabled)
            continue
        }
        if(id=="PreferenceSymbol"){
            local paint=themes[theme][8].preferences[0]
            color=paint[2]
            layer("preference",0,l,t,0.16,0.16,paint[0],paint[1])
        }
        if(starts(id,"graph_bound_") || id=="graph_thickness_label" || id=="graph_angle_label"){
            // Use the control bounds, not the width of the initial English
            // string. GRAD needs more space than the initial RAD caption.
            local box=targets.top(),pad=id=="graph_angle_label"?4:10
            l=box[1]+pad;w=box[3]-box[1]-2*pad
            if(localized(id,l,t+h*0.5,size,w,color,fg))continue
            if(id=="graph_angle_label")v=s.graphAngle
            else if(id=="graph_thickness_label")v="Line thickness  "+s.thickness
            else{
                local field=id.slice(12,16)
                v=boundNames[field]+"   "+graphNumber(s.bounds[field])
            }
            label(l,t+h*0.5,v,size,w,"center",color,fg,weight)
            continue
        }
        if(localized(id,l,t+h*0.5,size,w,color,fg))continue
        if(id=="settings_theme_label"){
            if(!theme && phrase("system",l,t+h*0.5,size,500,color,fg))continue
            v=themes[theme][0];w=650
        }
        if(id=="settings_about_title")layer("logos",theme,l-46,t+1,0.125,0.1,white)
        if(starts(id,"currency_symbol_") || starts(id,"currency_meta_")){
            local row=units.currency[id.find("from")!=null?s.from:s.to]
            if(starts(id,"currency_symbol_")){v=row[5];w=26}
            else {v=meta(row);w=255}
        }
        if(id=="converter_reference"){v=equivalent;w=810}
        if(id=="editor_value"){w=590;v=entry==""?"…":entry}
        if(id=="editor_title"){w=600;v=entryTitle}
        if(id=="editor_error"){
            // The shared layout centers the message, whose width depends
            // on whether this is a date, an offset or a graph bound.
            label(l+w*0.5-315,t+h*0.5,entryError,size,630,"center",color,fg,weight)
            continue
        }
        if(id=="calendar_month")v=monthNames[calendarMonth%12]+" "+(calendarMonth/12+1)
        if(id=="calendar_today_label"){v="Set today";w=70}
        if(id=="date_result"){
            try{v=dateResult()}catch(e){v=e.tostring()}
            w=1500
            if(!s.shiftDate){
                local n=abs(dateDays(s.a)-dateDays(s.b))
                if(n>=7)label(l,t+39,plural(n,"day"),15,900,"left",dim)
            }
        }
        if(starts(id,"date_edit_")){
            local field=id.slice(10,id.len()-6)
            v=s[field];w=90
        }
        if(id==mode+"_display"){
            v=primaryDisplay()
            // Panorama switches to the smaller top-aligned readout at
            // 23 characters. Keep all digits visible in the primary field.
            if(s.error=="" && v.len()>22){
                // The 45px line has a 27px center offset. When a binary
                // value shrinks to fit, keep the top of the line fixed.
                local run=textShape(v,"big",false)
                local fitted=readoutSize(run[0],w)
                label(l,t+0.6*fitted,run,45,w,align,color,fg,weight)
                continue
            }
            // Match the large Selawik baseline in the reference readout.
            if(s.error==""){t+=6;l-=2}
            if(s.error!=""){v=s.error;size=28}
        }
        if(id==mode+"_expression"){
            // The 13px expression line sits one pixel above the usual
            // baseline and ends at the exact right edge of the HUD box.
            label(l,t+h*0.5-1,s.expr,size,w,align,color,fg,weight,alpha,mode=="programmer")
            continue
        }
        if(starts(id,"programmer_key_") && id.find("_label")!=null){
            local key=keys[id.slice(0,id.len()-6)]
            if(key[0]=="noop" || (key[0]=="digit" && digits.find(key[1])>=radices[s.radix]))alpha=inactiveAlpha
        }
        // The baked label is centered for its initial caption. Keep its
        // center fixed when the shared HUD would reflow the new text.
        if(id=="scientific_key_3_label" || id=="programmer_key_3_label" || id=="programmer_word_label"){
            if(id=="programmer_word_label")v=s.width==64?"QWORD":s.width==32?"DWORD":s.width==16?"WORD":"BYTE"
            else v=clearCaption()
            label(l+w*0.5-40,t+h*0.5,v,size,80,"center",color,fg,weight)
            continue
        }
        if(id=="science_0_label"){v=s.angle;w=38}
        if(id=="BaseName"){
            color=programmer.baseColor
            if(v==s.radix)l+=programmer.inset
        }
        if(starts(id,"base_")){
            color=programmer.baseColor
            if(id=="base_"+s.radix+"_label"){l+=programmer.inset;w-=2*programmer.inset}
            v=collectionShape(progValue(id.slice(5,8)),"type",size,w,true)
        }
        if(!s.memory.len() && (id==mode+"_memory_0_label" || id==mode+"_memory_1_label"))alpha=inactiveAlpha
        if(starts(id,"graph_function_") && s.shift && (name=="graph_trig" || name=="graph_hyp")){v+="⁻¹";w+=11}
        if(id=="unit_from_label" || id=="unit_to_label")v=units[mode][id=="unit_from_label"?s.from:s.to][0]
        if(id=="value_from_label" || id=="value_to_label"){
            local active=(id=="value_from_label")==(s.field==0)
            v=amount(id=="value_from_label"?0:1)
            weight=active?700:300
            // Both fonts share a baseline. A field changes its weight on
            // selection, so do not center it within the baked line height.
            label(l,t+h-60.5,v,size,w+2,align,color,fg,weight)
            continue
        }
        label(l,t+h*0.5,v,size,w+2,align,color,fg,weight,alpha,mode=="programmer" && starts(id,"base_"))
    }
}
// A game can defer a frame when it runs out of script time. Retrying a
// draw must never replay the user's key or set the calculator's error flag.
deferFrame <- null
function draw(id=null,allowRetry=true){
    local old=used>hoverEnd?used:hoverEnd
    try{
        if(id==null || !redrawEntry(id))drawScene()
    }catch(e){
        if(!allowRetry || deferFrame==null || !deferFrame(e))throw e
        // The interrupted draw may have reset the counters before hiding
        // trailing sprites. Keep both ranges for the next full redraw.
        if(hoverEnd<old)hoverEnd=old
        entrySlots=null
        curveSlots=null
    }
}
function drawScene(){
    local old=used>hoverEnd?used:hoverEnd
    // A hidden calculator, another page, or an interrupted draw must
    // invalidate the old curve range before any slots are reassigned.
    local previousCurves=curveSlots
    curveSlots=null
    entrySlots=null
    hoverEnd=0;hoverMemory=-1;hover=null
    hideSlot(slotCount+1)
    used=0
    targets=[]
    if(page=="hidden"){
        for(local i=0;i<old;i++)hideSlot(i)
        hideSlot(slotCount);hideSlot(slotCount+1);hover=null
        return
    }
    rect(0,0,1920,1080,paper,0.22)
    local style=themes[theme]
    if(style[2]!="")layer(style[2],-1,0,0,0.214,0.321,white)
    // Draw the command sheet directly on the themed backdrop. A full
    // localized History can otherwise crowd out the last keyboard rows.
    if(page=="commands"){
        drawCommands()
        for(local i=used;i<old;i++)hideSlot(i)
        movePointer()
        return
    }
    if(style[2]!="" && mode!="graphing" && mode!="settings" && mode!="achievements")rect(1632,50,288,1026,paper,0.211,style[8].windowOpacity)
    if(style[3]!="" && (mode=="standard" || mode=="scientific"))
        layer(style[3],-1,4,50,0.201,0.3015,white)
    if(style[7] && canPaste())layer("mascot",-1,1514,36,0.195,0.195*106/108,white)
    local layout=mode
    if(mode=="scientific" && s.shift)layout="scientific_shift"
    if(mode=="programmer" && s.bitsOpen)layout=s.width==64?"programmer_bits":"programmer_bits_short"
    if(mode=="date")layout=s.shiftDate?(s.subtract?"date_sub":"date_shift"):"date"
    if(mode=="settings")layout=prefs?(about?"settings":"settings_prefs"):(about?"settings_about":"settings_closed")
    if(mode=="graphing" && s.graphOptions)layout="graph_options"
    local typing=layout in entryPages && page==layout && s.panel=="" && s.error==""
    if(typing)drawPage(layout,false,entryPages[layout].fixed)
    else if(mode=="achievements")drawAchievements()
    else drawPage(layout)
    if(layout=="programmer_bits"){
        scrollTrack("bits",1620,376,700,880,s.bitScroll,180,"bits_start","bits_end",0.14)
    }
    if(page=="programmer_ops" || page=="programmer_shift")drawPage(page,true)
    if(s.panel!="" && page!="menu" && s.panel!="date_modes")drawPage(s.panel,true)
    if(mode=="graphing"){
        drawExpressions()
        grid()
    }
    if(mode!="settings" && mode!="graphing" && mode!="achievements")drawHistory()
    if(page=="calendar" || page=="editor" || page=="date_modes"){
        targets=[]
        if(page=="editor")rect(0,0,1920,1080,"8 10 14",0.09,188)
        drawPage(page=="editor" && entryError!=""?"editor_invalid":page,page=="date_modes")
    }
    if(page=="menu"){
        rect(0,0,1920,1080,"0 0 0",0.09,163)
        targets=[]
        drawPage("menu")
    }
    if(page=="picker")drawPicker()
    if(page=="document")drawDocument()
    if(mode=="graphing")drawCurves(previousCurves)
    if(typing){
        local start=used
        drawPage(layout,false,entryPages[layout].entry)
        entrySlots={owner=s,page=layout,start=start}
    }
    for(local i=used;i<old;i++)hideSlot(i)
    movePointer()
}
function redrawEntry(id){
    if(entrySlots==null || entrySlots.owner!=s || entrySlots.page!=page ||
       s.error!="" || id==null || !(id in keys))return false
    local action=keys[id][0]
    if(action!="digit" && action!="decimal" && action!="backspace")return false
    local old=used>hoverEnd?used:hoverEnd
    used=entrySlots.start
    drawPage(page,false,entryPages[page].entry)
    for(local i=used;i<old;i++)hideSlot(i)
    // A Memory row can have temporary buttons after the last digit.
    hover=null;hoverEnd=0;hoverMemory=-1
    movePointer()
    return true
}
function scrollList(delta){
    if(page=="picker" || page=="document")scrollOptions(delta,true)
    else if(page!=modePage() || page=="date_modes")return
    else if(mode=="achievements")scrollAwards(delta)
    else if(page=="programmer_bits" && s.width==64 && x<1632)
        s.bitScroll=clamp(s.bitScroll+delta*55,180).tointeger()
    else if(mode=="graphing" && s.analysis)scrollAnalysis(delta)
    else if(mode=="graphing")scrollExpressions(delta)
    else scrollCollection(delta)
}
// Only the thumb captures the pointer. Keep regular keys responsive on
// button down and preserve a short tap on either half for page scrolling.
drag <- null
function dragScroll(){
    if(drag==null)return false
    if(drag.page!=page || drag.owner!=s || s.tab!=drag.tab){
        drag=null
        return false
    }
    local dy=y-drag.y0
    if(!drag.moved && fabs(dy)<3 && fabs(x-drag.x0)<3)return false
    drag.moved=true
    local t=drag.track
    local raw=t.position+dy*t.last/t.travel
    local value=floor(clamp(raw,t.last)/t.step+0.5).tointeger()*t.step
    if(value==drag.value)return false
    drag.value=value
    if(t.kind=="bits")s.bitScroll=value
    else if(t.kind=="awards")awardTop=value
    else if(t.kind=="collection")s.offset=value
    else if(t.kind=="analysis")analysisTop=value
    else if(t.kind=="expressions")s.graphTop=value
    else if(t.kind=="document")documentTop=value
    else if(t.kind=="options" && scrollingChoices())optionOffset=value
    else listTop=value
    draw()
    return true
}
function primary(down){
    if(down){
        drag=null
        local row=hitTest()
        if(page!="hidden" && row!=null && row.len()>6){
            local t=row[6]
            if(y>=t.top && y<t.top+t.size){
                drag={track=t,owner=s,page=page,tab=s.tab,x0=x,y0=y,value=t.position,moved=false}
                return
            }
        }
        emit("click")
    }else if(drag!=null){
        dragScroll()
        local row=hitTest()
        local tap=drag!=null && !drag.moved && row!=null && row.len()>6 && row[6]==drag.track
        drag=null
        if(tap)emit("click")
    }
}
function clickAt(){
    local r=hitTest()
    if(page=="commands"){
        if(r!=null)commandKey(r[0])
        else if(x<470 || x>=1450 || y<226 || y>=854)page=modePage()
        return
    }
    if(r!=null){
        local id=r[0]
        if(id=="calendar_background")return
        press(id)
        return id
    }
    // Empty space between the keypad buttons must not discard an edit.
    if(page=="editor" || page=="document")return
    if(mode=="graphing" && page==modePage() && x>=4 && x<1524 && y>=50 && y<1076){
        graphKey("sample");return
    }
    if(page==modePage())closePanel()
    else page=modePage()
}
function emit(action){
    if(action!="move")drag=null
    if(page=="hidden"){
        if(action=="menu" || action=="click"){runCommand("calc");draw()}
        return
    }
    if(action=="move"){
        if(!dragScroll())movePointer()
        return
    }
    local id=null
    try {
        if(mode=="graphing")s.error=""
        if(action=="undo" || action=="redo")restore(action=="undo")
        else if(action=="menu"){
            if(page!=modePage())page=modePage()
            else if(s.panel!="" || page=="graph_options")closePanel()
            else if(mode=="settings" || mode=="achievements")activate(previousMode)
            else page="menu"
        }else if(action=="up" || action=="down"){
            if(page!="commands")scrollList(action=="down"?1:-1)
        }
        else {
            local old=snapshot(), previous=mode
            local command=page=="commands"
            id=clickAt()
            if(!command)rememberChange(previous,old)
        }
        if(mode=="graphing" && page!="menu")sampleGraph()
    }catch(e){
        s.error=e.tostring()
        printl("ROSELT error "+s.error)
    }
    draw(id)
}
