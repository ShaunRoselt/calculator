// Test only. Exercise both edges of each translated button and verify the
// resulting menu. Drawing one case per tick keeps the game responsive.
cases <- [
    ["scientific", "science_2", "science_trig"],
    ["scientific", "science_3", "science_func"],
    ["programmer", "programmer_bitwise", "programmer_ops"],
    ["programmer", "programmer_shift", "programmer_shift"],
    ["graphing", "graph_group_trig", "graph_trig"],
    ["graphing", "graph_group_inequality", "graph_inequality"],
    ["graphing", "graph_group_function", "graph_function"],
    ["date", "date_edit_baseDate", "calendar"]
]
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function OnPostSpawn(){
    after(175,"SendToConsole(\"quit\")")
    after(2,"checkEdge(0)")
}
function opensMenu(ui,button,right){
    ui.activate(button[0])
    ui.s.panel=""
    if(button[0]=="date"){
        ui.s.shiftDate=true
        ui.s.baseDate="20240103"
    }
    ui.draw()
    foreach(row in ui.targets){
        if(row[0]!=button[1])continue
        ui.x=(right?row[3]-1:row[1]).tofloat()
        ui.y=((row[2]+row[4])/2).tofloat()
        ui.movePointer()
        if(ui.hitTest()!=row)return false
        ui.primary(true)
        ui.primary(false)
        local page=button[0]=="programmer" || button[0]=="date"
        return (page?ui.page:ui.s.panel)==button[2]
    }
    return false
}
function checkEdge(index){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(index==ui.locales.len()*cases.len()*2){
        printl("PROBE language edges completed "+index)
        SendToConsole("quit")
        return
    }
    local button=cases[(index/2)%cases.len()],right=index%2==1
    ui.language=index/(cases.len()*2)
    if(!opensMenu(ui,button,right)){
        printl("PROBE FAILED "+ui.locales[ui.language][0]+" "+button[1]+(right?" right":" left")+
            " page="+ui.page+" panel="+ui.s.panel)
        SendToConsole("quit")
        return
    }
    after(0.01,"checkEdge("+(index+1)+")")
}
