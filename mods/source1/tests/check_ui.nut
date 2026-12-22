// Give the shared code a pointer and a recording renderer, without a game.
// All inputs come from the same build and comparison fixture as the map.
if(vargv.len()!=1)throw "Supply the folder containing shared.nut and reference.nut"
local stage=vargv[0]+"/"
x <- 960.0
y <- 540.0
function clamp(value,cap){return value<0?0.0:value>cap?cap:value}
function handleGameCommand(id){return false}
function drawGameCommands(){}
function printl(text){print(text+"\n")}
function hideSlot(index){}
function put(index,key,frame,px,py,z,scale,tint,opacity=255){
    if(!(key in frames) || frame==null || frame < -1 || frame>=frames[key])
        throw "Invalid sprite frame for "+key
    if(index<0 || index>slotCount+1 || scale<=0 || px!=px || py!=py)
        throw "Invalid sprite placement for "+key
}
dofile(stage+"shared.nut")
dofile(stage+"materials.nut")
dofile(stage+"reference.nut")
dofile("mods/source1/tests/compare.nut")

local screens=["standard","scientific","programmer","graphing","date","settings","achievements"]
foreach(name,_ in units)screens.append(name)
foreach(name in screens){
    activate(name)
    draw()
    if(!used || used>=slotCount)throw "Could not draw "+name
}
printl("Drew "+screens.len()+" screens including Settings and Achievements.")

awardTotals={};awardSeen={};earned={}
activate("standard")
while(counter<reference.len()){
    replayBatch(1)
    draw()
    if(used>=slotCount)throw "Sprite budget exhausted at action "+counter
}
if(showAwards || earned.len()!=96)throw "Unexpected achievements during the hidden replay"
activate("standard")
function checkAwardMenu(visible){
    press("navigation");draw()
    local found=false
    foreach(row in targets)if(row[0]=="mode_achievements")found=true
    if(found!=visible)throw "Unexpected Achievements menu visibility"
    if(!visible){
        press("mode_achievements")
        if(mode=="achievements")throw "Hidden entry can still be opened"
    }
    press("navigation_close")
}
function toggleAwardMenu(){
    press("navigation");press("mode_settings");press("settings_achievements");press("settings_back")
}
checkAwardMenu(false)
toggleAwardMenu();checkAwardMenu(true)
toggleAwardMenu();checkAwardMenu(false)
local before=awardAmount("calculations")
clearAll()
foreach(index in [17,19,18,23])press("standard_key_"+index)
if(awardAmount("calculations")!=before+1 || earned.len()!=96)
    throw "Hiding Achievements must preserve progress and keep tracking"
foreach(id in [4,5,6]){
    if(id in earned || 50 in earned)throw "Early milestone"
    awardTotals.calculations=awardItems[id].goal-1
    clearAll()
    foreach(index in [17,19,18,23])press("standard_key_"+index)
    if(!(id in earned) || (50 in earned)!=(id==6))throw "Missing milestone "+id
}
if(earned.len()!=awardItems.len()-1)throw "Incomplete achievement collection"
press("navigation");press("mode_settings");press("settings_achievements")
press("settings_back");press("navigation");press("mode_achievements")
if(mode!="achievements")throw "Could not open Achievements"
foreach(group in awardSets)press("award_set_"+group.id)
draw()
if(awardLimit!=awardSets.len()*80+earned.len()*78-904)throw "Wrong size for expanded sets"
for(local i=0;i<=awardLimit;i+=13){
    awardTop=i;draw()
    if(used>=slotCount)throw "Sprite budget exceeded at achievement offset "+i
}
awardTop=0;draw()
local track=targets.top()[6]
x=1891;y=track.top+1
primary(true);y+=track.travel;dragScroll();primary(false)
if(awardTop!=awardLimit)throw "Scrollbar did not reach the last achievement"
scrollAwards(-1)
if(awardTop!=awardLimit-78)throw "Wheel should move by one achievement"
press("award_filter_Locked");draw()
if(awardTop || awardLimit)throw "Completed collection must have no locked rows"
press("settings_back")
if(mode!="standard")throw "Lost previous calculator"
printl("All achievements earned, including staged milestones. Expanded sets fit the sprite pool.")
while(compareConversion()){}
while(compareAnalysis()){}

