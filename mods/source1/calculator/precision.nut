// Retain guard digits while evaluating scientific operations. Source's native
// floats are useful for choosing an initial estimate, but cannot carry the
// calculator's 12 significant figures through a calculation.
piText <- "3.14159265358979323846"
halfPi <- "1.57079632679489661923"
lnTwo <- "0.69314718055994530942"
lnTen <- "2.30258509299404568402"
function mul(a,b){return significant(basic(a,"*",b),20)}
function div(a,b){
    if(mag(a)=="0" && mag(b)!="0")return "0"
    local af=fraction(mag(a)),bf=fraction(mag(b))
    local places=20+bf[0].len()-bf[1]-af[0].len()+af[1]
    return significant(basic(a,"/",b,places<0?0:places),20)
}
function add(a,b){return basic(a,"+",b)}
function sub(a,b){return basic(a,"-",b)}
decimalPowers <- {["2"]={},["5"]={}}
function digitPower(radix,n){
    local cache=decimalPowers[radix],power=n
    if(n in cache)return cache[n]
    local result="1"
    while(n>0){
        if(n%2)result=multiplyDigits(result,radix)
        n=n/2
        if(n)radix=multiplyDigits(radix,radix)
    }
    cache[power]<-result
    return result
}
// One click may need the same conversion for arithmetic, History,
// achievements and the readout. Keep a small cache for each direction
// so long operands still fit within a single game script update.
operandCache <- [{},{}]
function operandDecimal(value,exactBinary=false){
    local cache=operandCache[exactBinary?1:0]
    if(value in cache)return cache[value]
    local result=roundOperand(value,exactBinary)
    if(cache.len()>=64)cache.clear()
    cache[value]<-result
    cache[result]<-result
    return result
}
// The expression line uses JavaScript's full operand, even while the
// larger display rounds to twelve digits. Find the nearest 53-bit
// significand in decimal arithmetic, then the shortest decimal which
// rounds back to it. Keep the original guard digits for calculations.
function roundOperand(value,exactBinary){
    local f=fraction(mag(value)),raw=f[0],places=f[1]
    if(raw=="0")return "0"
    local order=raw.len()-places-1
    if(order>308)throw "Overflow"
    if(order< -324)return "0"
    if(!exactBinary && raw.len()<=15 && order>= -307)return value
    local leading=(raw+"000000").slice(0,7).tofloat()/1000000
    local n=52-floor(log(leading)/log(2)+order*3.321928095).tointeger()
    local mantissa=""
    for(local trial=0;trial<3;trial++){
        // Subnormals are integer multiples of 2^-1074. Cancel the
        // shared powers of two before dividing long decimal fractions.
        if(n>1074)n=1074
        local common=n<0?0:(n<places?n:places)
        local a=n>common?multiplyDigits(raw,digitPower("2",n-common)):raw
        local b=(n<0?digitPower("2",-n):digitPower("5",common))+zeros(places-common)
        mantissa=quotientDigits(a,b)
        if(n<1074 && less(mantissa,"4503599627370496")){n++;continue}
        if(!less(mantissa,"9007199254740992")){n--;continue}
        local twice=times(plus(a,multiplyDigits(mantissa,b),true),2)
        if(less(b,twice) || (twice==b && tail(mantissa).tointeger()%2))mantissa=plus(mantissa,"1")
        if(mantissa=="9007199254740992"){mantissa="4503599627370496";n--}
        break
    }
    if(mantissa=="0")return "0"
    if(n< -971)throw "Overflow"
    local unit=digitPower(n>=0?"5":"2",abs(n))
    local exact=multiplyDigits(mantissa,unit), even=tail(mantissa).tointeger()%2==0
    if(exactBinary)return decimal(exact,n>0?n:0,sign(value))
    // At a power of two the next float above is twice as far away as
    // the one below. Scale by 100 so both midpoints are integers.
    local edge=mantissa=="4503599627370496" && n<1074
    local half=times(unit,50)
    local lower=plus(exact+"00",edge?times(unit,25):half,true)
    local upper=plus(exact+"00",half)
    local first=n==1074?1:15
    for(local count=first;count<=17 && count<exact.len();count++){
        local prefix=exact.slice(0,count),suffix=exact.slice(count)
        local roundUp=suffix[0]>53 || (suffix[0]==53 && (strip(suffix.slice(1))!="0" || tail(prefix).tointeger()%2))
        if(roundUp)prefix=plus(prefix,"1")
        local padding=zeros(suffix.len()),rounded=prefix+padding
        local candidate=rounded+"00"
        if((less(lower,candidate) && less(candidate,upper)) || (even && (candidate==lower || candidate==upper))){
            exact=rounded
            break
        }
        // The more distant candidate can still fit on the wider side.
        if(!roundUp && edge){
            local other=plus(prefix,"1")+padding
            if(!less(upper,other+"00")){
                exact=other
                break
            }
        }
    }
    return decimal(exact,n>0?n:0,sign(value))
}
// The division helper takes a number of decimal *places*. A fixed
// number of places can turn a nonzero result such as 1e-96 / 2 into 0.
function binaryQuotient(a,b){
    local af=fraction(mag(a)),bf=fraction(mag(b))
    local order=af[0].len()-af[1]-bf[0].len()+bf[1]
    // A midpoint between two floats can have as many as 1075 places.
    // Include it exactly so a tie still rounds to the even significand.
    local places=order<0?56+floor((1-order)*3.321928095).tointeger():72
    return basic(a,"/",b,places<72?72:places>1075?1075:places)
}
function scale10(a,n){
    local f=fraction(mag(a)),d=f[1]-n
    return decimal(f[0]+zeros(-d),d,sign(a))
}
function intPow(a,n){
    local result="1",negative=n<0
    if(negative)n=-n
    while(n>0){
        if(n%2)result=mul(result,a)
        n=n/2
        if(n)a=mul(a,a)
    }
    return negative?div("1",result):result
}
function rootDecimal(value,k=2){
    if(sign(value) && k%2==0)throw "Invalid input"
    if(value=="0")return "0"
    local a=mag(value),f=fraction(a),order=f[0].len()-f[1]-1
    if(f[0]=="0")return "0"
    local n=order/k, part=scale10(a,-k*n)
    local x0=num(pow(part.tofloat(),1.0/k))
    for(local i=0;i<3;i++){
        local next=div(add(mul(x0,(k-1).tostring()),div(part,intPow(x0,k-1))),k.tostring())
        if(x0==next)break
        x0=next
    }
    x0=scale10(x0,n)
    return sign(value)?negate(x0):x0
}
function naturalLog(value){
    local f=fraction(mag(value))
    if(sign(value) || f[0]=="0")throw "Invalid input"
    local order=f[0].len()-f[1]-1
    local part=scale10(value,-order),offset=mul(lnTen,order.tostring())
    while(part.tofloat()>1.45){part=mul(part,"0.5");offset=add(offset,lnTwo)}
    // log(u) = 2 atanh((u-1)/(u+1)) with a small argument.
    local a=div(sub(part,"1"),add(part,"1")),q=mul(a,a),total=a
    for(local i=3;i<=33;i+=2){
        a=mul(a,q)
        if(fabs(a.tofloat())<1.0e-21)break
        total=add(total,div(a,i.tostring()))
    }
    return significant(add(offset,mul(total,"2")),18)
}
function expDecimal(a){
    local v=a.tofloat()
    if(v>709.7827)throw "Overflow"
    if(v< -745.0)return "0"
    local order=floor(v/2.302585093+0.5).tointeger()
    local part=sub(a,mul(lnTen,order.tostring())),term="1",total="1"
    for(local i=1;i<=24;i++){
        term=div(mul(term,part),i.tostring())
        if(fabs(term.tofloat())<1.0e-21)break
        total=add(total,term)
    }
    return scale10(significant(total,17),order)
}
function powerDecimal(a,b){
    local v=b.tofloat()
    if(v==0)return "1"
    if(a.tofloat()==0 && !sign(b))return "0"
    if(v==floor(v) && fabs(v)<10000 && b.find(".")==null){
        if(a=="10")return scale10("1",v.tointeger())
        return intPow(a,v.tointeger())
    }
    if(b=="0.5")return rootDecimal(a)
    return expDecimal(mul(b,naturalLog(a)))
}
function angleUnit(angle){return angle=="DEG"?"180":angle=="GRAD"?"200":piText}
function trigDecimal(op,value,angle){
    local half=angleUnit(angle),period=mul(half,"2")
    local v=div(mul(basic(value,"mod",period),piText),half)
    if(v.tofloat()>PI)v=sub(v,mul(piText,"2"))
    if(v.tofloat()< -PI)v=add(v,mul(piText,"2"))
    local flip=fabs(v.tofloat())>1.57079633
    if(flip)v=sub(sign(v)?negate(piText):piText,v)
    local pair=trigSeries(v),sine=pair[0],cosine=pair[1]
    if(flip)cosine=negate(cosine)
    if(fabs(cosine.tofloat())<1.0e-17)cosine="0"
    if(fabs(sine.tofloat())<1.0e-17)sine="0"
    if(op=="sin")return significant(sine,16)
    if(op=="cos")return significant(cosine,16)
    return significant(div(sine,cosine),16)
}
function trigSeries(v){
    local squared=negate(mul(v,v)),sinTerm=v,cosTerm="1",sine=v,cosine="1"
    for(local i=2;i<=28;i+=2){
        sinTerm=div(mul(sinTerm,squared),(i*(i+1)).tostring())
        cosTerm=div(mul(cosTerm,squared),(i*(i-1)).tostring())
        if(fabs(cosTerm.tofloat())<1.0e-21)break
        sine=add(sine,sinTerm)
        cosine=add(cosine,cosTerm)
    }
    return [sine,cosine]
}
function atanDecimal(v){
    local a=mag(v),inverse=a.tofloat()>1.0
    if(inverse)a=div("1",a)
    local factor=1
    while(a.tofloat()>0.2){
        a=div(a,add("1",rootDecimal(add("1",mul(a,a)))))
        factor*=2
    }
    local term=a,q=negate(mul(a,a)),total=a
    for(local i=3;i<=33;i+=2){
        term=mul(term,q)
        if(fabs(term.tofloat())<1.0e-21)break
        total=add(total,div(term,i.tostring()))
    }
    total=mul(total,factor.tostring())
    if(inverse)total=sub(halfPi,total)
    return sign(v)?negate(total):total
}
function inverseTrig(op,a,angle){
    local rad
    if(op=="atan")rad=atanDecimal(a)
    else if(op=="acot" && a.tofloat()==0)rad=halfPi
    else{
        local range=sub("1",mul(a,a))
        if(sign(range))throw "Invalid input"
        rad=range=="0"?(sign(a)?negate(halfPi):halfPi):atanDecimal(div(a,rootDecimal(range)))
        if(op=="acos")rad=sub(halfPi,rad)
    }
    return significant(div(mul(rad,angleUnit(angle)),piText),16)
}
function hyperbolic(op,a){
    if(op=="asinh" || op=="acosh"){
        if(op=="acosh" && a.tofloat()<1.0)throw "Invalid input"
        local part=rootDecimal(add(mul(a,a),op=="asinh"?"1":"-1"))
        local result=naturalLog(add(mag(a),part))
        return sign(a)?negate(result):result
    }
    if(op=="atanh"){
        if(fabs(a.tofloat())>=1)throw "Invalid input"
        return mul("0.5",naturalLog(div(add("1",a),sub("1",a))))
    }
    if(op=="tanh" && fabs(a.tofloat())>20)return sign(a)?"-1":"1"
    local p=expDecimal(a),q=div("1",p)
    if(op=="sinh")return mul(sub(p,q),"0.5")
    if(op=="cosh")return mul(add(p,q),"0.5")
    return div(sub(p,q),add(p,q))
}
function dmsDecimal(a,forward){
    local v=mag(a),part=v.find(".")
    if(part==null)return a
    local whole=v.slice(0,part),scale=forward?"60":"10000"
    local block=unitScale(sub(v,whole),scale,false)
    // Snap only a minute (or encoded second) that reproduces the input.
    // Reading minutes via a native float also rounds 59.999999 up to 60.
    local nearest=floor(block.tofloat()+0.5).tointeger().tostring()
    if(binaryRound(add(whole,unitScale(nearest,scale,true)))==v)block=nearest
    local source=forward?block:unitScale(block,"100",true)
    local dot=source.find("."),minutes=dot==null?source:source.slice(0,dot)
    local seconds=forward?unitScale(sub(block,minutes),"60",false):sub(block,basic(minutes,"*","100"))
    if(!forward && (minutes.tointeger()>=60 || !sign(sub(seconds,"60"))))throw "Invalid input"
    local result=binaryRound(add(whole,unitScale(minutes,forward?"100":"60",true)))
    result=binaryRound(add(result,unitScale(seconds,forward?"10000":"3600",true)))
    return sign(a)?negate(result):result
}
