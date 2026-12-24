function resetAim(target, yaw) { GetPlayer().SetAngles(target, yaw, 0) }
nextCursor <- 0.0
nextPoll <- 0.0
lastX <- -100
lastY <- -100
function find(n) { return Entities.FindByName(null, n) }
function later(t, code) { EntFireByHandle(self, "RunScriptCode", code, t, null, null) }
function fire(n, cmd, arg = "") { EntFireByHandle(find(n), cmd, arg, 0, GetPlayer(), self) }
function OnPostSpawn() { later(0.2, "start()") }

function start() {
    if (!begin()) return
    GetPlayer().__KeyValueFromString("targetname", "rc_user")
    fire("rc_measure", "SetMeasureTarget", "rc_user")
    fire("rc_measure", "Enable")
    fire("rc_input", "Activate")
    SendToConsole("r_drawscreenoverlay 1")
    SendToConsole("hidehud 256")
    eyes = find("rc_eyes")
    printl("ROSELT ready")
    later(0.1, "tick()")
}

function hit() { emit("click") }
function shortcut(n) { emit(["menu","undo","redo"][n]) }
function tick() {
    // An interrupted frame must not stop all subsequent pointer updates.
    later(0.01, "tick()")
    local now = Time()
    moveByAim(eyes.GetAngles())
    if (scrollDir != 0 && now >= nextScroll) {
        emit(scrollDir > 0 ? "down" : "up")
        nextScroll = now + 0.14
    }
    if (!nativePointer() && (now >= nextCursor || lastX != x.tointeger() || lastY != y.tointeger())) {
        local cursor = find(darkPointer ? "rc_dark_mouse" : "rc_mouse")
        // The game_text origin is the top left of the font box.
        cursor.__KeyValueFromFloat("x", clamp((x - (darkPointer ? 14 : 10)) / 1920.0, 0.988))
        cursor.__KeyValueFromFloat("y", clamp((y - (darkPointer ? 44 : 30)) / 1080.0, 0.971))
        EntFireByHandle(cursor, "Display", "", 0, GetPlayer(), self)
        nextCursor = now + 0.055
    }
    // A native pointer is just one viewmodel child. Update it every
    // input tick, independently of the slower HUD refresh / preview IPC.
    local poll = now >= nextPoll
    if ((nativePointer() || poll) && (lastX != x.tointeger() || lastY != y.tointeger())) {
        emit("move")
        lastX = x.tointeger()
        lastY = y.tointeger()
    }
    // Drain pending sprite changes at the game's input rate. A long list
    // can have more than one batch to finish after a fast drag.
    if(nativePointer())settleFrames()
    if (poll) {
        refresh()
        nextPoll = now + 0.035
    }
}
