// Development map only. Keep each batch below the engine's per-tick budget.
function after(t,code){EntFireByHandle(self,"RunScriptCode",code,t,null,null)}
function OnPostSpawn(){
    after(220,"SendToConsole(\"quit\")")
    if("inputOnly" in this && inputOnly)after(2,"startInputChecks()")
    else after(1,"runBatch()")
}
// Independently check mathematical identities where sampling on the
// reference platform loses an endpoint or sees false zeros.
proofs <- [
    ["0*x",2,"x ∈ ℝ"],["0*x+1",1,"y ∈ [1, 1]"],["1/(1+e^(-x))",6,"(0, 0.5)"],
    ["sin(x)^2",11,"T = π"],["sin(x)+cos(x)",2,"nπ − π/4"],["sin(x)+cos(x)",10,"Neither"],
    ["sin(x)+0.5",2,"-π/6 + 2nπ · 7π/6 + 2nπ"],
    ["floor(x)",2,"x ∈ [0, 1)"],["ceil(x)",2,"x ∈ (-1, 0]"],
    ["2^x",2,"No x-intercepts"],["x^5",6,"(0, 0)"],
    ["sin(x)/x",1,"y ∈ [-0.21723363, 1)"],["sin(x)/x",2,"nπ, n ≠ 0"],
    ["-2*sin(3*x)/x",1,"y ∈ (-6, 1.30340177]"],["x*sin(x)",1,"y ∈ ℝ"],
    ["1/(2*x+1)",0,"x ∈ (-∞, -0.5) ∪ (-0.5, ∞)"],["x^11",6,"(0, 0)"],
    ["2^(3*x)",0,"x ∈ ℝ"],["2^(3*x)",5,"No maxima"],["exp(-x)",2,"No x-intercepts"],
    ["3*sin(x)+4*cos(x)",1,"y ∈ [-5, 5]"],["x^12",4,"(0, 0)"],
    ["1/(x^2+1)",1,"y ∈ (0, 1]"],["x^2/(x^2+1)",1,"y ∈ [0, 1)"],
    ["(x^2-1)/(x-1)",7,"No vertical asymptotes"],["(x^2+1)/x",1,"y ∈ (-∞, -2] ∪ [2, ∞)"]
]
checked <- 0
function checkIdentity(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope(),test=proofs[checked++]
    local result=ui.analyzeFormula(test[0],"RAD")
    if(result.len()<=test[1] || result[test[1]]!=test[2]){
        printl("GAME REPLAY FAILED "+test[0]+" expected "+test[2])
        SendToConsole("quit")
    }else if(checked<proofs.len())after(0.016,"checkIdentity()")
    else{
        printl("GAME REPLAY "+checked+" independent graph checks passed.")
        after(0.05,"checkOffsets()")
    }
}
// The game VM has a different floating-point implementation from the
// command-line interpreter. Include products on both sides of a tie.
function checkOffsets(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local cases=[
        ["(999999+x)*(999999-x)-999999*999999",0.03125,-0.0009765625],
        ["(999999+0.001*x)^2-999999^2",0.5,999.9989013671875],
        ["(999999+0.001*x)*(999999-0.001*x)-999999*999999",10,-0.0001220703125],
        ["(65536+0.01*x)*(65536+0.01*x)*(65536-0.01*x)-65536*65536*65536",0.0009765625,41943.0625],
        ["floor(1/(1+x/7))",-8,-8],
        // The 32-bit game VM can clamp a digit-only string before
        // converting to a float. Check the literal without cancellation.
        ["1000000000000",0,1.0e12],
        ["-1e12",0,-1.0e12],
        ["ceil((1e12+x/7)/1e12)",0,1],
        ["ceil((1e12+x/7)/1e12)",0.0009765625,2],
        ["2*(1e8+x)-2e8",3,6],
        ["sin(1e8+x)-sin(1e8)",2,sin(100000000.0)*(cos(2.0)-1)+cos(100000000.0)*sin(2.0)]
    ]
    foreach(test in cases){
        local actual=ui.Formula(test[0],"RAD").evaluate(test[1])
        if(!(fabs(actual-test[2])<0.000001)){
            printl("GAME REPLAY FAILED plot offset "+test[0]+" got "+actual+" wanted "+test[2])
            SendToConsole("quit")
            return
        }
    }
    printl("GAME REPLAY "+cases.len()+" plot offsets passed")
    after(0.05,"checkTrace()")
}
// Replace a reading while it is still being evaluated. Let the actual
// input tick complete the second job, without a synchronous trace call.
tracePasses <- 0
function checkTrace(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    ui.activate("graphing")
    ui.s.lines=[ui.newLine(0)];ui.s.active=0;ui.s.style=-1;ui.s.analysis=false
    ui.s.graphAngle="RAD";ui.s.bounds=ui.defaultBounds()
    ui.activeLine().value="sin(x)^2+cos(x)^2+ln(exp(x))+floor(999999+0.001*x)-999999"
    ui.s.trace=false;ui.s.traceX=null
    ui.commitLine();ui.sampleGraph();ui.draw()
    // Plot and draw in one input event, as the calculator does. Run
    // the extra comparisons and both trace selections on the next tick.
    after(0.05,"replaceTrace()")
}
function replaceTrace(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    // The sampler uses native floats. A correct high-precision trace
    // must not conceal a plot that misses the step at zero.
    local f=ui.Formula(ui.activeLine().plotted,"RAD")
    local scaled=ui.Formula("500*(2*(999999+0.001*x)-1999998)","RAD")
    local divided=ui.Formula("2000*((999999+0.001*x)/2-499999.5)","RAD")
    local step=ui.Formula("floor(999999/(999999+x))-1","RAD")
    foreach(v in [-10.0,-0.03,0.0,0.03,2.5,10.0]){
        local sample=f.evaluate(v)
        if(!(fabs(sample-(v<0?v:1+v))<0.00001)){
            printl("GAME REPLAY FAILED sample at "+v+" got "+sample)
            SendToConsole("quit")
            return
        }
        if(!(fabs(scaled.evaluate(v)-v)<0.00001 && fabs(divided.evaluate(v)-v)<0.00001 &&
                step.evaluate(v)==(v>0?-1:0))){
            printl("GAME REPLAY FAILED product or quotient at "+v)
            SendToConsole("quit")
            return
        }
    }
    ui.s.trace=true;ui.graphKey("graph_trace_zone_0");ui.draw()
    if(ui.traceJob==null || ui.traceJob.done)printl("GAME REPLAY FAILED first trace")
    ui.graphKey("graph_trace_zone_25");ui.draw()
    after(1.5,"verifyTrace()")
}
function verifyTrace(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local job=ui.traceJob
    if(job==null || !job.done || ui.traceLabel(" ",true)!="x = 2.5 y = 3.5"){
        local detail=job==null?"missing":job.variable+" step "+job.index+"/"+job.formula.code.len()+
            " complete "+job.done+" label "+ui.traceLabel(" ",true)
        printl("GAME REPLAY FAILED replacement trace "+detail)
        SendToConsole("quit")
        return
    }
    if(++tracePasses<5){
        after(0.05,"checkTrace()")
        return
    }
    printl("GAME REPLAY deferred trace passed. "+tracePasses+" replacements and "+(6*tracePasses)+" plot samples")
    printl("GAME REPLAY "+(18*tracePasses)+" product and quotient samples passed")
    startInputChecks()
}
function startInputChecks(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    ui.activate("standard")
    ui.clearAll()
    ui.draw()
    GetPlayer().SetAngles(0,0,0)
    after(0.3,"startClicks()")
}
// The screenshot sequence positions the cursor on keys directly. Also
// test rapid aim changes with real game_ui button edges, including both
// events in one frame. Check every intermediate result for stale clicks.
startingRate <- null
secondRate <- false
expectedDigits <- "123987123987123987123987123987"
function recordPrimary(down){
    testEdges.append([down,Time(),x,y])
    testPrimary(down)
}
function restorePrimary(ui){
    ui.primary=ui.testPrimary
    delete ui.testPrimary
    delete ui.testEdges
}
function startClicks(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(startingRate==null)startingRate=ui.fastInput
    // Record what game_ui actually delivered. Keep all instrumentation
    // inside the test entity and hand every event to the real handler.
    ui.testEdges <- []
    ui.testPrimary <- ui.primary
    ui.primary=recordPrimary
    ui.x=960.0;ui.y=540.0
    rapidClick(0)
}
function rapidClick(i){
    Entities.FindByName(null,"rc").GetScriptScope().testEdges.clear()
    local dx=[-750,-340,60,60,-340,-750],dy=[345,345,345,97,97,97]
    local j=i%6,delay=[0.0,0.016,0.033,0.050,0.083][i/6]
    GetPlayer().SetAngles(dy[j]*0.022,-dx[j]*0.022,0)
    if(delay==0)SendToConsole("+attack")
    else after(delay,"SendToConsole(\"+attack\")")
    after(delay+0.076,"SendToConsole(\"-attack\")")
    after(delay+0.16,"checkClick("+i+")")
}
function checkClick(i){
    // An up edge can be queued for the same tick as the readout check.
    // Keep the original readout deadline and check both edges immediately
    // before starting the next click.
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(ui.s.value!=expectedDigits.slice(0,i+1))finishClick(i)
    else after(0.04,"finishClick("+i+")")
}
function finishClick(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    // Stay in one entry across the speed changes. A received click must
    // still add its digit after the readout switches to the smaller font.
    local clickEdges=ui.testEdges,expected=expectedDigits.slice(0,i+1)
    if(ui.s.value!=expected || clickEdges.len()!=2 || !clickEdges[0][0] || clickEdges[1][0]){
        printl("GAME REPLAY FAILED rapid click "+i+" display "+ui.s.value+
            " expected "+expected+" at "+ui.x+","+ui.y+" input "+(ui.fastInput?60:30)+
            " Hz received "+clickEdges.len()+" edges")
        foreach(e in clickEdges)printl("GAME REPLAY "+(e[0]?"down":"up")+" at "+e[2]+","+e[3]+" time "+e[1])
        restorePrimary(ui)
        SendToConsole("quit")
        return
    }
    if(i<29)rapidClick(i+1)
    else{
        restorePrimary(ui)
        printl("GAME REPLAY 30 rapid clicks passed.")
        GetPlayer().SetAngles(0,0,0)
        after(0.3,"startPointerSweep()")
    }
}
// Drive the actual eye transform at each supported speed. Check both
// directions and the return to the same point without a pointer reset.
function startPointerSweep(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    ui.x=960.0;ui.y=540.0
    pointerStep(0)
}
function pointerStep(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(i==ui.pointerSpeeds.len()*3){
        ui.handleGameCommand("pointer_reset")
        printl("GAME REPLAY "+i+" scaled mouse movements passed.")
        startEdgeTest(1)
        return
    }
    ui.pointerSpeed=i/3
    local direction=[1,-1,0][i%3]
    GetPlayer().SetAngles(2.2*direction,-4.4*direction,0)
    after(0.17,"checkPointerStep("+i+")")
}
function checkPointerStep(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local delta=ui.pointerSpeeds[ui.pointerSpeed]*[1,-1,0][i%3]
    if(fabs(ui.x-(960+2*delta))>0.5 || fabs(ui.y-(540+delta))>0.5){
        printl("GAME REPLAY FAILED pointer step "+i+" at "+ui.x+","+ui.y)
        SendToConsole("quit")
        return
    }
    pointerStep(i+1)
}
// Reproduce a speed change after looking as far up or down as possible.
// Use the actual mouse-speed button and the engine's eye measurements.
function startEdgeTest(direction){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    ui.handleGameCommand("pointer_reset")
    ui.selectCommand("paste")
    ui.page="commands";ui.x=1008.0;ui.draw()
    GetPlayer().SetAngles(direction*89.0,0,0)
    after(0.25,"aimAtSpeed("+direction+")")
}
function aimAtSpeed(direction){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    GetPlayer().SetAngles(ui.pitch+(276-ui.y)*0.022,0,0)
    after(0.25,"SendToConsole(\"+attack\")")
    after(0.35,"SendToConsole(\"-attack\")")
    after(0.6,"verifySpeed("+direction+")")
}
function verifySpeed(direction){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(ui.pointerSpeeds[ui.pointerSpeed]!=90 || fabs(ui.y-276)>0.5 || fabs(ui.x-1008)>0.5){
        printl("GAME REPLAY FAILED speed change at "+ui.x+","+ui.y)
        SendToConsole("quit")
        return
    }
    GetPlayer().SetAngles(direction*89.0,0,0)
    after(0.25,"verifyEdge("+direction+")")
}
function verifyEdge(direction){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(ui.y!=(direction>0?1079:0)){
        printl("GAME REPLAY FAILED speed change left pointer at "+ui.y)
    }else if(direction>0){
        startEdgeTest(-1)
        return
    }else{
        printl("GAME REPLAY both edges reachable after speed changes. Input "+(ui.fastInput?60:30)+" Hz.")
        ui.activate("programmer")
        ui.s.bitsOpen=true;ui.page=ui.modePage();ui.draw()
        after(0.2,"secondaryClick(0)")
        return
    }
    SendToConsole("quit")
}
// A short right-click toggles navigation. Holding it opens Commands and
// releasing must leave that sheet open until the next click.
function secondaryClick(i){
    local duration=i==2?0.75:0.14
    SendToConsole("+attack2")
    after(duration,"SendToConsole(\"-attack2\")")
    after(duration+0.15,"verifySecondary("+i+")")
}
function verifySecondary(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local expected=["menu","programmer_bits","commands","programmer_bits"]
    if(ui.page!=expected[i] || ui.secondaryAt!=null){
        printl("GAME REPLAY FAILED right click "+i+" page "+ui.page)
        SendToConsole("quit")
        return
    }
    if(i<3){secondaryClick(i+1);return}
    printl("GAME REPLAY right clicks and hold passed. Input "+(ui.fastInput?60:30)+" Hz.")
    ui.handleGameCommand("input_rate")
    after(0.35,"verifyInputRate()")
}
// Repeat the pointer tests at the other rate, then restore the initial
// setting before continuing. Check engine timing as well as the label.
function verifyInputRate(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local expected=secondRate?startingRate:!startingRate
    if(ui.fastInput!=expected || fabs(FrameTime()-1.0/(expected?60:30))>0.0001){
        printl("GAME REPLAY FAILED input rate at "+FrameTime())
        SendToConsole("quit")
        return
    }
    ui.handleGameCommand("pointer_reset")
    if(secondRate){
        printl("GAME REPLAY both input rates passed and initial timing restored.")
        after(0.1,"checkClipboard(0)")
        return
    }
    secondRate=true
    ui.activate("standard")
    ui.clearAll()
    ui.draw()
    GetPlayer().SetAngles(0,0,0)
    after(0.3,"startClicks()")
}
// Check both the spelling on the command sheet and the underlying
// number. The engine's native float would truncate the long decimal.
function checkClipboard(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local samples=["2.50e-3","0.1234567890123456","12.500"]
    local raw=samples[i%3]
    ui.activate(i<3?"standard":"scientific")
    ui.selectCommand("paste")
    ui.page="commands"
    foreach(j,c in raw)ui.commandKey(raw.slice(j,j+1))
    ui.commandKey("enter")
    local value=ui.s.value
    if(ui.primaryDisplay()!=raw || (i%3==0 && value!="0.0025") ||
       !ui.runCommand("copy") || !ui.runCommand("paste","0") ||
       !ui.runCommand("paste") || ui.primaryDisplay()!=raw || ui.s.value!=value ||
       ui.runCommand("paste","1.8e308") || ui.primaryDisplay()!=raw){
        printl("GAME REPLAY FAILED clipboard "+i)
        SendToConsole("quit")
        return
    }
    ui.draw()
    if(i<5){after(0.15,"checkClipboard("+(i+1)+")");return}
    printl("GAME REPLAY 6 clipboard round trips passed.")
    after(0.1,"longEntry(0)")
}
function longEntry(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local n=i%128
    if(n==0){
        ui.activate(i<128?"standard":"scientific")
        ui.clearAll()
        ui.applyTheme(0)
        ui.s.history.clear();ui.s.memory.clear()
        ui.x=960.0;ui.y=540.0
        ui.s.shift=false;ui.s.fe=false;ui.page=ui.mode
    }
    local keys=i<128?["standard_key_13","standard_key_14"]:["scientific_key_22","scientific_key_23"]
    for(local j=0;j<8;j++)ui.press(keys[j%2])
    ui.draw()
    local expected=""
    for(local j=0;j<n+8;j+=2)expected+="56"
    if(ui.primaryDisplay()!=expected || ui.used>=ui.slotCount || (i>=128 && ui.s.expr!=expected)){
        printl("GAME REPLAY FAILED long entry "+i+" display "+ui.primaryDisplay())
        SendToConsole("quit")
        return
    }
    local capture=n==16 || n==24 || n==56 || n==120
    if(capture)after(0.28,"SendToConsole(\"screenshot\")")
    if(i<248){after(capture?0.7:0.05,"longEntry("+(i+8)+")");return}
    printl("GAME REPLAY 2 long entries passed.")
    after(0.7,"tinyNumber(0)")
}
// An operation can succeed in the command-line VM but exceed the
// engine's time budget when it has to update the entire HUD as well.
function tinyNumber(i){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    local step=i%5
    if(step==0){
        ui.activate(i<5?"standard":"scientific")
        // The preceding Settings replay leaves Repeat turned off.
        // Exercise the second equals with the normal default restored.
        if(!ui.repeatEquals)ui.press("settings_repeat")
        ui.runCommand("paste","1e-308")
    }else if(step==1)ui.numeric("operator","*")
    else if(step==2)ui.numeric("digit","3")
    else ui.numeric("equals","")
    ui.draw()
    local answers=["1e-308","1e-308","3","2.9999999999999997e-308","8.999999999999998e-308"]
    if(ui.primaryDisplay()!=answers[step]){
        printl("GAME REPLAY FAILED tiny number "+i+" display "+ui.primaryDisplay())
        SendToConsole("quit")
        return
    }
    if(i<9){after(0.1,"tinyNumber("+(i+1)+")");return}
    printl("GAME REPLAY 2 tiny number calculations passed.")
    SendToConsole("quit")
}
function runBatch(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(ui.replayBatch(3))after(0.016,"runBatch()")
    else if(ui.compareAnalysis())after(0.016,"runBatch()")
    else after(0.016,"checkUnits()")
}
function checkUnits(){
    local ui=Entities.FindByName(null,"rc").GetScriptScope()
    if(ui.compareConversion())after(0.016,"checkUnits()")
    else{
        printl("GAME REPLAY "+ui.replayReport())
        after(0.016,"checkIdentity()")
    }
}
