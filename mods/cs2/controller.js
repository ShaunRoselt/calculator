import { Console, CSMoveType, CustomHudLayout, Instance } from 'cs_script/point_script';
import { click, command, createSession, show } from '../panorama/controller.js';

const sessions = new Map();
const activeHud = () => {
  const layout = Instance.FindEntitiesByName('calculator_hud')[0];
  return layout instanceof CustomHudLayout ? layout : undefined;
};

function lockMovement(session, pawn) {
  if (!pawn?.IsAlive()) return;
  const moveType = pawn.GetMoveType();
  if (moveType === CSMoveType.NONE) return;
  session.movementLock = { pawn, moveType };
  pawn.SetMoveType(CSMoveType.NONE);
}

function unlockMovement(session) {
  if (!session.movementLock) return;
  const { pawn, moveType } = session.movementLock;
  session.movementLock = null;
  if (pawn.IsValid() && pawn.IsAlive() && pawn.GetMoveType() === CSMoveType.NONE) {
    pawn.SetMoveType(moveType);
  }
}

let saved = {};
try {
  const data = JSON.parse(Instance.GetSaveData() || '{}');
  if (data && typeof data === 'object' && !Array.isArray(data)) saved = data;
} catch (error) {
  Console.Log('Roselt Calculator save read error: ' + error);
}

function save(session) {
  const record = JSON.stringify({ storage: [...session.storage] });
  if (saved[session.key] === record) return;
  saved[session.key] = record;
  try {
    Instance.SetSaveData(JSON.stringify(saved));
  } catch (error) {
    Console.Log('Roselt Calculator save write error: ' + error);
  }
}

function open(player) {
  if (!player || player.IsBot()) return;
  const slot = player.GetPlayerSlot();
  const hud = activeHud();
  if (!hud) return;
  let session = sessions.get(slot);
  if (!session) {
    const key = 'player:' + player.GetPlayerName();
    let record;
    try { record = JSON.parse(saved[key]); } catch { record = {}; }
    const cache = new Map();
    const change = (key, value, apply) => {
      if (cache.get(key) === value) return;
      apply(value);
      cache.set(key, value);
    };
    const port = {
      cls: (id, name, value) => change(id + ':' + name, value,
        (flag) => hud.SetHasClassForPlayer(slot, id, name, flag)),
      text: (id, value) => change(id + ':text', String(value),
        (text) => hud.SetDialogVariableStringForPlayer(slot, id, 'text', text)),
      capture(value) {
        hud.SetInputCaptureEnabled(slot, value);
        if (value) lockMovement(session, player.GetPlayerPawn());
        else unlockMovement(session);
      },
    };
    session = createSession(port, record);
    session.key = key;
    sessions.set(slot, session);
    Console.Log('Roselt Calculator HUD ready for ' + player.GetPlayerName());
  }
  show(session);
}

Instance.OnActivate(() => {
  for (const [name, value] of Object.entries({
    mp_team_intro_time: 0, mp_ignore_round_win_conditions: 1, mp_freezetime: 0,
    bot_quota: 0, mp_warmup_pausetimer: 1, mp_autoteambalance: 0,
  })) Console.SetConvar(name, value);
  Console.Log('Roselt Calculator map initialized');
  for (const player of Instance.GetAllPlayerControllers()) open(player);
});

Instance.OnPlayerActivate(({ player }) => {
  if (!player.IsBot()) player.JoinTeam(2);
  open(player);
});
Instance.OnPlayerReset(({ player: pawn }) => {
  const session = sessions.get(pawn.GetPlayerController()?.GetPlayerSlot());
  if (session?.open) lockMovement(session, pawn);
});
Instance.OnPlayerDisconnect(({ playerSlot }) => sessions.delete(playerSlot));
Instance.OnPlayerChat(({ player, text }) => {
  if (player.IsBot()) return;
  const slot = player.GetPlayerSlot();
  if (!sessions.has(slot) && /^[!/](calculator$|calc$|plot\s)/i.test(text.trim())) open(player);
  const session = sessions.get(slot);
  if (!session) return;
  command(session, text);
  save(session);
});

Instance.OnCustomHudClicked(({ player, layout, buttonId }) => {
  const session = sessions.get(player.GetPlayerSlot());
  if (layout !== activeHud() || !session?.open) return;
  click(session, buttonId);
  save(session);
});
