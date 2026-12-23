// Development chamber only. Exercise both switches and the menu in every theme.
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function OnPostSpawn(){
    after(150,"SendToConsole(\"quit\")")
    after(3,"showPreferences(0)")
}
function showPreferences(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local count=ui.themes.len()
    if(i==count*2){
        printl("PROBE preferences completed "+i)
        ui.activate("date")
        ui.press("navigation")
        showMenu(0)
        return
    }
    if(!i){
        ui.activate("settings")
        ui.x=1450;ui.y=35
    }
    ui.press("settings_theme")
    ui.press("theme_option_"+(i%count))
    if(i==count){
        ui.press("settings_repeat")
        ui.press("settings_achievements")
    }
    ui.draw()
    if(ui.page!="settings" || ui.theme!=i%count || ui.repeatEquals!=(i<count) || ui.showAwards!=(i>=count))
        printl("FAILED to select preferences "+i)
    printl("PROBE preference "+i+" theme="+ui.theme+" repeat="+(ui.repeatEquals?1:0))
    after(0.57,"SendToConsole(\"screenshot\")")
    after(0.85,"showPreferences("+(i+1)+")")
}
function showMenu(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(i==ui.themes.len()){
        printl("PROBE menus completed "+i)
        after(0.1,"showTranslation(false)")
        return
    }
    ui.applyTheme(i)
    ui.draw()
    if(ui.page!="menu" || ui.mode!="date" || !ui.showAwards || ui.used>=ui.slotCount)
        printl("FAILED to show menu "+i)
    after(0.57,"SendToConsole(\"screenshot\")")
    after(0.85,"showMenu("+(i+1)+")")
}

// Exercise a long RTL result with the narrower, scrollable History panel.
// The same row should remain intact after changing the interface language.
function showTranslation(recall){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    foreach(i,lang in ui.locales)if(lang[0]==(recall?"en":"ar"))ui.language=i
    if(!recall){
        ui.applyTheme(0)
        ui.activate("power")
        foreach(i,unit in ui.units.power){
            if(unit[0]=="Foot-pounds/minute")ui.s.from=i
            if(unit[0]=="Horsepower (US)")ui.s.to=i
        }
        ui.s.value="123456789012345"
        ui.s.history.clear()
        ui.recordConversion()
        local row=ui.s.history[0]
        while(ui.s.history.len()<15)ui.s.history.append(row)
    }else{
        ui.s.value="0"
        ui.press("collection_item_14")
    }
    ui.draw()
    if(ui.s.value!="123456789012345" || ui.amount(1)!="3 741 114 818,56" ||
        ui.collectionWidth()!=247 || !ui.s.history[0][3][2] || ui.used>=ui.slotCount)
        printl("PROBE translation FAILED")
    else printl("PROBE translation "+ui.locales[ui.language][0]+" passed")
    after(0.57,"SendToConsole(\"screenshot\")")
    if(recall)after(1,"SendToConsole(\"quit\")")
    else after(0.85,"showTranslation(true)")
}
