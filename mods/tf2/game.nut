function prepare(p){
    if(p.GetTeam()<2){
        p.ForceChangeTeam(2,true)
        p.SetPlayerClass(1)
        p.ForceRespawn()
    }
}
function buttons(p){return NetProps.GetPropInt(p,"m_nButtons")}
