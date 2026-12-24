// Draw in the predicted viewmodel's local coordinates. In a 16:9 viewport
// a point at depth 720 projects one world unit to one 1080p pixel.
// Keep every plane in the same BSP leaf, ordered back to front by depth.
pool <- {}
pendingFrames <- []
settleAt <- 0.0
function slot(i){
    if(!(i in pool))pool[i]<-[find("rc_slot"+i),"",-1,-1,"",-1,-1,-1,false]
    return pool[i]
}
// Rapid frame changes on the same env_sprite can leave the client showing
// an intermediate glyph. Resend just the latest visible frame once motion
// settles. Bound the work per tick even after a long drag through a list.
function settleFrames(){
    if(!pendingFrames.len() || Time()<settleAt)return
    for(local i=0;i<128 && pendingFrames.len();i++){
        local item=pendingFrames.pop(), obj=item[0], frame=item[2], z=item[7]
        item[8]=false
        if(z<0 || frame<0)continue
        // Send a distinct value within the same sprite frame. Rewriting
        // the identical value can leave a previous currency code visible.
        obj.__KeyValueFromString("frame",(frame+0.75).tostring())
        obj.SetOrigin(Vector(-80,0,0))
        obj.SetOrigin(Vector(720*z,(960-item[5])*z,(540-item[6])*z))
    }
}
function hideSlot(i){
    local item=slot(i)
    if(item[7]!=-1)item[0].SetOrigin(Vector(-80,0,0))
    item[7]=-1
}
function put(i,key,frame,px,py,z,scale,tint,opacity=255){
    // The older TWTM client adds weapon sway to the viewmodel. Project the
    // same pixels farther away so a turn moves the HUD by at most a pixel.
    local depth=timeMachine?5.45+0.35*z:0.015+0.14*z
    scale*=depth/z;z=depth
    local cache=slot(i), obj=cache[0]
    if(cache[1]!=key){
        obj.SetModel("sprites/roselt_map/"+key+".vmt")
        cache[1]=key
        cache[2]=-2
    }
    if(cache[2]!=frame){
        if(i<slotCount && frame>=0){
            if(!cache[8]){pendingFrames.append(cache);cache[8]=true}
            settleAt=Time()+0.12
        }
        obj.__KeyValueFromString("frame",frame<0?"0":(frame+0.5).tostring())
        // Portal 2 does not replicate a frame-only KeyValue edit on a still sprite.
        // Dirty the transform in the same tick, even for a fixed-position digit.
        if(cache[7]!=-1){obj.SetOrigin(Vector(-80,0,0));cache[7]=-1}
        cache[2]=frame
    }
    if(cache[3]!=scale){
        EntFireByHandle(obj,"SetScale",scale.tostring(),0,null,null)
        cache[3]=scale
    }
    local color=tint+" "+opacity
    if(cache[4]!=color){
        obj.__KeyValueFromString("rendercolor",color)
        cache[4]=color
    }
    if(cache[5]!=px || cache[6]!=py || cache[7]!=z){
        obj.SetOrigin(Vector(720*z,(960-px)*z,(540-py)*z))
        cache[5]=px;cache[6]=py;cache[7]=z
    }
}
