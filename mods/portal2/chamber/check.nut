// Run from the repository root with the Squirrel interpreter after a map build.
// Load the same generated table of keys, units and hit targets that ships in the BSP.
dofile("mods/source1/pointer.nut")
dofile("mods/portal2/input.nut")
dofile(".build-tools/portal2/chamber/runtime.nut")
local checks=0
function expect(actual,want){
    if(actual!=want)throw "Expected "+want+" but got "+actual
    checks++
}
// Test the same input integrator as the map, including both pitch stops,
// yaw wrapping, tiny fluctuations while stationary and an immediate reversal.
function aim(p, a, wantX, wantY){
    moveByAim({x=p,y=a})
    expect(fabs(x-wantX)<0.1,true)
    expect(fabs(y-wantY)<0.1,true)
}
aim(0.0002,0.0002,960,540)
aim(2.2,-2.2,1060,640)
aim(89,-2.2,1060,1079)
aim(88.9948,-2.2,1060,1079)
aim(88.978,-2.2,1060,1078)
aim(86.8,-2.2,1060,979)
aim(-89,-2.2,1060,0)
aim(-88.9948,-2.2,1060,0)
aim(-88.978,-2.2,1060,1)
aim(-86.8,-2.2,1060,100)
yaw=179.0
aim(-86.8,-178.8,960,100)
aim(-86.8,179.0,1060,100)
aim(-86.8,120,1919,100)
aim(-86.8,122.2,1819,100)
aim(-86.8,178,0,100)
aim(-86.8,175.8,100,100)
expect(pointerSpeeds[pointerSpeed],100)
for(local i=0;i<20;i++)handleGameCommand("pointer_slower")
expect(pointerSpeeds[pointerSpeed],25)
aim(-86.8,175.8,100,100)
for(local i=1;i<=4;i++)aim(-86.8+0.022*i,175.8-0.022*i,100+0.25*i,100+0.25*i)
aim(-86.712,175.712,101,101)
for(local i=0;i<20;i++)handleGameCommand("pointer_faster")
expect(pointerSpeeds[pointerSpeed],200)
aim(-84.512,173.512,301,301)
aim(-64.512,153.512,1919,1079)
aim(-64.534,153.534,1917,1077)
handleGameCommand("pointer_reset")
expect(pointerSpeeds[pointerSpeed],100)
aim(-64.534,153.534,1917,1077)
// Saturate the camera, return to the command bar, then select a slower
// speed. The old eye reading can arrive once more before the adjustment.
local adjustment=null
function GetPlayer(){
    return {SetAngles=function(p,a,r){adjustment=[p,a,r]}}
}
eyes={}
foreach(direction in [-1,1]){
    for(local i=1;i<pointerSpeeds.len();i++){
        pointerSpeed=i
        x=1008.0;y=540.0;pitch=0.0;yaw=35.0
        local edge=direction>0?1079.0:0.0
        aim(direction*89.0,35,1008,edge)
        local initial=direction*89.0+(276-edge)*2.2/pointerSpeeds[i]
        aim(initial,35,1008,276)
        adjustment=null
        handleGameCommand("pointer_slower")
        expect(adjustment!=null,true)
        expect(adjustment[1],35)
        expect(adjustment[2],0)
        aim(initial,35,1008,276)
        local center=adjustment[0], step=2.2/pointerSpeeds[pointerSpeed]
        // Motion delivered with the new angle must survive the rebase.
        aim(center+step*7,35-step*4,1012,283)
        expect(pitchReset,null)
        aim(direction*89.0,35-step*4,1012,edge)
        aim(direction*88.9948,35-step*4,1012,edge)
        expect(y,edge)
        aim(direction*(89.0-step),35-step*4,1012,edge-direction)
        aim(-direction*89.0,35-step*4,1012,1079-edge)
    }
}
adjustment=null
x=1008.0;y=276.0;pitch=0.0;yaw=0.0
pointerSpeed=defaultPointerSpeed
handleGameCommand("pointer_slower")
expect(adjustment,null)
handleGameCommand("pointer_reset")
expect(adjustment,null)
eyes=null
x=960.0;y=540.0;pitch=0.0;yaw=0.0
function enter(ids){
    foreach(id in ids){
        local found=false
        foreach(b in pages[page])if(b[0]==id){found=true;break}
        if(!found)throw "No control "+id+" on "+page
        press(id)
    }
}
activate("standard")
enter(["standard_key_17","standard_key_19","standard_key_18","standard_key_23"])
expect(s.value,"5")
enter(["standard_key_23","standard_memory_4","standard_key_2","standard_memory_1"])
expect(s.value,"8")
expect(s.history.len(),2)
enter(["collection_memory","standard_memory_2"])
expect(s.memory[0],"16")
expect(basic("0.1","+","0.2"),"0.3")
expect(basic("-7.5","/","2.5"),"-3")
expect(basic("10","/","6"),"1.666666666666667")
expect(basic("0.003","*","2.5"),"0.0075")
local failed=false
try{basic("1","/","0")}catch(e){failed=true}
expect(failed,true)
enter(["navigation","mode_scientific","scientific_key_28","scientific_key_32","science_2","science_option_0"])
// Math.sin(30 * Math.PI / 180) rounds to the binary64 value immediately
// below one half. Preserve that value for subsequent operations.
expect(s.value,"0.499999999999999944488848768742172978818416595458984375")
expect(primaryDisplay(),"0.5")
expect(s.history[0][1],"0.5")
enter(["scientific_key_27","scientific_key_29","scientific_key_28","scientific_key_19","scientific_key_21","scientific_key_34"])
expect(s.value,"14")
enter(["scientific_key_27","scientific_key_0","scientific_key_5"])
expect(s.value,"8")
enter(["navigation","mode_programmer","base_HEX","programmer_key_0","programmer_key_25"])
expect(s.value,"175")
enter(["programmer_bits_open"])
for(local i=0;i<64;i++)enter(["bit_"+i])
expect(s.value,"-176")
enter(["programmer_keys_open","programmer_bitwise","bitwise_5"])
expect(s.value,"175")
expect(programmer("1","lsh","63",64),"-9223372036854775808")
expect(programmer("3","xor","7",64),"4")
enter(["navigation","mode_date","date_mode_toggle","date_mode_shift"])
press("date_edit_baseDate")
enter(["calendar_enter_date","editor_clear"])
foreach(c in "20240228")press("editor_digit_"+(c-48))
press("editor_save")
press("date_edit_days")
enter(["editor_clear","editor_digit_1","editor_save"])
expect(dateAnswer(),"2024-02-29")
press("date_mode_subtract")
expect(dateAnswer(),"2024-02-27")
s.baseDate="20240331";s.months="1";s.days="0"
expect(dateAnswer(),"2024-02-29")
s.a="20240229";s.b="20260309";s.shiftDate=false
expect(dateAnswer(),"2 years, 1 week, 2 days")
press("date_edit_from")
press("calendar_prev")
press("calendar_next")
press("calendar_cell_4")
expect(s.a,"20240201")
expect(dateString(dateDays("19000228")+1),"1900-03-01")
expect(dateString(dateDays("20000228")+1),"2000-02-29")
foreach(name,rows in units){
    enter(["navigation","mode_"+name])
    enter([name=="currency"?"currency_key_9":"converter_key_9"])
    if(name=="length")expect(converterValue(),"1.1")
    foreach(i,row in rows){
        s.from=i;s.to=i;s.value="1"
        expect(fabs(converterValue().tofloat()-1.0)<0.0001,true)
    }
}
enter(["navigation","mode_graphing","graph_key_8","graph_key_5","graph_key_34"])
expect(activeLine().plotted,"x^2")
sampleGraph()
expect(points.len()>50,true)
expect(Formula("-x^2",true).evaluate(3),-9)
expect(Formula("2x+1",true).evaluate(-2),-3)
expect(graphNumber(0.000001),"0.000001")
expect(graphNumber(0.0000001),"1e-7")
expect(graphNumber(1234567.0),"1234570")
expect(graphText("a+abs(x)+asin(pi)"),"a+abs(x)+sin⁻¹(π)")
press("graph_trace_toggle")
foreach(i,px in [4,5,763,948,1523]){
    x=px
    graphKey("sample")
    expect(s.traceX.tofloat(),[-10,-10,0,2.5,10][i])
}
for(local zone=0;zone<graphTraceZones;zone++){
    x=4+(zone+0.5)*1520/graphTraceZones
    graphKey("sample")
    expect(s.traceX.tofloat(),-10+zone*0.5)
}
expect(traceLabel(),"x = 10    y = 100")
// Check the actual plot samples as well as the higher-precision label.
// A small offset inside floor() affects an entire branch of this curve.
local stepped=Formula("sin(x)^2+cos(x)^2+ln(exp(x))+floor(999999+0.001*x)-999999","RAD")
local stepFloor=Formula("floor(999999+0.001*x)-999999","RAD")
local stepCeil=Formula("ceil(999999+0.001*x)-999999","RAD")
local cancelled=Formula("(999999+x)-999999","RAD")
foreach(v in [-10.0,-0.03,0.0,0.03,2.5,10.0,-0.01]){
    expect(fabs(stepped.evaluate(v)-(v<0?v:1+v))<0.00001,true)
    expect(stepFloor.evaluate(v),v<0?-1:0)
    expect(stepCeil.evaluate(v),v>0?1:0)
    expect(fabs(cancelled.evaluate(v)-v)<0.000001,true)
}
expect(Formula("floor(1-1e-18)","RAD").evaluate(0),1)
expect(Formula("ceil(1+1e-18)","RAD").evaluate(0),1)
expect(Formula("floor(1-1e-16)","RAD").evaluate(0),0)
expect(Formula("ceil(1+1e-16)","RAD").evaluate(0),1)
// A later multiplication or division must not erase an earlier offset.
// These expressions used to give flat lines in the default viewport.
local scaled=Formula("500*(2*(999999+0.001*x)-1999998)","RAD")
local divided=Formula("2000*((999999+0.001*x)/2-499999.5)","RAD")
local reciprocalStep=Formula("floor(999999/(999999+x))-1","RAD")
local multipliedStep=Formula("floor(2*(999999+0.001*x))-1999998","RAD")
local cancelledProduct=Formula("(999999+x)*(999999-x)-999999*999999","RAD")
local cancelledSquare=Formula("(999999+x)^2-999999^2-1999998*x","RAD")
foreach(v in [-10.0,-2.0,-0.0078125,0.0,0.0078125,2.0,10.0]){
    expect(fabs(scaled.evaluate(v)-v)<0.00001,true)
    expect(fabs(divided.evaluate(v)-v)<0.00001,true)
    expect(reciprocalStep.evaluate(v),v>0?-1:0)
    expect(multipliedStep.evaluate(v),v<0?-1:0)
    expect(fabs(cancelledProduct.evaluate(v)+v*v)<0.002,true)
    expect(fabs(cancelledSquare.evaluate(v)-v*v)<0.002,true)
}
expect(Formula("ceil(10*0.1)","RAD").evaluate(0),1)
expect(Formula("floor(100*0.01)","RAD").evaluate(0),1)
local traceExpression=activeLine().plotted
activeLine().plotted="sin(x)^2+cos(x)^2"
expect(traceLabel(" ",true),"")
expect(traceJob.done,false)
local firstTrace=traceJob
expect(traceLabel(" ",true),"")
expect(traceJob,firstTrace)
press("graph_trace_zone_20")
continueTrace()
expect(traceJob,null)
expect(traceLabel(" ",true),"")
for(local i=0;i<12 && !traceJob.done;i++)advanceTrace(traceJob)
expect(traceJob.done,true)
expect(traceLabel(" ",true),"x = 0 y = 1")
activeLine().visible=false
expect(traceLabel(" ",true),"")
activeLine().visible=true
activeLine().plotted=traceExpression
press("graph_trace_toggle")
expect(traceLabel(),"")
expect(newLine(4).color,0)
enter(["graph_key_3","graph_group_trig","graph_hyp","graph_function_0","graph_key_8","graph_key_12","graph_key_34"])
expect(activeLine().plotted,"sinh(x)")
press("graph_options")
press("graph_bound_xMax")
press("editor_clear")
press("editor_digit_8")
press("editor_save")
expect(s.bounds.xMax,"8")
press("graph_reset")
press("graph_zoom_in")
press("graph_zoom_in")
press("graph_bound_yMax")
expect(entry,"6.4")
press("editor_close")
press("graph_entry_1")
foreach(id in ["graph_key_9","graph_group_inequality","graph_function_3","graph_key_8","graph_key_34"])press(id)
expect(activeLine().plotted,"y>=x")
sampleGraph()
expect(points.len()>180,true)
press("graph_remove_1")
expect(s.lines.len(),2)
enter(["navigation","mode_settings","settings_repeat","settings_back"])
expect(repeatEquals,false)
expect(mode,"graphing")
activate("currency")
press("currency_crypto")
press("unit_from")
press("picker_search_toggle")
foreach(c in ["U","S","D"])press("picker_letter_"+c)
press("scroll_option_0")
expect(units.currency[s.from][4],"USD")
expect(equivalentNumber("14.825"),"14,82")
expect(equivalentNumber("-14.825"),"-14,82")
expect(equivalentNumber("101.325"),"101,33")
expect(equivalentNumber("0.00000045"),"0")
expect(equivalentNumber("0.000987"),"0,001")
expect(equivalentNumber("101325.42"),"101 325,42")
activate("settings")
local defaultLang=language
foreach(i,row in themes){
    press("settings_theme")
    press("theme_option_"+i)
    expect(theme,i)
}
foreach(i,row in locales){
    press("settings_language")
    local option=choices.find(i)
    if(option==null)throw "Language missing from picker"
    press("scroll_option_"+option)
    expect(language,i)
}
language=defaultLang
foreach(name,lines in documents){
    press("settings_link_"+name)
    expect(page,"document")
    press("document_close")
}
// The engine uses 32-bit arithmetic. Assert text, including low digits.
expect(basic("12345678901234567890","*","987654321"),"12193263112482853211126352690")
expect(basic("-98888888888.5","mod","3"),"-2.5")
expect(basic("1.0000000000000005","/","1"),"1.000000000000001")
expect(formatted(rootDecimal("2")),"1.41421356237")
expect(operandDecimal(rootDecimal("12")),"3.4641016151377544")
expect(operandDecimal(div("1","3")),"0.3333333333333333")
expect(formatted(unary("cos","90","DEG")),"6.123233995736766e-17")
expect(formatted(unary("cos","100","GRAD")),"6.123233995736766e-17")
expect(gridStep(20.0),1.0)
expect(gridStep(26.0),2.0)
expect(gridStep(80.0),5.0)
expect(gridPixel(0.5,1518),759.0)
expect(tickOrigin("-0.000203","0.0001")[0],"-0.0002")
expect(tickOrigin("999999.0009904","0.00005")[0],"999999.001")
expect(tickOrigin("999999.0009904","0.00005")[2],0)
expect(graphNumber("999999.5"),"1000000")
expect(graphNumber("-0.00000023"),"-2.3e-7")
expect(formatted(unary("sin","45","DEG")),"0.707106781187")
expect(formatted(unary("acos","0.5","DEG")),"60")
expect(formatted(unary("atanh","0.5","RAD")),"0.549306144334")
expect(formatted(unary("ln","2","DEG")),"0.69314718056")
expect(formatted(unary("factorial","170","RAD")),"7.257 415 615 307 994e+306")
expect(calculate("3","root","-125"),"-5")
expect(formatted(calculate("2","logbase","8")),"3")
expect(programmer("1","lsh","64",64),"0")
expect(programmer("32","lsh","-2",64),"8")
expect(differs({first=true},{second=true}),true)
foreach(width in [8,16,32,64]){
    expect(programmer("5","nand","3",width),"-2")
    expect(programmer("5","nor","3",width),"-8")
}
expect(graphText("acos(x)*pi/2"),"cos⁻¹(x)×π÷2")
local parabola=analyzeFormula("y=(2*x-3)^2","RAD")
expect(parabola[1],"y ∈ [0, ∞)")
expect(parabola[4],"(1.5, 0)")
expect(analyzeFormula("1/x","RAD")[7],"x = 0")
expect(analyzeFormula("sin(x)","DEG")[11],"T = 360")
expect(analyzeFormula("x>=2","RAD").len(),0)
activate("standard")
clearAll()
local before=snapshot()
press("standard_key_18")
rememberChange(mode,before)
before=snapshot()
press("navigation")
rememberChange(mode,before)
press("mode_scientific")
restore(true)
expect(mode,"standard")
expect(s.value,"0")
restore(false)
expect(mode,"scientific")
activate("standard")
expect(s.value,"3")
enter(["standard_key_7","standard_key_21","standard_key_23"])
expect(primaryDisplay(),"Cannot divide by zero")
enter(["standard_key_17","standard_key_19","standard_key_18","standard_key_23"])
expect(s.value,"5")

