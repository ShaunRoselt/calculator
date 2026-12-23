// Recognize A f(mx+b) + c. Reduce the plot instructions using
// decimal coefficients so a phase such as pi/3 survives a round trip.
function linearForm(m,b,wave=null){return {m=m,b=b,wave=wave}}
function combineForm(op,a,b,angle){
    if((a.wave!=null && "transform" in a.wave) || (b.wave!=null && "transform" in b.wave)){
        if(!(op=="*" && (a.wave==null || b.wave==null)) && !(op=="/" && b.wave==null))return null
    }
    if(op=="+" || op=="-"){
        if(a.wave!=null && b.wave!=null){
            local u=a.wave,v=b.wave
            if(u.slope!=v.slope || u.phase!=v.phase)return null
            if(u.fn=="exp" && v.fn=="exp" && u.radix!=v.radix)return null
            if(u.fn==v.fn)return linearForm(basic(a.m,op,b.m),basic(a.b,op,b.b),u)
            if((u.fn!="sin" && u.fn!="cos") || (v.fn!="sin" && v.fn!="cos"))return null
            // A sin(t) + B cos(t) = R sin(t + atan(B/A)), with the
            // sign of R chosen so the sine coefficient stays A.
            local k=op=="+"?b.m:negate(b.m)
            local A=u.fn=="sin"?a.m:k,B=u.fn=="cos"?a.m:k
            if(A=="0")return null
            local amplitude=rootDecimal(add(mul(A,A),mul(B,B)))
            local phase=add(u.phase,unary("atan",div(B,A),angle))
            // Keep the evidence of both a nonzero odd and even component.
            // Converting to a phase shift alone loses that information.
            return linearForm(sign(A)?negate(amplitude):amplitude,basic(a.b,op,b.b),
                {fn="sin",slope=u.slope,phase=phase,mixed=u.phase=="0" && B!="0"})
        }
        if((a.wave!=null && b.m!="0") || (b.wave!=null && a.m!="0"))return null
        return linearForm(basic(a.m,op,b.m),basic(a.b,op,b.b),a.wave!=null?a.wave:b.wave)
    }
    if(op=="/" && a.wave==null && a.m=="0" && a.b!="0" && b.wave==null && b.m!="0")
        return linearForm(a.b,"0",{fn="reciprocal",slope=b.m,phase=b.b})
    if(op=="/" && a.wave==null && a.m=="0" && a.b!="0" && b.wave!=null && b.b=="0" && b.m!="0" &&
            (b.wave.fn=="sin" || b.wave.fn=="cos")){
        local wave=clone b.wave
        wave.fn=wave.fn=="sin"?"csc":"sec"
        return linearForm(div(a.b,b.m),"0",wave)
    }
    if(op=="*" && a.wave!=null && b.wave!=null && a.b=="0" && b.b=="0"){
        local u=a.wave,v=b.wave
        if(u.slope!=v.slope || u.phase!=v.phase || (u.fn!="sin" && u.fn!="cos") ||
                (v.fn!="sin" && v.fn!="cos"))return null
        local half=mul(mul(a.m,b.m),"0.5"),same=u.fn==v.fn
        return linearForm(same && u.fn=="sin"?negate(half):half,same?half:"0",
            {fn=same?"cos":"sin",slope=mul("2",u.slope),phase=mul("2",u.phase)})
    }
    if(op=="*" && a.m=="0"){local temp=a;a=b;b=temp}
    if(b.m!="0")return null
    if(op=="*")return linearForm(mul(a.m,b.b),mul(a.b,b.b),a.wave)
    if(op=="/")return linearForm(div(a.m,b.b),div(a.b,b.b),a.wave)
    if(op=="^" && a.wave!=null && a.b=="0"){
        local w=a.wave
        if(b.b=="3" && (w.fn=="sin" || w.fn=="cos")){
            w.transform<-"cube"
            return linearForm(mul(a.m,mul(a.m,a.m)),"0",w)
        }
        if(b.b!="2")return null
        if(w.fn=="tan" || w.fn=="cot"){
            w.transform<-"square"
            return linearForm(mul(a.m,a.m),"0",w)
        }
        if(w.fn!="cos" && w.fn!="sin")return null
        local half=mul(mul(a.m,a.m),"0.5")
        return linearForm(w.fn=="sin"?negate(half):half,half,
            {fn="cos",slope=mul("2",w.slope),phase=mul("2",w.phase)})
    }
    if(op=="^" && b.b=="2" && a.wave==null && a.m!="0" && a.b=="0")
        return linearForm(mul(a.m,a.m),"0",{fn="quadratic",slope="1",phase="0"})
    if(op=="^" && a.m=="0")return linearForm("0",powerDecimal(a.b,b.b))
    return null
}
// Normalize sin(kx) or cos(kx) times a power of x to the shared
// dimensionless profiles. A sign change in k only reverses sine.
function sineEnvelope(a,op,b,angle){
    if(op=="*" && b.wave!=null && b.wave.fn!="quadratic"){local swap=a;a=b;b=swap}
    local squared=b.wave!=null && b.wave.fn=="quadratic",hole=op=="/"
    if(a.wave==null || "transform" in a.wave || (b.wave!=null && !squared))return null
    local cosine=a.wave.fn=="cos"
    if(squared && (hole || cosine))return null
    if((!cosine && a.wave.fn!="sin") || a.wave.phase!="0" ||
            a.b!="0" || b.b!="0" || a.m=="0" || b.m=="0" || a.wave.slope=="0")return null
    local unit=angleUnit(angle),slope=a.wave.slope
    local zeros=angle=="RAD"?"nπ":unit+"n"
    if(cosine)zeros=(angle=="RAD"?"π/2":div(unit,"2"))+" + "+zeros
    if(mag(slope)!="1")zeros="("+zeros+")/"+analysisNumber(mag(slope))
    if(cosine && !hole)zeros="x = 0 · "+zeros
    if(!cosine && hole)zeros+=", n ≠ 0"
    local speed=mul(mag(slope),div(piText,unit))
    local scale=hole?mul(div(a.m,b.m),speed):div(mul(a.m,b.m),squared?mul(speed,speed):speed)
    if(!cosine && sign(slope))scale=negate(scale)
    local profile=squared?4:(cosine?2:0)+(hole?1:0)
    return {zeros=zeros,speed=speed,scale=scale,hole=hole,odd=cosine || squared,profile=profile}
}
// Reflecting an odd function swaps minima with maxima.
function envelopePoints(points,opposite,odd,origin=false){
    local result=[],mirror=odd?opposite:points
    for(local i=mirror.len()-1;i>=0;i--){
        local pt=mirror[i]
        result.append("(-"+pt[0]+", "+(odd?negate(pt[1]):pt[1])+")")
    }
    if(origin)result.append("(0, 0)")
    foreach(point in points)result.append("("+point[0]+", "+point[1]+")")
    return result
}
function envelopeAnalysis(w){
    local profile=sineProfiles[w.profile]
    local extent=div(profile.limit,w.speed)
    if(extent.tofloat()>48)extent="48"
    local span=mul(extent,w.speed).tofloat(),negative=sign(w.scale)
    local rising=w.hole?negative:!negative,mins=[],maxs=[],bends=[],intervals=[]
    local prev="0"
    foreach(group in [profile.turns,profile.bends]){
        foreach(pair in group){
            if(pair[0].tofloat()>=span)break
            local x0=analysisNumber(div(pair[0],w.speed))
            local y0=analysisNumber(mul(pair[1],w.scale))
            local point=[x0,y0]
            if(group==profile.bends)bends.append(point)
            else{
                if(rising)maxs.append(point)
                else mins.append(point)
                intervals.append(x0)
                rising=!rising
            }
        }
    }
    // Only report monotonicity across the analysed region. The curves
    // both keep oscillating beyond the finite list of turning points.
    intervals.append(analysisNumber(extent))
    local trends=[]
    rising=w.hole?negative:!negative
    foreach(end in intervals){
        trends.append("("+prev+", "+end+") "+(rising?"Increasing":"Decreasing"))
        trends.insert(0,"(-"+end+", "+negate(prev)+") "+(rising!=w.odd?"Decreasing":"Increasing"))
        prev=end
        rising=!rising
    }
    local range="y ∈ ℝ"
    if(w.hole && !w.odd){
        local peak=analysisNumber(w.scale),low=analysisNumber(mul(profile.turns[0][1],w.scale))
        range="y ∈ "+(negative?"("+peak+", "+low+"]":"["+low+", "+peak+")")
    }
    return [w.hole?"x ∈ (-∞, 0) ∪ (0, ∞)":"x ∈ ℝ",range,w.zeros,w.hole?"No y-intercepts":"y = 0",
        joined(envelopePoints(mins,maxs,w.odd,!w.odd && !w.hole && !negative),"No minima"),
        joined(envelopePoints(maxs,mins,w.odd,!w.odd && !w.hole && negative),"No maxima"),
        joined(envelopePoints(bends,bends,w.odd,w.odd && !w.hole),"No inflection points"),
        w.hole && w.odd?"x = 0":"No vertical asymptotes",
        w.hole?"y = 0":"No horizontal asymptotes","No oblique asymptotes",w.odd?"Odd":"Even",
        "Not periodic",joined(trends,"Cannot determine")]
}
function inverseFamily(op){
    return op=="asin" || op=="acos" || op=="atan" || op=="sinh" || op=="cosh" || op=="tanh" || op=="asinh"
}
// Compute the principal interval and limits analytically. In particular,
// an overflowing sample of sinh does not imply that its domain ends.
// Portal 2 does not automatically capture outer locals in closures.
function solveArgument(w,v){return div(sub(v,w.phase),w.slope)}
function scaleResult(w,v){return add(mul(w.amplitude,v),w.midline)}
function inverseRows(w,angle){
    local fn=w.fn,A=w.amplitude,c=w.midline,m=w.slope,b=w.phase
    local point=function(x,v){return "("+analysisNumber(x)+", "+analysisNumber(v)+")"}
    local target=div(negate(c),A),center=solveArgument(w,"0"),at=analysisNumber(center)
    local rising=sign(A)==sign(m),half=div(angleUnit(angle),"2")
    local domain="x ∈ ℝ",range="y ∈ ℝ",roots=[],minText="No minima",maxText="No maxima"
    local bend=point(center,c),limits="No horizontal asymptotes",interval="(-∞, ∞)",trends=null
    local parity=b=="0" && c=="0"?"Odd":"Neither"
    if(fn=="asin" || fn=="acos"){
        local cosine=fn=="acos",lo=cosine?"0":negate(half),hi=cosine?angleUnit(angle):half
        local left=solveArgument(w,sign(m)?"1":"-1"),right=solveArgument(w,sign(m)?"-1":"1")
        local low=scaleResult(w,sign(A)?hi:lo),high=scaleResult(w,sign(A)?lo:hi)
        rising=rising!=cosine
        interval="["+analysisNumber(left)+", "+analysisNumber(right)+"]"
        domain="x ∈ "+interval
        range="y ∈ ["+analysisNumber(low)+", "+analysisNumber(high)+"]"
        if(!sign(sub(target,lo)) && !sign(sub(hi,target)))roots.append(solveArgument(w,unary(cosine?"cos":"sin",target,angle)))
        minText=point(rising?left:right,low);maxText=point(rising?right:left,high)
        local middle=scaleResult(w,cosine?half:"0")
        bend=point(center,middle)
        parity=b=="0" && middle=="0"?"Odd":"Neither"
    }else if(fn=="cosh"){
        local v=scaleResult(w,"1"),text=analysisNumber(v),negative=sign(A)
        range=negative?"y ∈ (-∞, "+text+"]":"y ∈ ["+text+", ∞)"
        if(target=="1")roots.append(center)
        else if(!sign(sub(target,"1"))){
            local distance=unary("acosh",target,angle)
            if(sign(m))distance=negate(distance)
            roots.append(solveArgument(w,negate(distance)))
            roots.append(solveArgument(w,distance))
        }
        if(negative)maxText=point(center,v)
        else minText=point(center,v)
        parity=b=="0"?"Even":"Neither";bend="No inflection points"
        trends="(-∞, "+at+") "+(negative?"Increasing":"Decreasing")+" · ("+at+", ∞) "+(negative?"Decreasing":"Increasing")
    }else if(fn=="sinh" || fn=="asinh"){
        roots.append(solveArgument(w,unary(fn=="sinh"?"asinh":"sinh",target,angle)))
    }else{
        local extent=fn=="atan"?half:"1",radius=mul(mag(A),extent)
        local low=sub(c,radius),high=add(c,radius)
        range="y ∈ ("+analysisNumber(low)+", "+analysisNumber(high)+")"
        if(sign(sub(mag(target),extent)))roots.append(solveArgument(w,unary(fn=="atan"?"tan":"atanh",target,angle)))
        limits=preciseEquality("y",rising?low:high)+" as x → −∞ · "+preciseEquality("y",rising?high:low)+" as x → ∞"
    }
    foreach(i,v in roots)roots[i]=preciseEquality("x",v)
    if(trends==null)trends=interval+(rising?" Increasing":" Decreasing")
    return [domain,range,joined(roots,"No x-intercepts"),trigIntercept(w,angle),minText,maxText,bend,
        "No vertical asymptotes",limits,"No oblique asymptotes",parity,"",trends]
}
function harmonicTarget(t,speed,angle){
    local full=angle=="RAD"?"2nπ":mul(angleUnit(angle),"2")+"n"
    local text=t=="0"?full:trigAngle(t,angle)+" + "+full
    return speed=="1"?text:"("+text+")/"+analysisNumber(speed)
}
function harmonicPoint(t,s,p,speed,angle){
    return "("+harmonicTarget(t,speed,angle)+", "+analysisNumber(polyValue(p,s))+")"
}
function harmonicPhases(s,angle){
    local phase=unary("asin",s,angle)
    return mag(s)=="1"?[phase]:[phase,sub(angleUnit(angle),phase)]
}
// Reduce A sin(t) + B cos(2t) to a quadratic in sin(t).
function harmonicRows(A,u,B,v,angle){
    if(v.fn=="sin" && u.fn=="cos")return harmonicRows(B,v,A,u,angle)
    if(u.fn!="sin" || v.fn!="cos" || "transform" in u || "transform" in v ||
            u.phase!="0" || v.phase!="0" || mul("2",u.slope)!=v.slope)return null
    if(sign(u.slope))A=negate(A)
    local unit=angleUnit(angle),q=div(unit,"2"),speed=mag(u.slope)
    local p=[B,A,mul("-2",B)]
    local roots=[],bends=[],mins=[],maxs=[],rows=[]
    foreach(s in analysisRoots(p)){
        if(sign(sub("1",mag(s))))continue
        foreach(t in harmonicPhases(s,angle))roots.append(harmonicTarget(t,speed,angle))
    }
    foreach(s in analysisRoots([mul("-4",B),negate(A),mul("8",B)])){
        if(!sign(sub(mag(s),"1")))continue
        foreach(t in harmonicPhases(s,angle))bends.append(harmonicPoint(t,s,p,speed,angle))
    }
    local vertex=div(A,mul("4",B))
    local turns=[[negate(q),"-1"],[q,"1"],[mul("3",q),"-1"]]
    if(sign(sub(mag(vertex),"1"))){
        local ts=harmonicPhases(vertex,angle)
        turns.insert(1,[ts[0],vertex]);turns.insert(3,[ts[1],vertex])
    }
    local low=B,high=B,previous=harmonicTarget(turns[0][0],speed,angle)
    for(local i=0;i<turns.len()-1;i++){
        local turn=turns[i],next=turns[i+1],level=polyValue(p,turn[1])
        if(sign(sub(level,low)))low=level
        if(sign(sub(high,level)))high=level
        local rising=sign(sub(level,polyValue(p,next[1])))
        local list=rising?mins:maxs
        list.append("("+previous+", "+analysisNumber(level)+")")
        local end=harmonicTarget(next[0],speed,angle)
        rows.append("("+previous+", "+end+") "+(rising?"Increasing":"Decreasing"))
        previous=end
    }
    return ["x ∈ ℝ","y ∈ ["+analysisNumber(low)+", "+analysisNumber(high)+"]",
        joined(roots,"No x-intercepts"),preciseEquality("y",B),joined(mins,"No minima"),joined(maxs,"No maxima"),
        joined(bends,"No inflection points"),"No vertical asymptotes","No horizontal asymptotes",
        "No oblique asymptotes","Neither","T = "+trigAngle(div(mul("2",unit),speed),angle),joined(rows,"Cannot determine")]
}
function sumRows(a,op,b,angle){
    local u=a.wave,v=b.wave
    if(a.b!="0" || b.b!="0" || a.m=="0" || b.m=="0")return null
    local signB=op=="+"?b.m:negate(b.m)
    if(u!=null && v!=null){
        if(u.fn!="abs" || v.fn!="abs")return harmonicRows(a.m,u,signB,v,angle)
        local weight=mul(a.m,mag(u.slope))
        if(weight!=mul(signB,mag(v.slope)))return null
        local x0=div(negate(u.phase),u.slope),x1=div(negate(v.phase),v.slope)
        if(x0==x1)return null
        if(sign(sub(x1,x0))){local tmp=x1;x1=x0;x0=tmp}
        local left=analysisNumber(x0),right=analysisNumber(x1),negative=sign(weight)
        local level=analysisNumber(mul(weight,sub(x1,x0)))
        local plateau="x ∈ ["+left+", "+right+"], y = "+level
        local y0=mul(weight,add(mag(x0),mag(x1)))
        local trends="(-∞, "+left+") "+(negative?"Increasing":"Decreasing")+" · ("+left+", "+right+
            ") Constant · ("+right+", ∞) "+(negative?"Decreasing":"Increasing")
        return ["x ∈ ℝ",negative?"y ∈ (-∞, "+level+"]":"y ∈ ["+level+", ∞)","No x-intercepts",
            preciseEquality("y",y0),negative?"No minima":plateau,negative?plateau:"No maxima","No inflection points",
            "No vertical asymptotes","No horizontal asymptotes","No oblique asymptotes",x0==negate(x1)?"Even":"Neither","",trends]
    }
    local w=u!=null?u:v
    if(w==null || w.fn!="sin" || "transform" in w || w.phase!="0")return null
    local m=u!=null?signB:a.m,A=u!=null?a.m:signB
    local unit=angleUnit(angle),speed=mag(w.slope)
    if(sign(sub(mag(m),mul(mag(A),mul(speed,div(piText,unit))))))return null
    local x0=angle=="RAD"?"nπ":unit+"n"
    if(speed!="1")x0="("+x0+")/"+analysisNumber(speed)
    local y0=m=="1"?x0:analysisNumber(m)+"("+x0+")"
    return ["x ∈ ℝ","y ∈ ℝ","x = 0","y = 0","No minima","No maxima","("+x0+", "+y0+")",
        "No vertical asymptotes","No horizontal asymptotes","No oblique asymptotes","Odd","",
        "(-∞, ∞) "+(sign(m)?"Decreasing":"Increasing")]
}
function functionFamily(f){
    local terms=[]
    foreach(i,op in f.code){
        if(i in f.literals){terms.append(linearForm("0",f.literals[i]));continue}
        if(op=="x"){terms.append(linearForm("1","0"));continue}
        local arg=terms.pop()
        if(op=="negate"){
            arg.m=negate(arg.m);arg.b=negate(arg.b)
        }else if(op.len()==1){
            local left=terms.pop()
            if(op=="^" && left.wave==null && left.m=="0" && left.b.tofloat()>0 &&
                    left.b.tofloat()!=1 && arg.wave==null && arg.m!="0"){
                terms.append(linearForm("1","0",{fn="exp",radix=left.b,slope=arg.m,phase=arg.b}))
                continue
            }
            if(i==f.code.len()-1 && (op=="+" || op=="-")){
                local rows=sumRows(left,op,arg,f.angle)
                if(rows!=null)return {rows=rows}
            }
            if(i==f.code.len()-1 && (op=="*" || op=="/")){
                local envelope=sineEnvelope(left,op,arg,f.angle)
                if(envelope!=null)return envelope
            }
            arg=combineForm(op,left,arg,f.angle)
            if(arg==null)return null
        }else if(op=="abs" && arg.wave!=null && !("transform" in arg.wave) && arg.b=="0" &&
                (arg.wave.fn=="sin" || arg.wave.fn=="cos" || arg.wave.fn=="tan" || arg.wave.fn=="cot")){
            arg.m=mag(arg.m);arg.wave.transform<-"absolute"
        }else if(arg.m=="0"){
            arg.b=unary(op,arg.b,f.angle)
        }else if(arg.wave==null && (op=="sin" || op=="cos" || op=="tan" || op=="sec" || op=="csc" ||
                op=="cot" || inverseFamily(op) || op=="abs" || op=="sqrt" || op=="log" || op=="ln")){
            arg=linearForm("1","0",{fn=op,slope=arg.m,phase=arg.b})
        }else return null
        terms.append(arg)
    }
    local term=terms[0],wave=term.wave
    if(wave!=null && wave.fn=="quadratic")return null
    if(wave!=null && term.m=="0" && (wave.fn=="sin" || wave.fn=="cos"))return {constant=term.b}
    if(wave==null || fabs(term.m.tofloat())<=1.0e-10 ||
            fabs(wave.slope.tofloat())<=1.0e-10)return null
    if(term.b!="0" && (wave.fn=="sec" || wave.fn=="csc"))return null
    wave.amplitude<-term.m
    wave.midline<-term.b
    return wave
}
function analysisNumber(raw){
    return formatted(basic(raw,"/","1",8))
}
function trigAngle(raw,angle){
    if(fabs(raw.tofloat())<=1.0e-10)return "0"
    if(angle=="RAD"){
        local ratio=div(mag(raw),piText),approx=ratio.tofloat()
        foreach(d in [1,2,3,4,6,8,12,16]){
            local n=floor(approx*d+0.5).tointeger()
            // Only pay for a high-precision comparison near a π fraction.
            if(fabs(approx-n.tofloat()/d)>0.000001*(1+approx))continue
            if(n<=0 || fabs(sub(ratio,div(n.tostring(),d.tostring())).tofloat())>1.0e-8)continue
            return (sign(raw)?"-":"")+(n==1?"":n.tostring())+"π"+(d==1?"":"/"+d)
        }
    }
    return analysisNumber(raw)
}
// Map target angles back to x. Offsets are counted in quarter turns.
function trigTarget(w,offset,half){
    local target=half?w.short:w.full
    if(offset!=0)target=w.offsets[offset]+" + "+target
    if(sign(w.slope))target=w.shift+" − "+target
    else if(w.shift!="0")target+=(sign(w.phase)?" + ":" − ")+w.shift
    return w.denominator=="1"?target:"("+target+")/"+w.denominator
}
function trigRange(w,left,right,increasing,half=false){
    local a=trigTarget(w,left,half),b=trigTarget(w,right,half)
    if(sign(w.slope)){local tmp=a;a=b;b=tmp}
    if(sign(w.slope)!=sign(w.amplitude))increasing=!increasing
    return "("+a+", "+b+") "+(increasing?"Increasing":"Decreasing")
}
function trigIntercept(w,angle){
    try{
        local v=unary(w.fn,w.phase,angle)
        if("transform" in w)v=w.transform=="absolute"?mag(v):w.transform=="square"?mul(v,v):mul(mul(v,v),v)
        local value=mul(w.amplitude,v)
        return preciseEquality("y",add(value,w.midline))
    }catch(err){return "No y-intercepts"}
}
function shiftedZeros(w,angle){
    local ratio=div(negate(w.midline),w.amplitude)
    if(w.fn=="tan" || w.fn=="cot"){
        local first=unary("atan",ratio,angle)
        if(w.fn=="cot")first=sub(div(angleUnit(angle),"2"),first)
        w.offsets[5]<-trigAngle(first,angle)
        return trigTarget(w,5,true)
    }
    if(sign(sub("1",mag(ratio))))return "No x-intercepts"
    local sine=w.fn=="sin"
    if(mag(ratio)=="1")return trigTarget(w,sine?(sign(ratio)?3:1):(sign(ratio)?2:0),false)
    local first=unary(sine?"asin":"acos",ratio,angle)
    w.offsets[5]<-trigAngle(first,angle)
    w.offsets[6]<-trigAngle(sine?sub(angleUnit(angle),first):negate(first),angle)
    return trigTarget(w,5,false)+" · "+trigTarget(w,6,false)
}
function foldedRows(w,angle,unit){
    local cosine=w.fn=="cos" || w.fn=="cot",bounded=w.fn=="sin" || w.fn=="cos"
    local negative=sign(w.amplitude),amp=analysisNumber(w.amplitude)
    local zero=trigTarget(w,cosine?1:0,true),other=trigTarget(w,cosine?0:1,true)
    local low="("+zero+", 0)",high="("+other+", "+amp+")"
    local range=negative?"y ∈ (-∞, 0]":"y ∈ [0, ∞)"
    if(bounded)range=negative?"y ∈ ["+amp+", 0]":"y ∈ [0, "+amp+"]"
    local turns=basic(mag(div(mul("2",w.phase),unit)),"mod","1")
    local even=turns.tofloat()<1.0e-8 || sub("1",turns).tofloat()<1.0e-8
    return [bounded?"x ∈ ℝ":"x ≠ "+other,range,zero,trigIntercept(w,angle),
        negative?(bounded?high:"No minima"):low,negative?low:(bounded?high:"No maxima"),
        "No inflection points",bounded?"No vertical asymptotes":other,"No horizontal asymptotes",
        "No oblique asymptotes",even?"Even":"Neither","T = "+trigAngle(div(unit,mag(w.slope)),angle),
        trigRange(w,0,1,!cosine,true)+" · "+trigRange(w,1,2,cosine,true)]
}
function analyzeTrig(w,angle){
    local unit=angleUnit(angle),rad=angle=="RAD",fn=w.fn
    w.short<-rad?"nπ":unit+"n"
    w.full<-rad?"2nπ":mul(unit,"2")+"n"
    w.offsets<-{[-1]=rad?"-π/2":negate(div(unit,"2")),[1]=rad?"π/2":div(unit,"2"),
        [2]=rad?"π":unit,[3]=rad?"3π/2":mul(unit,"1.5"),[4]=rad?"2π":mul(unit,"2")}
    w.shift<-trigAngle(sign(w.slope)?w.phase:mag(w.phase),angle)
    w.denominator<-analysisNumber(mag(w.slope))
    if("transform" in w && w.transform!="cube")return foldedRows(w,angle,unit)
    local reciprocal=fn=="sec" || fn=="csc",shortPeriod=fn=="tan" || fn=="cot"
    local bounded=!(reciprocal || shortPeriod),cosine=fn=="cos" || fn=="sec"
    local amp=analysisNumber(mag(w.amplitude)),center=trigTarget(w,fn=="cos" || fn=="cot"?1:0,true)
    local low=analysisNumber(sub(w.midline,mag(w.amplitude))),high=analysisNumber(add(w.midline,mag(w.amplitude)))
    local zero=w.midline=="0"?center:shiftedZeros(w,angle)
    local pole=trigTarget(w,fn=="sec" || fn=="tan"?1:0,true)
    local domain=bounded?"x ∈ ℝ":"x ≠ "+pole
    local range=bounded?"y ∈ ["+low+", "+high+"]":shortPeriod?"y ∈ ℝ":"y ∈ (-∞, -"+amp+"] ∪ ["+amp+", ∞)"
    local minText="No minima",maxText="No maxima"
    if(!shortPeriod){
        local lower=cosine?2:3,upper=cosine?0:1
        if(sign(w.amplitude)!=reciprocal){local swap=lower;lower=upper;upper=swap}
        minText="("+trigTarget(w,lower,false)+", "+(reciprocal?high:low)+")"
        maxText="("+trigTarget(w,upper,false)+", "+(reciprocal?low:high)+")"
    }
    local period=trigAngle(div(shortPeriod?unit:mul(unit,"2"),mag(w.slope)),angle)
    local turns=basic(mag(div(w.phase,unit)),"mod","1")
    local parity=turns.tofloat()<=1.0e-8 || sub("1",turns).tofloat()<=1.0e-8?(cosine?"Even":"Odd"):"Unknown"
    if("mixed" in w && w.mixed)parity="Neither"
    if(w.midline!="0" && parity=="Odd")parity="Neither"
    local trends="Too complex to analyze"
    if(fn=="sin")trends=trigRange(w,-1,1,true)+" · "+trigRange(w,1,3,false)
    if(fn=="cos")trends=trigRange(w,0,2,false)+" · "+trigRange(w,2,4,true)
    if(fn=="tan")trends=trigRange(w,-1,1,true,true)
    if(fn=="cot")trends=trigRange(w,0,2,false,true)
    local bends=reciprocal?"Too complex to analyze":"("+center+", "+analysisNumber(w.midline)+")"
    if("transform" in w && w.transform=="cube"){
        local u=rootDecimal(div("2","3")),v=mul(w.amplitude,mul(u,mul(u,u)))
        local first=unary(cosine?"acos":"asin",u,angle)
        foreach(x0 in [first,cosine?negate(first):sub(unit,first)]){
            w.offsets[5]<-trigAngle(x0,angle)
            w.offsets[6]<-trigAngle(add(x0,unit),angle)
            bends+=" · ("+trigTarget(w,5,false)+", "+analysisNumber(v)+")"
            bends+=" · ("+trigTarget(w,6,false)+", "+analysisNumber(negate(v))+")"
        }
    }
    return [domain,range,reciprocal?"No x-intercepts":zero,trigIntercept(w,angle),minText,maxText,
        bends,bounded?"No vertical asymptotes":pole,
        "No horizontal asymptotes","No oblique asymptotes",parity,"T = "+period,trends]
}
