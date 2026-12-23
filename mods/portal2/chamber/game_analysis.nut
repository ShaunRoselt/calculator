// Development map only. Run one expression per tick in Portal 2's own VM.
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function OnPostSpawn(){
    after(60,"SendToConsole(\"quit\")")
    after(1,"batch()")
}
function batch(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(ui.compareAnalysis())after(0.016,"batch()")
    else{
        printl("GAME ANALYSIS "+ui.replayReport())
        SendToConsole("quit")
    }
}
