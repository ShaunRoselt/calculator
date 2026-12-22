// Minimal runtime for analysis. Always load the same scripts as the map.
function printl(text){print(text+"\n")}
dofile(vargv[0])
dofile("mods/source1/calculator/math.nut")
dofile("mods/source1/calculator/precision.nut")
dofile("mods/source1/calculator/science.nut")
dofile("mods/source1/ui/graph.nut")
dofile("mods/source1/calculator/trigonometry.nut")
dofile("mods/source1/calculator/polynomial.nut")
dofile("mods/source1/calculator/analysis.nut")
dofile("mods/source1/tests/compare.nut")
while(compareAnalysis()){}
printl(replayReport())
