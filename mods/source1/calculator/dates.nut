function leap(year){return year%4==0 && (year%100!=0 || year%400==0)}
function yearStart(year){
    local n=year-1
    return n*365+n/4-n/100+n/400
}
function months(year){return [31,leap(year)?29:28,31,30,31,30,31,31,30,31,30,31]}
function dateDays(input){
    if(input.len()!=8)throw "Enter YYYYMMDD"
    local yy=input.slice(0,4).tointeger(), mm=input.slice(4,6).tointeger(), dd=input.slice(6).tointeger()
    local lengths=months(yy)
    if(yy<1 || mm<1 || mm>12 || dd<1 || dd>lengths[mm-1])throw "Invalid date"
    local days=yearStart(yy)+dd
    for(local i=0;i<mm-1;i++)days+=lengths[i]
    return days
}
function dateString(days){
    if(days<1 || days>yearStart(10000))throw "Out of range"
    local year=1+days/366
    while(yearStart(year)>=days)year--
    while(yearStart(year+1)<days)year++
    days-=yearStart(year)
    local spans=months(year), m=0
    while(days>spans[m]){days-=spans[m];m++}
    return format("%04d-%02d-%02d",year,m+1,days)
}
monthNames <- ["January","February","March","April","May","June","July","August","September","October","November","December"]
dayNames <- ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"]
calendarMonth <- 0
calendarField <- "a"
editField <- ""
entry <- ""
entryTitle <- ""
entryError <- ""

