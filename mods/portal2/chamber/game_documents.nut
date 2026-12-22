// Development chamber only. Visit the same links as a player and exercise
// line scrolling, a partial line, each end of the track and reopening.
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function OnPostSpawn(){
    after(45,"SendToConsole(\"quit\")")
    after(3,"visit(0)")
}
function visit(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local steps=["license","readme","line","half","end","release","half","end","source","feedback","release"]
    if(i==steps.len()){
        printl("PROBE documents completed "+i)
        SendToConsole("quit")
        return
    }
    if(!i){ui.activate("settings");ui.x=1530;ui.y=35}
    local name=steps[i]
    if(name=="line")ui.emit("down")
    else if(name=="half"){
        local track=null
        foreach(row in ui.targets)if(row.len()>6)track=row[6]
        if(track==null){printl("PROBE documents FAILED missing track");return}
        ui.x=1329;ui.y=track.top+2
        ui.primary(true)
        ui.y+=track.travel*0.5
        ui.emit("move")
        ui.primary(false)
        ui.x=1530;ui.y=35
    }else if(name=="end"){
        ui.x=1329;ui.y=852
        // Release notes grow over time. Click through each remaining page.
        while(ui.documentTop<ui.documentLimit()){
            local previous=ui.documentTop
            ui.primary(true);ui.primary(false)
            if(ui.documentTop<=previous)break
        }
        ui.x=1530;ui.y=35
    }else{
        if(i)ui.press("document_close")
        ui.press("settings_link_"+name)
        if(ui.documentTop!=0)printl("PROBE documents FAILED opening "+name)
    }
    ui.draw()
    if(ui.page!="document" || ui.used>=ui.slotCount || (name=="end" && ui.documentTop!=ui.documentLimit()))
        printl("PROBE documents FAILED at "+i)
    printl("PROBE document "+i+" "+ui.doc+" top="+ui.documentTop+" height="+ui.documents[ui.doc].len()*19)
    after(0.56,"SendToConsole(\"screenshot\")")
    after(0.86,"visit("+(i+1)+")")
}
