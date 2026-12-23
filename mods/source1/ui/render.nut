// Shared drawing coordinates are pixels in a 1920 × 1080 viewport.
used <- 0
targets <- []
hover <- null
hoverMemory <- -1
hoverEnd <- 0
white <- "255 255 255"
ink <- "244 244 245"
dim <- "176 179 187"
accent <- "83 181 235"
paper <- "32 33 38"
function layer(key,frame,px,py,z,scale,tint,opacity=255){
    if(used>=slotCount)return
    put(used++,key,frame,px,py,z,scale,tint,opacity)
}
// Each height occupies bandWidth consecutive frames in bake/resources.py.
function inlineBand(px,py,w,h,tint,z,opacity=255){
    local start=bandFrames[h]
    for(local i=0;i<w;i+=bandWidth){
        local size=w-i>bandWidth?bandWidth:w-i
        layer("inline",start+size-1,px+i,py,z,z,tint,opacity)
    }
}
function rect(px,py,w,h,tint,z,opacity=255){
    local key=w+"x"+h
    if(!(key in shapes))return
    local factor=key=="1920x1080"?30:key=="1520x1026"?38:key=="288x1026"?18:1
    local shape=shapes[key]
    if(shape in strips){
        local step=strips[shape]
        for(local y0=0;y0<h;y0+=step)
            layer(shape,y0==0?0:y0+step>=h?2:1,px,py+y0,z,z,tint,opacity)
        return
    }
    if(shape in keyShapes)keyLayer(shape,themes[theme][5],px,py,z,tint,opacity)
    else if(key=="1920x1080")layer(shape,-1,px-2,py-2,z,z*(factor+0.125),tint,opacity)
    else layer(shape,-1,px,py,z,z*factor,tint,opacity)
}
function outline(px,py,w,h,tint,z,opacity=255){
    local name=shapes[w+"x"+h]
    if(name in keyShapes){
        keyLayer(name,themes[theme][5]+2,px,py,z,tint,opacity)
        return
    }
    if(name in fieldEdges){
        local field=fieldEdges[name]
        layer("edge"+name,-1,px-1,py-field[1],z,z*field[0],tint,opacity)
        return
    }
    if(!(name in edgeSides)){
        layer("edge"+name,-1,px,py,z,z,tint,opacity)
        return
    }
    layer("edge"+name,0,px,py,z,z,tint,opacity)
    layer("edge"+name,1,px,py+h-16,z,z,tint,opacity)
    layer(edgeSides[name],-1,px,py+16,z,z,tint,opacity)
    layer(edgeSides[name],-1,px+w-1,py+16,z,z,tint,opacity)
}
function keyLayer(shape,frame,px,py,z,color,opacity,highlight=false){
    local m=keyShapes[shape]
    frame=m[2][frame]
    if(highlight)put(slotCount+1,shape,frame,px-1,py-1+m[1],z,z*m[0],color,opacity)
    else layer(shape,frame,px-1,py-1+m[1],z,z*m[0],color,opacity)
}
function keySurface(px,py,w,h,style,z){
    local fill=themes[theme][4][style], shape=shapes[w+"x"+h]
    local index=themes[theme][5]
    keyLayer(shape,fill[5],px,py,z,fill[0],fill[3])
    if(fill[0]!=fill[1])keyLayer(shape,index+1,px,py,z-0.003,fill[1],fill[4])
    local light=theme==lightTheme
    keyLayer(shape,index+2,px,py,z-0.006,light?"0 0 0":white,light?18:6)
}
function icon(px,py,key,size,z){
    layer("icons",icons[key],px,py,z,z*size/40,ink)
}
function textShape(str,name,grouped,limit=0.0,narrowSpaces=false){
    local font=glyphMap[name],glyphs=[],advance=0.0
    local groups=grouped && name in textGroups?textGroups[name]:null
    local wordEnd=0,clipped=false
    for(local i=0;i<str.len();){
        local c=str[i]&255, len=c<128?1:c<224?2:c<240?3:4
        if(groups!=null){
            if(i+3<=str.len() && str[i+2]==46 && str.slice(i,i+3) in groups)len=3
            else if(i+2<=str.len() && (str[i+1]==46 || c==40) && str.slice(i,i+2) in groups)len=2
            else if(c>=48 && c<=57){
                if(c<=49 && i+4<=str.len() && str.slice(i,i+4) in groups)len=4
                else if(i+1<str.len() && str[i+1]>=48 && str[i+1]<=57)len=2
            }else if(i>=wordEnd && ((c>=65 && c<=90) || (c>=97 && c<=122))){
                wordEnd=i+1
                while(wordEnd<str.len()){
                    local a=str[wordEnd]
                    if((a<65 || a>90) && (a<97 || a>122))break
                    wordEnd++
                }
                if(wordEnd>i+1 && str.slice(i,wordEnd) in groups)len=wordEnd-i
            }
        }
        if(i+len>str.len())break
        local letter=str.slice(i,i+len)
        local g=groups!=null && letter in groups?groups[letter]:letter in font?font[letter]:glyphMap.type["?"]
        // Packed digit groups and English words save sprites. At the
        // clipping edge use individual glyphs so the last group can fit
        // partially, without splitting a UTF-8 character.
        if(limit>0 && g.len()>2 && c<128 && advance+g[1]+font["…"][1]>limit){
            len=1
            letter=str.slice(i,i+1)
            g=font[letter]
        }
        i+=len
        if(limit>0 && advance+g[1]>limit){
            local dots=font["…"]
            while(glyphs.len() && advance+dots[1]>limit)advance=glyphs.pop()[1]
            glyphs.append([dots[0],advance,name])
            advance+=dots[1]
            clipped=true
            break
        }
        if(letter!=" ")glyphs.append([g[0],advance,g.len()>2?g[2]:name])
        // In Selawik a narrow no-break space advances half a space.
        advance+=narrowSpaces && letter==" "?g[1]*0.5:g[1]
    }
    return [advance,glyphs,clipped]
}
// Never squeeze an entire three-QWORD operation into a few vertical pixels.
// Only shorten the drawing. Recall always uses the full stored number.
function collectionShape(text,name,size,width,compact){
    return textShape(text,name,compact,width.tofloat()/size)
}
// Offset from the center of each shared HUD line to its text baseline.
baselines <- {[1100]=4,[1200]=4,[1300]=5,[1400]=5,[1500]=6,[1520]=6,[1536]=6,[1540]=6,
    [1600]=6,[1700]=6,[1800]=7,[1900]=7,[1980]=8,[2000]=8,[2200]=8,[2600]=10,
    [2800]=11,[3000]=12,[4500]=18,[9100]=34,[10400]=38.5}
