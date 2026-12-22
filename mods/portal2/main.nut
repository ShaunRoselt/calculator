function nativePointer(){return false}
lastFrame <- 0
frame <- -1
function begin() {
    try { IncludeScript("roselt_calculator/frame", this) } catch(e) {}
    if (frame < 0) {
        fire("rc_hint", "Display")
        return false
    }
    fire("rc_overlay", "StartOverlays")
    return true
}

function emit(action) {
    printl("ROSELT " + action + " " + x.tointeger() + " " + y.tointeger())
}

function refresh() {
    IncludeScript("roselt_calculator/frame", this)
    if (frame != lastFrame) {
        SendToConsole("mat_reloadmaterial roselt_calculator/screen")
        nextCursor = 0.0
        lastFrame = frame
    }
}