function compactDate(d){return withoutHyphens(dateString(d))}
function withoutHyphens(v){
    return v.slice(0,4)+v.slice(5,7)+v.slice(8)
}
function monthIndex(raw){return (raw.slice(0,4).tointeger()-1)*12+raw.slice(4,6).tointeger()-1}
// Same date parts as the shared formatter. Only the display changes, so
// the calendar controls, shifts and duration calculations keep ISO dates.
function calendarParts(raw,cal){
    local m=monthIndex(raw),year=m/12+1
    if(cal.system=="persian"){
        local n=dateDays(raw)-yearStart(year)-1
        if(n<cal.starts[year]){
            year--
            n+=leap(year)?366:365
        }
        n-=cal.starts[year]
        return [year-621,n<186?n/31:6+(n-186)/30,1+(n<186?n%31:(n-186)%30)]
    }
    if(cal.system=="buddhist"){
        // The Buddhist formatter follows Julian dates before 1582-10-15.
        if(raw<"15821015"){
            local days=dateDays(raw)+1
            year=(4*days+3)/1461+1
            local day=days-(year-1)*1461/4+1,lengths=months(year),i=0
            if(year%4==0)lengths[1]=29
            while(day>lengths[i]){day-=lengths[i];i++}
            return [year+543,i,day]
        }
        year+=543
    }
    return [year,m%12,raw.slice(6).tointeger()]
}
function atMonth(index,day=1){
    if(index<0 || index>=119988)throw "Out of range"
    local year=index/12+1, month=index%12, last=months(year)[month]
    return dateDays(format("%04d%02d%02d",year,month+1,day>last?last:day))
}
function shifted(d,delta){
    local raw=compactDate(d)
    return atMonth(monthIndex(raw)+delta,raw.slice(6).tointeger())
}
function asDate(raw,full=false){
    local m=monthIndex(raw), day=raw.slice(6)
    local prefix=full?dayNames[dateDays(raw)%7]+", ":""
    return prefix+monthNames[m%12]+" "+day+(full?" ":", ")+(m/12+1)
}
function plural(n,unit){return n+" "+unit+(n==1?"":"s")}
function duration(yy,mm,ww,dd){
    local result=""
    foreach(i,n in [yy,mm,ww,dd]){
        if(n>0)result+=(result==""?"":", ")+plural(n,["year","month","week","day"][i])
    }
    return result==""?"0 days":result
}
function dateAnswer(parts=false){
    if(s.shiftDate){
        local d=dateDays(s.baseDate),yy=s.years.tointeger()*12,mm=s.months.tointeger(),dd=s.days.tointeger()
        return dateString(s.subtract?shifted(shifted(d-dd,-mm),-yy):shifted(shifted(d,yy),mm)+dd)
    }
    local a=dateDays(s.a),b=dateDays(s.b)
    if(a>b){local tmp=a;a=b;b=tmp}
    if(a==b)return "Same dates"
    local end=monthIndex(compactDate(b)),start=monthIndex(compactDate(a))
    local yy=end/12-start/12
    if(shifted(a,yy*12)>b)yy--
    local anchor=shifted(a,yy*12), mm=end-monthIndex(compactDate(anchor))
    if(shifted(anchor,mm)>b)mm--
    local days=b-shifted(anchor,mm)
    return parts?[yy,mm,days/7,days%7]:duration(yy,mm,days/7,days%7)
}
function dateResult(){
    local raw=dateAnswer()
    return s.shiftDate?asDate(withoutHyphens(raw),true):raw
}
function historyDate(raw){
    local name=monthNames[monthIndex(raw)%12]
    return name.slice(0,3)+" "+raw.slice(6)+", "+raw.slice(0,4).tointeger()
}
function rememberDate(){
    local title="Difference between "+historyDate(s.a)+" and "+historyDate(s.b)
    if(s.shiftDate)title=(s.subtract?"Subtract ":"Add ")+duration(s.years.tointeger(),s.months.tointeger(),0,s.days.tointeger())+(s.subtract?" from ":" to ")+historyDate(s.baseDate)
    try{
        local saved={}
        foreach(k in ["a","b","baseDate","years","months","days","shiftDate","subtract"])saved[k]<-s[k]
        local n=abs(dateDays(s.a)-dateDays(s.b))
        local translated=null
        if(locales[language][0]!="en")
            translated=dateHistoryRuns(saved,s.shiftDate?withoutHyphens(dateAnswer()):dateAnswer(true))
        record(title,dateResult()+(!s.shiftDate && n>=7?" ("+plural(n,"day")+")":""),saved,translated)
    }catch(e){s.error=e}
}
function editNumber(field,title,value){
    editField=field;entryTitle=title;entry=value;entryError="";page="editor"
}
function dateKey(id){
    if(id=="date_mode_toggle"){s.panel=s.panel==""?"date_modes":"";page=modePage();return}
    if(starts(id,"date_edit_")){
        local field=id.slice(10)
        editField=field=="from"?"a":field=="to"?"b":field
        if(editField=="a" || editField=="b" || editField=="baseDate"){
            calendarField=editField;calendarMonth=monthIndex(s[editField]);page="calendar"
        }else editNumber(editField,field.slice(0,1).toupper()+field.slice(1),s[editField])
        return
    }
    if(id=="date_mode_shift" || id=="date_mode_difference")s.shiftDate=id=="date_mode_shift"
    else if(id=="date_mode_add" || id=="date_mode_subtract")s.subtract=id=="date_mode_subtract"
    else return
    s.panel=""
    page=mode
    rememberDate()
}
function cellDate(i){
    local d=atMonth(calendarMonth)
    return d-d%7+i
}
function calendarKey(id){
    if(id=="calendar_prev"){if(calendarMonth>0)calendarMonth--;return}
    if(id=="calendar_next"){if(calendarMonth<119987)calendarMonth++;return}
    if(id=="calendar_enter_date" || id=="calendar_today"){
        local today=id=="calendar_today"
        editNumber(today?"today":editField,(today?"Set today":editField=="b"?"To":"From")+" (YYYYMMDD)",today?referenceDate:s[editField])
        return
    }
    if(starts(id,"calendar_cell_")){
        local day=cellDate(id.slice(14).tointeger())
        if(day<1 || day>yearStart(10000))return
        s[editField]=compactDate(day)
        rememberDate()
    }
    page=modePage()
}
function editorKey(id){
    entryError=""
    if(id=="editor_clear")entry=""
    else if(id=="editor_erase"){if(entry.len())entry=cut(entry)}
    else if(id=="editor_close")page=modePage()
    else if(starts(id,"editor_digit_") && entry.len()<16){
        local digit=id.slice(13)
        if(digit=="minus")entry=sign(entry)?mag(entry):"-"+entry
        else if(digit=="decimal"){if(entry.find(".")==null)entry+="."}
        else if(digit.len()==1 && digit>="0" && digit<="9")entry+=digit
    }else if(id=="editor_save"){
        try{
            if(mode=="graphing"){saveBound(editField,entry);page=modePage();return}
            local full=editField=="a" || editField=="b" || editField=="baseDate" || editField=="today"
            if(entry=="" || sign(entry) || entry.find(".")!=null || (!full && entry.len()>4))throw full?"Enter a valid date as YYYYMMDD.":"Enter a whole number from 0 to 9999."
            if(full){
                try{dateDays(entry)}catch(err){throw "Enter a valid date as YYYYMMDD."}
            }
            if(editField=="today"){referenceDate=entry;editField=calendarField}
            s[editField]=full?entry:strip(entry)
            page=modePage()
            rememberDate()
        }catch(e){entryError=e.tostring()}
    }
}
