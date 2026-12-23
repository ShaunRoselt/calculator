// Test map only. Alternate the length of the readout without changing the curve.
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function snap(){SendToConsole("screenshot")}
function OnPostSpawn(){
    after(1,"go(0)")
    after(34,"SendToConsole(\"quit\")")
}
function go(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(i==0 || i==8){
        ui.x=1296;ui.y=737
        ui.selectCommand("plot");ui.page="commands";ui.draw()
    }else if(i==1){
        ui.runCommand("plot","sin(1e8+x)");ui.sampleGraph();ui.draw()
    }else if(i==2 || i==5 || i==11){
        ui.graphKey("graph_trace_toggle");ui.draw()
    }else if(i==3 || i==4 || i==10){
        if(i==10)ui.graphKey("graph_trace_toggle")
        ui.graphKey(i==4?"graph_trace_zone_16":"graph_trace_zone_26");ui.draw()
    }else{
        // Open and close the menu, or close the command sheet.
        ui.emit("menu")
    }
    local slots=ui.curveSlots
    printl("PROBE trace STEP "+i+" points="+ui.points.len()+" first="+(slots==null?-1:slots.first)+
           " used="+ui.used+" mode="+ui.page)
    after(0.7,"snap()")
    if(i<11)after(1.05,"go("+(i+1)+")")
    else after(1.15,"SendToConsole(\"quit\")")
}