// Exercise every localized calendar and the corresponding History entries
// without a live viewmodel. Count draw calls against the actual slot pool.
dofile(".build-tools/portal2/chamber/materials.nut")
// A missing size otherwise leaves the controls floating over the keypad.
local paintRect=rect
rect=function(px,py,w,h,tint,z,opacity=255){
    local key=w+"x"+h
    if(!(key in shapes))throw "Missing background "+key+" on "+page
    paintRect(px,py,w,h,tint,z,opacity)
}
local pointerDraw=null
local curveWrites=0
local invalidEdges=0
function put(index,key,frame,px,py,z,scale,tint,opacity=255){
    if(z==0.175)curveWrites++
    if(z==0.16 && tint=="232 17 35" && opacity==255)invalidEdges++
    if(index==slotCount && key=="pointer")pointerDraw=[frame,px,py]
    if(frame==null)throw "Missing packed frame for "+key
    if(!(key in frames) || frame>=frames[key])throw "Missing material "+key+" frame "+frame
    if(scale<=0 || px!=px || py!=py || index>slotCount+1)throw "Invalid sprite "+key
}
function hideSlot(index){}
// Keep a stable hotspot across the scrollbar and at every viewport edge.
foreach(px in [0,1887,1888,1889,1900,1912,1916,1919])foreach(py in [0,1047,1048,1049,1072,1076,1079]){
    x=px;y=py;pointerDraw=null
    movePointer()
    expect(pointerDraw[0],px==1919 || py==1079?7:(px==1916 || py==1076?4:0))
    expect(pointerDraw[1]+9,x)
    expect(pointerDraw[2]+9,y)
}
x=960.0;y=540.0
// Each glyph has four adjacent subpixel phases. A missing fourth frame
// would wrap to unrelated text when the readout moves by a quarter pixel.
expect(hudFonts.len(),baselines.len())
// All entry lengths, both signs and the decimal point can change the
// fitted font. Binary values also acquire a separator every four digits.
function checkReadout(value,width){
    local shape=textShape(value,"big",false)
    local size=readoutSize(shape[0],width)
    local key=(size*100+0.5).tointeger()
    expect(shape[0]*size<=width+0.5,true)
    if(size==45)return
    expect(key in readoutBaselines && key in hudFonts,true)
    foreach(g in shape[1])expect(g[0] in hudFonts[key].big,true)
}
local digits="",binaryDigits=""
for(local i=1;i<=numberEntryLength;i++){
    digits+=format("%d",i%10)
    if(i<=64)binaryDigits+=i%2?"1":"0"
    foreach(prefix in ["","-"]){
        checkReadout(prefix+digits,1596)
        if(i<numberEntryLength)checkReadout(prefix+digits+".",1596)
        if(i<=64)checkReadout(prefix+grouped(binaryDigits,4),1308)
    }
}
// Reusing a trace slot for a different symbol must also change the model.
local traceSheets={}
foreach(c in "0123456789.+-exy="){
    local glyph=glyphMap.type[format("%c",c)]
    local sheet=hudFonts[1500].type[glyph[0]][0]
    expect(sheet in traceSheets,false)
    expect(frames[sheet],4)
    traceSheets[sheet]<-true
}
foreach(size,faces in hudFonts){
    expect(size in baselines && faces.len()>0,true)
    foreach(source,glyphs in faces){
        expect(source in frames && glyphs.len()>0,true)
        foreach(index,cut in glyphs){
            expect(index>=0 && index<frames[source],true)
            expect(cut[0] in frames && cut[1]%4==0 && cut[1]>=0 && cut[1]+3<frames[cut[0]],true)
            local width=cut[0].slice(3,cut[0].find("x")).tointeger()
            expect(fabs(cut[4]-(width-1.0)/width)<0.000001,true)
        }
    }
}
// Palette extraction must include the built-in Light selectors as well as
// custom themes, including digit text on high-contrast multicolour surfaces.
local initialTheme=theme
// The texture packer removes unused gradients. Check every key style
// in every mode, including the secondary panels and alternate keyboards.
local painted={}
foreach(layout in layers){
    foreach(row in layout){
        if(row[6]!="key" || row.len()<9)continue
        local shape=shapes[(row[3]-row[1])+"x"+(row[4]-row[2])]
        if(!(shape in painted))painted[shape]<-{}
        painted[shape][row[8]]<-true
    }
}
function validKeyFrame(shape,n){
    local f=keyShapes[shape][2][n]
    return f!=null && f>=0 && f<frames[shape]
}
foreach(i,style in themes){
    applyTheme(i)
    expect(ink!=paper,true)
    foreach(shape,metrics in keyShapes){
        expect(validKeyFrame(shape,style[5]) && validKeyFrame(shape,style[5]+2),true)
        if(!(shape in painted))continue
        foreach(kind,_ in painted[shape]){
            local fill=style[4][kind]
            expect(validKeyFrame(shape,fill[5]),true)
            if(fill[0]!=fill[1])expect(validKeyFrame(shape,style[5]+1),true)
        }
    }
    local programmer=style[8].programmer
    expect(programmer.bits[1],"83 181 235")
    expect(programmer.inset,i<=1?0:1)
    if(programmer.inset)expect(programmer.edge,accent)
    foreach(paint in style[4]){
        expect(paint[0]!=paint[2],true)
        expect(paint[3]>0,true)
    }
    foreach(kind in ["standard","scientific","programmer","length","settings"]){
        activate(kind)
        draw()
        expect(used<slotCount,true)
    }
}
applyTheme(lightTheme)
expect(paper,"247 247 247")
expect(ink,"30 30 30")
expect(palette()[7],"255 255 255")
foreach(kind in ["themes","language","graphTheme","units"]){
    activate(kind=="units"?"currency":kind=="graphTheme"?"graphing":"settings")
    openPicker(kind)
    foreach(showKeyboard in [false,true]){
        listTop=0
        optionOffset=0
        keyboard=showKeyboard
        for(local i=0;i<choices.len();i++){
            draw()
            expect(used<slotCount,true)
            local old=scrollingChoices()?optionOffset:listTop
            scrollOptions(1)
            if((scrollingChoices()?optionOffset:listTop)==old)break
            if(kind=="themes" || kind=="graphTheme")expect(listTop%4,0)
        }
        if(scrollingChoices())expect(optionOffset,choiceLimit())
        else expect(listTop+listSize()>=choices.len(),true)
    }
}
applyTheme(initialTheme)
if(vargv.len() && vargv[0]=="--gallery"){
    // A partly visible row can cost more sprites than a fully visible
    // row. Include every four-pixel scroll stop with both keyboard states.
    local peak=0,states=0
    local measure=function(pos){
        optionOffset=pos
        draw()
        expect(page,"picker")
        expect(used<slotCount,true)
        if(used>peak)peak=used
        states++
    }
    activate("settings")
    openPicker("themes")
    foreach(showKeyboard in [false,true]){
        keyboard=showKeyboard
        for(local pos=0;pos<=choiceLimit();pos+=4)measure(pos)
        // The System title changes with the language. Also check the
        // selected header at the top and bottom edges of the viewport.
        foreach(i,_ in locales){
            language=i
            foreach(pos in [0,4,8,404,444,460])measure(pos)
        }
        language=defaultLang
        foreach(i,_ in themes){
            applyTheme(i)
            foreach(dy in [-40,-4,0,4,40,396,444])
                measure(clamp(i/4*464+dy,choiceLimit()).tointeger())
        }
        applyTheme(initialTheme)
    }
    print("Theme picker states "+states+", peak "+peak+" of "+slotCount+" sprites.\n")
}
activate("settings")
foreach(key,lines in documents){
    press("settings_link_"+key)
    expect(documentTop,0)
    local last=lines.len()*19-618
    if(last<0)last=0
    expect(documentLimit(),last)
    draw()
    x=760;y=274
    clickAt()
    expect(page,"document")
    emit("down")
    expect(documentTop,last>=19?19:last)
    emit("up")
    expect(documentTop,0)
    for(local pos=0;pos<=last;pos++){
        documentTop=pos
        draw()
        expect(used<slotCount,true)
        x=957;y=870
        expect(hitTest()[0],"document_close")
    }
    documentTop=0
    press("next")
    expect(documentTop,last>=599?599:last)
    press("prev")
    expect(documentTop,0)
    clickAt()
    expect(page,"settings")
}
activate("graphing")
press("graph_reset")
saveBound("xMax","999999.002")
saveBound("xMin","999999")
saveBound("yMin","0")
saveBound("yMax","0.002")
local narrow=plotProbe(Formula("x-999999",true),false,1518,1024,240)
foreach(i in [0,759,1518]){
    local pixel=(plotSample(narrow,i)-narrow.low)*narrow.factor
    expect(fabs(pixel-1024*(1-i/1518.0))<0.01,true)
}
foreach(fn in ["abs","sin","sqrt"]){
    local shifted=plotProbe(Formula(fn+"(x-999999)",true),false,1518,1024,240)
    expect(fabs(plotSample(shifted,759)-(fn=="sqrt"?sqrt(0.001):0.001))<0.000001,true)
}
expect(graphNumber(pow(2,-10)),"0.000976563")
local narrowCopy=snapshot()
press("graph_right")
expect(narrowCopy.bounds.xMin,"999999")
press("graph_reset")
for(local i=0;i<48;i++)press("graph_zoom_in")
local smallest=viewSpan(s.bounds,"x").tofloat()
expect(smallest<=0.001 && smallest>0.0008,true)
press("graph_reset")
for(local i=0;i<52;i++)press("graph_zoom_out")
local largest=viewSpan(s.bounds,"x").tofloat()
expect(largest>=1000000 && largest<1250000,true)
press("graph_reset")
activate("date")
s.history.clear()
s.a="20240229";s.b="20260309";s.baseDate=s.a;s.shiftDate=false
rememberDate()
s.shiftDate=true;s.subtract=false;s.years="1";s.months="0";s.days="3"
rememberDate()
s.subtract=true
rememberDate()
foreach(i,lang in locales){
    language=i
    page="date"
    s.history.clear()
    s.shiftDate=false
    rememberDate()
    s.shiftDate=true
    rememberDate()
    rememberDate()
    expect(s.history.len(),2)
    expect(s.history[0][3]==null,i==defaultLang)
    expect(s.history[1][3]==null,i==defaultLang)
    language=defaultLang
    draw()
    expect(used<slotCount,true)
    language=i
    draw()
    expect(used<slotCount,true)
    press("date_edit_baseDate")
    draw()
    expect(used<slotCount,true)
    press("calendar_enter_date")
    draw()
    expect(used<slotCount,true)
    press("editor_close")
}
language=defaultLang
activate("length")
s.history.clear()
s.from=5;s.to=3;s.value="1.75"
recordConversion()
expect(s.history[0][2][4],"1,75")
expect(s.history[0][2][5],"1 750")
foreach(i,lang in locales){
    language=i
    s.history.clear()
    recordConversion()
    recordConversion()
    expect(s.history.len(),1)
    expect(s.history[0][3]==null,i==defaultLang)
    language=defaultLang
    draw()
    expect(used<slotCount,true)
    language=i
    draw()
    expect(used<slotCount,true)
    expect("navigation_group_calculator" in lang[2],true)
    expect("currency_timestamp" in lang[2],true)
    expect(lang[7].len(),units.currency.len())
    // Match the shared HUD's centered caption, even with a long label or
    // a negative graph bound. Reserve the button's 10px padding per side.
    foreach(control in pages.graph_options){
        local id=control[0],thickness=id=="graph_thickness"
        if(!thickness && !starts(id,"graph_bound_"))continue
        local key=thickness?"lineThickness":id.slice(12),w=control[3]-control[1]-20
        foreach(value in thickness?["1","4"]:["0","-10","-0.00000123456"]){
            local row=graphCaption(key,value,17,w)
            local end=row.numberX+row.number[0]*row.size
            local phraseEnd=row.margin+(row.run[2]-4)*row.size/16.0
            expect(row.margin>=-0.001 && row.size>0 && row.size<=17,true)
            expect(fabs(w-end-row.margin)<0.001,true)
            expect(fabs(row.numberX-phraseEnd-glyphMap.type[" "][1]*row.size*(thickness?2:3))<0.001,true)
        }
    }
    // The translated unit and the amount must fit in both History widths,
    // including an Arabic horsepower result that used to overlap by 42px.
    local rtl=lang[5].rtl,unit=lang[3].power[0]
    foreach(index in lang[3].power)if(phrases[index][2]>phrases[unit][2])unit=index
    foreach(width in [247,257])foreach(size in [14,17])foreach(value in ["1,75","3 741 114 818,56"]){
        local box=unitAmountLayout(value,unit,size,rtl,width)
        local numberEnd=box.numberX+box.numberWidth,unitEnd=box.unitX+box.unitWidth
        expect(box.numberX>=-0.001 && box.unitX>=-0.001,true)
        expect(fabs((rtl?numberEnd:unitEnd)-width)<0.001,true)
        expect(fabs((rtl?box.numberX-unitEnd:box.unitX-numberEnd)-5)<0.001,true)
        expect(fabs(box.numberWidth/(box.number[0]*size)-box.unitWidth/(phrases[unit][2]*size/16.0))<0.001,true)
    }
}
activate("currency")
s.crypto=true
foreach(i,lang in locales)if(lang[0]=="af")language=i
press("unit_from")
foreach(key in ["V","S","A"])press("picker_letter_"+key)
expect(choices.len(),1)
expect(units.currency[choices[0]][4],"USD")
press("picker_reset")
foreach(key in ["K","R","I","P","T","O"])press("picker_letter_"+key)
expect(choices.len()>0,true)
foreach(i in choices)expect(units.currency[i][3],true)
language=defaultLang
foreach(pair in [["CARIBBEAN","XCG"],["CHILEAN UNIT","CLF"],["OFFSHORE","CNH"],
                 ["SIERRA LEONE","SLE"],["ZIMBABWEAN GOLD","ZWG"]]){
    query=pair[0]
    filterOptions()
    local found=false
    foreach(i in choices)if(units.currency[i][4]==pair[1])found=true
    expect(found,true)
}
press("picker_reset")
press("picker_search_toggle")
scrollOptions(1,true)
expect(optionOffset,32)
draw()
x=51;y=278
expect(hitTest()[0],"scroll_option_0")
y=282
expect(hitTest()[0],"scroll_option_1")
press("picker_letter_Z")
expect(optionOffset,0)
press("picker_letter_Z")
press("picker_letter_Z")
draw()
expect(choices.len(),0)
x=60;y=354
expect(hitTest()[0],"picker_letter_B")
x=250;y=550
expect(hitTest(),null)
press("picker_reset")
draw()
x=52;y=284
expect(hitTest()[0],"scroll_option_0")
press("dismiss")
activate("date")
s.shiftDate=false
press("date_edit_from")
press("calendar_enter_date")
entry="20230229"
press("editor_save")
expect(page,"editor")
expect(entryError,"Enter a valid date as YYYYMMDD.")
press("editor_close")
activate("graphing")
foreach(expr in ["sin(x+pi/4)","2*cos(3*x-1)","-3*sec(2*x-pi/3)","x^4-2*x^2"]){
    activeLine().value=expr
    commitLine()
    s.analysis=true
    sampleGraph()
    draw()
    expect(used<slotCount,true)
    expect(analysisItems.len()>=12,true)
}
expect(graphText("sqrt(x)+sqrt(2*x+1)"),"√x+√(2×x+1)")
expect(graphText("sqrt(pi)"),"√π")
expect(analyzeFormula("sin(","RAD").len(),0)
// The sampled reference can miss a repeated root or report a probe
// instead of the exact inflection. Check these analytically as well.
expect(analyzeFormula("x^5","RAD")[6],"(0, 0)")
expect(analyzeFormula("x^6","RAD")[4],"(0, 0)")
expect(analyzeFormula("x^7-2*x","RAD")[4],"(0.81156254, -1.39125007)")
expect(analyzeFormula("x^7-2*x","RAD")[6],"(0, 0)")
expect(analyzeFormula("x^8","RAD")[2],"x = 0")
expect(analyzeFormula("10^x","RAD")[0],"x ∈ ℝ")
expect(analyzeFormula("10^x","RAD")[2],"No x-intercepts")
expect(analyzeFormula("10^x","RAD")[7],"No vertical asymptotes")
expect(analyzeFormula("0.5^(-x)","RAD")[12],"(-∞, ∞) Increasing")
expect(analyzeFormula("e^(-x)","RAD")[8],"y = 0 as x → ∞")
expect(analyzeFormula("1/(2*x+1)","RAD")[12],"(-∞, -0.5) Decreasing · (-0.5, ∞) Decreasing")
expect(analyzeFormula("1/(x^2-1)","RAD")[1],"y ∈ (-∞, -1] ∪ (0, ∞)")
expect(analyzeFormula("-3/(x^2-4)","RAD")[4],"(0, 0.75)")
expect(analyzeFormula("2/((x-2)^2)","RAD")[12],"(-∞, 2) Increasing · (2, ∞) Decreasing")
expect(analyzeFormula("x*sin(x)","RAD")[7],"No vertical asymptotes")
expect(analyzeFormula("x*sin(x)","RAD")[1],"y ∈ ℝ")
expect(analyzeFormula("sin(2*x)*x","DEG")[2],"(180n)/2")
expect(analyzeFormula("sin(x)/x","RAD")[1],"y ∈ [-0.21723363, 1)")
expect(analyzeFormula("sin(x)/x","RAD")[2],"nπ, n ≠ 0")
expect(analyzeFormula("sin(x)/x","RAD")[3],"No y-intercepts")
expect(analyzeFormula("sin(x)/x","DEG")[1],"y ∈ [-0.00379144, 0.01745329)")
expect(analyzeFormula("-2*sin(3*x)/x","RAD")[1],"y ∈ (-6, 1.30340177]")
expect(analyzeFormula("2^x","RAD")[2],"No x-intercepts")
expect(analyzeFormula("sin(x)+1","RAD")[2],"3π/2 + 2nπ")
expect(analyzeFormula("cos(x)-1","RAD")[2],"2nπ")
expect(analyzeFormula("sin(x)+0.5","RAD")[2],"-π/6 + 2nπ · 7π/6 + 2nπ")
expect(analyzeFormula("sin(x)+2","RAD")[2],"No x-intercepts")
expect(analyzeFormula("sin(x)^2","RAD")[11],"T = π")
expect(analyzeFormula("2*cos(3*x)^2-1","DEG")[1],"y ∈ [-1, 1]")
expect(analyzeFormula("sin(x)+cos(x)","RAD")[2],"nπ − π/4")
foreach(angle in ["RAD","DEG","GRAD"]){
    expect(analyzeFormula("sin(x)+cos(x)",angle)[10],"Neither")
    expect(analyzeFormula("3*cos(2*x)-sin(2*x)",angle)[10],"Neither")
}
expect(analyzeFormula("3*sin(x)+4*cos(x)","RAD")[1],"y ∈ [-5, 5]")
expect(analyzeFormula("1/(1+e^(-x))","RAD")[6],"(0, 0.5)")
expect(analyzeFormula("6/(2+2^(3x-2))","RAD")[6],"(1, 1.5)")
expect(analyzeFormula("4/(1+exp(-x))","RAD")[1],"y ∈ (0, 4)")
expect(analyzeFormula("floor(x)","RAD")[2],"x ∈ [0, 1)")
expect(analyzeFormula("ceil(x)","RAD")[2],"x ∈ (-1, 0]")
expect(analyzeFormula("0*x","RAD")[2],"x ∈ ℝ")
expect(analyzeFormula("0*x+1","RAD")[1],"y ∈ [1, 1]")
local product="(x-1)*(x-2)*(x-3)*(x-4)*(x-5)*(x-6)*(x-7)*(x-8)"
s.lines=[newLine(0)]
s.active=0
s.bounds=defaultBounds()
// Use actual segment coverage on a horizontal line. The same columns
// must remain blank after another curve changes the sample spacing.
activeLine().plotted="0*x"
foreach(style,period in [0,3,2]){
    activeLine().style=style
    foreach(count in [1,2,4]){
        s.lines.resize(1)
        for(local j=1;j<count;j++){
            local other=newLine(j)
            other.plotted="x+1"
            s.lines.append(other)
        }
        sampleGraph()
        for(local j=0;j<graphVectorSegments;j++){
            local pos=5+1518*(j+0.5)/graphVectorSegments,covered=false
            foreach(point in points){
                if(point[5]!=graphColors[0] || !starts(point[0],"curve"))continue
                if(point[2]<=pos && point[2]+point[4]*16>pos){covered=true;break}
            }
            expect(covered,!period || j%period!=period-1)
        }
    }
}
s.lines.resize(1)
activeLine().style=0
activeLine().plotted="1/x"
sampleGraph()
// A vertical sprite's line starts at x + 52 times its scale. There
// must be no run of segments crossing the origin for the reciprocal.
function crossesAxisAt(px){
    foreach(p in points){
        if(!starts(p[0],"vertical") || p[3]>563 || p[3]+16*p[4]<563)continue
        if(fabs(p[2]+52*p[4]-px)<3)return true
    }
    return false
}
expect(crossesAxisAt(764),false)
activeLine().plotted="1/(x^2-1)"
sampleGraph()
local leftBranch=false,rightBranch=false
foreach(p in points)if(starts(p[0],"vertical") && p[3]<52){
    if(p[2]+52*p[4]<764)leftBranch=true
    else rightBranch=true
}
expect(leftBranch && rightBranch,true)
activeLine().plotted="1000*x"
sampleGraph()
expect(points.len()>35,true)
expect(crossesAxisAt(764),true)
analysisInGame=true
activeLine().plotted=product
sampleGraph()
expect(points.len()>300,true)
expect(points.len()<slotCount,true)
for(local i=1;i<=8;i++)expect(crossesAxisAt(764+i*75.9),true)
s.analysis=true
loadAnalysis()
expect(analysisPending!=null,true)
continueAnalysis()
s.analysis=false
continueAnalysis()
expect(analysisPending==null,true)
expect(analysisKey,"")
s.analysis=true
loadAnalysis()
for(local i=0;i<45 && analysisPending!=null;i++)continueAnalysis()
expect(analysisPending==null,true)
for(local i=0;i<8;i++)expect(analysisItems[2+i][1],"x = "+(i+1))
analysisInGame=false
s.analysis=false
s.lines=[newLine(0),newLine(1)]
s.active=0
activeLine().value="sin("
commitLine()
selectLine(1)
activeLine().value="x^2"
commitLine()
sampleGraph()
expect(s.lines[0].invalid,true)
expect(s.lines[1].invalid,false)
expect(points.len()>50,true)
// An unchanged plot can keep its occupied slots. A new curve with the
// same dimensions, or a sheet covering the plot, must repaint them.
invalidEdges=0
draw()
// A malformed expression must stay highlighted after selecting another.
expect(invalidEdges,4)
local originalSlots=used
curveWrites=0
draw()
expect(curveWrites,0)
expect(used,originalSlots)
activeLine().color=(activeLine().color+1)%4
sampleGraph();draw()
expect(curveWrites>0,true)
local currentPage=page
selectCommand("plot");page="commands";draw()
expect(curveSlots,null)
page=currentPage
curveWrites=0
draw()
expect(curveWrites>0,true)
expect(used,originalSlots)
// A trace is an overlay. Neither the button outline nor an asynchronous
// change in the number of label glyphs should reassign a slope sprite.
s.lines=[newLine(0)]
s.active=0;s.trace=false;s.traceX=null
activeLine().value="sin(1e8+x)"
commitLine();sampleGraph();draw()
local sineSlots=curveSlots.first
curveWrites=0
foreach(id in ["graph_trace_toggle","graph_trace_zone_26","graph_trace_zone_16","graph_trace_toggle"]){
    graphKey(id);draw()
    for(local i=0;i<12 && currentTrace() && !traceJob.done;i++)continueTrace()
    if(s.trace && s.traceX!=null)expect(traceJob.done,true)
    expect(curveSlots.first,sineSlots)
    expect(curveWrites,0)
}
s.lines=[]
for(local i=0;i<16;i++){
    local row=newLine(i)
    row.value="y>=2sin(3x+"+i+")"
    row.plotted=row.value
    s.lines.append(row)
}
sampleGraph()
press("navigation")
draw()
local hasSettings=false
foreach(box in targets)if(box[0]=="mode_settings")hasSettings=true
expect(hasSettings,true)
expect(used<=slotCount,true)
// The command keyboard accepts only data. Exercise edits, invalid input,
// mode changes, number bases and hiding with the actual hit-target table.
activate("standard")
clearAll()
secondaryAt=3.5
checkSecondary(3.4)
expect(page,"standard")
checkSecondary(3.6)
expect(page,"commands")
// Opening the menu never changes the session rate. Read back the actual
// frame time before updating the switch, including when a change is refused.
local sent=[]
function SendToConsole(cmd){sent.append(cmd)}
observeInputRate(1.0/30)
expect(fastInput,false)
expect(sent.len(),0)
commandKey("5")
foreach(fast in [true,false]){
    x=1128;y=805
    expect(hitTest()[0],"input_rate")
    primary(true);primary(false)
    expect(sent.len(),1)
    expect(sent.pop(),fast?"sv_alternateticks 0":"sv_alternateticks 1")
    observeInputRate(0)
    expect(fastInput,!fast)
    observeInputRate(1.0/(fast?60:30))
    expect(fastInput,fast)
    expect(page,"commands")
    expect(commandValue,"5")
    expect(used<slotCount,true)
    x=1296
    expect(hitTest()[0],"rotation")
}
commandKey("clear")
foreach(choice in [[1008,90],[1248,100],[1248,110],[1128,100]]){
    x=choice[0];y=276
    primary(true);primary(false)
    expect(page,"commands")
    expect(pointerSpeeds[pointerSpeed],choice[1])
    expect(commandValue,"")
    expect(used<slotCount,true)
}
foreach(k in ["-","1","3",",","5","left","left","erase","2","right","right","enter"]){
    local found=false
    foreach(row in targets)if(row[0]==k){
        x=(row[1]+row[3])/2;y=(row[2]+row[4])/2
        clickAt();draw();found=true;break
    }
    expect(found,true)
}
expect(primaryDisplay(),"-12.5")
foreach(value in ["","-",".","1.2.3","e1","a","3-1","1e","1e+","1e20x","1e400"])expect(runCommand("paste",value),false)
expect(primaryDisplay(),"-12.5")
expect(pasteNumber("2.5e-3"),"0.0025")
expect(pasteNumber("+.25e+2"),"25")
runCommand("undo")
expect(primaryDisplay(),"0")
runCommand("redo")
expect(primaryDisplay(),"-12.5")
runCommand("hidecalculator")
draw()
expect(used,0)
expect(targets.len(),0)
emit("click")
expect(page,"standard")
expect(primaryDisplay(),"-12.5")
// The clipboard preserves input precision independently of calculation
// rounding. Editing an exponent must keep the cursor text and value in sync.
expect(runCommand("paste"," 0,123 456 789 012 3456 "),true)
expect(runCommand("copy"),true)
expect(runCommand("paste","1"),true)
expect(runCommand("paste"),true)
expect(primaryDisplay(),"0.1234567890123456")
expect(runCommand("paste","2.50e-3"),true)
numeric("backspace","")
expect(primaryDisplay(),"2.50e-")
numeric("digit","2")
expect(s.value,"0.025")
expect(primaryDisplay(),"2.50e-2")
expect(runCommand("paste","1.7976931348623157e308"),true)
expect(runCommand("paste","1.7976931348623159e308"),false)
expect(primaryDisplay(),"1.7976931348623157e308")
expect(runCommand("paste","1.2e308"),true)
draw()
expect(used<slotCount,true)
activate("programmer")
s.radix="HEX";s.width=8
expect(runCommand("paste","ff"),true)
expect(s.value,"-1")
s.radix="BIN"
expect(runCommand("paste","12"),false)
expect(runCommand("paste","1101"),true)
expect(s.value,"13")
expect(runCommand("plot","x=y^2"),true)
expect(mode,"graphing")
expect(activeLine().plotted,"x=y^2")
expect(s.cursor,5)
expect(runCommand("plot","  x = y^2  "),true)
expect(activeLine().plotted,"x = y^2")
s.trace=true;s.traceX="3"
expect(traceLabel(),"x = 9    y = 3")
expect(curve("x <= y^2")[2],"<=")
expect(curve("y > 3 root (x-10)")[2],">")
expect(analysisFormula(" y = 3 root (x-10) "),"3 root (x-10)")
expect(analyzeFormula(" y = x^2 ","RAD")[1],analyzeFormula("x^2","RAD")[1])
expect(analyzeFormula("y == x","RAD").len(),0)
expect(runCommand("plot","  "),false)
// Scroll the grid and the collection separately. At each scroll position
// the entire visible portion of each bit must be clickable in the viewport.
activate("programmer")
s.width=64;s.value="0";s.bitScroll=0
press("programmer_bits_open")
// Clipping a row during a drag must not reassign its sprite to a
// different digit or shift the History panel into the grid's slots.
local gridPut=put,gridFrames={}
put=function(index,key,frame,px,py,z,scale,tint,opacity=255){
    gridPut(index,key,frame,px,py,z,scale,tint,opacity)
    if(index>=slotCount || frame<0)return
    if(index in gridFrames){
        local glyph=gridFrames[index]
        if(glyph[0]!=key || glyph[1]!=frame)
            throw "Reused glyph slot "+index+" at bit offset "+s.bitScroll
    }else gridFrames[index]<-[key,frame]
}
draw()
local gridSlots=used
for(local offset=1;offset<=180;offset++){
    s.bitScroll=offset
    draw()
    expect(used,gridSlots)
}
put=gridPut
s.bitScroll=0
local reachable={}
for(local j=0;j<5;j++){
    draw()
    foreach(row in targets)if(starts(row[0],"bit_")){
        expect(row[2]>=376 && row[4]<=1076,true)
        x=(row[1]+row[3])/2;y=(row[2]+row[4])/2
        expect(hitTest()[0],row[0])
        reachable[row[0]]<-true
    }
    x=900;scrollList(1)
}
expect(reachable.len(),64)
expect(s.bitScroll,180)
x=1750;scrollList(-1)
expect(s.bitScroll,180)
x=900;scrollList(-1)
expect(s.bitScroll,125)
foreach(width in [32,16,8]){
    press("programmer_word")
    draw()
    expect(s.bitScroll,0)
    local count=0
    foreach(row in targets)if(starts(row[0],"bit_"))count++
    expect(count,width)
}
// Three QWORDs occupy nearly 200 digits in each BIN row. Exercise the
// actual formatted strings, plus the controls drawn on top of the grid.
language=defaultLang
applyTheme(initialTheme)
s.width=64
foreach(radix in ["BIN","OCT","DEC","HEX"]){
    s.radix=radix
    s.history.clear()
    for(local i=0;i<15;i++){
        s.left="8273417536378302749";s.pending="or";s.value="70000000000000000"+(10+i)
        finish(true)
    }
    expect(s.history.len(),15)
    if(radix=="BIN"){
        foreach(i,name in ["type","bold"]){
            local size=i==0?14:17
            local shape=collectionShape(s.history[0][i],name,size,247,true)
            expect(shape[0]*size<=247,true)
            expect(shape[1].top()[0],glyphMap[name]["…"][0])
            expect(shape[1].top()[2],name)
            expect(s.history[0][i].find("…"),null)
        }
    }
    foreach(view in ["programmer","programmer_bits","menu","commands"]){
        s.bitsOpen=view=="programmer_bits" || view=="menu"
        page=view
        draw()
        expect(used<slotCount,true)
    }
    page=modePage()
    scrollCollection(1)
    press("collection_item_14")
    expect(s.value,s.history[14][2])
    s.offset=0
}
activate("date")
foreach(i,locale in locales){
    language=i
    s.history.clear()
    s.shiftDate=false;s.a="00010101"
    for(local j=0;j<15;j++){
        s.b="999912"+(16+j)
        rememberDate()
    }
    draw()
    expect(s.history.len(),15)
    expect(used<slotCount,true)
    if(locale[0]=="ar" || locale[0]=="fa"){
        // A nearly full sprite pool must still allow every key, the
        // speed controls and a maximum-length formula to be drawn.
        selectCommand("plot");page="commands"
        for(local j=0;j<128;j++)commandKey("x")
        draw()
        expect(commandValue.len(),128)
        expect(used<slotCount,true)
        x=1248;y=276
        expect(hitTest()[0],"pointer_faster")
        primary(true);primary(false)
        expect(commandValue.len(),128)
        expect(pointerSpeeds[pointerSpeed],110)
        handleGameCommand("pointer_reset")
        selectCommand("plot");page=modePage()
        draw()
        expect(s.history.len(),15)
    }
}
language=defaultLang
// Keep an open calendar or editor independent from the list underneath.
// All three fields can show the card, with To one row farther down.
foreach(field in ["from","to","baseDate"]){
    s.shiftDate=field=="baseDate"
    s.offset=0
    press("date_edit_"+field)
    draw()
    local top=field=="to"?246:163,month=calendarMonth
    foreach(point in [[15,top],[85,top+28],[324,top+307]]){
        x=point[0];y=point[1]
        clickAt()
        expect(page,"calendar")
        expect(calendarMonth,month)
    }
    emit("down")
    expect(s.offset,0)
    x=325;y=top+28
    clickAt()
    expect(page,"date")
    press("date_edit_"+field)
    press("calendar_enter_date")
    emit("down")
    expect(s.offset,0)
    press("editor_close")
    emit("down")
    expect(s.offset,collectionLimit())
}
activate("graphing")
s.lines=[newLine(0)];s.active=0
s.bounds=defaultBounds();s.graphAngle="RAD"
activeLine().value="sin(x)/x"
commitLine()
s.analysis=true
sampleGraph()
draw()
expect(analysisLast>0,true)
expect(analysisWidth,356)
// The shared HUD renders this result in 79 lines. A wider fallback
// space used to move the last word of Monotonicity to the next line.
expect(analysisLines.len(),79)
expect(analysisLines[2].height,24)
expect(fabs(analysisLines[50].width-355.22)<0.25,true)
expect(analysisPageAfter(0),39)
expect(analysisLast,40)
expect(analysisHeight,1844)
expect(analysisEndOffset,-2)
local pageCount=0
while(analysisTop<analysisLast && pageCount++<100){
    local previous=analysisTop
    press("graph_analysis_next")
    expect(analysisTop>previous && analysisTop<=analysisPageAfter(previous),true)
}
expect(analysisTop,analysisLast)
while(analysisTop && pageCount++<200)press("graph_analysis_prev")
expect(analysisTop,0)
scrollAnalysis(1000)
expect(analysisTop,analysisLast)
local lastHeight=0,lastCost=0
for(local j=analysisTop;j<analysisLines.len();j++){
    local line=analysisLines[j]
    expect(line.width<=analysisWidth+0.01,true)
    lastCost+=line.cost
    lastHeight+=line.height+(j==analysisTop?0:line.gap)
}
expect(analysisFits(lastHeight,lastCost),true)
draw()
expect(used<slotCount,true)
scrollAnalysis(-1000)
expect(analysisTop,0)
if(vargv.len() && vargv[0]=="--collections"){
    // Use the hit targets and click handler, including the very last row.
    local pointAt=function(px,py,id){
        x=px;y=py
        expect(hitTest()[0],id)
        clickAt()
    }
    draw()
    while(analysisTop<analysisLast){
        local previous=analysisTop
        pointAt(1898,1058,"graph_analysis_next")
        expect(analysisTop>previous,true)
        draw()
    }
    while(analysisTop){
        local previous=analysisTop
        pointAt(1898,156,"graph_analysis_prev")
        expect(analysisTop<previous,true)
        draw()
    }
    activate("programmer")
    s.width=64;s.bitsOpen=false;page=modePage()
    foreach(radix in ["BIN","HEX","OCT","DEC"]){
        s.radix=radix
        foreach(op in ["or","and","xor","nand","nor"]){
            s.history.clear()
            for(local j=0;j<60;j++){
                s.left="8273417536378302749";s.pending=op;s.value="70000000000000000"+(10+j)
                finish(true)
            }
            expect(s.history.len(),60)
            for(local j=0;j<60;j++){
                s.offset=0;scrollCollection(j)
                s.value="0"
                draw()
                expect(used<slotCount,true)
                local full=s.history[j][2],description=s.history[j][0]
                pointAt(1732,135+63*j-s.offset,"collection_item_"+j)
                expect(s.value,full)
                expect(s.expr,description)
            }
        }
    }
}
// Drive the same press, move and release path as game_ui. A captured
// scrollbar must never activate a key under the pointer on release.
function thumb(kind){
    foreach(r in targets)if(r.len()>6 && r[6].kind==kind)return r
    throw "Missing scrollbar "+kind+" on "+page
}
function grab(kind){
    local row=thumb(kind),t=row[6]
    x=(row[1]+row[3])*0.5
    y=t.top+t.size*0.5
    primary(true)
    expect(drag!=null,true)
    expect(drag.track.kind,kind)
    return t
}
function sweepThumb(kind){
    draw()
    local saved=undoList.len(),t=grab(kind)
    expect(t.position,0)
    y+=t.travel*0.5
    emit("move")
    local half=thumb(kind)[6].position
    expect(fabs(half-t.last*0.5)<=t.step*0.5,true)
    y+=t.travel
    x=750
    emit("move")
    primary(false)
    expect(drag,null)
    expect(thumb(kind)[6].position,t.last)
    grab(kind)
    y-=t.travel+30
    emit("move")
    primary(false)
    expect(thumb(kind)[6].position,0)
    expect(undoList.len(),saved)
    expect(used<slotCount,true)
}
activate("graphing")
sweepThumb("analysis")
press("graph_analysis_close")
s.lines.clear()
for(local i=0;i<graphListSize;i++){
    local item=newLine(i)
    item.plotted=item.value="x+"+i
    s.lines.append(item)
}
selectLine(0)
sweepThumb("expressions")
press("graph_entries_next")
draw()
expect(s.graphTop,1)
press("graph_style_15")
draw()
expect(s.graphTop,2)
expect(s.active,15)
local visible=false
foreach(row in targets)if(row[0]=="graph_color_15")visible=row[4]<=727
expect(visible,true)
press("graph_remove_15")
press("graph_remove_14")
expect(s.graphTop,0)
activate("programmer")
s.bitsOpen=true;s.width=64;s.bitScroll=0
page=modePage()
s.history.clear()
for(local i=0;i<60;i++)record(i+" =",i.tostring())
local savedValue=s.value
sweepThumb("bits")
sweepThumb("collection")
expect(s.value,savedValue)
expect(s.bitScroll,0)
grab("collection")
emit("menu")
primary(false)
expect(page,"menu")
expect(drag,null)
expect(s.offset,0)
emit("menu")
s.memory.clear()
for(local i=0;i<20;i++)s.memory.append(i.tostring())
press("collection_memory")
sweepThumb("collection")
expect(s.memory.len(),20)
x=1765;y=120;emit("move")
expect(hoverMemory,0)
expect(hoverEnd-used,9)
local hoverSlots=hoverEnd
x=1800;y=151;emit("move")
expect(hitTest()[0],"memory_add_0")
expect(hoverEnd,hoverSlots)
y+=71;emit("move")
expect(hoverMemory,1)
expect(hitTest()[0],"memory_add_1")
expect(hoverEnd,hoverSlots)
emit("menu")
expect(hoverMemory,-1)
emit("menu")
expect(hoverMemory,1)
x=1000;emit("move")
expect(hoverMemory,-1)
expect(hoverEnd,used)
// Test the actual bottom of a sixteen-item list. Thirteen memory
// rows are taller than the viewport by nine pixels. At the end of
// History the previous result should still be visible under the tabs.
s.memory.resize(16)
scrollCollection(16)
draw()
expect(s.offset,222)
x=1807;y=979;emit("move")
expect(hoverMemory,15)
expect(hitTest()[0],"memory_add_15")
expect(hitTest()[2],977)
expect(hoverEnd-used,9)
press("memory_clear_15")
draw()
expect(s.offset,151)
expect(hoverMemory,14)
expect(hitTest()[0],"memory_add_14")
s.memory.resize(13);scrollCollection(0)
expect(s.offset,9)
draw()
expect(hitTest()[0],"memory_add_12")
s.memory.resize(12);scrollCollection(0)
expect(s.offset,0)
press("collection_history")
s.history.resize(16)
scrollCollection(16)
draw()
expect(s.offset,94)
y=108;expect(hitTest()[0],"collection_item_1")
y=971;expect(hitTest()[0],"collection_item_15")
expect(hitTest()[2],951)
// A drag can stop between rows. All clipped targets must stay
// inside the panel, including the previous and next partial rows.
foreach(tab in ["history","memory"]){
    press("collection_"+tab)
    if(tab=="memory")for(local i=12;i<16;i++)s.memory.append(i.tostring())
    for(local offset=0;offset<=collectionLimit();offset++){
        s.offset=offset
        draw()
        local valid=used<slotCount
        foreach(r in targets)if(starts(r[0],"collection_item_") || starts(r[0],"memory_")){
            if(r[2]<98 || r[4]>1026 || r[2]>=r[4])valid=false
        }
        expect(valid,true)
    }
}
activate("settings")
foreach(kind in ["themes","language"]){
    openPicker(kind)
    sweepThumb("options")
    press("dismiss")
}
foreach(key in ["readme","release"]){
    press("settings_link_"+key)
    sweepThumb("document")
    press("document_close")
}
activate("currency")
press("unit_from")
sweepThumb("options")
expect(page,"picker")

