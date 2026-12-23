// Parse once per expression. The same postfix instructions drive graph
// samples, trace reads and symbolic analysis. No expression text is executed.
// In a map the decimal helpers belong to the entity's script scope.
// Portal 2 parses a string of digits through a signed 32-bit integer
// even for tofloat(). Force the decimal path for large whole numbers.
function graphFloat(raw){
    if(raw.len()>=10 && raw.find(".")==null)raw+=".0"
    return raw.tofloat()
}
function Formula(input,rad){return GraphFormula(input,rad,this)}
class GraphFormula {
    scope=null
    tokens=null
    index=0
    angle="RAD"
    code=null
    literals=null
    exponentials=null
    stack=null
    residual=null
    literalResidual=null
    // A pair of engine floats supplies only 48 significant bits. Keep
    // the remaining bits separate when two large terms nearly cancel.
    trailing=null
    literalTail=null
    constructor(input,rad,context) {
        scope=context
        tokens=input.tolower()
        // The keypad shows decimal commas, the numeric parser accepts dots.
        for(local i=tokens.find(",");i!=null;i=tokens.find(","))tokens=tokens.slice(0,i)+"."+tokens.slice(i+1)
        angle=typeof rad=="bool"?(rad?"RAD":"DEG"):rad
        code=[]
        literals={}
        exponentials={}
        expr(0)
        if(index!=tokens.len())throw "Invalid expression"
        stack=array(code.len())
        // Reuse the low parts for every sample. Keep the fast path for
        // curves without cancellation or integer steps.
        foreach(op in code){
            if(op!="+" && op!="-" && op!="floor" && op!="ceil")continue
            residual=array(code.len(),0.0)
            literalResidual=array(code.len(),0.0)
            trailing=array(code.len(),0.0)
            literalTail=array(code.len(),0.0)
            foreach(i,raw in literals)literalResidual[i]=literalError(raw,code[i],literalTail,i)
            break
        }
    }
    function floatText(value){
        // At this magnitude every representable float is an integer.
        return format(fabs(value)>=8388608.0?"%.0f":"%.48f",value)
    }
    function literalError(raw,value,tails,i){
        tails[i]=0.0
        if(value==0 || fabs(value)>1.0e30 || (raw.len()<=7 && raw.find(".")==null))return 0.0
        // Convert once, outside the sample loop. Otherwise 0.1 * 10 has
        // a positive error and ceil would turn an exact 1 into 2.
        local rest=scope.sub(raw,floatText(value))
        if(rest=="0")return 0.0
        local lo=scope.graphFloat(rest)
        local unit=unit64(value,lo)
        if(unit>0){
            local fine=scope.graphFloat(scope.sub(rest,floatText(lo)))
            if(fabs(lo)<8388608.0*unit)lo=roundEven(lo/unit,fine)*unit
            else tails[i]=roundEven(fine/unit)*unit
        }
        return lo
    }
    function sumError(a,b,total){
        local j=total-a
        return (a-(total-j))+(b-j)
    }
    function productError(a,b,product){
        // Split each 24-bit significand into two 12-bit parts. Their
        // products are exact floats, including when the full product is not.
        if(fabs(a)>1.0e34 || fabs(b)>1.0e34)return 0.0
        local ca=4097.0*a,cb=4097.0*b
        local ah=ca-(ca-a),bh=cb-(cb-b),al=a-ah,bl=b-bh
        return (((ah*bh-product)+al*bh)+ah*bl)+al*bl
    }
    // The binary64 spacing toward the residual is half as large below
    // an exact power of two. Correct log rounding on either boundary.
    function unit64(value,rest){
        local size=fabs(value)
        local power=pow(2.0,floor(log(size)/0.6931471805599453))
        if(power>size)power*=0.5
        else if(power*2<=size)power*=2
        if(power==size && (rest<0)!=(value<0))power*=0.5
        return power*2.220446049250313e-16
    }
    // A float that looks halfway between two integers may still have
    // a nonzero tail. Only exact ties round toward the even integer.
    function roundEven(v,tail=0.0){
        local i=floor(v),rem=v-i
        if(rem>0.5 || (rem==0.5 && (tail>0 || (tail==0 && i*0.5!=floor(i*0.5)))))i+=1
        return i
    }
    function peek(){
        while(index<tokens.len() && tokens[index]==32)index++
        return index<tokens.len()?tokens.slice(index,index+1):""
    }
    function read(){local t=peek();index++;return t}
    function literal(value){
        literals[code.len()]<-value
        code.append(scope.graphFloat(value))
    }
    function atom(){
        local token=peek(), start=index
        if(token=="-" || token=="+"){
            read();expr(3)
            if(token=="-")code.append("negate")
            return
        }
        if(token=="("){read();expr(0);if(read()!=")")throw "Missing )";return}
        while(index<tokens.len() && tokens[index]>=97 && tokens[index]<=122)index++
        if(index!=start){
            local fn=tokens.slice(start,index)
            if(fn=="x" || fn=="y"){code.append("x");return}
            if(fn=="e"){literal("2.71828182845904523536");return}
            if(fn=="pi"){literal("3.14159265358979323846");return}
            if(fn.len()<2 || peek()!="(")throw "Expected ("
            // Scientific keypad actions such as square and factorial are
            // not graph expression functions in the shared calculator.
            local names=" sin cos tan sec csc cot asin acos atan asec acsc acot sinh cosh tanh sech csch coth asinh acosh atanh asech acsch acoth dms degrees rand sqrt abs floor ceil log ln exp "
            if(names.find(" "+fn+" ")==null)throw "Invalid function"
            // Compile exp(t) as e^t so analysis and plotting share a rule.
            if(fn=="exp")literal("2.71828182845904523536")
            atom()
            if(fn=="exp")exponentials[code.len()]<-true
            code.append(fn=="exp"?"^":fn)
            return
        }
        local point=false
        while(index<tokens.len()){
            local c=tokens[index]
            if(c==46 && !point)point=true
            else if(c<48 || c>57)break
            index++
        }
        if(start==index || tokens.slice(start,index)==".")throw "Expected value"
        local raw=tokens.slice(start,index)
        // An e without an exponent starts a product with Euler's constant.
        if(index<tokens.len() && tokens[index]==101){
            local j=index+1
            if(j<tokens.len() && (tokens[j]==43 || tokens[j]==45))j++
            local first=j
            while(j<tokens.len() && tokens[j]>=48 && tokens[j]<=57)j++
            if(j>first){
                if(j-first>3)throw "Overflow"
                local shift=tokens.slice(index+1,j).tointeger()
                if(shift>308 || shift< -324)throw "Overflow"
                local p=raw.find(".")
                if(p==null)p=raw.len()
                else raw=raw.slice(0,p)+raw.slice(p+1)
                p+=shift
                while(p<0){raw="0"+raw;p++}
                while(p>raw.len())raw+="0"
                if(p<raw.len())raw=raw.slice(0,p)+"."+raw.slice(p)
                index=j
            }
        }
        if(raw.slice(0,1)==".")raw="0"+raw
        if(raw.slice(raw.len()-1)==".")raw=raw.slice(0,raw.len()-1)
        literal(raw)
    }
    function expr(level){
        atom()
        while(index<tokens.len()){
            local op=peek()
            if(op=="" || op==")")return
            local implicit="+-*/^".find(op)==null
            if(op=="m" || op=="r" || op=="l"){
                local end=index
                while(end<tokens.len() && tokens[end]>=97 && tokens[end]<=122)end++
                local word=tokens.slice(index,end)
                if(word=="root" || word=="logbase" || word=="mod"){op=word;implicit=false}
            }
            if(implicit){
                if(tokens[index]==46)throw "Invalid number"
                op="*"
            }
            local prec=op=="^"?4:(op=="root" || op=="logbase")?3:(op=="/" || op=="*" || op=="mod")?2:1
            if(prec<=level)break
            if(!implicit)index+=op.len()
            expr(op=="^"?prec-1:prec)
            code.append(op)
        }
    }
    function apply(fn,v){
        if(fn=="rand")return (rand()%1000000)/1000000.0
        if(fn=="dms" || fn=="degrees"){
            local d=floor(fabs(v)),forward=fn=="dms",source=forward?60:10000,dest=forward?100:60
            local part=(fabs(v)-d)*source,nearest=floor(part+0.5)
            if(d+nearest/source==fabs(v))part=nearest
            local m=floor(forward?part:part/100),secs=forward?(part-m)*60:part-m*100
            if(!forward && (m>=60 || secs>=60))throw "Invalid input"
            return (v<0?-1:1)*(d+m/dest+secs/(dest*dest))
        }
        if(fn=="abs")return fabs(v)
        if(fn=="floor")return floor(v)
        if(fn=="ceil")return ceil(v)
        if(fn=="sqrt")return sqrt(v)
        if(fn=="ln")return log(v)
        if(fn=="log")return log10(v)
        if(fn.slice(0,1)=="a"){
            local scale=angle=="RAD"?1.0:(angle=="DEG"?180.0:200.0)/PI
            if(fn=="acot" && v==0)return PI*scale/2
            if(fn=="asec" || fn=="acsc" || fn=="acot" || fn=="asech" || fn=="acsch" || fn=="acoth")v=1.0/v
            if(fn=="asin" || fn=="acsc")return asin(v)*scale
            if(fn=="acos" || fn=="asec")return acos(v)*scale
            if(fn=="atan" || fn=="acot")return atan(v)*scale
            if(fn=="asinh" || fn=="acsch"){
                local magnitude=log(fabs(v)+sqrt(v*v+1))
                return v<0?-magnitude:magnitude
            }
            if(fn=="acosh" || fn=="asech")return log(v+sqrt(v*v-1))
            if(fn=="atanh" || fn=="acoth")return log((1+v)/(1-v))/2
        }
        local a=angle=="RAD"?v:v*PI/(angle=="DEG"?180:200)
        if(fn=="sinh")return (exp(v)-exp(-v))/2
        if(fn=="cosh")return (exp(v)+exp(-v))/2
        if(fn=="tanh" && fabs(v)>16)return v<0?-1.0:1.0
        if(fn=="tanh")return (exp(2*v)-1)/(exp(2*v)+1)
        if(fn=="sech")return 2/(exp(v)+exp(-v))
        if(fn=="csch")return 2/(exp(v)-exp(-v))
        if(fn=="coth")return (exp(2*v)+1)/(exp(2*v)-1)
        if(fn=="sin")return sin(a)
        if(fn=="cos")return cos(a)
        if(((fn=="tan" || fn=="sec") && fabs(cos(a))<0.0000001) ||
            ((fn=="cot" || fn=="csc") && fabs(sin(a))<0.0000001))throw "Undefined"
        if(fn=="tan")return tan(a)
        if(fn=="sec")return 1.0/cos(a)
        if(fn=="csc")return 1.0/sin(a)
        if(fn=="cot")return 1.0/tan(a)
        throw "Invalid function"
    }
    function evaluate(v){
        local top=-1,low=residual
        foreach(i,op in code){
            if(typeof op=="float" || op=="x"){
                stack[++top]=op=="x"?v.tofloat():op
                if(low!=null){low[top]=literalResidual[i];trailing[top]=literalTail[i]}
            }
            else if(op=="negate"){
                stack[top]=-stack[top]
                if(low!=null){low[top]=-low[top];trailing[top]=-trailing[top]}
            }
            else if(op.len()==1 || op=="mod" || op=="root" || op=="logbase"){
                local b=stack[top--],a=stack[top]
                if(low!=null && (op=="+" || op=="-" || op=="*" || op=="/" ||
                        (op=="^" && b==2 && low[top+1]==0))){
                    local rest=low[top],right=low[top+1],sum,extra=0.0
                    if(op=="+" || op=="-"){
                        // TwoSum recovers the part dropped by float addition.
                        if(op=="-"){b=-b;right=-right}
                        sum=a+b
                        local err=sumError(a,b,sum),cross=rest+right
                        extra=trailing[top]+(op=="-"?-trailing[top+1]:trailing[top+1])
                        if(rest!=0 && right!=0)extra+=sumError(rest,right,cross)
                        if(err!=0 && cross!=0)extra+=sumError(err,cross,err+cross)
                        rest=err+cross
                    }else if(op=="/"){
                        sum=a/b
                        // Refine the quotient from the remainder twice.
                        local product=sum*b
                        local err=(a-product)-productError(sum,b,product),p=sum*right
                        local cross=rest-p,t=err+cross
                        extra=trailing[top]-sum*trailing[top+1]
                        extra+=sumError(rest,-p,cross)+sumError(err,cross,t)
                        if(right!=0)extra-=productError(sum,right,p)
                        rest=t/b
                        local part=rest*b
                        extra=((t-part)-productError(rest,b,part)+extra-rest*right)/b
                    }else{
                        if(op=="^"){b=a;right=rest}
                        sum=a*b
                        local err=productError(a,b,sum),u=a*right,w=b*rest,cross=u+w
                        extra=a*(op=="^"?trailing[top]:trailing[top+1])+b*trailing[top]
                        if(right!=0)extra+=productError(a,right,u)
                        if(rest!=0)extra+=productError(b,rest,w)
                        if(u!=0 && w!=0)extra+=sumError(u,w,cross)+rest*right
                        if(err!=0 && cross!=0)extra+=sumError(err,cross,err+cross)
                        rest=err+cross
                    }
                    local value=sum+rest
                    if(i+1==code.len())return value+extra
                    local rem=sumError(sum,rest,value)
                    if(extra!=0){
                        local joined=rem+extra
                        extra=sumError(rem,extra,joined)
                        rem=sumError(value,joined,value+joined)
                        value+=joined
                    }
                    low[top]=rem
                    local delta=fabs(low[top]),size=fabs(value)
                    trailing[top]=0.0
                    // Above 2^23 binary64 steps, a float is already an
                    // integral number of steps. Only its tail needs rounding.
                    if(size>1.0e-20 && size<1.0e37 && (extra!=0 || (delta>0 && delta<size*1.86264515e-9))){
                        local step=unit64(value,low[top])
                        local whole=low[top],fine=0.0
                        if(delta<8388608.0*step)whole=roundEven(whole/step,extra)*step
                        else fine=roundEven(extra/step)*step
                        local merged=whole+fine
                        low[top]=merged
                        trailing[top]=(whole-merged)+fine
                    }else low[top]+=extra
                    stack[top]=value
                    continue
                }
                if(low!=null){low[top]=0.0;trailing[top]=0.0}
                if(op=="+")stack[top]=a+b
                else if(op=="-")stack[top]=a-b
                else if(op=="*")stack[top]=a*b
                else if(op=="/")stack[top]=a/b
                else if(op=="mod"){
                    if(b==0)throw "Invalid input"
                    stack[top]=a-(a/b<0?ceil(a/b):floor(a/b))*b
                }else if(op=="root"){
                    if(a==0 || (b<0 && (floor(a)!=a || floor(a/2)==a/2)))throw "Invalid input"
                    stack[top]=(b<0?-1:1)*pow(fabs(b),1.0/a)
                }else if(op=="logbase"){
                    if(a<=0 || a==1 || b<=0)throw "Invalid input"
                    stack[top]=log(b)/log(a)
                }else stack[top]=pow(a,b)
            }else{
                local value=stack[top],result=apply(op,value)
                if(low!=null){
                    local rest=low[top]
                    if(result==value){
                        if(op=="floor" && rest<0)result-=1.0
                        if(op=="ceil" && rest>0)result+=1.0
                    }
                    if(angle=="RAD" && (op=="sin" || op=="cos") && (rest!=0 || trailing[top]!=0)){
                        // Adding the offset back to a large angle loses it
                        // again. Combine the angles with the addition rules.
                        local t=trailing[top],sine=op=="sin"?result:sin(value),cosine=op=="cos"?result:cos(value)
                        local sm=sin(rest),cm=cos(rest)
                        local sy=sine*cm+cosine*sm,cy=cosine*cm-sine*sm
                        if(t==0)result=op=="sin"?sy:cy
                        else result=op=="sin"?sy*cos(t)+cy*sin(t):cy*cos(t)-sy*sin(t)
                    }
                    if(op=="abs"){
                        if(value<0){low[top]=-rest;trailing[top]=-trailing[top]}
                    }else{trailing[top]=0.0;low[top]=0.0}
                }
                stack[top]=result
            }
        }
        return stack[0]
    }
}
// New expressions cycle the first four colours. The style picker offers all of them.
function newLine(i){return {value="",plotted="",invalid=false,visible=true,color=i%4,style=0}}
function activeLine(){return s.lines[s.active]}
function graphRowsVisible(){return s.style>=0?14:15}
function scrollExpressions(delta){
    local last=s.lines.len()-graphRowsVisible()
    s.graphTop=clamp(s.graphTop+delta,last>0?last:0).tointeger()
}
function revealExpression(){
    local rows=graphRowsVisible()
    if(s.active<s.graphTop)s.graphTop=s.active
    if(s.active>=s.graphTop+rows)s.graphTop=s.active-rows+1
    scrollExpressions(0)
}
function selectLine(index){
    s.active=index
    s.cursor=activeLine().value.len()
    s.analysis=false
    revealExpression()
}
function trimFormula(text){
    local i=0,j=text.len()
    while(i<j && text[i]<=32)i++
    while(j>i && text[j-1]<=32)j--
    return text.slice(i,j)
}
// A relation can include spaces around the operator. Preserve the spaces
// within the expression, including those separating infix operators.
function relationParts(raw){
    local text=trimFormula(raw),plain=[text,false,"="]
    if(!starts(text,"x") && !starts(text,"y"))return plain
    local i=1
    while(i<text.len() && text[i]<=32)i++
    if(i>=text.len() || "<>=".find(text.slice(i,i+1))==null)return plain
    local end=i+1
    if(text[i]!=61 && end<text.len() && text[end]==61)end++
    return [trimFormula(text.slice(end)),text[0]==120,text.slice(i,end)]
}
function curve(raw){
    local parts=relationParts(raw)
    if(!parts[1] && parts[0].find("y")!=null)throw "Use the other variable."
    parts[0]=Formula(parts[0],s.graphAngle)
    return parts
}
function commitLine(){
    local row=activeLine()
    row.plotted=row.value
    awardPlot(row)
    row.invalid=false
    if(row.plotted!="" && s.lines.top().plotted!="" && s.lines.len()<graphListSize)s.lines.append(newLine(s.lines.len()))
}
function insertToken(key,pair=false){
    local row=activeLine(),i=s.cursor
    s.analysis=false
    if(key=="plot"){commitLine();return}
    row.invalid=false
    if(key=="clear"){row.value="";s.cursor=0;return}
    if(key=="backspace"){
        if(i){
            row.value=row.value.slice(0,i-1)+row.value.slice(i)
            s.cursor--
        }
        return
    }
    if(key==")" && i<row.value.len() && row.value[i]==41){s.cursor++;return}
    // Only function-menu insertions surround the cursor with parentheses.
    if(row.value.len()+key.len()+(pair?1:0)>128)return
    row.value=row.value.slice(0,i)+key+(pair?")":"")+row.value.slice(i)
    s.cursor+=key.len()
}
// A single Source float cannot distinguish 999999 from 999999.002.
// Keep the same binary64 viewport as the other games. Only convert local
// distances to the native float format when projecting onto the canvas.
function defaultBounds(){return {xMin="-10",xMax="10",yMin="-10",yMax="10"}}
boundNames <- {xMin="X-Min",xMax="X-Max",yMin="Y-Min",yMax="Y-Max"}
function viewSpan(view,axis){return sub(view[axis+"Max"],view[axis+"Min"])}
function saveBound(field,raw){
    local error="Enter a finite value that keeps minimum below maximum."
    local dot=false,hasDigit=false
    foreach(i,c in raw){
        if(c==45 && i==0)continue
        if(c==46 && !dot){dot=true;continue}
        if(c<48 || c>57)throw error
        hasDigit=true
    }
    if(!hasDigit)throw error
    local next=clone s.bounds
    next[field]=binaryRound(add(raw,"0"))
    if(sign(sub("1000000",mag(next[field]))))throw error
    local minimum=binaryRound("0.001")
    foreach(axis in ["x","y"])if(sign(sub(binaryRound(viewSpan(next,axis)),minimum)))throw error
    s.bounds=next
}
function zoomView(inward){
    local view=s.bounds,width=binaryRound(viewSpan(view,"x"))
    if(inward?!sign(sub(binaryRound("0.001"),width)):!sign(sub(width,"1000000")))return
    local factor=inward?binaryRound("0.8"):"1.25",next=clone view
    foreach(axis in ["x","y"]){
        local a=axis+"Min",b=axis+"Max"
        local center=basic(binaryRound(add(view[a],view[b])),"*","0.5")
        local span=axis=="x"?width:binaryRound(viewSpan(view,axis))
        local extent=basic(binaryRound(basic(span,"*",factor)),"*","0.5")
        next[a]=binaryRound(sub(center,extent))
        next[b]=binaryRound(add(center,extent))
        if(next[a]==next[b])return
    }
    s.bounds=next
}
function graphKey(id){
    if(starts(id,"graph_group_")){
        local group=id.slice(12),show=group=="trig" && s.hyp?"graph_hyp":"graph_"+group
        s.panel=s.panel==show?"":show
        page=modePage()
    }else if(id=="graph_hyp"){
        s.hyp=!s.hyp;s.panel=s.hyp?"graph_hyp":"graph_trig";page=modePage()
    }else if(starts(id,"graph_function_")){
        local i=id.slice(15).tointeger()
        if(s.panel=="graph_inequality")insertToken(["<","<=","=",">=",">"][i])
        else insertToken(science[s.panel=="graph_function"?4:(s.hyp?2:0)+(s.shift?1:0)][i]+"(",true)
        s.panel="";page=modePage()
    }else if(starts(id,"graph_key_")){
        local key=keys[id][1]
        if(key=="shift")s.shift=!s.shift
        else insertToken(key)
    }else if(id=="graph_options"){
        s.graphOptions=!s.graphOptions;page=modePage()
    }
    else if(starts(id,"graph_bound_")){
        local field=id.slice(12)
        editNumber(field,boundNames[field],basic(s.bounds[field],"/","1",9))
    }else if(id=="graph_theme")openPicker("graphTheme")
    else if(id=="graph_angle")s.graphAngle=s.graphAngle=="RAD"?"DEG":s.graphAngle=="DEG"?"GRAD":"RAD"
    else if(id=="graph_thickness")s.thickness=s.thickness%4+1
    else if(id=="graph_trace_toggle"){s.trace=!s.trace;s.traceX=null;if(s.trace)awardHit(26)}
    else if(id=="sample" || starts(id,"graph_trace_zone_")){
        if(s.trace){
            local zone=id=="sample"?floor((x-4)*graphTraceZones/1520.0):id.slice(17).tofloat()
            local last=graphTraceZones-1
            local ratio=binaryRound(basic(clamp(zone,last).tointeger().tostring(),"/",last.tostring(),64))
            local offset=binaryRound(basic(binaryRound(viewSpan(s.bounds,"x")),"*",ratio))
            s.traceX=binaryRound(add(s.bounds.xMin,offset))
        }
    }else if(id=="graph_reset"){
        s.bounds=defaultBounds();s.traceX=null
    }else if(id=="graph_zoom_in" || id=="graph_zoom_out"){
        zoomView(id=="graph_zoom_in")
        awardHit(67)
    }else if(id=="graph_left" || id=="graph_right" || id=="graph_up" || id=="graph_down"){
        local axis=id=="graph_left" || id=="graph_right"?"x":"y"
        local delta=id=="graph_left" || id=="graph_down"?"-0.2":"0.2"
        local dist=binaryRound(basic(binaryRound(viewSpan(s.bounds,axis)),"*",delta))
        foreach(key in [axis+"Min",axis+"Max"])s.bounds[key]=binaryRound(add(s.bounds[key],dist))
    }else if(id=="graph_analysis_close")s.analysis=false
    else if(id=="graph_entries_prev" || id=="graph_entries_next")
        scrollExpressions(id=="graph_entries_prev"?-1:1)
    else if(id=="graph_analysis_prev")analysisTop=analysisPageBefore(analysisTop)
    else if(id=="graph_analysis_next")scrollAnalysis(analysisPageAfter(analysisTop)-analysisTop)
    else foreach(op in ["entry","visibility","remove","style","color","line","analyze","cursor_left","cursor_right"]){
        local prefix="graph_"+op+"_"
        if(!starts(id,prefix))continue
        local i=id.slice(prefix.len()).tointeger()
        if(i<0 || i>=s.lines.len())return
        local row=s.lines[i]
        if(i!=s.active || op=="entry")selectLine(i)
        if(op=="visibility" && row.plotted!="")row.visible=!row.visible
        if(op=="remove"){
            s.style=-1
            if(i==s.lines.len()-1 && row.plotted=="")return
            s.lines.remove(i)
            if(!s.lines.len() || s.lines.top().plotted!="")s.lines.append(newLine(s.lines.len()))
            selectLine(i<s.lines.len()?i:i-1)
        }
        if(op=="style"){
            s.style=s.style==i?-1:i
            revealExpression()
        }
        if(op=="color"){row.color=(row.color+1)%graphColors.len();awardHit(27)}
        if(op=="line")row.style=(row.style+1)%3
        if(op=="cursor_left" && s.cursor>0)s.cursor--
        if(op=="cursor_right" && s.cursor<row.value.len())s.cursor++
        if(op=="analyze" && row.value!=""){commitLine();s.analysis=true;awardHit(68)}
        break
    }
}

