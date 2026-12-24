// Local QA only. Load in a freshly started map and keep the fixtures out
// of the Workshop packages. Each batch yields to the game between ticks.
function verifyCalculator(){
    if(counter<reference.len())replayBatch(8)
    else if(analysisCounter<analysisReference.len())compareAnalysis()
    else if(conversionIndex<conversionReference.len())compareConversion()
    else{
        printl("ROSELT REPLAY "+replayReport())
        activate("standard")
        draw()
        return
    }
    if(counter>0 && counter%1000==0)printl("ROSELT replay step "+counter)
    later(0.01,"verifyCalculator()")
}
verifyCalculator()