// Portal 2 can interrupt a render after accepting the key. In particular
// the next digit must not clear a long value as if it were a math error.
function checkInterruptedEntry(){
    sessions={};undoList=[];redoList=[]
    activate("standard")
    s.value="8"
    for(local i=1;i<69;i++)s.value+="7"
    local initial=s.value
    s.reset=false;x=610;y=637
    draw()
    local pending=[],savedPut=put,oldLater=later
    later=function(delay,code){pending.append(code)}
    printl <- function(message){}
    put=function(index,key,frame,px,py,z,scale,tint,opacity=255){
        if(index==entrySlots.start+4)throw "Script terminated by SQQuerySuspend"
        savedPut(index,key,frame,px,py,z,scale,tint,opacity)
    }
    primary(true);primary(false)
    expect(s.value,initial+"8")
    expect(s.error,"")
    expect(entrySlots,null)
    expect(pending.len(),1)
    put=savedPut
    compilestring(pending[0])()
    expect(entrySlots!=null,true)
    primary(true);primary(false)
    expect(s.value,initial+"88")
    emit("undo");expect(s.value,initial+"8")
    emit("undo");expect(s.value,initial)
    emit("redo");expect(s.value,initial+"8")
    expect(undoList.len(),1)
    // Programming errors and repeated interruptions must remain visible.
    foreach(message in ["bad sprite","Script terminated by SQQuerySuspend"]){
        put=function(index,key,frame,px,py,z,scale,tint,opacity=255){throw message}
        local failure=null
        try{draw(null,message=="bad sprite")}catch(e){failure=e}
        expect(failure,message)
        expect(pending.len(),1)
    }
    put=savedPut;later=oldLater
}
checkInterruptedEntry()
print("Passed "+checks+" chamber checks.\n")
