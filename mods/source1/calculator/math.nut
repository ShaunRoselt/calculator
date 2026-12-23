// Portal 2 uses single-precision floats and signed 32-bit integers. Keep typed
// digits, basic arithmetic and programmer words in decimal strings.
digits <- "0123456789ABCDEF"
function starts(a, b) { return a.len() >= b.len() && a.slice(0,b.len()) == b }
function tail(a) { return a.slice(a.len()-1) }
function cut(a) { return a.slice(0,a.len()-1) }
function zeros(n) {
    local v="",block="0"
    while(n>0){
        if(n%2)v+=block
        n=n/2
        if(n)block+=block
    }
    return v
}
function strip(a) {
    local i=0
    while (i<a.len()-1 && a[i]==48) i++
    return i<a.len() ? a.slice(i) : "0"
}
function sign(a) { return starts(a,"-") }
function mag(a) { return sign(a) ? a.slice(1) : a }
function negate(a) { return a=="0" ? a : sign(a) ? mag(a) : "-"+a }
function less(a,b) { return a.len()==b.len() ? a<b : a.len()<b.len() }
function plus(a,b,sub=false) {
    local i=a.len(), j=b.len(), carry=0, result=""
    // Batch long decimal operations. Single digits are cheaper for
    // small inputs, but hundreds of string copies can stall the game.
    while(i>=8 || j>=8){
        local left=i>=8?a.slice(i-8,i).tointeger():i?a.slice(0,i).tointeger():0
        local right=j>=8?b.slice(j-8,j).tointeger():j?b.slice(0,j).tointeger():0
        local d=left+(sub?-right:right)+carry
        carry=d<0?-1:d/100000000
        result=(100000000+d-carry*100000000).tostring().slice(1)+result
        i=i>=8?i-8:0;j=j>=8?j-8:0
    }
    while(i>0 || j>0) {
        local d=carry+(i ? a[--i]-48 : 0)+(j ? (b[--j]-48)*(sub ? -1 : 1) : 0)
        carry=d<0 ? -1 : d/10
        result=((d+10)%10).tostring()+result
    }
    return strip((carry>0 ? "1" : "")+result)
}
function times(a,n,carry=0) {
    local result="",i=a.len()
    // The largest multiplier is one four-digit limb.
    while(i>=4){
        local v=a.slice(i-4,i).tointeger()*n+carry
        result=(10000+v%10000).tostring().slice(1)+result
        carry=v/10000
        i-=4
    }
    while(i>0) {
        i--
        local v=(a[i]-48)*n+carry
        result=(v%10).tostring()+result
        carry=v/10
    }
    return strip(carry.tostring()+result)
}
function fraction(a) {
    local point=a.find(".")
    return point==null ? [strip(a),0] : [strip(a.slice(0,point)+a.slice(point+1)),a.len()-point-1]
}
function decimal(v,n,negative) {
    v=strip(v)
    if(v=="0")return "0"
    if (n>0) {
        local end=v.len()
        while(n>0 && v[end-1]==48){end--;n--}
        if(end<v.len())v=v.slice(0,end)
    }
    if(n>0){
        if(v.len()<=n) v=zeros(n+1-v.len())+v
        v=v.slice(0,v.len()-n)+"."+v.slice(v.len()-n)
    }
    local pos=v.find(".")
    if((pos==null?v.len():pos)>309)throw "Overflow"
    // The exact decimal for a binary64 value can have 1074 places.
    // Multiplication may need twice that many before the next rounding.
    if(n>2148)throw "Overflow"
    return negative ? negate(v) : v
}
// Work four decimal places at a time. The largest intermediate is below
// 10000^2, including carry, so it fits in Portal 2's signed integers.
function limbs(raw){
    local result=[]
    for(local i=raw.len();i>0;i-=4)
        result.append(raw.slice(i>4?i-4:0,i).tointeger())
    return result
}
function flattenLimbs(items){
    local text=""
    for(local i=items.len()-1;i>=0;i--)text+=(10000+items[i]).tostring().slice(1)
    return strip(text)
}
function multiplyDigits(a,b){
    if(a=="0" || b=="0")return "0"
    if(a.len()<=4)return times(b,a.tointeger())
    if(b.len()<=4)return times(a,b.tointeger())
    local u=limbs(a),v=limbs(b),result=array(u.len()+v.len(),0)
    foreach(i,x0 in u){
        local carry=0
        foreach(j,y0 in v){
            local value=result[i+j]+x0*y0+carry
            carry=value/10000
            result[i+j]=value%10000
        }
        result[i+v.len()]=carry
    }
    return flattenLimbs(result)
}
function quotientDigits(a,b){
    if(a=="0" || b=="1")return a
    local leading=b.len()%4
    local factor=10000/(b.slice(0,leading?leading:4).tointeger()+1)
    // Normalising the divisor keeps the leading quotient estimate within
    // two units of the correct digit. Subtract and correct any excess.
    if(factor>1 && b.len()>4){a=times(a,factor);b=times(b,factor)}
    local u=limbs(a),v=limbs(b),size=v.len(),q=""
    u.append(0)
    for(local top=u.len()-1;top>=size;top--){
        local index=top-size
        local digit=(u[top]*10000+u[top-1])/v[size-1]
        if(digit>=10000)digit=9999
        local borrow=0
        foreach(j,n in v){
            local product=n*digit+borrow
            local part=u[index+j]-product%10000
            borrow=product/10000
            if(part<0){part+=10000;borrow++}
            u[index+j]=part
        }
        u[top]-=borrow
        while(u[top]<0){
            digit--
            local carry=0
            foreach(j,n in v){
                local sum=u[index+j]+n+carry
                u[index+j]=sum%10000;carry=sum/10000
            }
            u[top]+=carry
        }
        q+=(10000+digit).tostring().slice(1)
    }
    return strip(q)
}
function basic(lhs,op,rhs,precision=15) {
    local a=fraction(mag(lhs)), b=fraction(mag(rhs)), neg=sign(lhs)!=sign(rhs)
    local u=a[0],v=b[0], result="0"
    if(op=="*") {
        result=multiplyDigits(u,v)
        return decimal(result,a[1]+b[1],neg)
    }
    local places=a[1]>b[1] ? a[1] : b[1]
    u=strip(u+zeros(places-a[1]))
    v=strip(v+zeros(places-b[1]))
    if(op=="+" || op=="-") {
        local sub=neg!=(op=="-")
        if(sub && less(u,v))return decimal(plus(v,u,true),places,!sign(lhs))
        return decimal(plus(u,v,sub),places,sign(lhs))
    }
    if(v=="0")throw "Cannot divide by zero"
    if(op=="mod"){
        local quotient=quotientDigits(u,v)
        return decimal(plus(u,multiplyDigits(quotient,v),true),places,sign(lhs))
    }
    local factor=precision+1-a[1]+b[1]
    // u and v already have a common decimal point. Remove the shared
    // trailing zeroes so small integer divisors fit in one limb.
    u=a[0];v=b[0]
    if(factor<0){v+=zeros(-factor);factor=0}
    local q=quotientDigits(strip(u+zeros(factor)),v)
    if(q.len()==1)q="0"+q
    return decimal(plus(cut(q),tail(q)>="5"?"1":"0"),precision,neg)
}
function num(v){
    if(v!=v) throw "Invalid input"
    if(fabs(v)>1.0e30)throw "Overflow"
    if(v==0)return "0"
    local result=format("%.7g",v.tofloat())
    local pos=result.find("e")
    if(pos==null)return result
    local f=fraction(mag(result.slice(0,pos))), p=f[1]-result.slice(pos+1).tointeger()
    return decimal(f[0]+zeros(-p), p, v<0)
}
function calculate(a,op,b){
    if(op=="^")return powerDecimal(a,b)
    if(op=="root"){
        if(a.tofloat()==0)throw "Invalid input"
        if(a=="2" || a=="3")return rootDecimal(b,a.tointeger())
        if(sign(b) && basic(mag(a),"mod","2")!="1")throw "Invalid input"
        local n=powerDecimal(mag(b),div("1",a))
        return sign(b)?negate(n):n
    }
    if(op=="logbase"){
        if(a.tofloat()==1)throw "Invalid input"
        return div(naturalLog(b),naturalLog(a))
    }
    return op=="/"?div(a,b):basic(a,op,b)
}
function unary(op,a,angle) {
    local v=a.tofloat()
    if(op=="exp" || op=="powe")return expDecimal(a)
    if(op=="negate")return negate(a)
    if(op=="square")return basic(a,"*",a)
    if(op=="cube")return basic(basic(a,"*",a),"*",a)
    if(op=="abs")return mag(a)
    if(op=="reciprocal")return div("1",a)
    if(op=="sqrt")return rootDecimal(a)
    if(op=="cbrt")return rootDecimal(a,3)
    if(op=="pow10" || op=="pow2")return powerDecimal(op=="pow10"?"10":"2",a)
    if(op=="ln")return naturalLog(a)
    if(op=="log")return div(naturalLog(a),lnTen)
    if(op=="factorial"){
        if(v<0 || floor(v)!=v)throw "Invalid input"
        if(v>170)throw "Result too large"
        return factorials[v.tointeger()]
    }
    local position=angle+mag(a)
    if(position in quadrants && op in quadrants[position]){
        local answer=quadrants[position][op]
        return sign(a) && op!="cos" && op!="sec"?negate(answer):answer
    }
    if(op=="sin" || op=="cos" || op=="tan")return trigDecimal(op,a,angle)
    if(op=="asin" || op=="acos" || op=="atan" || (op=="acot" && v==0))return inverseTrig(op,a,angle)
    if(op=="sinh" || op=="cosh" || op=="tanh" || op=="asinh" || op=="acosh" || op=="atanh")
        return hyperbolic(op,a)
    if(op=="floor")return num(floor(v))
    if(op=="ceil")return num(ceil(v))
    if(op=="rand")return num((rand()%1000000)/1000000.0)
    if(op=="dms" || op=="degrees")return dmsDecimal(a,op=="dms")
    foreach(key,target in {sec="cos",csc="sin",cot="tan"}){
        local suffix=tail(op)=="h"?"h":""
        if(op==key+suffix)return basic("1","/",unary(target+suffix,a,angle))
        if(op=="a"+key+suffix)return unary("a"+target+suffix,basic("1","/",a),angle)
    }
    throw "Invalid function"
}