// The readout is top aligned. Other labels at the same size use their
// own center-relative baseline.
foreach(size,top in readoutBaselines)if(!(size in baselines))baselines[size]<-top-0.006*size
function readoutSize(advance,width){
    local measured=floor(advance*45+0.5)
    return measured>width?floor(450.0*width/measured)*0.1:45.0
}
function label(px,cy,value,size,width,align="left",color=null,z=0.124,weight=400,opacity=255,compact=false){
    if(value==null || value=="")return
    local large=size>=45
    local name=large?(weight>=600?"heavy":"big"):(weight>=600?"bold":"type")
    local shape=typeof value=="array"?value:textShape(value.tostring(),name,compact)
    local advance=shape[0]
    if(advance==0)return
    local readout=large && size==45 && advance*45>width
    if(readout)size=readoutSize(advance,width)
    else if(advance*size>width)size=width/advance
    if(align=="right" && !shape[2])px+=width-advance*size
    if(align=="center")px+=(width-advance*size)*0.5
    local factor=z*size/(large?96.0:32.0)
    local fontSize=(size*100+0.5).tointeger()
    local table=fontSize in hudFonts?hudFonts[fontSize]:null
    local baseline=table?floor(cy+baselines[fontSize]+0.5):0
    if(readout && fontSize in readoutBaselines)
        baseline=floor(cy-0.6*size+readoutBaselines[fontSize]+0.5)
    if(color==null)color=ink
    foreach(g in shape[1]){
        local left=px+g[1]*size
        if(table && g[2] in table && g[0] in table[g[2]]){
            // Snap each absolute position once, keeping the full advance
            // for the next glyph, even in long columns of grouped digits.
            local cut=table[g[2]][g[0]],q=floor(left*4+0.5).tointeger()
            layer(cut[0],cut[1]+(q&3),(q>>2)+cut[2],baseline+cut[3],z,z*cut[4],color,opacity)
        }else layer(g[2],g[0],left-0.125*size,cy-size*0.74,z,factor,color,opacity)
    }
}
function target(id,px,py,w,h,depth=0.145){
    targets.append([id,px,py,px+w,py+h,depth])
}
// Store thumb geometry on its hit targets. A modal that replaces the
// targets also removes access to the scrollbars underneath it.
function scrollTrack(kind,px,py,height,content,position,last,prev,next,z,step=1){
    if(last<=0)return
    local span=height-24
    local thumb=floor(span*height.tofloat()/content+0.5).tointeger()
    if(thumb<18)thumb=18
    if(thumb>span-12)thumb=span-12
    local travel=span-thumb
    local top=py+12+floor(travel*position.tofloat()/last+0.5).tointeger()
    local color="156 160 170"
    layer("scroll",130,px-1,py+4,z,z,color,128)
    layer("scroll",131,px-1,py+height-8,z,z,color,128)
    layer("scroll",128,px,top,z,z,color,128)
    local end=top+thumb-3
    for(local at=top+3;at<end;at+=128){
        layer("scroll",end-at>=128?127:end-at-1,px,at,z,z,color,128)
    }
    layer("scroll",129,px,end,z,z,color,128)
    local track={kind=kind,top=top,size=thumb,travel=travel,position=position,last=last,step=step}
    local split=top+thumb/2
    target(prev,px-4,py,14,split-py,z-0.01)
    targets.top().append(track)
    target(next,px-4,split,14,py+height-split,z-0.01)
    targets.top().append(track)
}
function hitTest(){
    local best=null
    foreach(r in targets){
        if(x>=r[1] && x<r[3] && y>=r[2] && y<r[4] && (best==null || r[5]<=best[5]))best=r
    }
    return best
}
function movePointer(){
    // Keep the same orientation and hotspot, even at the scrollbar.
    // The last seven pixels reveal the tip marker as the tail clips.
    local edge=x-1912>y-1072?x-1912:y-1072
    local frame=edge<=0?0:(edge>=7?7:(edge+0.5).tointeger())
    put(slotCount,"pointer",frame,x-9,y-9,0.035,0.035,white)
    local row=hitTest()
    local memory=memoryRowAtPointer()
    if(hover==row && memory==hoverMemory)return
    hover=row
    hoverMemory=memory
    // Transient row actions and a variable-width highlight share the
    // free tail of the sprite pool. Don't repaint the keypad on motion.
    local first=used
    if(memory>=0)showMemoryActions(memory)
    local light=theme==lightTheme,tint=light?"0 0 0":white,opacity=light?15:12
    local custom=false
    if(row!=null){
        local id=row[0]
        if(starts(id,"award_set_")){
            // Keep the full hover behind the clip, even for a partly
            // visible header with a shortened hit target.
            local top=row[2]==152?row[4]-70:row[2]
            local factor=(row[3]-row[1])/1870.0
            layer(shapes["1870x70"],-1,row[1],top,row[5],row[5]*factor,tint,opacity)
            custom=true
        }
        if(starts(id,"scroll_option_")){
            choiceBand(row[1],row[2],row[3]-row[1],row[4]-row[2],picker=="language"?40:30,tint,row[5],opacity)
            custom=true
        }
        if(id in locales[language][10] || id=="settings_repeat" || id=="settings_achievements" || id=="collection_history" || id=="collection_memory" || id=="date_mode_add" ||
           id=="date_mode_subtract" || id=="date_edit_from" || id=="date_edit_to" || id=="date_edit_baseDate"){
            inlineBand(row[1],row[2],row[3]-row[1],row[4]-row[2],tint,row[5],opacity)
            custom=true
        }
    }
    for(local i=used;i<hoverEnd;i++)hideSlot(i)
    hoverEnd=used
    used=first
    if(row!=null && !custom){
        local key=(row[3]-row[1])+"x"+(row[4]-row[2])
        if(row[0]!="graph_options_background" && row[0]!="calendar_background" &&
            row[0]!="value_from" && row[0]!="value_to" &&
            key in shapes && row[3]-row[1]<1900 && row[4]-row[2]<400){
            local shape=shapes[key]
            if(shape in keyShapes)keyLayer(shape,themes[theme][5],row[1],row[2],row[5],tint,opacity,true)
            else put(slotCount+1,shape,-1,row[1],row[2],row[5],row[5],tint,opacity)
            return
        }
    }
    hideSlot(slotCount+1)
}
function button(id,px,py,w,h,value,selected=false,sz=16,overlay=true){
    // Only popup controls belong in front of the modal shade at 0.09.
    target(id,px,py,w,h,overlay?0.064:0.145)
    rect(px,py,w,h,selected?accent:palette()[8],overlay?0.07:0.16)
    label(px+4,py+h*0.5,value,sz,w-8,"center",selected?paper:ink,overlay?0.055:0.12)
}
