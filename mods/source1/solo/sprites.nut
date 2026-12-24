// Multiplayer Source rounds the transmitted scale down in 1/4 unit
// steps. Project each texture at the distance for its actual scale.
pool <- {}
function slot(i){
    if(!(i in pool))pool[i]<-[find("rc_slot"+i),"",-2,-1,"",null,null,null]
    return pool[i]
}
function hideSlot(i){
    local a=slot(i)
    if(a[7]!=null)a[0].SetOrigin(Vector(-80,0,9000))
    a[7]=null
}
function put(i,key,frame,px,py,z,scale,tint,opacity=255){
    local a=slot(i), o=a[0]
    if(a[1]!=key){
        o.SetModel("sprites/roselt_map/"+key+".vmt")
        a[1]=key;a[2]=-2
    }
    if(a[2]!=frame){
        NetProps.SetPropFloat(o,"m_flFrame",frame<0?0.0:frame+0.5)
        a[2]=frame
    }
    local ratio=scale/z
    local units=floor(scale*120+0.5)
    if(units<1)units=1
    if(units>255)units=255
    local depth=units*0.25/ratio
    if(a[3]!=units){
        NetProps.SetPropFloat(o,"m_flSpriteScale",units*0.25+0.01)
        a[3]=units
    }
    local color=tint+" "+opacity
    if(a[4]!=color){
        // L4D2 multiplies rendercolor alpha by sprite brightness. Keep
        // the color opaque so both games apply opacity exactly once.
        o.__KeyValueFromString("rendercolor",tint+" 255")
        NetProps.SetPropInt(o,"m_nBrightness",opacity)
        a[4]=color
    }
    if(a[5]!=px || a[6]!=py || a[7]!=depth){
        o.SetOrigin(Vector(720*depth,(960-px)*depth,9000+(540-py)*depth))
        a[5]=px;a[6]=py;a[7]=depth
    }
}