function encode(value,radix) {
    local out="", n=mag(value)
    do {
        local carry=0, next=""
        foreach(d in n){
            carry=carry*10+d-48
            next+=(carry/radix).tostring()
            carry=carry%radix
        }
        out=digits.slice(carry,carry+1)+out
        n=strip(next)
    }while(n!="0")
    return out
}
function decode(s,radix) {
    local result="0"
    for(local i=0;i<s.len();i++){
        local n=digits.find(s.slice(i,i+1))
        if(n==null || n>=radix)throw "Invalid digit"
        result=times(result,radix,n)
    }
    return result
}
function invert(bits){
    local r=""
    foreach(c in bits)r+=c==48?"1":"0"
    return r
}
function bitsOf(n,w){
    local b=encode(n,2)
    if(sign(n))b=encode(plus(decode(invert(zeros(w-b.len())+b),2),"1"),2)
    b=zeros(w-b.len())+b
    return b.slice(b.len()-w)
}
function signed(b){
    return b[0]==49?negate(plus(decode(invert(b),2),"1")):decode(b,2)
}
function programmer(a,op,b,w) {
    if(op=="mod" && b=="0")throw "Cannot modulo by zero"
    local l=bitsOf(a,w), r=bitsOf(b,w), out=""
    if(op=="not")return signed(invert(l))
    if(op=="lsh" || op=="rsh"){
        local n=less(mag(b),w.tostring())?mag(b).tointeger():w
        if(sign(b))op=op=="lsh"?"rsh":"lsh"
        return signed(op=="lsh"?l.slice(n)+zeros(n):(l[0]==49?invert(zeros(n)):zeros(n))+l.slice(0,w-n))
    }
    if(op=="and" || op=="or" || op=="xor" || op=="nand" || op=="nor"){
        for(local i=0;i<w;i++){
            local p=l[i]==49, q=r[i]==49
            local ok=op=="xor"?p!=q:(op=="and" || op=="nand")?p&&q:p||q
            out+=ok?"1":"0"
        }
        return signed(starts(op,"n")?invert(out):out)
    }
    local result=basic(a,op,b)
    local point=result.find(".")
    return signed(bitsOf(point==null?result:result.slice(0,point),w))
}

