// Polynomial coefficients are in ascending degree. Keep decimal guard digits
// through root refinement and evaluating the function at a turning point.
function polynomialProduct(a,b){
    if(a.len()+b.len()>10)throw "Degree exceeds eight"
    local out=array(a.len()+b.len()-1,"0")
    foreach(i,u in a)foreach(j,v in b)if(u!="0" && v!="0")
        out[i+j]=add(out[i+j],mul(u,v))
    return out
}
function polynomial(f,quotient=null,start=0,end=null){
    local operands=[]
    if(end==null)end=f.code.len()
    for(local i=start;i<end;i++){
        local op=f.code[i]
        if(i in f.literals){operands.append([add("0",f.literals[i])]);continue}
        if(op=="x"){operands.append(["0","1"]);continue}
        if(!operands.len())return null
        local b=operands.pop()
        if(op=="negate"){
            foreach(j,v in b)b[j]=negate(v)
            operands.append(b)
            continue
        }
        if(op.len()!=1 || !operands.len())return null
        local a=operands.pop()
        if(quotient!=null && i==f.code.len()-1 && op=="/" && b.len()>1 && b.len()<=4 && a.len()<=4){
            quotient.append(a)
            quotient.append(b)
            return null
        }
        if(op=="+" || op=="-"){
            while(a.len()<b.len())a.append("0")
            foreach(j,v in b)a[j]=basic(a[j],op,v)
        }else if(op=="*")a=polynomialProduct(a,b)
        else if(op=="/" && b.len()==1){
            foreach(j,v in a)a[j]=div(v,b[0])
        }else if(op=="^" && b.len()==1 && b[0].len()==1 && b[0]<="8"){
            local factor=a
            a=["1"]
            for(local j=0;j<b[0].tointeger();j++)a=polynomialProduct(a,factor)
        }else return null
        while(a.len()>1 && a.top()=="0")a.pop()
        operands.append(a)
    }
    return operands.len()==1 && operands[0].len()>1?operands[0]:null
}
// As in buildQuadraticComposition, q(x) = a(x-h)^2 + k. This also
// works when neither the vertex nor the roots are visible on the plot.
function quadraticComposition(f){
    local last=f.code.len()-1,op=f.code[last],power=op=="^"
    if(power && (!(0 in f.literals) || f.code[0]<=0 || f.code[0]==1))return null
    if(!power && op!="abs" && op!="ln" && op!="log")return null
    local p=polynomial(f,null,power?1:0,last)
    if(p==null || p.len()!=3)return null
    local a=p[2],h=div(negate(p[1]),mul("2",a)),k=polyValue(p,h)
    local roots=[],mins=[],maxs=[],bends=[],r=null,y=null,level=null,radius=null,height=null
    local up=true,limit="No horizontal asymptotes",cuts=["-∞",analysisNumber(h),"∞"]
    local point=function(x,v){return "("+analysisNumber(x)+", "+analysisNumber(v)+")"}
    if(op=="abs"){
        level=mag(k);y=mag(p[0])
        local zeros=analysisRoots(p)
        foreach(v in zeros)roots.append(preciseEquality("x",v))
        if(zeros.len()==2){
            foreach(v in zeros)mins.append(point(v,"0"))
            maxs.append(point(h,level))
            cuts.insert(1,analysisNumber(zeros[0]))
            cuts.insert(3,analysisNumber(zeros[1]))
            r="y ∈ [0, ∞)"
        }
    }else if(power){
        local radix=f.literals[0],scale=mul(a,naturalLog(radix))
        level=powerDecimal(radix,k);y=powerDecimal(radix,p[0])
        up=!sign(scale)
        if(!up){
            r="y ∈ (0, "+analysisNumber(level)+"]"
            limit="y = 0"
            radius=rootDecimal(div("-0.5",scale))
            height=mul(level,expDecimal("-0.5"))
        }
    }else{
        if(sign(a) || sign(k) || k=="0")return null
        level=unary(op,k,f.angle);y=unary(op,p[0],f.angle)
        p[0]=sub(p[0],"1")
        foreach(v in analysisRoots(p))roots.append(preciseEquality("x",v))
        radius=rootDecimal(div(k,a));height=unary(op,mul("2",k),f.angle)
    }
    if(radius!=null)bends=[point(sub(h,radius),height),point(add(h,radius),height)]
    if(cuts.len()==3)(up?mins:maxs).append(point(h,level))
    if(r==null)r="y ∈ ["+analysisNumber(level)+", ∞)"
    local trends=[]
    for(local i=1;i<cuts.len();i++)
        trends.append("("+cuts[i-1]+", "+cuts[i]+") "+((i%2==0)==up?"Increasing":"Decreasing"))
    return ["x ∈ ℝ",r,joined(roots,"No x-intercepts"),preciseEquality("y",y),joined(mins,"No minima"),
        joined(maxs,"No maxima"),joined(bends,"No inflection points"),"No vertical asymptotes",limit,
        "No oblique asymptotes",h=="0"?"Even":"Neither","",joined(trends,"Cannot determine")]
}
function derivative(p){
    local d=[]
    for(local i=1;i<p.len();i++)d.append(mul(p[i],i.tostring()))
    return d
}
function polyValue(p,v){
    local result=p.top()
    for(local i=p.len()-2;i>=0;i--)result=add(mul(result,v),p[i])
    return result
}
function roughValue(p,v){
    local result=p.top()
    for(local i=p.len()-2;i>=0;i--)result=result*v+p[i]
    return result
}
function quadraticRoots(p,critical){
    if(p.len()<2)return []
    if(p.len()==2)return [div(negate(p[0]),p[1])]
    if(p.len()==3){
        local disc=sub(mul(p[1],p[1]),mul("4",mul(p[0],p[2])))
        if(sign(disc))return []
        local center=critical[0]
        if(disc=="0")return [center]
        local offset=div(rootDecimal(disc),mul("2",mag(p[2])))
        return [sub(center,offset),add(center,offset)]
    }
    throw "Expected degree at most two"
}
// Work from the last nonconstant derivative back to the original
// polynomial. One step isolates at most one root, so the chamber can
// split expensive analysis over game ticks and cancel it on navigation.
function startPolynomial(p){
    local levels=[p]
    while(levels.top().len()>2)levels.append(derivative(levels.top()))
    return {levels=levels,level=levels.len()-1,zeros=array(levels.len()+2,null),
        ends=[],approx=[],index=0,prior=null,failed=false}
}
function prepareIntervals(task,p){
    local critical=task.zeros[task.level+1]
    // Each interval between consecutive derivative roots is monotone.
    // Cauchy's bound covers roots outside the viewport and sample window.
    local approx=[],bound=1.0,leading=fabs(p.top().tofloat())
    foreach(c in p){
        approx.append(c.tofloat())
        local next=1+fabs(c.tofloat())/leading
        if(next>bound)bound=next
    }
    local ends=[num(-bound)]
    foreach(c in critical)ends.append(c)
    ends.append(num(bound))
    task.ends=ends;task.approx=approx;task.index=0;task.prior=null
    task.zeros[task.level]=[]
}
function advancePolynomial(task){
    local p=task.levels[task.level]
    if(p.len()<=3){
        task.zeros[task.level]=quadraticRoots(p,task.zeros[task.level+1])
        task.level--
        return task.level>=0
    }
    if(!task.ends.len())prepareIntervals(task,p)
    local d=task.levels[task.level+1],i=task.index++,ends=task.ends,endpoint=ends[i]
    local prior=task.prior,result=task.zeros[task.level],approx=task.approx
    local value=polyValue(p,endpoint)
    if(fabs(value.tofloat())<1.0e-13)value="0"
    if(value=="0")result.append(endpoint)
    else if(prior!=null && prior!="0" && sign(prior)!=sign(value)){
        local left=ends[i-1].tofloat(),right=endpoint.tofloat()
        for(local j=0;j<50;j++){
            local mid=(left+right)*0.5
            if(mid==left || mid==right)break
            local y0=roughValue(approx,mid)
            if(y0==0){left=mid;right=mid;break}
            if((y0<0)==sign(prior))left=mid
            else right=mid
        }
        local root=num((left+right)*0.5)
        for(local j=0;j<4;j++){
            local y0=polyValue(p,root)
            if(fabs(y0.tofloat())<1.0e-16)break
            root=sub(root,div(y0,polyValue(d,root)))
        }
        if(fabs(polyValue(p,root).tofloat())>1.0e-6){task.failed=true;return false}
        result.append(root)
    }
    task.prior=value
    if(task.index>=task.ends.len()){
        task.ends=[];task.level--
    }
    return task.level>=0
}
function preciseEquality(axis,value){
    local fraction=basic(mag(value),"mod","1")
    local exact=fraction.tofloat()<=1.0e-8 || sub("1",fraction).tofloat()<=1.0e-8
    return axis+(exact?" = ":" ≈ ")+analysisNumber(value)
}
function polyPoint(p,x0){
    return "("+analysisNumber(x0)+", "+analysisNumber(polyValue(p,x0))+")"
}
// A repeated zero only changes the derivative's sign when its order is
// odd. The first nonzero derivative also handles flat fourth-order minima.
function changesSign(p,root){
    local odd=false
    while(p.len()>1){
        p=derivative(p)
        odd=!odd
        if(fabs(polyValue(p,root).tofloat())>1.0e-12)return odd
    }
    return false
}
// If y=a/b then y'=u/b² and y''=(u'b−2ub')/b³. The numerator has
// degree at most three for a quotient of two quadratics. Exclude poles
// and even-order zeros before reporting any change in concavity.
function quotientDerivative(a,b,power){
    local d=derivative(a),rhs=polynomialProduct(a,derivative(b))
    local out=d.len()?polynomialProduct(d,b):["0"]
    while(out.len()<rhs.len())out.append("0")
    foreach(i,v in rhs)out[i]=sub(out[i],mul(v,power))
    while(out.len()>1 && out.top()=="0")out.pop()
    return out
}
function quotientBends(a,b){
    local first=quotientDerivative(a,b,"1"),second=quotientDerivative(first,b,"2")
    local task=startPolynomial(second)
    while(advancePolynomial(task)){}
    if(task.failed)return null
    local points=[]
    foreach(root in task.zeros[0]){
        local divisor=polyValue(b,root)
        if(fabs(divisor.tofloat())<1.0e-10 || !changesSign(second,root))continue
        local v=div(polyValue(a,root),divisor)
        points.append("("+analysisNumber(root)+", "+analysisNumber(v)+")")
    }
    return points
}
function analysisRoots(p){
    if(p.len()==1)return []
    local center=p.len()==3?div(negate(p[1]),mul("2",p[2])):null
    return quadraticRoots(p,[center])
}
function cubicRatioRows(numr,den){
    local point=function(x,v){return "("+analysisNumber(x)+", "+analysisNumber(v)+")"}
    if(numr.len()==1 && numr[0]!="0" && den.len()==4 && den[1]=="0" && den[2]=="0"){
        local c=den[0],a=den[3],k=numr[0]
        local pole=rootDecimal(div(negate(c),a),3),text=analysisNumber(pole)
        local left="(-∞, "+text+")",right="("+text+", ∞)"
        local trend=sign(a)!=sign(k)?" Increasing":" Decreasing"
        local bends="No inflection points",y="No y-intercepts"
        if(c!="0"){
            local v=div(k,c),x0=rootDecimal(div(c,mul("2",a)),3)
            local one=point("0",v),other=point(x0,div(mul("2",v),"3"))
            y=preciseEquality("y",v)
            bends=sign(x0)?other+" · "+one:one+" · "+other
        }
        return ["x ∈ "+left+" ∪ "+right,"y ∈ (-∞, 0) ∪ (0, ∞)","No x-intercepts",y,
            "No minima","No maxima",bends,preciseEquality("x",pole),"y = 0","No oblique asymptotes",
            c=="0"?"Odd":"Neither","",left+trend+" · "+right+trend]
    }
    if(numr.len()!=4 || numr[0]!="0" || numr[1]!="0" || numr[2]!="0" || den.len()!=3 ||
            den[1]!="0" || den[0]=="0" || sign(den[0])!=sign(den[2]))return null
    local slope=div(numr[3],den[2]),radius=rootDecimal(div(mul("3",den[0]),den[2]))
    local height=mul(mul("0.75",slope),radius),line="y ≈ "+analysisNumber(slope)+"x"
    return ["x ∈ ℝ","y ∈ ℝ","x = 0","y = 0","No minima","No maxima",
        point(negate(radius),negate(height))+" · (0, 0) · "+point(radius,height),
        "No vertical asymptotes","No horizontal asymptotes",line+" as x → −∞ · "+line+" as x → ∞",
        "Odd","","(-∞, ∞) "+(sign(slope)?"Decreasing":"Increasing")]
}
function rationalRows(numr,den){
    if(numr.len()==4 || den.len()==4)return cubicRatioRows(numr,den)
    local a=den.len()==3?den[2]:"0",b=den[1],c=den[0]
    local u=numr.len()==3?numr[2]:"0",v=numr.len()>1?numr[1]:"0",w=numr[0]
    if(numr.len()==1 && w=="0")return null
    local holes=analysisRoots(den),poles=[],domain=[],roots=[],last="-∞"
    foreach(h in holes){
        local text=analysisNumber(h)
        domain.append("("+last+", "+text+")")
        poles.append(preciseEquality("x",h))
        last=text
    }
    domain.append("("+last+", ∞)")
    foreach(r in analysisRoots(numr)){
        local missing=false
        foreach(h in holes)if(fabs(sub(r,h).tofloat())<1.0e-12)missing=true
        if(!missing)roots.append(preciseEquality("x",r))
    }
    local range="y ∈ ℝ",parity="Neither",minimum="No minima",maximum="No maxima"
    local bend="No inflection points",horiz="No horizontal asymptotes",slant="No oblique asymptotes"
    local cuts=[],directions=[],trends=[]
    if(a=="0"){
        // m(x-p) + k + r/(x-p). Division by the original denominator
        // still excludes p when the factor cancels.
        local p=holes[0],m=div(u,b),k=div(add(v,mul("2",mul(p,u))),b)
        local r=div(add(sub(mul(w,mul(b,b)),mul(v,mul(c,b))),mul(u,mul(c,c))),mul(b,mul(b,b)))
        if(m=="0" && r=="0")return null
        if(p=="0" && k=="0")parity="Odd"
        if(m=="0")horiz=preciseEquality("y",k)
        else{
            local offset=sub(k,mul(m,p)),line="y ≈ "+analysisNumber(m)+"x"
            if(offset!="0")line+=(sign(offset)?" − ":" + ")+analysisNumber(mag(offset))
            slant=line+" as x → −∞ · "+line+" as x → ∞"
        }
        if(r=="0")poles.clear()
        if(m!="0" && r!="0" && sign(m)==sign(r)){
            local dx=rootDecimal(div(r,m)),dy=mag(mul("2",mul(m,dx)))
            local lo=analysisNumber(sub(k,dy)),hi=analysisNumber(add(k,dy))
            local left=sub(p,dx),right=add(p,dx),up=!sign(m)
            range="y ∈ (-∞, "+lo+"] ∪ ["+hi+", ∞)"
            minimum="("+analysisNumber(up?right:left)+", "+hi+")"
            maximum="("+analysisNumber(up?left:right)+", "+lo+")"
            cuts=[left,p,right];directions=[up,!up,!up,up]
        }else{
            if(m=="0" || r=="0"){
                local text=analysisNumber(k)
                range="y ∈ (-∞, "+text+") ∪ ("+text+", ∞)"
            }
            local up=m=="0"?sign(r):!sign(m)
            cuts=[p];directions=[up,up]
        }
    }else{
        // Centred quadratic form k + r/((x-p)²+d). The horizontal
        // asymptote is never attained when the remainder is nonzero.
        if(mul(v,a)!=mul(u,b))return null
        local k=div(u,a),r=div(sub(w,mul(k,c)),a)
        if(r=="0")return null
        local p=div(negate(b),mul("2",a)),d=div(polyValue(den,p),a)
        local positive=!sign(r),limit=analysisNumber(k)
        if(p=="0")parity="Even"
        horiz=preciseEquality("y",k)
        cuts=[p];directions=[positive,!positive]
        if(holes.len()==1)range=positive?"y ∈ ("+limit+", ∞)":"y ∈ (-∞, "+limit+")"
        else{
            local value=analysisNumber(add(k,div(r,d))),point="("+analysisNumber(p)+", "+value+")"
            if(positive)maximum=point
            else minimum=point
            if(!holes.len()){
                range=positive?"y ∈ ("+limit+", "+value+"]":"y ∈ ["+value+", "+limit+")"
                local dx=rootDecimal(div(d,"3")),y0=analysisNumber(add(k,mul("0.75",div(r,d))))
                bend="("+analysisNumber(sub(p,dx))+", "+y0+") · ("+analysisNumber(add(p,dx))+", "+y0+")"
            }else{
                range=positive?"y ∈ (-∞, "+value+"] ∪ ("+limit+", ∞)":"y ∈ (-∞, "+limit+") ∪ ["+value+", ∞)"
                cuts=[holes[0],p,holes[1]];directions=[positive,positive,!positive,!positive]
            }
        }
    }
    last="-∞"
    foreach(i,rising in directions){
        local end=i==cuts.len()?"∞":analysisNumber(cuts[i])
        trends.append("("+last+", "+end+") "+(rising?"Increasing":"Decreasing"))
        last=end
    }
    local domainText=holes.len()?"x ∈ ":"x ∈ ℝ"
    if(holes.len())foreach(i,interval in domain)domainText+=(i?" ∪ ":"")+interval
    return [domainText,range,joined(roots,"No x-intercepts"),c=="0"?"No y-intercepts":preciseEquality("y",div(w,c)),
        minimum,maximum,bend,joined(poles,"No vertical asymptotes"),horiz,slant,parity,"",joined(trends,"")]
}
function analyzePolynomial(p){
    local task=startPolynomial(p)
    while(advancePolynomial(task)){}
    return polynomialRows(task)
}
function polynomialRows(task){
    if(task.failed)return null
    local p=task.levels[0],d=derivative(p),dd=derivative(d)
    local roots=task.zeros[0],critical=task.zeros[1],bends=task.zeros[2]
    if(critical==null)critical=[]
    if(bends==null)bends=[]
    local degree=p.len()-1,up=!sign(p.top()),increasing=degree%2?up:!up
    local mins=[],maxs=[],inflections=[],crossings=[],trends=[],last="-∞",extreme=null
    foreach(root in roots)crossings.append(preciseEquality("x",root))
    foreach(c in critical){
        if(!changesSign(d,c))continue
        local value=polyValue(p,c),text=analysisNumber(c)
        if(extreme==null || (up?value.tofloat()<extreme.tofloat():value.tofloat()>extreme.tofloat()))extreme=value
        if(increasing)maxs.append(polyPoint(p,c))
        else mins.append(polyPoint(p,c))
        trends.append("("+last+", "+text+") "+(increasing?"Increasing":"Decreasing"))
        last=text;increasing=!increasing
    }
    trends.append("("+last+", ∞) "+(increasing?"Increasing":"Decreasing"))
    foreach(c in bends)if(changesSign(dd,c))inflections.append(polyPoint(p,c))
    local odd=true,even=true,range="y ∈ ℝ",oblique="No oblique asymptotes"
    foreach(i,c in p)if(c!="0"){if(i%2)even=false;else odd=false}
    if(!(degree%2) && extreme!=null)
        range=up?"y ∈ ["+analysisNumber(extreme)+", ∞)":"y ∈ (-∞, "+analysisNumber(extreme)+"]"
    if(degree==1){
        local line="y ≈ "+analysisNumber(p[1])+"x"
        if(p[0]!="0")line+=(sign(p[0])?" − ":" + ")+analysisNumber(mag(p[0]))
        oblique=line+" as x → −∞ · "+line+" as x → ∞"
    }
    return ["x ∈ ℝ",range,joined(crossings,"No x-intercepts"),preciseEquality("y",p[0]),
        joined(mins,"No minima"),joined(maxs,"No maxima"),joined(inflections,"No inflection points"),
        "No vertical asymptotes","No horizontal asymptotes",oblique,even?"Even":odd?"Odd":"Neither",
        "",joined(trends,"Cannot determine")]
}
