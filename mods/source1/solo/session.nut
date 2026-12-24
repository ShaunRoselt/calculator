function resetAim(target,yaw){eyes.SnapEyeAngles(QAngle(target,yaw,0))}
function find(n){return Entities.FindByName(null,n)}
function later(t,code){EntFire("rc","RunScriptCode",code,t)}
function OnPostSpawn(){later(0.2,"start()")}
function start(){
    eyes=GetListenServerHost()
    if(eyes==null){later(0.2,"start()");return}
    prepare(eyes)
    EntFire("rc_cam","Enable","",0,eyes)
    later(0.3,"show()")
}
function show(){
    NetProps.SetPropInt(eyes,"m_Local.m_iHideHUD",4095)
    NetProps.SetPropInt(eyes,"m_iFOV",90)
    analysisInGame=true
    activate("standard")
    draw()
    local a=eyes.EyeAngles()
    pitch=a.x;yaw=a.y
    printl("ROSELT ready")
    later(0.01,"tick()")
}
nextGuard <- 0.0
previous <- 0
function tick(){
    if(!eyes.IsValid())return
    later(0.01,"tick()")
    local oldX=x,oldY=y
    moveByAim(eyes.EyeAngles())
    if(x!=oldX || y!=oldY){emit("move");ensurePointerReach()}
    local now=Time(),down=buttons(eyes),changed=previous^down
    previous=down
    if(now>=nextGuard){
        NetProps.SetPropInt(eyes,"m_Local.m_iHideHUD",4095)
        NetProps.SetPropFloat(eyes,"m_flNextAttack",now+2.0)
        nextGuard=now+0.25
    }
    if(changed&1)primary((down&1)!=0)
    if(changed&2048)secondary((down&2048)!=0)
    if(changed&down&512)emit("undo")
    if(changed&down&1024)emit("redo")
    if(changed&24)scroll((down&8)?-1:(down&16)?1:0)
    if(scrollDir!=0 && now>=nextScroll){
        emit(scrollDir>0?"down":"up")
        nextScroll=now+0.14
    }
    checkSecondary(now)
    continueAnalysis()
    continueTrace()
}
function handleGameCommand(id){
    if(id=="pointer_slower"){if(pointerSpeed>0)pointerSpeed--}
    else if(id=="pointer_faster"){if(pointerSpeed+1<pointerSpeeds.len())pointerSpeed++}
    else if(id=="pointer_reset")pointerSpeed=defaultPointerSpeed
    else return false
    ensurePointerReach()
    return true
}
function drawGameCommands(){
    button("pointer_slower",976,255,64,42,"−",false,19)
    button("pointer_reset",1048,255,160,42,"Mouse speed  "+pointerSpeeds[pointerSpeed]+"%")
    button("pointer_faster",1216,255,64,42,"+",false,19)
    label(544,772,"Click Mouse speed to reset. W and S scroll. A and D undo and redo.",14,832,"left",dim,0.055)
}
