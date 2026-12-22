// Session progress belongs to the calculator, outside the undo snapshots.
// IDs, goals, descriptions and set membership come from scripts/achievements.js.
showAwards <- false
awardTotals <- {}
awardGroups <- {}
awardSeen <- {}
earned <- {}
awardFilter <- "All"
awardOpen <- {}
awardTop <- 0
awardLimit <- 0
foreach(id,item in awardItems){
    if(!id)continue
    if(!(item.key in awardGroups))awardGroups[item.key]<-[]
    awardGroups[item.key].append(id)
}
function awardAmount(key){return key in awardTotals?awardTotals[key]:0}
function awardProgress(key,value){
    if(value<=awardAmount(key))return
    awardTotals[key]<-value
    if(!(key in awardGroups))return
    foreach(id in awardGroups[key]){
        if(!(id in earned) && awardItems[id].goal<=value){
            earned[id]<-true
            if(key!="earned")awardProgress("earned",earned.len())
        }
    }
}
function awardHit(id){awardProgress(id.tostring(),1)}
function awardAdd(key){
    if(awardAmount(key)<100000)awardProgress(key,awardAmount(key)+1)
}
function awardCollect(key,value,limit=100){
    if(!(key in awardSeen))awardSeen[key]<-{}
    local items=awardSeen[key]
    if(items.len()>=limit || value in items)return
    items[value]<-true
    awardProgress(key,items.len())
}
function awardUnary(action,operand){
    local ids={sqrt=12,square=58,reciprocal=59,sin=61,cos=62,tan=63,cbrt=64,ln=65}
    if(action in ids)awardHit(ids[action])
    if(action=="sin" || action=="cos" || action=="tan")awardCollect("trig",action)
    if(action=="ln" || action=="log")awardHit(17)
    if(action=="factorial" && operand.tofloat()>=10)awardHit(18)
}
function awardConversion(){
    if(s.from==s.to)return
    awardCollect("converters",mode)
    local ids={weight=81,volume=82,energy=83,speed=84,data=85,pressure=86,power=87,area=88,time=89,currency=90}
    if(mode in ids)awardHit(ids[mode])
    local a=units[mode][s.from],b=units[mode][s.to]
    if(a[0]=="Celsius" && b[0]=="Kelvin" && (s.field==0?s.value:s.other)=="-273.15")awardHit(41)
    if(a[0]=="Kilometers" && b[0]=="Miles")awardHit(42)
    if(mode=="currency"){
        foreach(row in [a,b]){
            awardCollect("currencies",row[4],10)
            if(row[4]=="ZAR" && themeSearch[theme]=="south-africa")awardHit(100)
        }
    }
}
function awardResult(title){
    if(mode in units){awardConversion();return}
    if(mode=="date"){
        if(s.shiftDate || s.a==s.b)return
        awardHit(43)
        local a=s.a<s.b?s.a:s.b,b=a==s.a?s.b:s.a
        // Adding 100 to the year in YYYYMMDD also compares leap day correctly.
        if(b.tointeger()-a.tointeger()>=1000000)awardHit(44)
        return
    }
    awardAdd("calculations");awardAdd(mode);awardCollect("mathModes",mode)
    local n=mode=="programmer"?s.value:displayDigits(s.value)
    local results={["0"]=9,["1000000"]=10,["0.5"]=57,["69"]=92,["420"]=93,["1337"]=94,["80085"]=97}
    if(n in results)awardHit(results[n])
    if(sign(n))awardHit(56)
    // Do not round to the game's 32-bit float before checking this interval.
    if(starts(n,"1.6180339")){
        local p=n+zeros(17)
        if(p.slice(0,17)>="1.618033983749895" && p.slice(0,17)<="1.618033993749894")awardHit(99)
    }
    if(mode=="standard"){
        if(s.last=="+" || s.last=="-" || s.last=="*" || s.last=="/"){
            awardCollect("operators",s.last);awardAdd(s.last)
        }
        if(title=="6 × 7")awardHit(91)
        if(title==formatted("9000")+" + 1")awardHit(95)
        if(n=="12")awardHit(66)
    }else if(mode=="scientific"){
        local operators=0
        for(local i=0;i<title.len();i++){
            local c=title.slice(i,i+1)
            if("+-*/^".find(c)!=null)operators++
            if(c=="^"){
                local k=i+1
                while(k<title.len() && (title[k]==32 || title[k]==40))k++
                local end=k
                while(end<title.len() && ((title[end]>=48 && title[end]<=57)||title[end]==46))end++
                if(end>k && title.slice(k,end).tofloat()>10)awardHit(13)
            }
        }
        foreach(symbol in ["×","÷","−"]){
            local p=title.find(symbol)
            while(p!=null){operators++;p=title.find(symbol,p+symbol.len())}
        }
        if(operators>=10)awardHit(8)
        if(title=="1 + 1" || title=="1+1")awardHit(98)
    }else if(mode=="programmer"){
        awardCollect("bases",s.radix)
        local ids={BIN=32,HEX=33,OCT=34}
        if(s.radix in ids)awardHit(ids[s.radix])
        if(s.last=="and" || s.last=="or" || s.last=="xor")awardHit(36)
        if(s.last=="lsh" || s.last=="rsh")awardCollect("shifts",s.last)
    }
}
// Classify explicit lines and quadratics, including omitted coefficients.
function awardPolynomial(text){
    local i=0,n=text.len(),degree=0
    while(i<n){
        if(text[i]==43 || text[i]==45)i++
        else if(degree)return 0
        local begin=i
        while(i<n && ((text[i]>=48 && text[i]<=57) || text[i]==46))i++
        if(i==n)return begin<i?degree:0
        if(i>begin && text[i]==42)i++
        if(i>=n || text[i]!=120 || degree==1)return 0
        i++
        if(degree==0 && i+1<n && text.slice(i,i+2)=="^2"){i+=2;degree=2}
        else if(!degree)degree=1
        else return i==n || ((text[i]==43 || text[i]==45) && i+1<n && awardPolynomial("x"+text.slice(i))==1)?2:0
    }
    return degree
}
// Match canEvaluateGraphExpression in scripts/logic.js. The drawing engine
// can render additional relations, but only a finite probe counts here.
function awardValid(line){
    if("awardAngle" in line && line.awardAngle==s.graphAngle && line.awardText==line.plotted)return line.awardValid
    line.awardAngle<-s.graphAngle
    line.awardText<-line.plotted
    line.awardValid<-false
    if(line.plotted.find("y")!=null)return false
    try{
        local f=Formula(trimFormula(line.plotted),s.graphAngle)
        foreach(n in [0.0,1.0,-1.0,2.0,-2.0,0.5,-0.5,3.14159265,-3.14159265]){
            if(atPoint(f,n)!=null){line.awardValid=true;break}
        }
    }catch(e){}
    return line.awardValid
}
function awardPlot(row){
    if(!row.visible || !row.plotted.len())return
    local visible={}
    foreach(line in s.lines){
        if(!line.visible || line.plotted=="")continue
        if(awardValid(line))visible[trimFormula(line.plotted)]<-true
    }
    if(!(trimFormula(row.plotted) in visible))return
    local raw=row.plotted.tolower(),text="",hash=0
    for(local i=0;i<raw.len();i++){
        if(raw[i]<=32)continue
        if(raw[i]==42 && i+1<raw.len() && raw[i+1]==42){text+="^";i++}
        else if(i+2<=raw.len() && raw.slice(i,i+2)=="²"){text+="^2";i++}
        else text+=raw.slice(i,i+1)
    }
    foreach(c in text)hash=(hash*31+c)&0x7fffffff
    awardCollect("plots",hash)
    awardProgress("visible",visible.len())
    local degree=awardPolynomial(text)
    if(degree)awardHit(degree==1?22:23)
    if(text.find("sin(")!=null || text.find("cos(")!=null)awardHit(24)
}
