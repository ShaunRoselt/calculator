// Coordinates are always in the shared HUD's 1920 x 1080 space.
x <- 960.0
y <- 540.0
pitch <- 0.0
yaw <- 0.0
pitchReset <- null
// Scale only the map pointer. Leave the game's sensitivity and the
// player's desktop preferences alone. 33% and 50% compensate for 3x and 2x.
pointerSpeeds <- [25,33,40,50,60,70,80,90,100,110,125,150,175,200]
defaultPointerSpeed <- 8
pointerSpeed <- defaultPointerSpeed
eyes <- null
darkPointer <- false
scrollDir <- 0
nextScroll <- 0.0
function scroll(dir) {
    scrollDir = dir
    if (dir != 0) emit(dir > 0 ? "down" : "up")
    nextScroll = Time() + 0.34
}
function clamp(v, cap) { return v < 0 ? 0.0 : (v > cap ? cap : v) }
function signedTurn(v) { return v>180?v-360:(v< -180?v+360:v) }

// Source limits vertical look to ±89 degrees. A slower pointer may
// need more travel than remains after the player has hit either stop.
function ensurePointerReach() {
    if (eyes == null) return
    local degrees = 2.2 / pointerSpeeds[pointerSpeed]
    local angle = signedTurn(pitch)
    if (angle - y*degrees >= -89 && angle + (1079-y)*degrees <= 89) return
    local target = (y-539.5)*degrees
    pitchReset = {target=target, samples=3}
    resetAim(target, yaw)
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

function secondary(down){
    if(down)secondaryAt=Time()+0.55
    else if(secondaryAt!=null){
        checkSecondary(Time())
        if(secondaryAt!=null){secondaryAt=null;emit("menu")}
    }
}
