// Build the visible rows from the same sets and artwork as the other mods.
// Only draw the current viewport so even all 100 awards fit the sprite pool.
function scrollAwards(delta){
    awardTop=clamp(awardTop+delta*78,awardLimit).tointeger()
}
function awardKey(id){
    if(id=="award_prev" || id=="award_next")scrollAwards(id=="award_next"?11:-11)
    else if(starts(id,"award_filter_")){
        awardFilter=id.slice(13)
        awardTop=0
    }else if(starts(id,"award_set_")){
        local group=id.slice(10).tointeger()
        if(group in awardOpen)delete awardOpen[group]
        else awardOpen[group]<-true
    }
}
function awardMeter(px,py,width,value,total){
    rect(px,py,width,4,"136 136 136",0.145,85)
    local percent=floor(100.0*value/total+0.5)
    local fill=floor(width*percent/100+0.5).tointeger()
    if(fill>0)inlineBand(px,py,fill,4,awardColor(),0.13)
}
function awardColor(){return theme==lightTheme?"15 108 189":"83 181 235"}
function drawAwardOverview(count,total){
    // Keep everything in the fixed header in front of the scrolling rows.
    local z=0.098
    target("settings_back",14,10,36,36)
    icon(24,20,"back",17,z)
    label(60,28,"Achievements",19.8,900,"left",ink,z,600)
    label(24,86,count+" of "+total+" unlocked",15.36,184,"left",ink,z,600)
    rect(208,83,1688,6,"136 136 136",0.107,85)
    local fill=floor(1688*count.tofloat()/total+0.5).tointeger(),l=208
    foreach(width in [1024,512,256,128,64,32]){
        if(fill<width)continue
        layer(width==32?"awardFill":"awardFill"+width,width==32?31:-1,l,83,z,z,awardColor())
        l+=width;fill-=width
    }
    if(fill>0)layer("awardFill",fill-1,l,83,z,z,awardColor())
    foreach(i,name in awardTabs){
        local left=24+140*i
        target("award_filter_"+name,left,108,136,36,0.102)
        if(name==awardFilter){
            rect(left,108,136,36,palette()[9],0.107)
            outline(left,108,136,36,accent,0.104)
        }
        label(left,126,name+"  "+[total,count,total-count][i],15,136,"center",ink,z)
    }
}
function clipAwardEdges(){
    // Sprites have no scissor rectangle. Cover a maximum of one row
    // outside the list and put the tabs in front of this layer.
    local shell=themes[theme][2],z=0.112
    if(shell!=""){
        layer(shell+"Top",-1,0,74,z,z*1.5,white)
        layer(shell+"Bottom",-1,0,1056,z,z*1.5,white)
    }else{
        for(local t=72;t<152;t+=8)layer("galleryMask",-1,24,t,z,z*2,paper)
        for(local t=1056;t<1080;t+=8)layer("galleryMask",-1,24,t,z,z*2,paper)
    }
}
function drawAwardCard(top,height,scale){
    local color=palette()[16],opacity=themes[theme][8].panelOpacity
    local border=theme==lightTheme?"0 0 0":white,alpha=theme==lightTheme?18:14
    if(height==72 && awardLimit==0){
        rect(24,top,1872,72,color,0.18,opacity)
        outline(24,top,1872,72,border,0.17,alpha)
        return
    }
    local end=top+height,edge="edge"+shapes["1872x72"]
    if(top+16>152){
        layer("awardEnds",0,24,top,0.18,0.18*scale,color,opacity)
        layer(edge,0,24,top,0.17,0.17*scale,border,alpha)
    }
    if(end-16<1056){
        layer("awardEnds",1,24,end-16,0.18,0.18*scale,color,opacity)
        layer(edge,1,24,end-16,0.17,0.17*scale,border,alpha)
    }
    local pos=top+16>152?top+16:152,remaining=(end-16<1056?end-16:1056)-pos
    for(local i=0;i<remaining;i+=64){
        local frame=remaining-i>=64?63:remaining-i-1
        layer("awardSide",frame,24,pos+i,0.17,0.17,border,alpha)
        layer("awardSide",frame,awardLimit?1885:1895,pos+i,0.17,0.17,border,alpha)
    }
    foreach(step in [16,8,4,2,1]){
        local shape=shapes["1872x"+step]
        while(remaining>=step){
            layer(shape,-1,24,pos,0.18,0.18*scale,color,opacity)
            pos+=step;remaining-=step
        }
    }
}
function drawAwardItem(id,top,gutter){
    local item=awardItems[id],done=id in earned,secret=item.secret && !done
    layer(shapes["1872x1"],-1,25,top,0.16,0.16*(1870-gutter)/1872.0,"136 136 136",51)
    // The separator takes the first pixel of the 78px row. Center the
    // artwork in the remaining 77px and align the 48 texel centres.
    if(secret){
        rect(43,top+16,48,48,"136 136 136",0.16,51)
        label(43,top+40,"?",24,48,"center",dim,0.12)
    }
    else layer("awards",id-1+(done?0:awardItems.len()-1),43,top+16,0.12,0.12*47/48,white,done?255:171)
    label(105,top+29,secret?"Secret achievement":item.name,15.36,1500,"left",ink,0.12,600)
    label(105,top+51,secret?"Unlock to reveal the details.":item.description,14,1500,"left",dim,0.12)
    local partial=item.goal>1 && !done,value=awardAmount(item.key)
    local status=done?"✓ Unlocked":partial?value+" / "+item.goal:"Locked"
    // Leave 18px inside the card border, as on the left of the artwork.
    local right=1895-gutter-18
    label(right-136,top+(partial?35:39.5),status,14,136,"center",done?ink:dim,0.12)
    if(partial)awardMeter(right-136,top+48,136,value,item.goal)
}
function drawAwardHeader(group,done,top,gutter){
    local start=top+1<152?152:top+1,end=top+71>1056?1056:top+71
    if(start>=end)return
    target("award_set_"+group.id,25,start,1870-gutter,end-start)
    icon(43,top+28,awardIcons[group.id-1],17,0.12)
    label(74,top+36,group.name,15.36,1380,"left",ink,0.12,600)
    label(1519-gutter,top+36,done+" / "+group.members.len(),14,160,"right",dim,0.12)
    awardMeter(1697-gutter,top+34,144,done,group.members.len())
    label(1856-gutter,top+36,group.id in awardOpen?"⌃":"⌄",16,24,"center",dim,0.12)
}
function drawAchievements(){
    local count=earned.len(),groups=[],content=0
    drawAwardOverview(count,awardItems.len()-1)
    foreach(group in awardSets){
        local items=[],done=0
        foreach(id in group.members){
            local unlocked=id in earned
            if(unlocked)done++
            if(awardFilter=="All" || (awardFilter=="Unlocked")==unlocked)items.append(id)
        }
        if(!items.len())continue
        if(!(group.id in awardOpen))items=[]
        groups.append([group,done,items])
        content+=80+78*items.len()
    }
    if(!groups.len())label(24,164,count?"All achievements unlocked!":"Complete your first calculation to get started.",14,1872,"left",dim,0.12)
    awardLimit=content>904?content-904:0
    scrollAwards(0)
    local top=152-awardTop,gutter=awardLimit?10:0,scale=(1872-gutter)/1872.0
    foreach(row in groups){
        if(top>=1056)break
        local height=72+78*row[2].len()
        if(top+height>152){
            drawAwardCard(top,height,scale)
            drawAwardHeader(row[0],row[1],top,gutter)
            foreach(i,id in row[2]){
                local y0=top+71+i*78
                if(y0>=1056)break
                if(y0+78>152)drawAwardItem(id,y0,gutter)
            }
        }
        top+=height+8
    }
    if(awardLimit)clipAwardEdges()
    scrollTrack("awards",1889,152,904,content,awardTop,awardLimit,"award_prev","award_next",0.105)
}
