// Coordinates are always in the shared HUD's 1920 x 1080 space.
x <- 960.0
y <- 540.0
pitch <- 0.0
yaw <- 0.0
pitchReset <- null
// Scale only the map pointer. Leave Portal 2's sensitivity and the
// player's desktop preferences alone. 33% and 50% compensate for 3x and 2x.
pointerSpeeds <- [25,33,40,50,60,70,80,90,100,110,125,150,175,200]
defaultPointerSpeed <- 8
pointerSpeed <- defaultPointerSpeed
eyes <- null
darkPointer <- false
scrollDir <- 0
nextScroll <- 0.0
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
function scroll(dir) {
    scrollDir = dir
    if (dir != 0) emit(dir > 0 ? "down" : "up")
    nextScroll = Time() + 0.34
}
function clamp(v, cap) { return v < 0 ? 0.0 : (v > cap ? cap : v) }
function signedTurn(v) { return v>180?v-360:(v< -180?v+360:v) }

// Portal 2 limits vertical look to ±89 degrees. A slower pointer may
// need more travel than remains after the player has hit either stop.
function ensurePointerReach() {
    if (eyes == null) return
    local degrees = 2.2 / pointerSpeeds[pointerSpeed]
    local angle = signedTurn(pitch)
    if (angle - y*degrees >= -89 && angle + (1079-y)*degrees <= 89) return
    local target = (y-539.5)*degrees
    pitchReset = {target=target, samples=3}
    GetPlayer().SetAngles(target, yaw, 0)
}

// At sensitivity 1 the default look input is 0.022 degrees per count.
// Convert back to HUD pixels. The player's sensitivity still applies.
function moveByAim(aim) {
    local dx = signedTurn(yaw - aim.y)
    // At either pitch stop the engine can report 89 degrees for one
    // tick and 88.9948 on the next, with the mouse still. Treat both
    // representations of the stop alike. Keep small deltas elsewhere.
    local measured = signedTurn(aim.x)
    if (fabs(fabs(measured) - 89.0) < 0.006)
        measured = measured > 0 ? 89.0 : -89.0
    local dy = signedTurn(measured - pitch)
    if (pitchReset != null) {
        // The eye measurement can lag SetAngles by a tick. Keep any
        // real motion and ignore just the camera adjustment and rounding.
        local after = signedTurn(measured - pitchReset.target)
        if (fabs(after) < fabs(dy)) {
            dy = fabs(after) < 0.006 ? 0.0 : after
            pitchReset = null
        } else if (--pitchReset.samples == 0) pitchReset = null
    }
    yaw = aim.y
    pitch = measured
    // At 100% the full height takes less than 24 degrees.
    // Discard excess movement at the edges. Let it move back immediately
    // on reversal without injecting a second, artificial input delta.
    // Ignore floating-point noise from the measured eye transform.
    local speed = pointerSpeeds[pointerSpeed] / 100.0
    if (fabs(dx) >= 0.001) x = clamp(x + dx / 0.022 * speed, 1919.0)
    if (fabs(dy) >= 0.001) y = clamp(y + dy / 0.022 * speed, 1079.0)
}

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
