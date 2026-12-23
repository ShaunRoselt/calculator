// Included in the development chamber only. Exercise real Portal 2 fire events.
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function rc(){return Entities.FindByName(null,"rc").GetScriptScope()}
function snap(){SendToConsole("screenshot")}
function clickPoint(x,y){
    local ui=rc()
    ui.x=x;ui.y=y
    SendToConsole("+attack")
    after(0.08,"SendToConsole(\"-attack\")")
}
function checkCalendar(inside){
    local ui=rc()
    if(ui.page!=(inside?"calendar":"date"))printl("PROBE calendar click FAILED")
    else printl(inside?"PROBE calendar heading preserved":"PROBE calendar dismissed outside")
}
function checkEditor(corrected){
    local ui=rc()
    if(ui.page!="editor" || ui.entry!=(corrected?"2":"10") ||
       (ui.entryError=="")!=corrected || ui.targets[0][2]!=(corrected?493:502))
        printl("PROBE editor FAILED")
    else printl(corrected?"PROBE editor corrected":"PROBE editor preserved")
}
function tap(id){
    local ui=rc()
    foreach(row in ui.targets){
        if(row[0]!=id)continue
        clickPoint((row[1]+row[3])/2.0,(row[2]+row[4])/2.0)
        return
    }
    printl("PROBE missing "+id+" on "+ui.page)
}
function report(){
    local ui=rc()
    if(ui.mode=="date")printl("PROBE date answer "+ui.dateAnswer())
    if(ui.mode=="length")printl("PROBE length "+ui.s.value+" history "+ui.s.history.len())
    if(ui.page=="programmer_bits")printl("PROBE bits "+ui.s.width+" scroll "+ui.s.bitScroll+" value "+ui.s.value)
    if(ui.page=="commands"){
        printl("PROBE camera blur "+(ui.blur?"enabled":"disabled"))
        printl("PROBE mouse speed "+ui.pointerSpeeds[ui.pointerSpeed])
        printl("PROBE fast input "+(ui.fastInput?"on":"off")+" frame "+FrameTime())
    }
    if(ui.mode=="standard")printl("PROBE "+ui.s.tab+" offset "+ui.s.offset+" count "+ui.s[ui.s.tab].len()+" number "+ui.primaryDisplay())
    if((ui.mode=="date" || ui.mode=="length") && ui.s.history.len()>=2 &&
        ui.s.history[0][3]!=null && ui.s.history[1][3]==null)printl("PROBE mixed history "+ui.mode)
    printl("PROBE display "+ui.s.expr+" history "+ui.s.history.len())
    printl("PROBE "+ui.page+" = "+ui.s.value+" error="+ui.s.error+" graph="+ui.activeLine().plotted)
    snap()
}
function checkPointer(){
    local ui=rc()
    // Move away from the bottom edge without waiting for a pitch reset.
    local ok=ui.x>1900 && ui.y>970 && ui.y<1000
    printl("PROBE edge reversal "+(ok?"passed":"FAILED")+" at "+ui.x+", "+ui.y)
}
// Use the engine's button edges. Move outside the track while holding
// primary fire, then verify that releasing over the graph does not trace.
function grabAnalysis(){
    local ui=rc()
    ui.x=1899.0;ui.y=355.0
    SendToConsole("+attack")
}
function checkAnalysisHold(){
    local ui=rc()
    if(ui.drag==null || ui.analysisTop!=26){printl("PROBE analysis hold FAILED at "+ui.analysisTop);return}
    printl("PROBE analysis held at 26")
}
// Drive real camera angles without desktop input. Every 20 steps, pause
// long enough for logic_measure_movement to deliver the last sample.
function sweepStep(index,dx,dy){
    GetPlayer().SetAngles(dy*index*0.022,-dx*index*0.022,0)
}
function sweepCheck(index,dx,dy){
    local ui=rc(),x0=960+index*dx,y0=540+index*dy
    local error=sqrt(pow(ui.x-x0,2)+pow(ui.y-y0,2))
    printl("PROBE sweep "+(error<0.5?"passed":"FAILED")+" at "+x0+","+y0+" deviation "+error)
}
function OnPostSpawn(){
    after(165,"SendToConsole(\"quit\")")
    local t=1.0
    foreach(dir in [[21,0],[0,-11],[-14,12]]){
        foreach(direction in [1,-1]){
            for(local i=0;i<=40;i++){
                local coords="("+(direction>0?i:40-i)+","+dir[0]+","+dir[1]+")"
                after(t,"sweepStep"+coords)
                t+=0.033
                if(i && !(i%20)){
                    after(t+0.17,"sweepCheck"+coords)
                    t+=0.29
                }
            }
        }
    }
    after(t+0.15,"runSuite()")
}
function runSuite(){
    printl("PROBE starting frame "+FrameTime())
    // Capture the same empty sidebar before, during and after turning.
    // The pointer must travel while the label and tabs stay at fixed pixels.
    after(0.9,"snap()")
    after(1.1,"SendToConsole(\"+left\")")
    after(1.36,"snap()")
    after(1.6,"SendToConsole(\"-left\")")
    after(1.8,"GetPlayer().SetAngles(80,0,0)")
    after(2.1,"snap()")
    after(2.35,"GetPlayer().SetAngles(78,0,0)")
    after(2.65,"checkPointer()")
    local timer=3.1
    foreach(id in ["standard_key_17","standard_key_19","standard_key_18","standard_key_23","",
        "standard_memory_4","collection_memory","","collection_history","standard_key_23","",
        "navigation","mode_scientific","scientific_key_28","scientific_key_32","science_2","science_option_0","",
        "navigation","mode_programmer","base_HEX","programmer_key_0","programmer_key_25","",
        "programmer_bits_open","bit_63","","bit_63","programmer_keys_open",
        "navigation","mode_graphing","graph_key_8","graph_key_5","graph_key_34","","turn",
        "graph_entry_0","graph_trace_toggle","graph_style_0","graph_color_0","graph_line_0","",
        "graph_options","graph_bound_xMax","editor_clear","editor_digit_8","editor_save",
        "graph_left","graph_angle","graph_thickness","","graph_reset",
        "graph_bound_xMin","editor_clear","editor_digit_1","editor_digit_0","editor_save","editor_gap","",
        "editor_clear","editor_digit_2","editor_corrected","editor_close",
        "graph_theme","","picker_next","","picker_letter_S","picker_letter_O","picker_letter_U","","picker_option_0","",
        "graph_theme","picker_option_0","graph_options",
        "graph_analyze_0","","graph_analysis_close","graph_entry_1","graph_group_trig","graph_function_0","graph_key_8","graph_key_12","graph_key_34","",
        "navigation","mode_length","converter_key_9","","unit_from","",
        "dismiss","navigation","mode_currency","currency_key_9","","unit_to","",
        "next","","dismiss","currency_crypto","unit_from","picker_search_toggle","picker_letter_U","picker_letter_S","picker_letter_D","","scroll_option_0","","navigation","mode_date",
        "date_edit_to","calendar_gap","date_edit_from","","calendar_next","calendar_prev","calendar_cell_11",
        "date_mode_toggle","date_mode_shift","date_edit_days","editor_clear","editor_digit_5","","editor_save",
        "date_mode_subtract","","navigation","mode_settings","settings_repeat","","settings_theme","","next","theme_option_5","","settings_language","","scroll_option_0","","settings_link_license","","document_close","settings_language","scroll_option_3","","settings_theme","next","next","next","next","next","theme_option_20","","settings_back","navigation","",
        "mode_scientific","scientific_key_0","science_2","science_hyp","navigation","mode_settings","settings_back","",
        "science_2","navigation","mode_programmer","programmer_bits_open","programmer_bitwise","",
        "programmer_bitwise","navigation","mode_length","","collection_item_0","",
        "hold","pointer_slower","rotation","input_rate","","pointer_faster","pointer_faster","pointer_reset","rotation","input_rate","","close","",
        "navigation","mode_programmer","bits_end","bit_0","","bit_0","bits_start","programmer_word","",
        "programmer_word","","programmer_word","","programmer_word","programmer_keys_open",
        "navigation","mode_settings","settings_language","next","next","scroll_option_22",
        "settings_theme","next","theme_option_7","settings_back","navigation","mode_standard","",
        "navigation","mode_settings","settings_theme","next","theme_option_6","settings_back","",
        "navigation","mode_settings","settings_theme","next","theme_option_4","settings_back","",
        "navigation","mode_length","converter_key_9","","navigation","mode_date","date_mode_add","",
        "navigation","mode_settings","settings_repeat","settings_theme","theme_option_0","settings_back",
        "navigation","mode_standard","standard_key_2","standard_key_16","standard_key_7","standard_key_18",
        "standard_key_23","standard_memory_4","standard_key_2","standard_memory_1","standard_key_11",
        "standard_key_18","standard_key_23","","standard_key_2","standard_key_17",
        "standard_memory_4","standard_memory_4","standard_memory_4","standard_memory_4","standard_memory_4",
        "standard_memory_4","standard_memory_4","standard_memory_4","standard_memory_4","standard_memory_4",
        "standard_memory_4","standard_memory_4","standard_memory_4","standard_memory_4",
        "collection_memory","","list_next","collection_item_15","","memory_clear_15","",
        "collection_history","clear_list","standard_key_2","standard_key_16","standard_key_19","standard_key_16",
        "standard_key_23","standard_key_23","standard_key_23","standard_key_23","standard_key_23","standard_key_23",
        "standard_key_23","standard_key_23","standard_key_23","standard_key_23","standard_key_23","standard_key_23",
        "standard_key_23","standard_key_23","standard_key_23","standard_key_23","","list_next","collection_item_15",""]){
        if(id==""){
            after(timer,"report()")
            timer+=0.6
        }else if(id=="calendar_gap"){
            after(timer,"clickPoint(85.0,274.0)")
            after(timer+0.2,"checkCalendar(true)")
            after(timer+0.35,"clickPoint(330.0,274.0)")
            after(timer+0.55,"checkCalendar(false)")
            timer+=0.7
        }else if(id=="editor_gap"){
            after(timer,"clickPoint(855.0,512.0)")
            after(timer+0.2,"checkEditor(false)")
            timer+=0.35
        }else if(id=="editor_corrected"){
            after(timer,"checkEditor(true)")
            timer+=0.2
        }else if(id=="hold"){
            after(timer,"SendToConsole(\"+attack2\")")
            after(timer+0.75,"SendToConsole(\"-attack2\")")
            timer+=1.0
        }else if(id=="turn"){
            after(timer,"SendToConsole(\"+left\")")
            after(timer+0.2,"snap()")
            after(timer+0.4,"SendToConsole(\"-left\")")
            after(timer+0.65,"snap()")
            timer+=0.9
        }
        else {after(timer,"tap(\""+id+"\")");timer+=0.26}
    }
    for(local i=0;i<7;i++){
        if(i==2){
            // Return the camera to neutral before grabbing the thumb. Pause
            // halfway through a real drag, then resume without clicking again.
            after(timer,"sweepStep(0,0,0)")
            after(timer+0.25,"grabAnalysis()")
            for(local j=0;j<16;j++){
                local step=timer+0.43+j*0.095+(j>=8?2.0:0.0)
                after(step,"sweepStep("+(j+1)+",-32,36)")
            }
            after(timer+1.35,"checkAnalysisHold()")
            after(timer+3.03,"checkAnalysisHold()")
            after(timer+4.3,"SendToConsole(\"-attack\")")
            timer+=4.6
        }
        if(i==3){
            // Build the 64-bit examples before timing the full History draw.
            // Fifteen OR calculations plus the redraw can exceed a script tick.
            for(local first=0;first<15;first+=5){
                after(timer,"binaryHistory("+first+")")
                timer+=0.18
            }
        }
        after(timer,"stress("+i+")")
        after(timer+0.52,"snap()")
        timer+=0.9
    }
    // Fresh progress, using a calculation while the menu entry is hidden.
    after(timer,"prepareAwards()")
    timer+=0.8
    foreach(id in ["standard_key_17","standard_key_19","standard_key_18","standard_key_23",
        "navigation","mode_settings","settings_achievements","","settings_back","navigation","",
        "mode_achievements","","award_set_1","","award_filter_Unlocked","","award_filter_Locked",
        "award_set_1","award_set_8","award_next",""]){
        if(id==""){after(timer,"snap()");timer+=0.6}
        else{after(timer,"tap(\""+id+"\")");timer+=0.32}
    }
    after(timer,"checkAwards()")
    timer+=0.5
    foreach(index in [0,1,2,3,4]){
        after(timer,"scrollAwardList("+index+")")
        after(timer+0.55,"snap()")
        timer+=0.9
    }
    after(timer+1,"SendToConsole(\"quit\")")
}
function prepareAwards(){
    local ui=rc()
    foreach(i,lang in ui.locales)if(lang[0]=="en")ui.language=i
    ui.theme=0;ui.prefs=true
    ui.activate("standard");ui.clearAll()
    ui.awardTotals={};ui.earned={};ui.awardSeen={}
    ui.activate("standard");ui.draw()
}
function checkAwards(){
    local ui=rc()
    if(!ui.showAwards || ui.mode!="achievements" || ui.awardFilter!="Locked" || !(8 in ui.awardOpen) ||
       ui.awardTop!=516 || ui.earned.len()!=1 || !(1 in ui.earned) || ui.used>=ui.slotCount)
        printl("PROBE achievements FAILED")
    else printl("PROBE achievements passed")
}
function scrollAwardList(index){
    local ui=rc()
    if(index==0){
        foreach(id in ["award_filter_All","award_set_8","award_set_1"])ui.press(id)
    }else if(index==2){
        foreach(group in ui.awardSets)if(!(group.id in ui.awardOpen))ui.press("award_set_"+group.id)
    }else if(index==3){
        foreach(i,style in ui.themes)if(style[0]=="South Africa")ui.applyTheme(i)
    }
    ui.draw()
    local offset=[49,438,7536,387,7536][index],t=ui.targets.top()[6]
    ui.x=1891.0;ui.y=t.top+3.0
    ui.primary(true)
    ui.y+=(offset-ui.awardTop)*t.travel.tofloat()/t.last
    ui.dragScroll();ui.primary(false)
    ui.x=1520.0;ui.y=878.0;ui.movePointer()
    if(ui.awardTop!=offset || ui.used>=ui.slotCount || (index>=3 && ui.themes[ui.theme][2]==""))
        printl("PROBE award scroll FAILED")
    else printl("PROBE award scroll "+index+" offset="+ui.awardTop+" limit="+ui.awardLimit)
}
// Fill long lists directly to test the renderer independently of typing
// thousands of digits. Keep all setup in the development map.
function checkCalendars(ui){
    local checked=0
    foreach(lang in ui.locales){
        local cases=[]
        if(lang[5].system=="persian")cases=[["00010101",-621,9,11],["20240319",1402,11,29],
            ["20240320",1403,0,1],["99991231",9378,9,10]]
        if(lang[5].system=="buddhist")cases=[["00010101",544,0,3],["15821014",2125,9,4],
            ["15821015",2125,9,15],["99991231",10542,11,31]]
        foreach(row in cases){
            local parts=ui.calendarParts(row[0],lang[5])
            foreach(j,n in parts)if(n!=row[j+1])printl("PROBE calendar FAILED "+lang[0]+" "+row[0])
            checked++
        }
    }
    printl("PROBE calendar boundaries "+checked)
}
function binaryHistory(first){
    local ui=rc()
    if(first==0){
        ui.activate("programmer")
        ui.s.history.clear();ui.s.bitsOpen=false;ui.s.width=64;ui.s.radix="BIN"
        ui.page=ui.modePage()
    }
    for(local j=first;j<first+5;j++){
        ui.s.left="8273417536378302749";ui.s.pending="or";ui.s.value="70000000000000000"+(10+j)
        ui.finish(true)
    }
}
function stress(index){
    local ui=rc()
    // Keep the tail of the arrow clear of the binary expression at y=54.
    ui.x=1111;ui.y=index==3?12:25
    if(index==0){
        foreach(i,lang in ui.locales)if(lang[0]=="en")ui.language=i
        ui.activate("graphing")
        ui.s.lines=[ui.newLine(0)];ui.s.active=0;ui.s.style=-1
        ui.s.graphAngle="RAD";ui.s.bounds=ui.defaultBounds()
        ui.activeLine().value="x^2";ui.activeLine().color=1;ui.activeLine().style=2
        ui.commitLine();ui.sampleGraph()
    }else if(index==1){
        ui.activeLine().value="sin(x)/x";ui.activeLine().style=0
        ui.commitLine();ui.s.analysis=true;ui.sampleGraph()
    }else if(index==2){
        if(ui.drag!=null || !ui.analysisLast || ui.analysisTop!=ui.analysisLast)printl("PROBE analysis scroll FAILED")
        else printl("PROBE analysis drag released at "+ui.analysisTop)
    }else if(index==4){
        ui.press("programmer_bits_open")
        ui.press("navigation")
    }else if(index>=5){
        if(index==5)checkCalendars(ui)
        ui.activate("date")
        if(index==6)foreach(i,lang in ui.locales)if(lang[0]=="ar")ui.language=i
        ui.s.history.clear();ui.s.shiftDate=false;ui.s.a="00010101"
        for(local j=0;j<15;j++){
            ui.s.b="999912"+(16+j)
            ui.rememberDate()
        }
    }
    ui.draw()
    if(ui.used>=ui.slotCount || (index>=3 && ui.s.history.len()!=15))printl("PROBE stress FAILED")
    printl("PROBE stress "+index+" "+ui.page+" slots "+ui.used)
}