function grouped(raw,n=3,sep=" "){
    local value=mag(raw), stop=value.find("."),result=sign(raw)?"-":""
    if(stop==null)stop=value.len()
    for(local i=0;i<stop;i++){
        if(i>0 && (stop-i)%n==0)result+=sep
        result+=value.slice(i,i+1)
    }
    return result+value.slice(stop)
}
function significant(raw,count=12){
    local f=fraction(mag(raw)),d=f[0],n=f[1]
    if(d.len()>count && n){
        local extra=d.len()-count
        d=plus(d.slice(0,count),d[count]>=53?"1":"0")
        n-=extra
        if(n<0){d+=zeros(-n);n=0}
    }
    return decimal(d,n,sign(raw))
}
function scientificNumber(raw,count=13){
    local f=fraction(mag(raw)),digits=f[0],power=digits.len()-f[1]-1
    if(digits=="0")return "0E+0"
    if(digits.len()>count){
        digits=plus(digits.slice(0,count),digits[count]>=53?"1":"0")
        if(digits.len()>count)power++
    }
    return decimal(digits,digits.len()-1,sign(raw))+"E"+(power>=0?"+":"")+power
}
function formatted(value){
    if(value.find(".")!=null && starts(mag(value),"0.000000") && significant(value)!="0")
        return scientificNumber(operandDecimal(value),17).tolower()
    if(mag(value).len()>21 && value.find(".")==null){
        local text=scientificNumber(value,17).tolower(), pos=text.find("."), e=text.find("e")
        if(pos==null)return text
        return text.slice(0,pos+1)+grouped(text.slice(pos+1,e))+text.slice(e)
    }
    return grouped(significant(value))
}
