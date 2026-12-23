// Only included in the test chamber. The build appends the gesture sequence.
index <- 0
button <- ""
function after(t, code) { EntFireByHandle(self, "RunScriptCode", code, t, null, null) }
function snap() { SendToConsole("screenshot") }
function release() { SendToConsole("-" + button) }
function step() {
    if (index >= gestures.len()) {
        printl("ROSELT done")
        after(0.75, "snap()")
        after(1.5, "SendToConsole(\"quit\")")
        return
    }
    local gesture = gestures[index++]
    local id = gesture[0]
    if (gesture.len() == 1) {
        if (id == "!undo" || id == "!redo") {
            button = id == "!undo" ? "moveleft" : "moveright"
            SendToConsole("+" + button)
        } else {
            SendToConsole("echo \"" + id + "\"")
            after(0.09, "advance()")
        }
    } else {
        local ui = Entities.FindByName(null, "rc").GetScriptScope()
        ui.x = gesture[1].tofloat()
        ui.y = gesture[2].tofloat()
        button = id == "down" ? "back" : id == "up" ? "forward" : "attack"
        SendToConsole("+" + button)
    }
}
function advance() {
    local id = gestures[index-1][0]
    if (id == "theme_option_2" || id == "!plot x^2" || index == 4 || id == "mode_scientific" || id == "programmer_bits_open" ||
        id == "date_edit_from" || id == "picker_search_toggle" || id == "!plot sin(x)" ||
        id == "mode_settings" || id == "theme_option_5" || id == "scroll_option_36") {
        after(0.6, "snap()")
        after(1.0, "step()")
    } else {
        after(0.045, "step()")
    }
}
function OnPostSpawn() {
    after(210, "SendToConsole(\"quit\")")
    after(1.0, "SendToConsole(\"+left\")")
    after(1.08, "SendToConsole(\"-left\")")
    after(1.6, "snap()")
    // Stop sampling physical mouse motion once the aim test has finished.
    after(1.8, "EntFire(\"rc_measure\", \"Disable\")")
    after(2.1, "step()")
}
