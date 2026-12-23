// Development map only. Compare each list at the same two endpoints
// after a direct jump and four drags at different speeds.
cases <- [
    ["settings","settings_language"], ["currency","unit_from"],
    ["settings","settings_theme"], ["length","unit_from"],
    ["programmer","programmer_bits_open"]
]
index <- -1
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function ui(){return Entities.FindByName(null,"rc").GetScriptScope()}
function OnPostSpawn(){
    if("repeatScroll" in this && repeatScroll){
        local once=clone cases
        cases.extend(once);cases.extend(once)
        printl("PROBE scroll cycles 3")
    }
    after(cases.len()==5?95:185,"SendToConsole(\"quit\")")
    after(2,"nextList()")
}
function nextList(){
    if(++index==cases.len()){
        printl("PROBE scroll completed "+index)
        SendToConsole("quit")
        return
    }
    local u=ui()
    if(u.page=="picker")u.press("dismiss")
    u.activate(cases[index][0])
    // Programmer remembers the previous offset when we return to it.
    if(u.mode=="programmer")u.s.bitScroll=0
    u.press(cases[index][1])
    u.x=1440.0;u.y=64.0
    u.draw()
    after(0.6,"capture(0)")
}
function track(){
    local kind=ui().mode=="programmer"?"bits":"options"
    foreach(row in ui().targets)if(row.len()>6 && row[6].kind==kind)return row
    throw "Missing "+kind+" scrollbar"
}
function capture(n){
    local u=ui(), bar=track()[6]
    if(u.drag!=null || bar.position!=(n%2==1?bar.last:0)){
        printl("PROBE FAILED scroll "+index+" step "+n+" position "+bar.position)
        SendToConsole("quit")
        return
    }
    printl("PROBE scroll "+index+" "+n+" "+bar.position)
    SendToConsole("screenshot")
    if(n==5)after(0.4,"nextList()")
    else if(!n)after(0.4,"jump()")
    else after(0.4,"dragStep("+(n+1)+",0)")
}
function jump(){
    local u=ui(), bar=track()[6]
    if(bar.kind=="bits")u.s.bitScroll=bar.last
    else u.optionOffset=bar.last
    u.draw()
    after(0.6,"capture(1)")
}
function dragStep(n,j){
    local u=ui(), count=[0,0,3,6,8,4][n]
    if(!j){
        local r=track(), t=r[6]
        u.x=(r[1]+r[3])*0.5;u.y=t.top+t.size*0.5
        u.primary(true)
        if(u.drag==null)throw "Missed scrollbar"
    }else{
        u.y=u.drag.y0+u.drag.track.travel*(n%2==1?1.0:-1.0)*j/count
        u.emit("move")
    }
    if(j<count)after(0.01,"dragStep("+n+","+(j+1)+")")
    else{
        u.primary(false)
        u.x=1440.0;u.y=64.0;u.movePointer()
        after(0.6,"capture("+n+")")
    }
}
