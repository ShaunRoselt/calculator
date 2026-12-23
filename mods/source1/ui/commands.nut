// The on-screen command sheet provides the same actions as chat commands.
secondaryAt <- null
commandMode <- ""
commandValue <- ""
commandCursor <- 0
commandError <- false
localClipboard <- ""
function canPaste(){return mode=="standard" || mode=="scientific" || mode=="programmer"}
function selectCommand(name){
    commandMode=name
    commandValue="";commandCursor=0;commandError=false
}
function checkSecondary(now){
    if(secondaryAt==null || now<secondaryAt)return
    secondaryAt=null
    if(page=="hidden"){emit("menu");return}
    selectCommand(canPaste()?"paste":"plot")
    page="commands"
    draw()
}
// Keep the spelling the player can see separate from the decimal used
// by arithmetic. Group separators on a copied result are not digits.
function clipboardText(text){
    local result=""
    foreach(i,c in text){
        if(c<=32)continue
        result+=(c==44 && mode!="programmer")?".":text.slice(i,i+1)
    }
    return result
}
// Read a signed decimal with an optional exponent. Only pass digit
// strings to arithmetic, even when a player supplies a malformed value.
function pasteNumber(raw){
    local negative=sign(raw),i=(negative || starts(raw,"+"))?1:0
    if(mode=="programmer"){
        if(i>=raw.len() || starts(raw,"+"))throw "Invalid input"
        local n=decode(raw.slice(i).toupper(),radices[s.radix])
        return signed(bitsOf(negative?negate(n):n,s.width))
    }
    local whole="",places=0,point=false
    for(;i<raw.len();i++){
        local c=raw[i]
        if((c==46 || c==44) && !point){point=true;continue}
        if(c==69 || c==101)break
        if(c<48 || c>57)throw "Invalid input"
        whole+=raw.slice(i,i+1)
        if(point)places++
    }
    if(!whole.len())throw "Invalid input"
    if(i<raw.len()){
        i++
        local minus=i<raw.len() && raw[i]==45
        if(minus || (i<raw.len() && raw[i]==43))i++
        if(i==raw.len())throw "Invalid input"
        local power=0
        for(;i<raw.len();i++){
            if(raw[i]<48 || raw[i]>57)throw "Invalid input"
            if(power<1000)power=power*10+raw[i]-48
        }
        if(strip(whole)=="0")return "0"
        places+=minus?power:-power
        if(places< -308)throw "Overflow"
        if(places>whole.len()+324)return "0"
    }
    local number=decimal(whole+zeros(-places),places,negative)
    // The web calculator rejects inputs that round to infinity. Only
    // 309-digit numbers need a comparison with the binary64 midpoint.
    local magnitude=mag(number)
    if(magnitude.len()==309 && magnitude.find(".")==null){
        local overflow=plus(digitPower("2",1024),digitPower("2",970),true)
        if(!less(magnitude,overflow))throw "Overflow"
    }
    return number
}
function editPastedNumber(action,v){
    local text=s.readout
    if(action=="digit")text+=v
    else if(action=="decimal"){
        if(text.find(".")!=null || text.tolower().find("e")!=null)return true
        text+="."
    }else if(action=="backspace"){
        text=cut(text)
        if(text=="" || text=="-" || text=="-0" || text=="+")text="0"
    }else if(action=="negate" || action=="toggle-sign"){
        if(starts(text,"+"))text=text.slice(1)
        text=negate(text)
    }else return false
    if(!fitsNumber(text))return true
    try{s.value=pasteNumber(text)}catch(err){
        // Backspacing through the exponent can temporarily leave "1e-".
        // Keep the letters editable without feeding them to arithmetic.
        if(action!="backspace")return true
        local i=text.tolower().find("e")
        s.value=i==null?"0":pasteNumber(text.slice(0,i))
    }
    s.readout=text==s.value?"":text
    return true
}
function fitsCommand(name,text){
    return name=="paste"?fitsNumber(text):text.len()<=128
}
function runCommand(name,value=""){
    if(name=="calc" || name=="calculator"){page=modePage();return true}
    if(name=="hidecalculator"){page="hidden";return true}
    if(name=="undo" || name=="redo"){
        page=modePage()
        restore(name=="undo")
        return true
    }
    if(name=="copy" && canPaste() && s.error==""){
        localClipboard=clipboardText(primaryDisplay())
        awardHit(77)
        page=modePage()
        return true
    }
    value=trimFormula(value)
    if(name=="paste")value=clipboardText(value)
    if(name=="paste" && !value.len())value=localClipboard
    if(!value.len() || !fitsCommand(name,value))return false
    if(name=="paste" && canPaste()){
        local n
        try{n=pasteNumber(value)}catch(err){return false}
        local before=snapshot()
        clearAll()
        setValue(n)
        s.reset=mode=="scientific"
        if(mode=="scientific" || (mode=="standard" && value!=n))s.readout=value
        if(mode=="scientific"){
            s.expr=value;s.done=true;s.fe=false;s.hyp=false;s.shift=false;s.panel=""
        }
        page=modePage()
        rememberChange(mode,before)
        awardHit(76)
        return true
    }
    if(name=="plot"){
        activate("graphing")
        activeLine().value=value
        commitLine()
        selectLine(s.active)
        return true
    }
    return false
}
function commandKey(id){
    if(handleGameCommand(id))return
    commandError=false
    if(id=="paste" || id=="plot"){selectCommand(id);return}
    if(id=="close"){page=modePage();return}
    if(id=="clear"){selectCommand(commandMode);return}
    if(id=="enter"){commandError=!runCommand(commandMode,commandValue);return}
    if(id=="left"){if(commandCursor>0)commandCursor--;return}
    if(id=="right"){if(commandCursor<commandValue.len())commandCursor++;return}
    if(id=="erase"){
        if(commandCursor>0){
            commandValue=commandValue.slice(0,commandCursor-1)+commandValue.slice(commandCursor)
            commandCursor--
        }
        return
    }
    if(id=="space")id=" "
    if(id.len()!=1){runCommand(id);return}
    local next=commandValue.slice(0,commandCursor)+id+commandValue.slice(commandCursor)
    if(!fitsCommand(commandMode,next))return
    commandValue=next
    commandCursor++
}
function drawCommands(){
    targets=[]
    rect(0,0,1920,1080,"8 10 14",0.09,188)
    rect(470,226,980,628,palette()[11],0.084)
    local plot=commandMode=="plot"
    label(544,276,"Calculator commands",26,720,"left",ink,0.055,600)
    button("close",1312,255,64,42,"✕")
    foreach(i,kind in ["paste","plot","undo","redo","hidecalculator"]){
        if((kind=="paste" || kind=="undo" || kind=="redo") && !canPaste())continue
        button(kind,544+168*i,322,160,42,"!"+kind,commandMode==kind)
    }
    rect(544,388,832,64,paper,0.075)
    local v=commandValue.slice(0,commandCursor)+"│"+commandValue.slice(commandCursor)
    label(562,420,"!"+commandMode+" "+v,22,796,"left",ink,0.055)
    if(commandError)phrase("invalid",546,473,16,821,"255 143 122",0.055)
    else if(!plot && localClipboard!="" && commandValue=="")
        label(546,473,"Enter a number or press ↵ to paste "+localClipboard,15,658,"left",dim,0.055)
    else label(546,473,plot?"Enter a graph expression":mode=="programmer"?"Enter a "+s.radix+" value":"Enter a number",15,658,"left",dim,0.055)
    local rows=plot?["1234567890.,","qwertyuiop()","asdfghjkl+-*","zxcvbnm/^=<>"]:
        mode=="programmer"?["789AB","456CD","123EF"," 0-  "]:["789+","456-","123e",",0. "]
    foreach(j,row in rows){
        local start=960-row.len()*35+3
        for(local i=0;i<row.len();i++){
            local ch=row.slice(i,i+1)
            if(ch==" ")continue
            if(!plot && mode=="programmer" && ch!="-" && digits.find(ch)>=radices[s.radix]){
                label(start+i*70,521+j*48,ch,18,64,"center",dim,0.055,400,92)
                continue
            }
            button(ch,start+i*70,500+j*48,64,42,ch,false,18)
        }
    }
    if(plot)button("space",1216,455,160,42,"Space")
    else if(canPaste())button("copy",1216,455,160,42,"!copy")
    foreach(i,kind in ["left","right","erase","clear","enter"])
        button(kind,544+168*i,716,160,42,["←","→","⌫","C","↵"][i],kind=="enter",19)
    label(544,805,"After hiding the calculator, click to reopen it.",16,486,"left",dim,0.055)
    drawGameCommands()
}
