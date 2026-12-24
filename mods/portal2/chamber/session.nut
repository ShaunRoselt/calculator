// Portal 2 single-player viewmodel and controller bindings.
deferFrame=function(error){
    if(error!="Script terminated by SQQuerySuspend")return false
    // Start with a fresh execution budget and the latest state. Surface a
    // second interruption instead of scheduling an unbounded retry loop.
    later(0.01,"draw(null,false)")
    printl("ROSELT deferred interrupted frame")
    return true
}
blur <- false
// The single-player simulation rate also applies to subsequent maps.
// Observe it on entry and change it only on an explicit button press.
fastInput <- false
function observeInputRate(seconds){
    if(seconds<=0)return
    local fast=seconds<0.025
    if(fast==fastInput)return
    fastInput=fast
    if(page=="commands")draw()
}
// Rotation intensity is a client-session variable. Leave the archived
// graphics preference alone, and let the user restore normal blur here.
function setRotation(enabled){
    blur=enabled
    SendToConsole(enabled?"mat_motion_blur_rotation_intensity 1":"mat_motion_blur_rotation_intensity 0")
}
function nativePointer(){return true}
function handleGameCommand(id){
    local previousSpeed=pointerSpeed
    if(id=="rotation")setRotation(!blur)
    else if(id=="input_rate")SendToConsole(fastInput?"sv_alternateticks 1":"sv_alternateticks 0")
    else if(id=="pointer_slower"){
        if(pointerSpeed>0)pointerSpeed--
    }else if(id=="pointer_faster"){
        if(pointerSpeed+1<pointerSpeeds.len())pointerSpeed++
    }else if(id=="pointer_reset")pointerSpeed=defaultPointerSpeed
    else return false
    if(pointerSpeed<previousSpeed)ensurePointerReach()
    return true
}
function drawGameCommands(){
    button("pointer_slower",976,255,64,42,"−",false,19)
    button("pointer_reset",1048,255,160,42,"Mouse speed  "+pointerSpeeds[pointerSpeed]+"%")
    button("pointer_faster",1216,255,64,42,"+",false,19)
    label(544,772,"Click Mouse speed to reset. If the pointer skips, enable Raw Mouse Input in Esc → Options → Keyboard/Mouse.",14,832,"left",dim,0.055)
    button("input_rate",1048,784,160,42,"60 Hz input   "+(fastInput?"On":"Off"),fastInput)
    button("rotation",1216,784,160,42,"Motion blur   "+(blur?"On":"Off"),blur)
    local restart=timeMachine?"the game":"Portal 2"
    label(544,838,"60 Hz helps with quick clicks. It affects other chambers until you turn it off or restart "+restart+".",14,832,"left",dim,0.055)
}
function begin(){
    local vm=Entities.FindByClassname(null,"viewmodel")
    if(vm==null){later(0.1,"start()");return false}
    if(timeMachine){
        // Keep the eye at the centre of the enlarged chamber even when
        // looking down. The floor is outside the visible sprite layers.
        local player=GetPlayer()
        player.__KeyValueFromString("movetype","0")
        player.__KeyValueFromFloat("gravity",0.000001)
        player.SetOrigin(Vector(8192,8192,-64))
        player.SetVelocity(Vector(0,0,0))
    }
    EntFireByHandle(find("rc_surface"),"SetParent","!activator",0,vm,self)
    analysisInGame=true
    setRotation(false)
    activate("standard")
    later(0.05,"showSurface()")
    return true
}
function showSurface(){
    local surface=find("rc_surface")
    surface.SetOrigin(Vector(0,0,0))
    surface.SetAngles(0,0,0)
    draw()
}
function refresh(){
    observeInputRate(FrameTime())
    checkSecondary(Time())
    continueAnalysis()
    continueTrace()
}
