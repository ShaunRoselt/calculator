// Test map only. Portal 2 and the command-line VM can parse the same
// decimal differently. Return the game values to the JavaScript verifier.
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function OnPostSpawn(){
    after(1,"measure(0)")
    after(65,"SendToConsole(\"quit\")")
}
function measure(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    // Compile just one formula per tick, including the decimal residuals.
    local row=plotCases[i],f=ui.Formula(row[0],"RAD")
    local line="PLOT SAMPLES "+i
    foreach(x in row[1])line+=" "+format("%.13e",f.evaluate(x))
    printl(line)
    i++
    if(i<plotCases.len())after(0.016,"measure("+i+")")
    else{
        printl("PLOT COMPLETE "+plotCases.len())
        SendToConsole("quit")
    }
}
