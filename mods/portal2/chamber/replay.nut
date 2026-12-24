// Replay the controller fixture in the same Squirrel VM used by the chamber
// checks. Commands use the same handlers as the chamber's command menu.
dofile("mods/source1/pointer.nut")
dofile("mods/portal2/input.nut")
dofile(".build-tools/portal2/chamber/runtime.nut")
local explore=vargv.len()>0 && vargv[0]=="--explore"
local allUnits=vargv.len()>0 && vargv[0]=="--all-units"
local stage=".build-tools/portal2/chamber/"
function printl(message){print(message+"\n")}
dofile("mods/source1/tests/compare.nut")
if(vargv.len()>0 && vargv[0]=="--traces"){
    dofile(stage+"traces.nut")
    activate("graphing")
    press("graph_trace_toggle")
    foreach(row in traceReference){
        activeLine().value=row[0]
        commitLine()
        s.graphAngle=row[1]
        s.bounds.xMin=binaryRound(row[2])
        s.bounds.xMax=binaryRound(row[3])
        if(row[4].len()!=graphTraceZones)throw "Wrong number of trace zones"
        foreach(zone,expected in row[4]){
            press("graph_trace_zone_"+zone)
            local actual=traceLabel()
            if(actual!=expected){
                printl("Trace difference\t"+row[0]+"\t"+s.graphAngle+"\t"+row[2]+"\t"+zone+"\t"+actual+"\t"+expected)
                differences++
            }
            compared++
        }
    }
    printl(compared+" trace comparisons, "+differences+" differences.")
    if(differences)throw "Trace regression"
    return
}
if(vargv.len()>0 && vargv[0]=="--dates"){
    dofile(stage+"dates.nut")
    activate("date")
    foreach(i,row in dateReference){
        s.a=row[0];s.b=row[1];s.baseDate=s.a
        s.shiftDate=row[2]!="";s.subtract=row[2]=="subtract"
        s.years=row[3];s.months=row[4];s.days=row[5]
        s.history.clear()
        rememberDate()
        if(dateResult()!=row[6] || s.history.len()!=1 || s.history[0][1]!=row[7] || s.history[0][0]!=row[8]){
            printl("Date difference #"+i+" expected "+row[8]+" = "+row[7])
            differences++
        }
    }
    printl(dateReference.len()+" date cases including History, "+differences+" differences.")
    if(differences)throw "Date regression"
    return
}
activate("standard")
if(vargv.len()>0 && vargv[0]=="--precision"){
    dofile(stage+"precision_cases.nut")
    replayBatch(reference.len())
}else if(allUnits){
    dofile(stage+"unit_batches.nut")
    foreach(file in unitBatches){
        dofile(stage+file)
        conversionIndex=0
        while(compareConversion()){}
    }
}else{
    dofile(stage+(explore?"explore":"reference")+".nut")
    if(!explore){
        replayBatch(reference.len())
        while(compareConversion()){}
    }
    while(compareAnalysis()){}
}
printl(replayReport())
if(differences && !explore)throw "Chamber parity regression"
