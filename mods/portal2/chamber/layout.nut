// Development only. Decode the actual sprite runs, including grouped digits.
dofile(".build-tools/portal2/chamber/runtime.nut")
if(vargv[0]=="--controls" || vargv[0]=="--collections" || vargv[0]=="--pickers" || vargv[0]=="--graph-options" ||
   vargv[0]=="--awards" || vargv[0]=="--editors"){
    // Collect the real clickable boxes, independently of sprite positions.
    dofile("mods/source1/pointer.nut")
    dofile("mods/portal2/input.nut")
    function put(i,key,frame,px,py,z,scale,tint,opacity=255){}
    function hideSlot(i){}
    if(vargv[0]=="--graph-options"){
        activate("graphing")
        press("graph_options")
        draw()
        foreach(box in targets){
            local id=box[0]
            if(!starts(id,"graph_bound_") && id!="graph_angle" && id!="graph_thickness" && id!="graph_theme")continue
            print(id+" "+box[1]+" "+box[2]+" "+box[3]+" "+box[4]+"\n")
            y=(box[2]+box[4])/2
            foreach(edge in [box[1],box[3]-1]){
                x=edge
                if(hitTest()!=box)throw "Missed "+id+" at "+x
            }
        }
        return
    }
    if(vargv[0]=="--editors"){
        for(local i=1;i<vargv.len();i++){
            sessions={}
            activate("standard")
            foreach(id in split(vargv[i]," "))press(id)
            foreach(action in ["","editor_clear","editor_save","editor_digit_2"]){
                if(action!="")press(action)
                draw()
                if(page!="editor" || used>=slotCount)throw "Missing editor for "+vargv[i]
                print(entryTitle+"\t"+entryError)
                foreach(b in targets){
                    print("\t"+b[0]+" "+b[1]+" "+b[2]+" "+b[3]+" "+b[4])
                    foreach(edge in [1,3]){
                        x=b[edge]-(edge==3?1:0);y=b[edge+1]-(edge==3?1:0)
                        if(hitTest()!=b)throw "Missed "+b[0]+" at "+x+" "+y
                    }
                }
                print("\n")
                // The gap between 7 and 8 should not change or close the entry.
                local saved=entry,error=entryError
                x=targets[0][3]+1;y=targets[0][2]+5
                if(hitTest()!=null)throw "Overlapping keypad buttons"
                clickAt()
                if(page!="editor" || entry!=saved || entryError!=error)throw "Editor lost a pending entry"
            }
            press("editor_close")
            if(page=="editor")throw "Cancel did not close the editor"
        }
        return
    }
    if(vargv[0]=="--awards"){
        // The full replay checks glyphs and sprite limits. Record just
        // the row separators and controls for every pixel of travel here.
        function label(...){}
        separators <- []
        function put(i,key,frame,px,py,z,scale,tint,opacity=255){
            if(key==shapes["1872x1"] && z==0.16)separators.append(py)
        }
        activate("standard")
        foreach(id in ["standard_key_17","standard_key_19","standard_key_18","standard_key_23",
            "navigation","mode_settings","settings_achievements","settings_back","navigation","mode_achievements"])press(id)
        foreach(actions in [[],["award_set_1"],["award_filter_Unlocked"],
            ["award_filter_Locked","award_set_1","award_set_8"],
            ["award_filter_All","award_set_1","award_set_2","award_set_3","award_set_4","award_set_5","award_set_6","award_set_7"]]){
            foreach(id in actions)press(id)
            awardTop=0
            do{
                separators=[]
                draw()
                print(awardTop.tostring())
                foreach(b in targets)if(starts(b[0],"award_set_")){
                    print("\t"+b[0]+" "+b[1]+" "+b[2]+" "+b[3]+" "+b[4])
                    foreach(edge in [1,3]){
                        x=b[edge]-(edge==3?1:0);y=b[edge+1]-(edge==3?1:0)
                        if(hitTest()!=b)throw "Header boundary missed "+b[0]+" at "+awardTop
                    }
                }
                foreach(top in separators)print("\t"+top)
                print("\n")
            }while(++awardTop<=awardLimit)
        }
        return
    }
    if(vargv[0]=="--pickers"){
        function logOptions(actions,offset){
            optionOffset=offset
            targets=[]
            used=0
            drawPicker()
            print(actions+"\t"+offset)
            foreach(b in targets){
                if(b[0]=="dismiss" || b.len()>6)continue
                print("\t"+b[0]+" "+b[1]+" "+b[2]+" "+b[3]+" "+b[4])
            }
            print("\n")
        }
        local pairs=[["settings","settings_language","ENGZZ"],["settings","settings_theme","DARKZZ"]]
        foreach(name,rows in units){
            foreach(id in ["unit_from","unit_to"])pairs.append([name,id,name=="currency"?"USDZZ":""])
        }
        foreach(pair in pairs){
            activate(pair[0])
            press(pair[1])
            local actions="navigation mode_"+mode+" "+pair[1]
            logOptions(actions,0)
            if(scrollingChoices()){
                local end=choiceLimit()
                local step=picker=="themes"?4:1
                for(local pos=step;pos<=end;pos+=step){
                    if(step==4 || pos<=42 || pos>end-42 || pos%173==0)logOptions(actions,pos)
                }
            }
            if(pair[2].len()){
                local search=["picker_search_toggle"]
                for(local i=0;i<pair[2].len();i++)search.append("picker_letter_"+pair[2].slice(i,i+1))
                search.extend(["picker_backspace","picker_reset","picker_search_toggle"])
                foreach(id in search){
                    press(id)
                    actions+=" "+id
                    logOptions(actions,0)
                    if(picker=="themes" && keyboard){
                        local last=choiceLimit()
                        for(local pos=4;pos<=last;pos+=4)
                            if(last<32 || pos%128==0 || pos==last)logOptions(actions,pos)
                    }
                }
            }
            press("dismiss")
        }
        return
    }
    if(vargv[0]=="--collections"){
        activate("standard")
        for(local i=0;i<16;i++){
            s.memory.append("1")
            record(i+" + 1",(i+1).tostring())
        }
        foreach(tab in ["history","memory"]){
            s.tab=tab
            for(local offset=0;offset<=collectionLimit();offset++){
                s.offset=offset
                draw()
                print(tab+"\t"+offset)
                foreach(b in targets)if(starts(b[0],"collection_item_") || starts(b[0],"memory_"))
                    print("\t"+b[0]+" "+b[1]+" "+b[2]+" "+b[3]+" "+b[4])
                print("\n")
            }
        }
        return
    }
    foreach(index,opt in locales[language][6]){
        language=opt[0]
        print(index+"\t"+locales[language][0])
        activate("settings")
        foreach(state in [true,false]){
            repeatEquals=state
            showAwards=!state
            draw()
            foreach(b in targets)if(b[0]=="settings_repeat" || b[0]=="settings_achievements"){
                print("\t"+b[0]+" "+b[1]+" "+b[3])
                x=b[3]-1;y=b[2]+1
                if(hitTest()!=b)throw "Unclickable switch label in "+locales[language][0]
                movePointer()
            }
        }
        activate("standard")
        draw()
        foreach(b in targets)if(b[0]=="collection_history" || b[0]=="collection_memory")
            print("\t"+b[0]+" "+b[1]+" "+b[3])
        activate("date")
        s.shiftDate=true;s.baseDate="20240103"
        draw()
        foreach(b in targets)if(b[0]=="date_edit_baseDate" || b[0]=="date_mode_add" || b[0]=="date_mode_subtract")
            print("\t"+b[0]+" "+b[1]+" "+b[3])
        foreach(view in ["scientific","programmer","graphing"]){
            activate(view)
            draw()
            foreach(b in targets)if(b[0] in locales[language][10]){
                print("\t"+b[0]+" "+b[1]+" "+b[3])
                y=(b[2]+b[4])/2
                foreach(edge in [b[1],b[3]-1]){
                    x=edge
                    if(x<0 || x>=1920 || hitTest()!=b)throw "Unreachable "+b[0]+" in "+locales[language][0]
                    movePointer()
                    if(hoverEnd<=used || hoverEnd>=slotCount)throw "Missing toolbar highlight"
                }
            }
        }
        print("\n")
    }
    return
}
if(vargv[0]=="--dates"){
    // Recover groups of digits in the actual order passed to drawRuns.
    activate("date")
    foreach(index,opt in locales[language][6]){
        language=opt[0]
        local cal=locales[language][5]
        if(!cal.rtl && cal.system=="gregory")continue
        local digits={}
        foreach(i,id in cal.digits)digits[id]<-i
        foreach(i,id in cal.counts)digits[id]<-i
        local numbers=function(runs){
            local text="",inNumber=false
            foreach(id in runs){
                if(!(id in digits)){inNumber=false;continue}
                if(text!="" && !inNumber)text+=" "
                text+=digits[id]
                inNumber=true
            }
            return text
        }
        s.a="20240103";s.b="20261020";s.baseDate=s.a
        s.years="1";s.months="2";s.days="13"
        foreach(kind in ["difference","add","subtract"]){
            s.shiftDate=kind!="difference";s.subtract=kind=="subtract"
            s.history.clear()
            rememberDate()
            local entry=s.history[0][3]
            local result=s.shiftDate?dateRuns(withoutHyphens(dateAnswer()),"result"):durationRuns(dateAnswer(true))
            print(index+"\t"+locales[language][0]+"\t"+kind+"\t"+numbers(dateRuns(s.a,"long"))+
                "\t"+numbers(result)+"\t"+numbers(entry[0])+"\t"+numbers(entry[1])+"\n")
        }
    }
    return
}
local letters={}
foreach(c,g in glyphMap.type)letters["type:"+g[0]]<-c
foreach(c,g in textGroups.type)letters[g[2]+":"+g[0]]<-c
fillAnalysis(analyzeFormula(vargv[0],"RAD"))
layoutAnalysis()
local top=154
foreach(i,line in analysisLines){
    if(i)top+=line.gap
    print(top+"\t"+line.width+"\t")
    foreach(j,part in line.parts){
        if(j)print(" ")
        local end=0.0
        foreach(g in part[0][1]){
            local word=letters[g[2]+":"+g[0]]
            if(g[1]>end+0.05)print(" ")
            print(word)
            local glyph=g[2]=="type"?glyphMap.type[word]:textGroups.type[word]
            end=g[1]+glyph[1]
        }
    }
    print("\n")
    top+=line.height
}
