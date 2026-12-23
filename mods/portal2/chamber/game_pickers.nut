// Development chamber only. Keep the same capture order at both resolutions.
// Each case opens a real menu, types a query and positions the viewport.
// A null query leaves the keyboard closed. A negative offset means the end.
cases <- []
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function OnPostSpawn(){
    foreach(row in [[null,0],[null,188],[null,420],[null,-1],["",0],["",72],["D",0],["DARK",-1],["ZZZ",0]])
        cases.append(["settings","settings_theme",row[0],row[1]])
    foreach(row in [[null,0],[null,27],[null,-1],["ENG",0],["ZZZ",0]])
        cases.append(["settings","settings_language",row[0],row[1]])
    foreach(row in [[null,0],[null,32],[null,-1],["US",0],["USD",0],["ZZZ",0]])
        cases.append(["currency","unit_from",row[0],row[1]])
    foreach(mode in ["temperature","power","angle","pressure","length"]){
        foreach(id in ["unit_from","unit_to"])cases.append([mode,id,null,0])
    }
    after(65,"SendToConsole(\"quit\")")
    after(3,"capturePicker(0)")
}
function capturePicker(i){
    if(i==cases.len()){
        printl("PROBE pickers completed "+i)
        SendToConsole("quit")
        return
    }
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local row=cases[i],query=row[2]
    if(ui.page=="picker")ui.press("dismiss")
    if(ui.mode!=row[0])ui.activate(row[0])
    ui.x=1440;ui.y=64
    ui.press(row[1])
    if(query!=null){
        ui.press("picker_search_toggle")
        for(local j=0;j<query.len();j++)ui.press("picker_letter_"+query.slice(j,j+1))
    }
    ui.optionOffset=row[3]<0?ui.choiceLimit():row[3]
    ui.draw()
    if(ui.page!="picker" || ui.optionOffset>ui.choiceLimit() || ui.used>=ui.slotCount ||
            (query=="ZZZ")!=(ui.choices.len()==0) || (query!=null && ui.query!=query))
        printl("PROBE picker FAILED "+i)
    printl("PROBE picker "+i+" "+row[0]+" "+row[1]+" items="+ui.choices.len()+
        " offset="+ui.optionOffset+" max="+ui.choiceLimit()+" used="+ui.used)
    after(0.57,"SendToConsole(\"screenshot\")")
    after(0.85,"capturePicker("+(i+1)+")")
}