points <- []
graphSignature <- ""
curveSlots <- null
// Clip the curve to the canvas before picking a sprite. Use the steeper
// direction as the long edge so nearly vertical curves reach the boundary.
function segment(a,b,u,v,vertical,span,style,step,tint,probe){
    if((u<0 && v<0) || (u>=span && v>=span))return
    // A jump across the canvas may be a pole or just a steep continuous
    // curve. Refine the latter until each visible piece can be clipped.
    // Bound work across all plots so a pathological input cannot stall UI.
    if(fabs(v-u)>=span*0.5){
        if(probe.remaining<=0 || b-a<0.001)return
        probe.remaining--
        local mid=(a+b)*0.5,n=plotSample(probe,mid)
        if(n==null)return
        local m=floor((n-probe.low)*probe.factor+0.5)
        // If both endpoints straddle the screen and the midpoint moves
        // farther out, the gap is offscreen on both sides of a pole. If
        // one endpoint is still visible, draw its branch up to the edge.
        if((u<0 || u>=span) && (v<0 || v>=span) &&
                (u<v?(m<=u || m>=v):(m<=v || m>=u)))return
        segment(a,mid,u,m,vertical,span,style,step,tint,probe)
        segment(mid,b,m,v,vertical,span,style,step,tint,probe)
        return
    }
    local left=clamp(u,span-1),right=clamp(v,span-1)
    if(left!=u || right!=v){
        local scale=(b-a).tofloat()/(v-u)
        a+=(left-u)*scale
        b+=(right-v)*scale
        u=left;v=right
    }
    if(fabs(v-u)>2.5*(b-a)){
        local x0=a,x1=b
        if(u<v){a=u;b=v;u=x0;v=x1}
        else{a=v;b=u;u=x1;v=x0}
        vertical=!vertical
    }
    local length=b-a
    if(length<0.5)return
    local maxLength=step<=10?24:step*3
    local pieces=ceil(length.tofloat()/maxLength).tointeger()
    local dx=length.tofloat()/pieces,dy=(v-u).tofloat()/pieces
    local slope=floor(16*dy/dx+0.5).tointeger()
    local thickness=clamp(floor(s.thickness*16/dx+0.5)-1,7).tointeger()+1
    local key=(vertical?"vertical":"curve")+thickness
    for(local i=0;i<pieces;i++){
        local along=a+i*dx,across=u+i*dy
        if(style==2){
            points.append([shapes["8x8"],-1,5+(vertical?across:along),51+(vertical?along:across),
                0.125*(s.thickness+1),tint,255])
        }else{
            across-=3.25*dx
            points.append([key,2*(slope+48)+(style==1?1:0),
                5+(vertical?across:along),51+(vertical?along:across),dx/16,tint,255])
        }
    }
}
function shade(a,width,last,span,vertical,before,tint){
    local extent=clamp(before?last:span-last,span),offset=before?0:span-extent
    local frame=floor(extent*16/(6.0*width)).tointeger()
    while(frame>0){
        local slice=frame>254?254:frame
        points.append([vertical?"fillH":"fillV",slice,
            5+(vertical?offset:a),51+(vertical?a:offset),width/4.0,tint,44])
        frame-=slice
        offset+=slice*6*width/16.0
    }
}
// Reduce x ± a before evaluating the surrounding function. The displacement
// can be much smaller than a single float step at the visible coordinate.
// Leave the original bytecode unchanged if any x needs an absolute value.
function shiftVariable(f,origin){
    local code=clone f.code,found=false
    local tails=f.literalTail==null?null:clone f.literalTail
    local errors=f.literalResidual==null?null:clone f.literalResidual
    foreach(i,op in code)if(op=="x"){
        if(!(i+1 in f.literals) || i+2>=code.len())return false
        local operation=code[i+2]
        if(operation!="+" && operation!="-")return false
        local literal=binaryRound(f.literals[i+1])
        local shifted=basic(literal,operation,origin)
        code[i+1]=graphFloat(shifted)
        if(errors!=null)errors[i+1]=f.literalError(shifted,code[i+1],tails,i+1)
        found=true
    }
    if(found){f.code=code;f.literalResidual=errors;f.literalTail=tails}
    return found
}
// For a narrow window far from zero, shift polynomial coefficients to the
// first visible point once. The per-pixel loop then only needs local floats.
function plotProbe(f,vertical,length,span,remaining){
    local view=s.bounds
    local start=vertical?view.yMax:view.xMin,low=vertical?view.xMin:view.yMax
    local dx=vertical?negate(viewSpan(view,"y")):viewSpan(view,"x")
    local dy=vertical?viewSpan(view,"x"):negate(viewSpan(view,"y"))
    local width=graphFloat(dx),height=graphFloat(dy)
    local probe={f=f,first=graphFloat(start),scale=width/length,low=graphFloat(low),
        factor=span/height,remaining=remaining,localCurve=null}
    if(fabs(probe.first)>100*fabs(width) || fabs(probe.low)>100*fabs(height)){
        try{
            local p=polynomial(f)
            if(p==null){
                if(shiftVariable(f,start))probe.first=0.0
            }else{
                for(local i=p.len()-2;i>=0;i--)
                    for(local j=i;j<p.len()-1;j++)p[j]=add(p[j],mul(start,p[j+1]))
                p[0]=sub(p[0],low)
                foreach(i,v in p)p[i]=graphFloat(v)
                probe.localCurve=p
                probe.low=0.0
            }
        }catch(e){} // Non-polynomial curves use the regular sampler.
    }
    return probe
}
function plotSample(probe,i){
    local delta=probe.scale*i
    if(probe.localCurve!=null)return roughValue(probe.localCurve,delta)
    return atPoint(probe.f,probe.first+delta)
}
function sampleGraph(){
    // Editing an expression, tracing or opening a menu leaves the plot intact.
    local view=s.bounds
    local sig=s.graphAngle+" "+s.thickness+" "+view.xMin+" "+view.xMax+" "+view.yMin+" "+view.yMax
    foreach(row in s.lines)if(row.visible && row.plotted!="")sig+=";"+row.plotted+":"+row.color+":"+row.style
    if(sig==graphSignature)return
    local cost=0,plots=[]
    foreach(row in s.lines){
        if(!row.visible || row.plotted=="")continue
        local parts
        try{parts=curve(row.plotted)}catch(err){row.invalid=true;continue}
        cost+=parts[2]=="="?1:2
        plots.append([row,parts])
    }
    points=[]
    local remaining=240,vectorLayer=0
    local step=cost<=1?8:cost<=2?10:cost<=4?16:cost<=7?24:cost<=12?32:cost<=16?44:68
    foreach(plot in plots){
        local row=plot[0],parts=plot[1],f=parts[0],vertical=parts[1],relation=parts[2]
        local length=vertical?1024:1518, span=vertical?1518:1024, tint=graphColors[row.color]
        local probe=plotProbe(f,vertical,length,span,remaining)
        local before=vertical?relation[0]==60:relation[0]==62
        local style=relation=="<" || relation==">"?1:row.style
        // The first y=f(x) curves use the shared HUD's vector grid. Its
        // dash skips every third column, and dot skips every second one.
        // Extra samples inside each column preserve steep curves without
        // changing the pattern when a second expression is added.
        local pattern=0
        if(!vertical && relation=="=" && vectorLayer++<graphVectorLayers && style!=0){
            pattern=style==1?3:2
            style=0
        }
        local subdivisions=pattern?ceil(length.tofloat()/(graphVectorSegments*step)).tointeger():1
        local samples=pattern?graphVectorSegments*subdivisions:ceil(length.tofloat()/step).tointeger()
        local last=null,a=0,valid=false
        for(local j=0;j<=samples;j++){
            local i=pattern?length.tofloat()*j/samples:j==samples?length:j*step
            local n=plotSample(probe,i),v=null
            if(n!=null){
                valid=true
                v=floor((n-probe.low)*probe.factor+0.5)
            }
            if(last!=null && v!=null && (!pattern || ((j-1)/subdivisions)%pattern!=pattern-1)){
                if(relation!="=")shade(a,i-a,last,span,vertical,before,tint)
                segment(a,i,last,v,vertical,span,style,step,tint,probe)
            }
            last=v;a=i
        }
        row.invalid=!valid
        remaining=probe.remaining
    }
    graphSignature=sig
}
// Draw labels and popups first, then spend the remaining sprites across
// the entire plot. Dense expressions cannot hide the menu or later curves.
function drawCurves(previous){
    local room=slotCount-used
    if(room<=0 || !points.len())return
    local count=points.len()>room?room:points.len()
    // Switching Trace on adds an outline, guide, background tiles and a
    // variable number of glyphs. Moving an unchanged line to different
    // sprites can leave old slope frames visible in the Workshop client.
    // Keep space for the readout only when every segment already fits.
    local end=used,traceSpace=64
    if(previous!=null && previous.points==points && previous.count==count &&
            previous.first>=end && previous.first-end<=2*traceSpace){
        for(local i=end;i<previous.end;i++)hideSlot(i)
        previous.end=end
        used=previous.first+count
        curveSlots=previous
        return
    }
    if(room-count>traceSpace){
        for(local i=0;i<traceSpace;i++)hideSlot(used++)
    }
    local first=used
    for(local i=0;i<count;i++){
        local p=points[i*points.len()/count]
        layer(p[0],p[1],p[2],p[3],0.175,0.175*p[4],p[5],p[6])
    }
    curveSlots={points=points,first=first,end=end,count=count}
}
// The selected point uses keypad precision. Limit expensive operations per
// input tick and reuse the result when hovering or redrawing the controls.
traceJob <- null
function currentTrace(){
    if(mode!="graphing" || !s.trace || s.traceX==null)return false
    local row=activeLine()
    return row.visible && row.plotted!="" && traceJob!=null && traceJob.raw==row.plotted &&
        traceJob.angle==s.graphAngle && traceJob.variable==s.traceX
}
function advanceTrace(job){
    local f=job.formula,stack=job.stack,budget=6
    try{
        while(job.index<f.code.len()){
            local i=job.index,op=f.code[i]
            local cost=i in f.literals || op=="x" || op=="negate"?1:
                op=="+" || op=="-" || op=="*" || op=="/" || op=="mod"?2:4
            if(cost>budget)return
            budget-=cost
            job.index++
            if(i in f.literals){stack.append(binaryRound(add(f.literals[i],"0")));continue}
            if(op=="x"){stack.append(job.variable);continue}
            local v=stack.pop()
            if(op=="negate")stack.append(negate(v))
            else if(i in f.exponentials){
                stack.pop()
                stack.append(scientificResult("exp",v,f.angle))
            }else if(isOperator(op))stack.append(scientificBinary(stack.pop(),op,v))
            else stack.append(scientificResult(op,v,f.angle))
        }
        job.pair=job.vertical?[stack[0],job.variable]:[job.variable,stack[0]]
    }catch(e){} // Undefined values leave the guide without a label.
    job.done=true
}
function tracePoint(defer){
    if(!currentTrace()){
        traceJob=null
        if(mode!="graphing" || !s.trace || s.traceX==null)return null
        local row=activeLine()
        if(!row.visible || row.plotted=="")return null
        local c
        try{c=curve(row.plotted)}catch(err){return null}
        traceJob={raw=row.plotted,angle=s.graphAngle,variable=s.traceX,formula=c[0],vertical=c[1],
            stack=[],index=0,done=false,pair=null}
        advanceTrace(traceJob)
    }
    if(!defer)while(!traceJob.done)advanceTrace(traceJob)
    return traceJob.pair
}
function continueTrace(){
    if(traceJob==null || traceJob.done)return
    if(!currentTrace()){traceJob=null;return}
    advanceTrace(traceJob)
    if(traceJob.done)draw()
}
function graphNumber(n){
    if(n==0 || n=="0")return "0"
    // printf rounds halfway cases to even. JS toPrecision rounds up in
    // magnitude, including 2^-10 at six significant digits.
    if(typeof n!="string"){
        local full=format("%.10e",n.tofloat()),e=full.find("e")
        local digits=fraction(mag(full.slice(0,e))),places=digits[1]-full.slice(e+1).tointeger()
        n=decimal(digits[0]+zeros(-places),places,sign(full))
    }
    local raw=scientificNumber(n,6).tolower(),i=raw.find("e")
    local power=raw.slice(i+1).tointeger()
    if(power< -6 || power>=21)return raw.slice(0,i)+"e"+(power<0?"":"+")+power
    local f=fraction(mag(raw.slice(0,i))),places=f[1]-power
    return decimal(f[0]+zeros(-places),places,sign(raw))
}
function traceLabel(gap="    ",defer=false){
    local pair=tracePoint(defer)
    return pair==null?"":"x = "+graphNumber(pair[0])+gap+"y = "+graphNumber(pair[1])
}
function drawTrace(xSpan,ySpan){
    if(!s.trace || s.traceX==null)return
    local horizontal=relationParts(activeLine().plotted)[1]
    local t=horizontal?graphFloat(sub(s.bounds.yMax,s.traceX))/ySpan:graphFloat(sub(s.traceX,s.bounds.xMin))/xSpan
    if(t>=0 && t<=1){
        local px=horizontal?5:5+clamp(floor(t*1518+0.5)-2,1514)
        local py=horizontal?51+clamp(floor(t*1024+0.5)-2,1020):51
        layer(horizontal?"traceH":"traceV",-1,px,py,0.17,0.17,"214 171 81")
    }
    // A hidden curve or undefined value leaves the guide without a readout.
    local str=traceLabel(" ",true)
    if(!str.len())return
    local width=0.0
    for(local i=0;i<str.len();i++)width+=glyphMap.type[str.slice(i,i+1)][1]*15
    local end=16+ceil(width)+16-64
    for(local l=16;l<end;l+=48)rect(l,1034,64,30,"48 49 54",0.13)
    rect(end,1034,64,30,"48 49 54",0.13)
    label(24,1049,str,15,width+1,"left","244 244 245",0.12)
}
// Use the shared HUD's 1-2-5 grid and 1000-step positions so changing
// bounds, panning and zooming keep the same major ticks as Panorama.
function gridStep(span){
    local goal=span/20.0, scale=pow(10,floor(log10(goal)))
    foreach(k in [1,2,5])if(k*scale>=goal)return k*scale
    return 10*scale
}
function gridPixel(p,span){
    local step=clamp(floor(p*1000+0.5),1000)
    return floor(step*span/1000.0+0.5)
}
// Keep the tick index relative to the visible range. An absolute index can
// exceed a 32-bit integer even within the bounds accepted by the editor.
function tickOrigin(lower,step){
    local remainder=basic(lower,"mod",step)
    local offset=remainder=="0"?"0":sign(remainder)?mag(remainder):sub(step,remainder)
    local first=add(lower,offset)
    local phase=basic(first,"mod",mul(step,"5"))
    return [first,graphFloat(offset),basic(phase,"/",step,0).tointeger()]
}
// A one-pixel line starts at the edge of a four-texel sprite. Move
// the short edge towards the pixel centre so the filter does not split
// it across two columns or rows at 1080p. Leave the tick positions alone.
function graphRule(px,py,w,h,tint,z,opacity=255){
    rect(px-(w==1?0.375:0),py-(h==1?0.375:0),w,h,tint,z,opacity)
}
function grid(){
    local view=s.bounds,colors=themes[s.graphTheme?s.graphTheme:theme][1]
    local xSpan=graphFloat(viewSpan(view,"x")),ySpan=graphFloat(viewSpan(view,"y"))
    if(xSpan<=0 || ySpan<=0)return
    local axisX=gridPixel(-graphFloat(view.xMin)/xSpan,1518)+5,axisY=gridPixel(graphFloat(view.yMax)/ySpan,1024)+51
    foreach(vertical in [false,true]){
        local lower=vertical?view.xMin:view.yMin,span=vertical?xSpan:ySpan,interval=gridStep(span)
        local step=num(interval),origin=tickOrigin(lower,step)
        local last=floor((span-origin[1])/interval+0.000001)
        local hasAxis=vertical?(view.yMin.tofloat()<=0 && view.yMax.tofloat()>=0):
            (view.xMin.tofloat()<=0 && view.xMax.tofloat()>=0)
        for(local i=0;i<23 && i<=last;i++){
            local p=(origin[1]+i*interval)/span,major=(i+origin[2])%5==0
            local v=major?add(origin[0],mul(step,i.tostring())):null
            local px=vertical?5+gridPixel(p,1518):5,py=vertical?51:51+gridPixel(1-p,1024)
            local w=vertical?1:1518,h=vertical?1024:1
            graphRule(px,py,w,h,colors[v=="0"?13:major?19:18],0.191)
            // Reinforce just the two axes. The sprite edge is partially
            // transparent even when its source texel is opaque.
            if(v=="0")graphRule(px,py,w,h,colors[13],0.190)
            if(major && i>0 && i<last && hasAxis && (vertical || v!="0")){
                if(vertical)label(px-36,axisY+12.5,graphNumber(v),12,72,"center",colors[14],0.182)
                else label(axisX-57,py,graphNumber(v),12,48,"right",colors[14],0.182)
            }
        }
    }
    drawTrace(xSpan,ySpan)
}
function graphWord(c){return (c>=48 && c<=57) || (c>=97 && c<=122)}
function graphText(raw){
    local out=""
    for(local i=0;i<raw.len();i++){
        local ch=raw.slice(i,i+1)
        local start=i==0 || !graphWord(raw[i-1])
        if(start && (ch=="l" || ch=="r")){
            local word=ch=="l"?"logbase":"root",end=i+word.len()
            if(end<=raw.len() && raw.slice(i,end)==word && (end==raw.len() || !graphWord(raw[end]))){
                out+=ch=="l"?"logᵧ":"ʸ√"
                i=end-1;continue
            }
        }
        if(start && ch=="s" && starts(raw.slice(i),"sqrt(")){
            local end=raw.find(")",i+5)
            if(end!=null && end>i+5){
                local value=raw.slice(i+5,end)
                if(value.find("(")==null){
                    local simple=true
                    foreach(j,c in value)if(!(c>=48 && c<=57) && !(c>=97 && c<=122) && !(j==0 && c==45))simple=false
                    out+=simple?"√"+graphText(value):"√("+graphText(value)+")"
                    i=end
                    continue
                }
            }
        }
        if(start && ch=="p" && i+1<raw.len() && raw[i+1]==105 && (i+2==raw.len() || !graphWord(raw[i+2]))){
            out+="π";i++;continue
        }
        if(start && ch=="a" && i+4<raw.len()){
            local fn=raw.slice(i+1,i+4),j=i+4
            if(raw[j]==104)j++
            if(j<raw.len() && raw[j]==40 && (fn=="sin" || fn=="cos" || fn=="tan" || fn=="sec" || fn=="csc" || fn=="cot")){
                out+=raw.slice(i+1,j)+"⁻¹";i=j-1;continue
            }
        }
        out+=ch=="*"?"×":ch=="/"?"÷":ch
    }
    return out
}
function entryText(i){
    local row=s.lines[i]
    if(i==s.active && row.value!=row.plotted)
        return graphText(row.value.slice(0,s.cursor))+"│"+graphText(row.value.slice(s.cursor))
    return graphText(row.value)
}
function drawExpressions(){
    if(s.analysis){drawAnalysis();return}
    local py=59,rows=graphRowsVisible(),last=s.lines.len()-rows
    local inset=last>0?10:0
    if(last>0)scrollTrack("expressions",1908,50,677,8+43*s.lines.len()+(s.style>=0?38:0),
        s.graphTop,last,"graph_entries_prev","graph_entries_next",0.12)
    foreach(i,row in s.lines){
        if(i<s.graphTop)continue
        if(i>=s.graphTop+rows)break
        local selected=i==s.active,filled=row.plotted!=""
        local invalid=row.invalid || (selected && s.error!="")
        // The active and inactive HUD borders use 85 and 22 alpha.
        // Compensate for approximately 72% coverage at the sprite edge.
        local border=invalid?"232 17 35":white,opacity=invalid?255:selected?118:30
        graphRule(1526,py-1,390-inset,1,border,0.16,opacity)
        graphRule(1526,py+37,390-inset,1,border,0.16,opacity)
        graphRule(1526,py-1,1,39,border,0.16,opacity)
        graphRule(1915-inset,py-1,1,39,border,0.16,opacity)
        target("graph_visibility_"+i,1527,py,39,37)
        rect(1527,py,39,37,filled && row.visible?graphColors[row.color]:palette()[4],0.16)
        label(1527,py+18,"ƒ",19,39,"center",filled && row.visible?white:ink)
        target("graph_entry_"+i,1566,py,(filled?271:349)-inset,37)
        local v=entryText(i)
        if(v!="")label(1576,py+18,v,16,(filled?251:329)-inset,"left",ink)
        else phrase("graph_empty",1576,py+18,16,320,dim,0.12)
        if(filled){
            foreach(j,op in ["analyze","style","remove"]){
                local px=1837-inset+j*26
                target("graph_"+op+"_"+i,px,py,26,37)
                icon(px+5,py+11,["graph-analyze-function","graph-style-picker","graph-remove-equation"][j],15,0.122)
            }
        }
        py+=43
        if(s.style==i){
            button("graph_color_"+i,1528,py+1,60,34,"Color",false,17,false)
            button("graph_line_"+i,1592,py+1,128,34,"",false,17,false)
            phrase(["graph_solid","graph_dash","graph_dot"][row.style],1602,py+18,17,110,ink,0.12)
            button("graph_cursor_left_"+i,1724,py+1,55,34,"←",false,17,false)
            button("graph_cursor_right_"+i,1783,py+1,55,34,"→",false,17,false)
            py+=38
        }
    }
    if(s.error!="")label(1534,py+20,s.error,15,375,"left","240 124 109")
}
