function Precache(context)
end

function Activate()
    local mode = GameRules:GetGameModeEntity()
    GameRules:SetCustomGameTeamMaxPlayers(DOTA_TEAM_GOODGUYS, 1)
    GameRules:SetCustomGameTeamMaxPlayers(DOTA_TEAM_BADGUYS, 0)
    -- Arcade has a separate auto-start countdown after the lobby is accepted.
    GameRules:EnableCustomGameSetupAutoLaunch(true)
    GameRules:SetCustomGameSetupAutoLaunchDelay(0)
    GameRules:SetCustomGameSetupTimeout(0)
    ListenToGameEvent("game_rules_state_change", function()
        local state = GameRules:State_Get()
        if state == DOTA_GAMERULES_STATE_CUSTOM_GAME_SETUP then
            GameRules:FinishCustomGameSetup()
        elseif state == DOTA_GAMERULES_STATE_PRE_GAME then
            -- End the pregame music cue once the client has entered the map.
            mode:SetContextThink("CalculatorSilence", function()
                EmitGlobalSound("DOTAMusic.StopPrehorn")
                StopGlobalSound("valve_dota_001.music.ui_hero_select")
                StopGlobalSound("valve_dota_001.music.countdown")
                StopGlobalSound("DOTAMusic.MainLoop")
                return nil
            end, 1)
        end
    end, nil)

    GameRules:SetHeroSelectionTime(0)
    GameRules:SetStrategyTime(0)
    GameRules:SetShowcaseTime(0)
    -- Keep the calculator interactive without starting the match soundtrack.
    GameRules:SetPreGameTime(7 * 24 * 60 * 60)
    GameRules:SetStartingGold(0)
    GameRules:SetGoldPerTick(0)
    GameRules:SetCreepSpawningEnabled(false)
    -- Keep audio changes inside this custom game.
    GameRules:SetCustomGameAllowBattleMusic(false)
    GameRules:SetCustomGameAllowHeroPickMusic(false)
    GameRules:SetCustomGameAllowMusicAtGameStart(false)
    mode:SetAnnouncerDisabled(true)
    mode:SetAnnouncerGameModeAnnounceDisabled(true)
    mode:SetKillingSpreeAnnouncerDisabled(true)
    mode:SetCustomGameForceHero("npc_dota_hero_target_dummy")
    mode:SetDaynightCycleDisabled(true)
    mode:SetExecuteOrderFilter(function() return false end, mode)

    ListenToGameEvent("player_chat", function(event)
        local player = PlayerResource:GetPlayer(event.playerid)
        if player and event.text:match("^[!/]") then
            CustomGameEventManager:Send_ServerToPlayer(player, "calculator_command", { text = event.text })
        end
    end, nil)
    print("Roselt Calculator game initialized")
end