// Check the actual foreground and opacity sent to the label renderer.
// Both empty Memory and unavailable digits use the current theme's ink.
local captions={},originalLabel=label,longDisplay=null
label=function(px,cy,value,size,width,align="left",color=null,z=0.124,weight=400,opacity=255,compact=false){
    if(typeof value=="array" && size==45)
        longDisplay={cy=cy,advance=value[0],width=width,digits=value[1].len()}
    if(typeof value=="string" && px<1632)
        captions[value]<-{px=px,cy=cy,size=size,width=width,align=align,color=color,opacity=opacity}
    originalLabel(px,cy,value,size,width,align,color,z,weight,opacity,compact)
}
function checkCentered(key,text){
    local caption=captions[text]
    foreach(box in targets)if(box[0]==key){
        if(caption.align!="center" || fabs(caption.px+caption.width*0.5-(box[1]+box[3])*0.5)>0.51)
            throw "Off-center "+text+" on "+key
        return
    }
    throw "Missing "+key
}
sessions={}
foreach(i,style in themes){
    applyTheme(i)
    foreach(kind in ["standard","scientific"]){
        activate(kind)
        s.memory.clear()
        foreach(saved in [false,true]){
            if(saved)s.memory.append("1")
            captions.clear();draw()
            foreach(key in ["MC","MR","MS"]){
                local c=captions[key]
                if(c.color!=ink || c.opacity!=(saved || key=="MS"?255:inactiveAlpha))
                    throw "Incorrect "+key+" ink on "+style[0]
            }
        }
    }
    activate("programmer")
    foreach(radix in ["DEC","HEX","OCT","BIN"]){
        press("base_"+radix)
        captions.clear();draw()
        foreach(key in ["A","8","7","1"]){
            local c=captions[key]
            if(c.color!=style[4][0][2] || c.opacity!=(digits.find(key)<radices[radix]?255:inactiveAlpha))
                throw "Incorrect "+key+" ink on "+style[0]+" "+radix
        }
    }
}
foreach(kind in ["programmer","scientific"]){
    activate(kind)
    s.value="1"
    captions.clear();draw()
    checkCentered(kind+"_key_3","CE")
}
activate("programmer")
foreach(word in ["QWORD","DWORD","WORD","BYTE"]){
    captions.clear();draw()
    checkCentered("programmer_word",word)
    press("programmer_word")
}
activate("standard")
s.readout="1 012 345 678 901 234 567 890"
captions.clear();draw()
if(longDisplay==null || longDisplay.cy+baselines[4500]!=240)throw "Incorrect long number baseline"
foreach(c in "0123456789")if(!(glyphMap.big[format("%c",c)][0] in hudFonts[4500].big))
    throw "Missing native long display digit"
activate("programmer")
press("base_BIN")
s.readout="111"
for(local i=0;i<15;i++)s.readout+=" 1111"
longDisplay=null
draw()
if(longDisplay==null || longDisplay.digits!=63 || longDisplay.advance*45<=longDisplay.width ||
    fabs(longDisplay.cy-(213+0.6*readoutSize(longDisplay.advance,longDisplay.width)))>0.01)
    throw "Long binary readout must stay top-aligned"
label=originalLabel
printl("Checked inactive keys on "+themes.len()+" themes, dynamic captions and the long number display.")

// Record the actual contents of each slot, including temporary Memory
// actions. A partial update must leave exactly the same scene as draw().
local savedPut=put,savedHide=hideSlot,scene={},writes=0
put=function(index,key,frame,px,py,z,scale,tint,opacity=255){
    savedPut(index,key,frame,px,py,z,scale,tint,opacity)
    scene[index]<-[key,frame,px,py,z,scale,tint,opacity]
    writes++
}
hideSlot=function(i){if(i in scene)delete scene[i]}
foreach(layout in ["standard","scientific","scientific_shift"]){
    sessions={}
    activate(layout=="standard"?"standard":"scientific")
    s.shift=layout=="scientific_shift";page=modePage()
    s.tab="memory";s.memory=["42"]
    x=1670;y=139
    draw()
    local actions=mode=="standard"?[8,22,3]:[16,33,4]
    // Grow and shrink across the two font sizes. Also check C/CE and
    // editing a fresh entry with temporary Memory buttons still showing.
    for(local i=0;i<53;i++){
        local key=mode+"_key_"+actions[i==3?1:i<26?0:2]
        local box=null
        foreach(r in targets)if(r[0]==key){box=r;break}
        if(box==null)throw "Missing entry key "+key
        x=(box[1]+box[3])/2.0;y=(box[2]+box[4])/2.0
        writes=0
        primary(true);primary(false)
        local partial=scene,changes=writes
        scene={};writes=0
        draw()
        if(differs(partial,scene))throw "Stale sprite after "+key+" on "+layout+" at "+i
        if(changes>=writes)throw "Whole keypad redrawn on "+layout+" at "+i
    }
}
put=savedPut;hideSlot=savedHide
printl("Checked partial entry updates against full redraws in Standard and both Scientific layouts.")
printl(replayReport())
if(!counter || differences)throw "Shared UI replay failed"
