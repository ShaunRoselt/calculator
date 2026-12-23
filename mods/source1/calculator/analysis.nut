// Use the same analysis interval as the shared calculator. Screen bounds only
// control drawing. Changing the zoom should never change an intercept.
analysisTitles <- ["domain","range","xIntercept","yIntercept","minima","maxima","inflectionPoints",
    "verticalAsymptotes","horizontalAsymptotes","obliqueAsymptotes","parity","period","monotonicity"]
analysisWords <- {
    ["No x-intercepts"]="xInterceptNone",["No y-intercepts"]="yInterceptNone",
    ["No minima"]="minimaNone",["No maxima"]="maximaNone",["No inflection points"]="inflectionNone",
    ["No vertical asymptotes"]="verticalAsymptotesNone",["No horizontal asymptotes"]="horizontalAsymptotesNone",
    ["No oblique asymptotes"]="obliqueAsymptotesNone",Even="parityEven",Odd="parityOdd",Unknown="parityUnknown",
    ["Not periodic"]="periodicityNotPeriodic",
    Neither="parityNeither",Increasing="monotonicityIncreasing",Decreasing="monotonicityDecreasing",
    ["Too complex to analyze"]="featureTooComplexPlural",Constant="monotonicityConstant",["Cannot determine"]="monotonicityError"
}
analysisKey <- ""
analysisItems <- []
analysisTop <- 0
analysisLines <- []
analysisLanguage <- -1
analysisLast <- 0
analysisWidth <- 366
analysisHeight <- 0
analysisEndOffset <- 0
analysisPending <- null
analysisInGame <- false
function atPoint(f,n){
    try{
        local v=f.evaluate(n)
        // The game VM can compare +0.0 and -0.0 as unequal. Do not
        // split a constant interval into hundreds of individual roots.
        if(v==v && fabs(v)<1.0e29)return fabs(v)<=0?0.0:v
    }catch(err){}
    return null
}
function coordinate(v){
    local m=floor(v+0.5)
    return num(fabs(v-m)<0.00001?m:v)
}
function equality(axis,v){
    return axis+(fabs(v-floor(v+0.5))<0.00001?" = ":" ≈ ")+coordinate(v)
}
function pairText(a,b){return "("+coordinate(a)+", "+coordinate(b)+")"}
function joined(list,fallback){
    local out=""
    foreach(v in list)out+=(out==""?"":" · ")+v
    return out==""?fallback:out
}
function nearZero(f,lo,hi,signLeft){
    // Reject discontinuities even when their neighbouring samples change sign.
    local best=null,closest=null
    for(local i=0;i<24;i++){
        local mid=(lo+hi)*0.5, v=atPoint(f,mid)
        if(v==null)break
        if(closest==null || fabs(v)<closest){
            closest=fabs(v)
            if(closest<0.00005 || (i>12 && closest<0.0005))best=mid
        }
        if(v==0)break
        if((v<0)==signLeft)lo=mid
        else hi=mid
    }
    return [best,(lo+hi)*0.5]
}
// Most graph samples only need a screen pixel. Re-evaluate selected
// endpoints and asymptote probes with guard digits for the analysis text.
function preciseSample(f,x0,fallback){
    if(f.code.len()>19)return num(fallback)
    local values=[]
    try{
        foreach(i,op in f.code){
            if(i in f.literals){values.append(f.literals[i]);continue}
            if(op=="x"){values.append(x0);continue}
            local v=values.pop()
            if(op=="negate")values.append(negate(v))
            else if(op.len()==1){
                local a=values.pop()
                if(op=="^" && (mag(v).len()>1 || v.find(".")!=null))return num(fallback)
                values.append(calculate(a,op,v))
            }else if(op=="abs" || op=="sqrt" || op=="ln" || op=="log" || op=="atan" ||
                    op=="asin" || op=="acos" || op=="asinh" || op=="acosh" || op=="atanh" || op=="tanh")
                values.append(unary(op,v,f.angle))
            else return num(fallback)
        }
        return values[0]
    }catch(e){return num(fallback)}
}
function boundaryLimit(f,x0,direction){
    local first=null,last=null
    foreach(step in [0.1,0.05,0.02,0.01]){
        local v=atPoint(f,x0+step*direction)
        if(v==null)continue
        if(last!=null && fabs(last)>fabs(v)+0.000001)return null
        if(first==null)first=fabs(v)
        last=v
    }
    if(last==null || fabs(last)<2 || (fabs(last)<1.5*first && fabs(last)-first<0.75))return null
    return last
}
function sampleCoordinate(f,x0,v){
    if(v==0 || x0==null)return coordinate(v)
    return analysisNumber(preciseSample(f,num(x0),v))
}
function samplePeriod(f,angle){
    local circular=false
    foreach(op in f.code){
        if(op=="sin" || op=="cos" || op=="tan" || op=="sec" || op=="csc" || op=="cot")circular=true
    }
    if(!circular)return ""
    foreach(period in [mul(angleUnit(angle),"2"),angleUnit(angle)]){
        local matches=0,total=0
        for(local i=-6;i<=6;i++){
            local a=atPoint(f,i),b=atPoint(f,i+period.tofloat())
            if(a==null || b==null)continue
            total++
            if(fabs(a-b)<=0.001)matches++
        }
        if(total>=6 && matches*100>=85*total)return preciseEquality("T",period)
    }
    return "Not periodic"
}
function endBehavior(f,d,horiz,oblique){
    local side=d<0?" as x → −∞":" as x → ∞"
    local samples=[],low=null,high=null,toZero=true
    foreach(step in [64,128,256,512]){
        local v=atPoint(f,step*d)
        if(v==null)return
        if(samples.len() && fabs(v)>fabs(samples.top())+0.001)toZero=false
        samples.append(v)
        if(low==null || v<low)low=v
        if(high==null || v>high)high=v
    }
    if(toZero && fabs(samples[3])<0.1){horiz.append(["0",side]);return}
    if(high-low<=0.1){
        local far=atPoint(f,d*1024)
        if(far!=null && fabs(far-samples[3])<=0.05*(fabs(samples[3])>1?fabs(samples[3]):1)){
            local a=preciseSample(f,(512*d).tostring(),samples[3])
            local b=preciseSample(f,(1024*d).tostring(),far)
            horiz.append([mul(add(a,b),"0.5"),side])
        }
        return
    }
    local m0=(samples[1]-samples[0])/(64.0*d),m1=(samples[2]-samples[1])/(128.0*d)
    local m=d<0?m1:m0,offset=samples[1]-m*128*d
    if(fabs(m0-m1)>0.2 || fabs(m)<0.05)return
    local scale=fabs(samples[3])>10?fabs(samples[3]):10
    if(fabs(samples[3]-m*512*d-offset)>scale*0.05)return
    local a=preciseSample(f,d<0?"-128":"128",samples[1])
    local b=preciseSample(f,d<0?"-256":"64",samples[d<0?2:0])
    local slope=div(sub(a,b),d<0?"128":"64"),constant=sub(a,mul(slope,d<0?"-128":"128"))
    local line="y ≈ "+analysisNumber(slope)+"x"
    if(fabs(constant.tofloat())>1.0e-8)line+=(sign(constant)?" − ":" + ")+analysisNumber(mag(constant))
    oblique.append(line+side)
}
// Reduce the exponent to m x + c without evaluating at either end of
// the viewport. Either end can be far outside the game float range.
function linearExponent(f,start,end){
    local terms=[]
    for(local i=start;i<end;i++){
        local op=f.code[i]
        if(i in f.literals){terms.append(linearForm("0",f.literals[i]));continue}
        if(op=="x"){terms.append(linearForm("1","0"));continue}
        local t=terms.pop()
        if(op=="negate"){t.m=negate(t.m);t.b=negate(t.b)}
        else if(op=="+" || op=="-" || op=="*" || op=="/")t=combineForm(op,terms.pop(),t,f.angle)
        else return null
        if(t==null)return null
        terms.append(t)
    }
    if(terms.len()!=1 || terms[0].m.tofloat()==0)return null
    return terms[0]
}
// A / (B + r^(m x + c)), with A,B,r positive. The range is open at
// both ends, including where the float evaluator rounds to an endpoint.
function logisticRows(f){
    local ops=f.code,n=ops.len()
    if(n<7 || ops[n-1]!="/" || ops[n-2]!="+" || ops[n-3]!="^")return null
    foreach(i in [0,1,2])if(!(i in f.literals) || ops[i]<=0)return null
    if(ops[2]==1)return null
    local A=f.literals[0],B=f.literals[1],r=f.literals[2],t=linearExponent(f,3,n-3)
    if(t==null)return null
    local top=div(A,B),mid=mul(top,"0.5")
    local center=div(sub(B=="1"?"0":div(naturalLog(B),naturalLog(r)),t.b),t.m)
    local intercept=div(A,add(B,powerDecimal(r,t.b)))
    local rising=(ops[2]>1)==sign(t.m),limit=preciseEquality("y",top)
    local horizontal=(rising?"y = 0":limit)+" as x → −∞ · "+(rising?limit:"y = 0")+" as x → ∞"
    return ["x ∈ ℝ","y ∈ (0, "+analysisNumber(top)+")","No x-intercepts",preciseEquality("y",intercept),
        "No minima","No maxima","("+analysisNumber(center)+", "+analysisNumber(mid)+")",
        "No vertical asymptotes",horizontal,"No oblique asymptotes","Neither","",
        rising?"(-∞, ∞) Increasing":"(-∞, ∞) Decreasing"]
}
// A f(m x + b) + c. Work in the argument of f until the last step.
// This also finds roots outside the numerical analysis window.
function elementaryRows(w,angle){
    local A=w.amplitude,c=w.midline,m=w.slope,b=w.phase
    local target=div(negate(c),A),center=solveArgument(w,"0")
    local at=analysisNumber(center),offsetText=analysisNumber(c)
    local negative=sign(A),increasing=negative==sign(m)
    local domain="x ∈ ℝ",range="y ∈ ℝ",roots=[],y0=null,limit="No horizontal asymptotes"
    local pole="No vertical asymptotes",low="No minima",high="No maxima",parity="Neither"
    local interval="(-∞, ∞)",trend=null
    if(w.fn=="exp"){
        local grows=(w.radix.tofloat()>1)!=sign(m)
        increasing=grows!=negative
        limit=preciseEquality("y",c)+(grows?" as x → −∞":" as x → ∞")
        range="y ∈ "+(negative?"(-∞, "+offsetText+")":"("+offsetText+", ∞)")
        if(!sign(target) && target!="0")roots.append(solveArgument(w,div(naturalLog(target),naturalLog(w.radix))))
        y0=powerDecimal(w.radix,b)
    }else if(w.fn=="ln" || w.fn=="log"){
        local arg=expDecimal(w.fn=="ln"?target:mul(target,lnTen))
        if(arg=="0")return null
        roots.append(solveArgument(w,arg))
        interval=sign(m)?"(-∞, "+at+")":"("+at+", ∞)"
        domain="x ∈ "+interval
        pole=preciseEquality("x",center)
        if(!sign(b) && b!="0")y0=unary(w.fn,b,angle)
    }else{
        local vertex="("+at+", "+offsetText+")"
        if(negative)high=vertex
        else low=vertex
        range="y ∈ "+(negative?"(-∞, "+offsetText+"]":"["+offsetText+", ∞)")
        if(w.fn=="abs"){
            if(b=="0")parity="Even"
            y0=mag(b)
            if(!sign(target)){
                local step=sign(m)?negate(target):target
                roots.append(solveArgument(w,negate(step)))
                if(step!="0")roots.append(solveArgument(w,step))
            }
            trend="(-∞, "+at+") "+(negative?"Increasing":"Decreasing")+" · ("+at+", ∞) "+(negative?"Decreasing":"Increasing")
        }else{
            interval=sign(m)?"(-∞, "+at+"]":"["+at+", ∞)"
            domain="x ∈ "+interval
            if(!sign(target))roots.append(solveArgument(w,mul(target,target)))
            if(!sign(b))y0=rootDecimal(b)
        }
    }
    foreach(i,v in roots)roots[i]=preciseEquality("x",v)
    if(trend==null)trend=interval+(increasing?" Increasing":" Decreasing")
    local vertical=y0==null?"No y-intercepts":preciseEquality("y",add(mul(A,y0),c))
    return [domain,range,joined(roots,"No x-intercepts"),vertical,low,high,
        "No inflection points",pole,limit,"No oblique asymptotes",parity,"",trend]
}
function analysisFormula(raw){
    local parts=relationParts(raw)
    return !parts[1] && parts[2]=="=" && !starts(parts[0],"=")?parts[0]:trimFormula(raw)
}
function analyzeFormula(raw,angle,skipPolynomial=false){
    raw=analysisFormula(raw)
    if(raw.find("=")!=null || raw.find(">")!=null || raw.find("<")!=null || raw.find("y")!=null)return []
    local key=angle+raw
    if(key in elementary){
        local answers=clone elementary[key]
        if(answers.len()==12)answers.insert(11,"")
        return answers
    }
    local f,values=[],finite=0,low=null,high=null,lowX=null,highX=null
    try{f=Formula(raw,angle)}catch(err){return []}
    // For a^x and a^(-x), a float underflow is not a root and overflow
    // is not a vertical asymptote. Use the limits instead of samples.
    local n=f.code.len()
    if(n==2 && f.code[0]=="x" && (f.code[1]=="ceil" || f.code[1]=="floor")){
        // Consecutive zero samples are one interval, not isolated roots.
        return ["x ∈ ℝ","y ∈ ℤ",f.code[1]=="floor"?"x ∈ [0, 1)":"x ∈ (-1, 0]","y = 0",
            "No minima","No maxima","No inflection points","No vertical asymptotes",
            "No horizontal asymptotes","No oblique asymptotes","Neither","","(-∞, ∞) Increasing"]
    }
    if(n>=7 && f.code.top()=="/"){
        try{
            local logistic=logisticRows(f)
            if(logistic!=null)return logistic
        }catch(e){} // Complex exponents still use the general analyser.
    }
    if(n>=3 && 0 in f.literals && f.code.top()=="^" && f.code[0]>0 && f.code[0]!=1){
        try{
            local t=linearExponent(f,1,n-1)
            if(t!=null){
                local growing=(f.code[0]>1)!=sign(t.m)
                local y0=powerDecimal(f.literals[0],t.b)
                return ["x ∈ ℝ","y ∈ (0, ∞)","No x-intercepts",preciseEquality("y",y0),"No minima","No maxima",
                    "No inflection points","No vertical asymptotes",growing?"y = 0 as x → −∞":"y = 0 as x → ∞",
                    "No oblique asymptotes","Neither","",growing?"(-∞, ∞) Increasing":"(-∞, ∞) Decreasing"]
            }
        }catch(e){} // Use numerical analysis for more complex exponents.
    }
    // A single power has no other turning points even for degrees
    // beyond the general polynomial solver's limit.
    if(n==3 && f.code[0]=="x" && 1 in f.literals && f.code[2]=="^" &&
            f.code[1]>=2 && f.literals[1].find(".")==null){
        local odd=tail(f.literals[1]).tointeger()%2
        return ["x ∈ ℝ",odd?"y ∈ ℝ":"y ∈ [0, ∞)","x = 0","y = 0",odd?"No minima":"(0, 0)","No maxima",
            odd?"(0, 0)":"No inflection points","No vertical asymptotes","No horizontal asymptotes",
            "No oblique asymptotes",odd?"Odd":"Even","",odd?"(-∞, ∞) Increasing":"(-∞, 0) Decreasing · (0, ∞) Increasing"]
    }
    if(raw.find("/")!=null || raw.find("^")!=null || raw.find("exp(")!=null || raw.find("abs(")!=null || raw.find("sqrt(")!=null ||
            raw.find("ln(")!=null || raw.find("log(")!=null || raw.find("h(")!=null ||
            raw.find("sin(")!=null || raw.find("cos(")!=null || raw.find("tan(")!=null ||
            raw.find("cot(")!=null || raw.find("sec(")!=null || raw.find("csc(")!=null){
        try{
            local composed=quadraticComposition(f)
            if(composed!=null)return composed
            local wave=functionFamily(f)
            if(wave!=null && "rows" in wave)return wave.rows
            if(wave!=null && "hole" in wave)return envelopeAnalysis(wave)
            if(wave!=null && "constant" in wave){
                local v=wave.constant,text=analysisNumber(v),level=preciseEquality("y",v)
                return ["x ∈ ℝ","y ∈ ["+text+", "+text+"]",v=="0"?"x ∈ ℝ":"No x-intercepts",level,
                    "No minima","No maxima","No inflection points","No vertical asymptotes",level,
                    "No oblique asymptotes","Even","","(-∞, ∞) Constant"]
            }
            if(wave!=null){
                if(wave.fn=="reciprocal"){
                    local c=wave.midline,numerator=[add(wave.amplitude,mul(c,wave.phase))]
                    if(c!="0")numerator.append(mul(c,wave.slope))
                    return rationalRows(numerator,[wave.phase,wave.slope])
                }
                if(inverseFamily(wave.fn))return inverseRows(wave,angle)
                if(wave.fn!="sqrt" && wave.fn!="abs" && wave.fn!="ln" && wave.fn!="log" && wave.fn!="exp")
                    return analyzeTrig(wave,angle)
                local rows=elementaryRows(wave,angle)
                if(rows!=null)return rows
            }
        }catch(err){} // Outside the decimal range, fall back to sampled analysis.
    }
    local quotient=[]
    if(!skipPolynomial && raw.find("x")!=null){
        try{
            local p=polynomial(f,quotient)
            if(quotient.len()==2){
                local rows=rationalRows(quotient[0],quotient[1])
                if(rows!=null)return rows
            }
            if(p!=null){
                local rows=analyzePolynomial(p)
                if(rows!=null)return rows
            }
        }catch(err){} // Higher degrees and unsupported forms use the sample window.
    }
    for(local i=-240;i<=240;i++){
        local v=atPoint(f,i/5.0)
        values.append(v)
        if(v==null)continue
        finite++
        if(low==null || v<low){low=v;lowX=i/5.0}
        if(high==null || v>=high){high=v;highX=i/5.0}
    }
    if(finite<8)return []
    if(low==high && finite==481){
        local variable=false
        foreach(op in f.code)if(op=="x")variable=true
        local text=variable?coordinate(low):graphText(raw)
        local range=variable?"y ∈ ["+text+", "+text+"]":"y ∈ {"+text+"}"
        return ["x ∈ ℝ",range,low==0?"x ∈ ℝ":variable?"No x-intercepts":"∅","y = "+text,"No minima","No maxima",
            "No inflection points","No vertical asymptotes","y = "+text,"No oblique asymptotes",
            "Even","","(-∞, ∞) Constant"]
    }
    local roots=[],mins=[],maxs=[],inflections=[],vertical=[],horizontal=[],oblique=[],intervals=[],trends=[]
    local odd=true,even=true,mirrors=0,from=null,trendStart=null,bend=0
    local unboundedLow=false,unboundedHigh=false
    // A hole in the sample array can be a removable singularity or a
    // one-sided pole. Test both sides before assigning closed endpoints.
    local poles={},lastBend=null,trendSign=0
    foreach(i,value in values){
        if(value!=null)continue
        local x0=(i-240)/5.0
        foreach(d in [-1,1]){
            if(i+d<0 || i+d>=values.len() || values[i+d]==null)continue
            local limit=boundaryLimit(f,x0,d)
            if(limit==null)continue
            if(limit<0)unboundedLow=true
            else unboundedHigh=true
            poles[i]<-true
        }
    }
    foreach(i,value in values){
        local x0=(i-240)/5.0, prev=i?values[i-1]:null,after=i<480?values[i+1]:null
        if(value==null){
            if(i in poles)vertical.append(equality("x",x0))
            bend=0;trendSign=0
            continue
        }
        if(prev!=null && fabs(value-prev)>0.001)trendSign=value>prev?1:-1
        local mirror=values[480-i]
        if(mirror!=null && i>240 && i<=320 && i%5==0){
            mirrors++
            if(fabs(value-mirror)>0.001)even=false
            if(fabs(value+mirror)>0.001)odd=false
        }
        if(i==0 || i==480){
            local direction=i==0?-1:1
            local far=atPoint(f,512.0*direction)
            if((value>10 && value>=high) || (far!=null && far>high+0.5))unboundedHigh=true
            if((value< -10 && value<=low) || (far!=null && far<low-0.5))unboundedLow=true
        }
        if(prev==null){
            local openLeft=(i-1 in poles)
            from=i==0?"(-∞":openLeft?"("+coordinate((i-241)/5.0):"["+coordinate(x0)
            trendStart=from
        }
        if(value==0)roots.append(equality("x",x0))
        else if(prev!=null && value*prev<0){
            local result=nearZero(f,x0-0.2,x0,prev<0)
            if(result[0]!=null)roots.append(equality("x",result[0]))
            else{
                local boundary=coordinate(result[1])
                vertical.append(equality("x",result[1]))
                intervals.append(from+", "+boundary+")")
                trends.append(trendStart+", "+boundary+") "+(prev>0?"Increasing":"Decreasing"))
                from="("+boundary;trendStart=from
                unboundedHigh=true;unboundedLow=true
            }
        }
        local startEdge=prev==null && i>0 && from.slice(0,1)=="["
        local endEdge=after==null && i<480 && !(i+1 in poles)
        local isMin=(startEdge || (prev!=null && prev>value)) && (endEdge || (after!=null && after>value))
        local isMax=(startEdge || (prev!=null && prev<value)) && (endEdge || (after!=null && after<value))
        if(isMin || isMax){
            local pos=x0,extreme=value
            if(prev!=null && after!=null){
                local curvature=prev+after-2*value
                if(fabs(curvature)>0.000001){
                    local estimate=x0+0.1*(prev-after)/curvature, refined=atPoint(f,estimate)
                    if(refined!=null && (isMin?refined<=value:refined>=value)){
                        pos=estimate;extreme=refined
                        if(extreme<low){low=extreme;lowX=null}
                        if(extreme>high){high=extreme;highX=null}
                        if(fabs(extreme)<0.000001 && value!=0 && value*prev>0 && value*after>0)
                            roots.append(equality("x",pos))
                    }
                }
                trends.append(trendStart+", "+coordinate(pos)+") "+(isMin?"Decreasing":"Increasing"))
                trendStart="("+coordinate(pos)
            }
            local point=startEdge || endEdge?"("+coordinate(pos)+", "+sampleCoordinate(f,pos,extreme)+")":pairText(pos,extreme)
            if(isMin)mins.append(point)
            else maxs.append(point)
        }
        if(prev!=null && after!=null){
            local second=prev+after-2*value
            if(fabs(second)>=0.001){
                if(second*bend<0 && (lastBend==null || i-lastBend>2)){
                    local text=inflections.len()<4?sampleCoordinate(f,x0,value):coordinate(value)
                    inflections.append("("+coordinate(x0)+", "+text+")")
                    lastBend=i
                }
                bend=second
            }
        }
        if(after==null){
            local end=i==480?"∞)":endEdge?coordinate(x0)+"]":coordinate((i-239)/5.0)+")"
            intervals.append(from+", "+end)
            if(prev!=null)trends.append(trendStart+", "+end+" "+(trendSign>0?"Increasing":trendSign<0?"Decreasing":"Constant"))
        }
    }
    if(quotient.len()==2){
        try{
            local points=quotientBends(quotient[0],quotient[1])
            if(points!=null)inflections=points
        }catch(e){} // Retain the numerical inflections if a decimal overflows.
    }
    endBehavior(f,-1,horizontal,oblique)
    endBehavior(f,1,horizontal,oblique)
    if(horizontal.len())oblique=[]
    if(horizontal.len()==2 && fabs(sub(horizontal[0][0],horizontal[1][0]).tofloat())<=0.25){
        horizontal=[preciseEquality("y",mul(add(horizontal[0][0],horizontal[1][0]),"0.5"))]
    }else foreach(i,h in horizontal)horizontal[i]=preciseEquality("y",h[0])+h[1]
    local range="y ∈ "+(unboundedLow?"(-∞":"["+sampleCoordinate(f,lowX,low))+", "+(unboundedHigh?"∞)":sampleCoordinate(f,highX,high)+"]")
    if(unboundedLow && unboundedHigh)range="y ∈ ℝ"
    if(vertical.len() && !roots.len() && horizontal.len()==1 && horizontal[0]=="y = 0"){
        if(low<0 && high>0)range="y ∈ (-∞, 0) ∪ (0, ∞)"
        else range=low<0?"y ∈ (-∞, 0)":"y ∈ (0, ∞)"
    }
    local domain=""
    foreach(interval in intervals)domain+=(domain==""?"":" ∪ ")+interval
    local period=samplePeriod(f,angle)
    return [domain=="(-∞, ∞)"?"x ∈ ℝ":"x ∈ "+domain,range,joined(roots,"No x-intercepts"),
        values[240]==null?"No y-intercepts":preciseEquality("y",preciseSample(f,"0",values[240])),joined(mins,"No minima"),joined(maxs,"No maxima"),
        joined(inflections,"No inflection points"),joined(vertical,"No vertical asymptotes"),
        joined(horizontal,"No horizontal asymptotes"),joined(oblique,"No oblique asymptotes"),
        mirrors==0?"Unknown":even?"Even":odd?"Odd":"Neither",period,joined(trends,"Cannot determine")]
}
function loadAnalysis(){
    local raw=activeLine().plotted
    if(analysisKey==s.graphAngle+raw)return
    analysisItems=[];analysisTop=0;analysisPending=null
    analysisLines=[];analysisLast=0;analysisLanguage=-1
    analysisKey=s.graphAngle+raw
    if(analysisInGame && raw.find("x")!=null){
        try{
            local input=analysisFormula(raw)
            if(input.find("y")==null){
                local p=polynomial(Formula(input,s.graphAngle))
                if(p!=null && p.len()>=5){
                    analysisPending=startPolynomial(p)
                    return
                }
            }
        }catch(e){} // The regular analyser handles unsupported input.
    }
    fillAnalysis(analyzeFormula(raw,s.graphAngle))
}
function continueAnalysis(){
    if(analysisPending==null)return
    if(mode!="graphing" || !s.analysis || analysisKey!=s.graphAngle+activeLine().plotted){
        analysisPending=null;analysisKey=""
        return
    }
    local rows=null
    try{
        for(local i=0;i<2;i++){
            if(advancePolynomial(analysisPending))continue
            rows=polynomialRows(analysisPending)
            break
        }
        if(rows==null && !analysisPending.failed)return
    }catch(e){}
    analysisPending=null
    if(rows==null)rows=analyzeFormula(activeLine().plotted,s.graphAngle,true)
    fillAnalysis(rows)
    draw()
}
function fillAnalysis(rows){
    foreach(i,line in rows){
        if(line=="")continue
        local first=true
        while(line!=""){
            local pos=line.find(" · "),part=pos==null?line:line.slice(0,pos)
            analysisItems.append([first?analysisTitles[i]:"",part])
            first=false
            line=pos==null?"":line.slice(pos+4)
        }
    }
}
// Wrap at word boundaries in the 366px analysis column. Keep a shaped
// run intact when the player's language requires contextual lettering.
function analysisRun(value,width,count,newField,tall=false){
    local line=analysisLines.len()?analysisLines.top():null
    local gap=glyphMap.type[" "][1]*18
    if(width>analysisWidth)width=analysisWidth
    if(line==null || newField || line.width+gap+width>analysisWidth){
        line={parts=[],width=0.0,cost=0,height=22,gap=newField?8:0}
        analysisLines.append(line)
    }
    if(line.width>0)line.width+=gap
    if(tall)line.height=24
    line.parts.append([value,line.width,width])
    line.width+=width
    line.cost+=count
}
function analysisText(text,newField=false){
    for(local start=0;start<text.len();){
        local end=text.find(" ",start)
        // The web app uses a narrow no-break space between groups of
        // digits. Keep all groups together when wrapping a coordinate.
        while(end!=null && end>start && end+1<text.len() && text[end-1]>=48 && text[end-1]<=57 &&
                text[end+1]>=48 && text[end+1]<=57)end=text.find(" ",end+1)
        if(end==null)end=text.len()
        if(start!=end){
            local word=text.slice(start,end),shape=textShape(word,"type",true,0.0,true)
            // The HUD uses a taller font for real numbers and Greek letters.
            local tall=word.find("ℝ")!=null || word.find("π")!=null
            analysisRun(shape,18*shape[0],shape[1].len(),newField,tall)
            newField=false
        }
        start=end+1
    }
}
function analysisPhrase(key,newField=false){
    if(locales[language][0]=="en"){
        analysisText(analysisEnglish[key],newField)
        return
    }
    local id=locales[language][2]["analysis_"+key]
    analysisRun(id,phrases[id][2]*1.125,1,newField)
}
// Reserve space for the graph, axes and toolbars even for results with
// hundreds of roots. Use the same limits for the last page and drawing.
function analysisFits(height,cost){return height<=910 && cost<=850}
function analysisPageBefore(end){
    local height=0,cost=0
    while(end>0){
        local line=analysisLines[end-1]
        if(!analysisFits(height+line.height,cost+line.cost))break
        height+=line.height+line.gap
        cost+=line.cost
        end--
    }
    return end
}
function analysisPageAfter(start){
    local height=0,cost=0,end=start
    while(end<analysisLines.len()){
        local line=analysisLines[end]
        if(end!=start)height+=line.gap
        if(!analysisFits(height+line.height,cost+line.cost))break
        cost+=line.cost
        height+=line.height
        end++
    }
    return end
}
function layoutAnalysis(){
    analysisWidth=366
    analysisLines=[]
    foreach(item in analysisItems){
        if(item[0]!="")analysisPhrase(item[0],true)
        else analysisText("·")
        local text=item[1],space=text.find(") "),dir=space==null?"":text.slice(space+2)
        if(text in analysisWords)analysisPhrase(analysisWords[text])
        else if(dir in analysisWords){
            analysisText(text.slice(0,space+1)+":")
            analysisPhrase(analysisWords[dir])
        }else analysisText(text)
    }
    analysisLast=analysisPageBefore(analysisLines.len())
    if(analysisLast){
        // Make room for the scroll track, reusing the shaped words.
        local original=analysisLines
        analysisLines=[]
        analysisWidth-=10
        foreach(row in original)foreach(i,p in row.parts){
            local glyphs=typeof p[0]=="integer"?1:p[0][1].len()
            analysisRun(p[0],p[2],glyphs,i==0 && row.gap>0,row.height==24)
        }
        analysisLast=analysisPageBefore(analysisLines.len())
    }
    // The shared HUD has 912px available and an 8px margin following
    // each field. Align the final line with that margin after scrolling.
    analysisHeight=0
    local lastHeight=0
    foreach(i,row in analysisLines){
        analysisHeight+=row.height+row.gap
        if(i>=analysisLast)lastHeight+=row.height+(i==analysisLast?0:row.gap)
    }
    // When the sprite limit ends a page early, keep it anchored at the top.
    local offset=912-8-lastHeight
    analysisEndOffset=offset>=-2 && offset<22?offset:0
    analysisLanguage=language
    analysisTop=0
}
function scrollAnalysis(amount){
    analysisTop=clamp(analysisTop+amount,analysisLast).tointeger()
}
function analysisSource(){
    return analysisFormula(activeLine().plotted)
}
function analysisError(){
    local raw=analysisSource()
    if(raw.find("=")!=null || raw.find("<")!=null || raw.find(">")!=null)return "analysisNotSupported"
    if(raw.find("y")!=null)return "variableIsNotX"
    if(raw.find("x")==null)return "analysisCouldNotBePerformed"
    return "analysisNotSupported"
}
function drawAnalysis(){
    target("graph_analysis_close",1538,60,173,36)
    icon(1538,70,"back",17,0.12)
    if(locales[language][0]=="en")label(1564,78,"Back to function list",17,335)
    else phrase("graph_backToFunctionList",1564,78,17,335,ink,0.12)
    label(1538,114,graphText(analysisSource()),30,366)
    loadAnalysis()
    if(analysisPending!=null){label(1538,151,"…",18,366,"left",dim);return}
    if(!analysisItems.len())phrase("analysis_"+analysisError(),1538,157,18,366,ink,0.12)
    if(analysisLanguage!=language)layoutAnalysis()
    local height=0,end=analysisPageAfter(analysisTop)
    if(analysisLast){
        scrollTrack("analysis",1896,154,912,analysisHeight,analysisTop,analysisLast,
            "graph_analysis_prev","graph_analysis_next",0.12)
        if(analysisTop==analysisLast)height=analysisEndOffset
    }
    for(local i=analysisTop;i<end;i++){
        local line=analysisLines[i]
        if(i!=analysisTop)height+=line.gap
        local cy=154+height+line.height/2
        foreach(part in line.parts){
            if(typeof part[0]=="integer")drawRun(part[0],1538+part[1],cy,18,part[2],ink,0.12)
            else label(1538+part[1],cy,part[0],18,part[2])
        }
        height+=line.height
    }
}
