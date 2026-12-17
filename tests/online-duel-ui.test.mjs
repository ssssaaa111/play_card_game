import test from "node:test";
import assert from "node:assert/strict";
import { onlineDisplayCard, onlineCard, onlineCardActions, onlineHandActionView, onlineTurnActionSummary, onlineTurnControlView, selectOnlineCard, onlineSelectionModel, onlineBoardState, onlineInteractionView, onlineIdentityView, onlineSeriesView, onlineCardDetailView, onlineAttackIntent, onlineResponseBattleView, onlineGameResultView, onlineRematchView, onlineActionReceipt, latestOnlineActionReceipt, onlineEventSound, onlineActionCue, onlineActionPresentation, onlineChainResolutionCue, onlineReconnectBrief, onlineEventTimeline, onlineSpectatorActionSummary, onlineConnectionView, onlineResponseTimerView, onlineTurnTimerView, onlineTrapResponseChoice } from "../src/online-duel-ui.js";
import { DuelRoom } from "../server/duel-room.js";
import { createOnlineDuelState } from "../server/online-duel-state.js";
import { chooseOnlineCard, onlineBattlePreview, onlineAttackDecisionView } from "../src/online-duel-ui.js";

const monster = (id) => ({ id, templateId: "iron-guardian", name: id, type: "monster", atk: 900, def: 2100 });
function snapshot() {
  const player = () => ({ hand: [], monsterZone: Array(5).fill(null), spellTrapZone: Array(5).fill(null), grave: [], banished: [] });
  return { status: "playing", revision: 3, viewerSeatId: "p1", opponentSeatId: "p2", turn: { playerId: "p1", phase: "main" }, players: { p1: player(), p2: player() }, legalActions: { actions: {} } };
}

test("compact attack decisions handle 2P direct attacks and unique targets without changing the view", () => {
  const view = snapshot();
  view.viewerSeatId = "p2";
  view.opponentSeatId = "p1";
  view.turn = { playerId: "p2", phase: "battle" };
  view.players.p1.lp = 1000;
  view.players.p2.lp = 3000;
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p2.monsterZone[2] = { ...monster("attacker"), tempAtk: 500 };
  view.legalActions.actions.declareAttack = [{ type: "DECLARE_ATTACK", attackerCardId: "attacker" }];
  const project = () => onlineAttackDecisionView(view, onlineSelectionModel(view, selectOnlineCard(view, "attacker", "DECLARE_ATTACK")));
  const before = structuredClone(view);
  assert.equal(project().source.stat, "ATK 1400");
  assert.equal(project().source.slot, "我方第 3 格");
  assert.equal(project().target.name, "星野");
  assert.equal(project().summary, "预计造成 1400 伤害");
  assert.equal(project().lp, "对手 LP 1000 → 0");
  assert.deepEqual(project().candidates, []);
  assert.deepEqual(view, before);
  view.players.p1.monsterZone[4] = { ...monster("target"), mode: "defense", def: 1200 };
  view.legalActions.actions.declareAttack[0].targetCardId = "target";
  assert.equal(project().target.name, "target", "the sole legal target is selected automatically");
  assert.equal(project().summary, "预计无 LP 伤害");
  assert.equal(project().lp, "对手 LP 1000 → 1000");
  assert.equal(project().result, "击破目标");
  assert.equal(onlineAttackDecisionView(view, null), null);
  view.viewerRole = "spectator";
  assert.equal(project(), null);
});

test("viewer identity keeps two tabs visually tied to their own reserved seats", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  assert.deepEqual(onlineIdentityView(view), {
    name: "星野", seatId: "p1", seatNumber: "1P", seatRole: "房主", opponentName: "月见"
  });
  view.viewerSeatId = "p2";
  view.opponentSeatId = "p1";
  assert.deepEqual(onlineIdentityView(view), {
    name: "月见", seatId: "p2", seatNumber: "2P", seatRole: "挑战者", opponentName: "星野"
  });

  view.viewerRole = "spectator";
  assert.deepEqual(onlineIdentityView(view), {
    name: "公共观战", seatId: "spectator", seatNumber: "LIVE", seatRole: "只读席位", opponentName: ""
  });
});

test("online action guidance counts playable hand cards and attack-ready monsters for either seat", () => {
  const view = snapshot();
  view.legalActions.can = { endTurn: true };
  view.players.p1.hand = [
    { ...monster("hand:monster"), type: "monster" },
    { id: "hand:spell", name: "双向星芒", type: "spell" }
  ];
  view.players.p1.monsterZone[0] = { ...monster("field:p1"), mode: "attack", used: false };
  view.players.p2.monsterZone[0] = { ...monster("field:p2-a") };
  view.players.p2.monsterZone[1] = { ...monster("field:p2-b") };
  view.legalActions.actions = {
    summon: [{ type: "SUMMON_MONSTER", cardId: "hand:monster", index: 1 }],
    spell: [
      { type: "ACTIVATE_SPELL", cardId: "hand:spell", targetCardId: "field:p2-a" },
      { type: "ACTIVATE_SPELL", cardId: "hand:spell", targetCardId: "field:p2-b" }
    ]
  };

  assert.deepEqual(onlineHandActionView(view, "hand:monster"), {
    ok: true,
    ruleOk: true,
    label: "召唤",
    reason: "双击使用推荐落点，单击可自行选择位置。",
    target: { count: 0, scope: "" },
    actionTypes: ["SUMMON_MONSTER"]
  });
  assert.equal(onlineHandActionView(view, "hand:spell").reason, "单击后从 2 个合法目标中选择。");
  assert.deepEqual(onlineTurnActionSummary(view), {
    handCardIds: ["hand:monster", "hand:spell"],
    attackCardIds: ["field:p1"],
    total: 3,
    label: "3 可行动",
    detail: "2 张手牌 · 1 只怪兽可发起攻击"
  });
  assert.deepEqual(onlineTurnControlView(view), {
    actionCount: 3,
    attackCount: 1,
    requiresEndTurnConfirmation: true,
    battle: {
      label: "进入战斗 · 1 可攻击",
      title: "进入战斗阶段，1 只怪兽可以攻击"
    },
    endTurn: {
      confirming: false,
      label: "结束回合 · 3 未行动",
      title: "仍有 2 张手牌 · 1 只怪兽可发起攻击；点击后需再次确认结束回合"
    }
  });
  assert.equal(onlineTurnControlView(view, { endTurnArmed: true }).endTurn.label, "确认结束 · 放弃 3 项");

  view.viewerSeatId = "p2";
  view.opponentSeatId = "p1";
  view.turn.playerId = "p2";
  view.players.p2.hand = [{ id: "hand:p2", name: "挑战者手牌", type: "trap" }];
  view.players.p2.monsterZone[0] = { ...monster("field:p2"), mode: "attack", used: false };
  view.players.p2.monsterZone[1] = null;
  view.legalActions.actions = { trap: [{ type: "SET_TRAP", cardId: "hand:p2", index: 2 }] };
  assert.deepEqual(onlineTurnActionSummary(view), {
    handCardIds: ["hand:p2"],
    attackCardIds: ["field:p2"],
    total: 2,
    label: "2 可行动",
    detail: "1 张手牌 · 1 只怪兽可发起攻击"
  });
});

test("online series score stays viewer-relative across rematches", () => {
  const view = snapshot();
  view.duelNumber = 3;
  view.series = { completed: 2, draws: 1, wins: { p1: 1, p2: 0 } };
  assert.deepEqual(onlineSeriesView(view), {
    duelNumber: 3,
    selfWins: 1,
    rivalWins: 0,
    draws: 1,
    completed: 2,
    score: "1 : 0",
    detail: "已完成 2 局 · 1 场平局"
  });
  view.viewerSeatId = "p2";
  view.opponentSeatId = "p1";
  assert.equal(onlineSeriesView(view).score, "0 : 1");
});

test("online connection panels distinguish local recovery from an opponent pause", () => {
  const view = snapshot();
  view.seats = [
    { seatId: "p1", name: "星野", connected: true, reconnectDeadlineAt: null },
    { seatId: "p2", name: "月见", connected: false, reconnectDeadlineAt: 30_000 }
  ];
  assert.deepEqual(onlineConnectionView(view, { now: 18_400 }), {
    kind: "opponent", kicker: "OPPONENT OFFLINE · 12S", title: "等待月见重连",
    summary: "服务器正在为对手保留席位；倒计时结束仍未恢复连接，你将赢得本局。",
    status: "重连保护剩余 12 秒", showActions: false, deadlineAt: 30_000, seconds: 12
  });
  const self = onlineConnectionView(view, { transportState: "reconnecting", reconnectAttempt: 2 });
  assert.equal(self.kind, "self");
  assert.equal(self.title, "正在恢复连接");
  assert.equal(self.status, "第 2 次重连中…");
  view.seats[1].connected = true;
  assert.equal(onlineConnectionView(view), null);
});

test("online response timer explains automatic passing and frozen disconnect time", () => {
  const base = {
    viewerSeatId: "p2",
    machine: {
      responseWindow: { playerId: "p2" },
      pendingAttack: { declarationEventId: 42 }
    },
    responseTimer: { declarationEventId: 42, deadlineAt: 25_000, remainingMs: null, paused: false }
  };
  assert.deepEqual(onlineResponseTimerView(base, 18_400), {
    declarationEventId: 42,
    paused: false,
    seconds: 7,
    ownResponse: true,
    label: "剩余 7 秒 · 到时自动放弃响应"
  });
  const waiting = { ...base, viewerSeatId: "p1" };
  assert.equal(onlineResponseTimerView(waiting, 24_001).label, "等待对手响应 · 1 秒后自动结算");
  const paused = { ...base, responseTimer: { declarationEventId: 42, deadlineAt: null, remainingMs: 6_000, paused: true } };
  assert.deepEqual(onlineResponseTimerView(paused, 99_000), {
    declarationEventId: 42,
    paused: true,
    seconds: 6,
    ownResponse: true,
    label: "响应计时已冻结 · 剩余 6 秒"
  });
  assert.equal(onlineResponseTimerView({ ...base, responseTimer: { ...base.responseTimer, declarationEventId: 41 } }, 18_400), null);

  const summon = {
    viewerSeatId: "p1",
    machine: { responseWindow: { playerId: "p1", prompt: "summon", triggerEventId: 73 }, pendingAttack: null },
    summonResponse: { triggerEventId: 73, eventName: "summon", candidates: [{ index: 0, cardId: "trap:1" }] },
    responseTimer: { declarationEventId: 73, deadlineAt: 30_000, remainingMs: null, paused: false }
  };
  assert.equal(onlineResponseTimerView(summon, 25_200).label, "剩余 5 秒 · 到时自动放弃响应");
});

test("summon responses reuse the trap picker with the public summoned monster context", () => {
  const view = snapshot();
  view.roomCode = "SUM234";
  view.machine = { responseWindow: { playerId: "p1", prompt: "summon", triggerEventId: 73 }, pendingAttack: null };
  view.players.p1.spellTrapZone[0] = { id: "trap:1", templateId: "summon-flare", name: "召雷陷阵", type: "trap", trigger: "summonBurn", text: "对手召唤时造成 400 点伤害" };
  view.players.p2.monsterZone[0] = { ...monster("summoned:1"), templateId: "ember-drake", name: "余烬飞龙" };
  view.summonResponse = { triggerEventId: 73, eventName: "summon", summonedCardId: "summoned:1", summonedPlayerId: "p2", candidates: [{ index: 0, cardId: "trap:1" }] };

  const choice = onlineTrapResponseChoice(view);
  assert.equal(choice.eventName, "summon");
  assert.equal(choice.responseKind, "summon");
  assert.equal(choice.declarationEventId, 73);
  assert.equal(choice.selectedIndex, 0);
  assert.equal(choice.details.context.summoned.name, "余烬飞龙");
});

test("chain responses reuse the picker while preserving the public CL1 card", () => {
  const view = snapshot();
  view.roomCode = "CL1234";
  view.machine = {
    responseWindow: { playerId: "p1", prompt: "summon", triggerEventId: 81 },
    pendingAttack: null,
    chainLength: 1,
    chain: [{
      linkId: 1,
      playerId: "p2",
      cardId: "summon-trap",
      committed: true,
      card: { id: "summon-trap", templateId: "summon-flare", name: "召雷陷阵", type: "trap", trigger: "summonBurn" }
    }]
  };
  view.players.p1.spellTrapZone[0] = { id: "chain-trap", templateId: "chain-nullifier", name: "断链裁决", type: "trap", trigger: "chainNegate", text: "无效上一段陷阱效果" };
  view.chainResponse = { triggerEventId: 81, eventName: "chain", targetCardId: "summon-trap", targetPlayerId: "p2", chainLength: 1, candidates: [{ index: 0, cardId: "chain-trap" }] };
  view.responseTimer = { declarationEventId: 81, deadlineAt: 40_000, remainingMs: null, paused: false };

  const choice = onlineTrapResponseChoice(view);
  assert.equal(choice.eventName, "chain");
  assert.equal(choice.responseKind, "chain");
  assert.equal(choice.declarationEventId, 81);
  assert.equal(choice.selectedIndex, 0);
  assert.equal(choice.details.context.targetEffectId, "summon-trap");
  assert.equal(onlineResponseTimerView(view, 35_200).label, "剩余 5 秒 · 到时自动放弃响应");
});

test("online whole-turn clock stays viewer-relative and exposes pause and danger states", () => {
  const view = snapshot();
  view.turnTimer = { playerId: "p1", deadlineAt: 100_000, remainingMs: null, durationMs: 90_000, paused: false };
  assert.deepEqual(onlineTurnTimerView(view, 18_400), {
    playerId: "p1",
    paused: false,
    seconds: 82,
    clock: "1:22",
    ownTurn: true,
    spectator: false,
    danger: false,
    label: "1:22 · 你的回合"
  });
  assert.equal(onlineTurnTimerView(view, 85_001).danger, true);
  view.viewerSeatId = "p2";
  view.opponentSeatId = "p1";
  assert.equal(onlineTurnTimerView(view, 90_500).label, "0:10 · 对手回合");
  view.viewerRole = "spectator";
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  assert.equal(onlineTurnTimerView(view, 90_500).label, "0:10 · 星野的回合");
  assert.equal(onlineTurnTimerView(view, 90_500).spectator, true);
  view.viewerRole = "player";
  view.turnTimer = { ...view.turnTimer, deadlineAt: null, remainingMs: 8_400, paused: true };
  assert.equal(onlineTurnTimerView(view, 999_000).label, "0:09 · 回合计时已暂停");
  view.status = "finished";
  assert.equal(onlineTurnTimerView(view), null);
});

test("online card details expose effect copy and current public values", () => {
  assert.deepEqual(onlineCardDetailView({
    name: "星轨枪兵", type: "monster", text: "风属性前线怪兽。", atk: 1800, tempAtk: 200, def: 1000, element: "wind", stars: 4
  }), {
    name: "星轨枪兵", typeLabel: "怪兽", effectText: "风属性前线怪兽。",
    rows: [["攻击力", "2000"], ["守备力", "1000"], ["属性", "风"], ["星级", "4 星"]]
  });
  assert.deepEqual(onlineCardDetailView({ name: "星魂共鸣", type: "spell", text: "最高怪兽强化。", rarity: "R", archetype: "连携" }).rows,
    [["类型", "魔法"], ["稀有度", "R"], ["流派", "连携"]]);
});

test("pending attack responses expose a compact public battle comparison", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.monsterZone[0] = { ...monster("attacker:1"), name: "日冕骑士", atk: 1700, def: 1200, mode: "attack" };
  view.players.p2.monsterZone[0] = { ...monster("target:1"), name: "铁壁守卫", mode: "defense" };
  view.players.p2.lp = 4000;
  view.machine = { pendingAttack: { playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", targetCardId: "target:1", direct: false, declarationEventId: 23 } };

  assert.deepEqual(onlineResponseBattleView(view), {
    declarationEventId: 23,
    direct: false,
    tone: "guard",
    badge: "守备反击",
    attackerName: "日冕骑士",
    attackerStat: "ATK 1700",
    targetName: "铁壁守卫",
    targetStat: "DEF 2100",
    summary: "攻击方承受 400 点守备力差值伤害；双方怪兽保留，目标会产生战斗损耗。",
    summaryLabel: "若不发动陷阱"
  });

  view.machine.pendingAttack = { playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", targetCardId: null, direct: true, declarationEventId: 24 };
  assert.deepEqual(onlineResponseBattleView(view), {
    declarationEventId: 24,
    direct: true,
    tone: "danger",
    badge: "直击",
    attackerName: "日冕骑士",
    attackerStat: "ATK 1700",
    targetName: "月见的生命值",
    targetStat: "LP 4000",
    summary: "预计造成 1700 点生命值伤害。",
    summaryLabel: "若不发动陷阱"
  });
});

test("online game results are viewer-relative and include the final life totals", () => {
  const view = snapshot();
  view.roomCode = "STAR42";
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.lp = 900;
  view.players.p2.lp = 0;
  view.gameOver = { winnerId: "p1", loserIds: ["p2"], reason: "lp-zero", triggerEventId: 88 };
  assert.deepEqual(onlineGameResultView(view), {
    key: "STAR42:88",
    tone: "victory",
    kicker: "DUEL VICTORY",
    title: "决斗胜利",
    summary: "月见的生命值归零，你赢得了本局决斗。",
    selfName: "星野",
    selfLp: 900,
    rivalName: "月见",
    rivalLp: 0
  });

  view.viewerSeatId = "p2";
  view.opponentSeatId = "p1";
  assert.deepEqual(onlineGameResultView(view), {
    key: "STAR42:88",
    tone: "defeat",
    kicker: "DUEL DEFEAT",
    title: "决斗败北",
    summary: "你的生命值归零，星野赢得了本局决斗。",
    selfName: "月见",
    selfLp: 0,
    rivalName: "星野",
    rivalLp: 900
  });

  view.viewerRole = "spectator";
  view.viewerSeatId = "p1";
  view.opponentSeatId = "p2";
  assert.deepEqual(onlineGameResultView(view), {
    key: "STAR42:88",
    tone: "complete",
    kicker: "DUEL COMPLETE",
    title: "星野获胜",
    summary: "星野赢得了本局决斗。",
    selfName: "星野",
    selfLp: 900,
    rivalName: "月见",
    rivalLp: 0
  });
  assert.equal(onlineRematchView(view), null);
});

test("online surrender results explain who conceded without changing the final life totals", () => {
  const view = snapshot();
  view.roomCode = "STAR42";
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.lp = 4000;
  view.players.p2.lp = 4000;
  view.gameOver = { winnerId: "p1", loserIds: ["p2"], reason: "concede", triggerEventId: null };
  assert.equal(onlineGameResultView(view).summary, "月见选择认输，你赢得了本局决斗。");

  view.viewerSeatId = "p2";
  view.opponentSeatId = "p1";
  assert.equal(onlineGameResultView(view).summary, "你选择认输，星野赢得了本局决斗。");
});

test("online disconnect timeout results explain the automatic ruling", () => {
  const view = snapshot();
  view.roomCode = "STAR42";
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.lp = 4000;
  view.players.p2.lp = 4000;
  view.gameOver = { winnerId: "p1", loserIds: ["p2"], reason: "disconnect-timeout", triggerEventId: null };
  assert.equal(onlineGameResultView(view).summary, "月见未在时限内重连，你赢得了本局决斗。");

  view.viewerSeatId = "p2";
  view.opponentSeatId = "p1";
  assert.equal(onlineGameResultView(view).summary, "你未在时限内重连，星野赢得了本局决斗。");
});

test("online rematch copy reflects both players' confirmations and the next starter", () => {
  const view = snapshot();
  view.gameOver = { winnerId: "p1", loserIds: ["p2"], reason: "lp-zero" };
  view.duelNumber = 1;
  view.nextFirstPlayerId = "p2";
  view.seats = [
    { seatId: "p1", name: "星野", ready: false, connected: true },
    { seatId: "p2", name: "月见", ready: false, connected: true }
  ];
  assert.deepEqual(onlineRematchView(view), {
    selfReady: false,
    rivalReady: false,
    disabled: false,
    label: "再来一局",
    status: "双方确认后开始第 2 局，月见先手。"
  });

  view.seats[1].ready = true;
  assert.equal(onlineRematchView(view).label, "接受再战");
  assert.equal(onlineRematchView(view).status, "月见已发起再战，确认后立即开始第 2 局。");

  view.seats[0].ready = true;
  view.seats[1].ready = false;
  assert.equal(onlineRematchView(view).disabled, true);
  assert.equal(onlineRematchView(view).status, "你已接受再战，等待月见确认。");
});

test("public duel actions become concise viewer-relative receipts", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p2.grave = [{ id: "spell:1", name: "晨昏星界", type: "spell" }];
  view.recentEvents = [
    { id: 7, type: "PHASE_CHANGED", playerId: "p2" },
    { id: 8, type: "CARD_ACTIVATED", playerId: "p2", cardId: "spell:1" }
  ];
  assert.deepEqual(latestOnlineActionReceipt(view, 7), {
    id: 8, type: "CARD_ACTIVATED", actor: "opponent", text: "月见发动《晨昏星界》"
  });
  view.players.p1.monsterZone[0] = { ...monster("attacker:1"), name: "天岚突袭者" };
  view.recentEvents.push({ id: 9, type: "ATTACK_DECLARED", playerId: "p1", attackerCardId: "attacker:1", direct: true });
  assert.deepEqual(latestOnlineActionReceipt(view, 8), {
    id: 9, type: "ATTACK_DECLARED", actor: "self", text: "星野以《天岚突袭者》发起直接攻击"
  });
  view.recentEvents.push({ id: 10, type: "TURN_ENDED", playerId: "p1", reason: "online-turn-timeout", endedBy: "timeout" });
  assert.deepEqual(latestOnlineActionReceipt(view, 9), {
    id: 10, type: "TURN_ENDED", actor: "self", text: "星野回合超时，已自动结束"
  });
  assert.equal(onlineEventTimeline(view)[0].text, "星野回合超时，已自动结束");
});

test("online timeline turns public events into categorized inspectable entries", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.monsterZone[0] = { ...monster("attacker:1"), name: "日冕骑士" };
  view.players.p2.grave = [{ ...monster("target:1"), name: "铁壁守卫" }];
  view.recentEvents = [
    { id: 40, type: "TURN_STARTED", playerId: "p1" },
    { id: 41, type: "ATTACK_DECLARED", playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", targetCardId: "target:1" },
    { id: 42, type: "BATTLE_RESOLVED", playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", targetCardId: "target:1", declarationEventId: 41, outcome: { kind: "attackWin", finalDamage: 800, damagePlayerId: "p2", destroysTarget: true } }
  ];
  const timeline = onlineEventTimeline(view);
  assert.deepEqual(timeline.map((entry) => [entry.id, entry.category, entry.actor]), [
    [42, "battle", "self"], [41, "battle", "self"], [40, "turn", "self"]
  ]);
  assert.match(timeline[0].text, /日冕骑士.*铁壁守卫.*800/);
  assert.deepEqual(timeline[0].cardIds, ["attacker:1", "target:1"]);
  assert.equal(timeline[2].text, "星野的回合开始");
});

test("online timeline never exposes a concealed card reference", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.recentEvents = [{ id: 9, type: "TRAP_SET", playerId: "p2", index: 2 }];
  assert.deepEqual(onlineEventTimeline(view)[0].cardIds, []);
  assert.equal(onlineEventTimeline(view)[0].text, "月见盖放了 1 张陷阱");
});

test("spectator action summary keeps the latest public event visible without leaking hidden cards", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  assert.equal(onlineSpectatorActionSummary(view), null);

  view.recentEvents = [
    { id: 20, type: "TURN_STARTED", playerId: "p2" },
    { id: 21, type: "TRAP_SET", playerId: "p2", cardId: "hidden:trap:1", index: 2 }
  ];
  assert.deepEqual(onlineSpectatorActionSummary(view), {
    id: 21,
    label: "盖放",
    category: "effect",
    tone: "effect",
    text: "月见盖放了 1 张陷阱"
  });
  assert.doesNotMatch(onlineSpectatorActionSummary(view).text, /hidden|trap:1/);

  view.recentEvents.push({ id: 22, type: "PHASE_CHANGED", playerId: "p2", to: "battle" });
  assert.equal(onlineSpectatorActionSummary(view).text, "月见进入战斗阶段");
});

test("online timeline folds summon setup and battle internals into readable outcomes", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.monsterZone[0] = { ...monster("attacker:1"), name: "日冕骑士" };
  view.players.p2.grave = [{ ...monster("target:1"), name: "铁壁守卫" }];
  view.recentEvents = [
    { id: 10, type: "CARD_ACTIVATED", playerId: "p2", cardId: "target:1" },
    { id: 12, type: "MONSTER_SUMMONED", playerId: "p2", cardId: "target:1" },
    { id: 20, type: "ATTACK_DECLARED", playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", targetCardId: "target:1" },
    { id: 25, type: "DAMAGE_DEALT", playerId: "p2", sourceCardId: "attacker:1", amount: 800 },
    { id: 26, type: "CARD_DESTROYED", playerId: "p2", sourceCardId: "attacker:1", cardId: "target:1" },
    { id: 27, type: "BATTLE_RESOLVED", playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", targetCardId: "target:1", declarationEventId: 20, outcome: { kind: "attackWin", finalDamage: 800, damagePlayerId: "p2", destroysTarget: true } }
  ];
  const timeline = onlineEventTimeline(view);
  assert.deepEqual(timeline.map((entry) => entry.type), ["BATTLE_RESOLVED", "ATTACK_DECLARED", "MONSTER_SUMMONED"]);
  assert.match(timeline[0].text, /800 伤害/);
});

test("a summon receipt wins over the activation event from the same action batch", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p2.monsterZone[0] = { ...monster("summoned:1"), name: "余烁小卫" };
  view.recentEvents = [
    { id: 10, type: "CARD_ACTIVATED", playerId: "p2", cardId: "summoned:1" },
    { id: 11, type: "MONSTER_SUMMONED", playerId: "p2", cardId: "summoned:1", summonType: "normal" }
  ];

  assert.deepEqual(latestOnlineActionReceipt(view, 9), {
    id: 11, type: "MONSTER_SUMMONED", actor: "opponent", text: "月见召唤《余烁小卫》"
  });
});

test("monster mode changes use the engine event name and public card name", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.monsterZone[0] = { ...monster("guardian:1"), name: "守望铁卫" };

  assert.deepEqual(onlineActionReceipt(view, {
    id: 12, type: "MONSTER_MODE_CHANGED", playerId: "p1", cardId: "guardian:1", from: "attack", to: "defense"
  }), {
    id: 12, type: "MONSTER_MODE_CHANGED", actor: "self", text: "星野将《守望铁卫》切换为守备表示"
  });
});

test("action receipts do not expose names for cards absent from the public view", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];

  assert.deepEqual(onlineActionReceipt(view, {
    id: 13, type: "CARD_ACTIVATED", playerId: "p2", cardId: "hidden:trap:1"
  }), {
    id: 13, type: "CARD_ACTIVATED", actor: "opponent", text: "月见发动一张卡"
  });
});

test("battle receipts summarize damage and change tone for each viewer", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.monsterZone[0] = { ...monster("attacker:1"), name: "日冕骑士", atk: 1700 };
  view.recentEvents = [
    { id: 20, type: "ATTACK_DECLARED", playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", direct: true },
    { id: 21, type: "DAMAGE_DEALT", playerId: "p2", amount: 1200, requested: 1700, sourceCardId: "attacker:1" },
    { id: 22, type: "BATTLE_RESOLVED", playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", direct: true, declarationEventId: 20, outcome: {
      kind: "direct", finalDamage: 1700, damagePlayerId: "p2", destroysAttacker: false, destroysTarget: false
    } }
  ];

  assert.deepEqual(latestOnlineActionReceipt(view, 19), {
    id: 22,
    type: "BATTLE_RESOLVED",
    actor: "self",
    kind: "battle-result",
    tone: "success",
    result: "direct",
    damage: 1200,
    damagePlayerId: "p2",
    destroyedSeatIds: [],
    text: "《日冕骑士》直接命中月见 · 1200 伤害"
  });

  view.viewerSeatId = "p2";
  assert.equal(latestOnlineActionReceipt(view, 19).tone, "danger");
  assert.equal(latestOnlineActionReceipt(view, 19).actor, "opponent");
});

test("canceled attacks become a clear blocked battle result", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.monsterZone[0] = { ...monster("attacker:1"), name: "日冕骑士" };
  view.recentEvents = [
    { id: 30, type: "ATTACK_DECLARED", playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", direct: true },
    { id: 31, type: "ATTACK_CANCELED", playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", declarationEventId: 30, reason: "online-trap" }
  ];
  assert.deepEqual(latestOnlineActionReceipt(view, 29), {
    id: 31,
    type: "ATTACK_CANCELED",
    actor: "self",
    kind: "battle-result",
    tone: "blocked",
    result: "canceled",
    damagePlayerId: null,
    destroyedSeatIds: [],
    text: "《日冕骑士》的攻击被陷阱阻断"
  });
});

test("online event sounds distinguish summon, spell, attack and battle outcomes", () => {
  const view = snapshot();
  view.players.p1.monsterZone[0] = { ...monster("summoned:1"), stars: 4 };
  view.players.p1.grave.push({ id: "spell:1", templateId: "ember-bolt", type: "spell" });
  assert.equal(onlineEventSound(view, { type: "MONSTER_SUMMONED", cardId: "summoned:1" }), "summon");
  assert.equal(onlineEventSound(view, { type: "CARD_ACTIVATED", cardId: "spell:1" }), "spell");
  assert.equal(onlineEventSound(view, { type: "ATTACK_DECLARED" }), "attack-charge");
  assert.equal(onlineEventSound(view, { type: "BATTLE_RESOLVED", outcome: { kind: "direct" } }), "attack-direct");
  assert.equal(onlineEventSound(view, { type: "BATTLE_RESOLVED", outcome: { kind: "clash" } }), "attack-clash");
  assert.equal(onlineEventSound(view, { type: "ATTACK_CANCELED" }), "guard");
});

test("online action cues preserve attack direction and fold an immediate result into one visual beat", () => {
  const view = snapshot();
  view.players.p2.monsterZone[0] = { ...monster("attacker:2"), name: "暮影枪兵" };
  view.players.p1.monsterZone[1] = { ...monster("target:1"), name: "守望铁卫" };
  const events = [
    { id: 40, type: "ATTACK_DECLARED", playerId: "p2", rivalId: "p1", attackerCardId: "attacker:2", targetCardId: "target:1", direct: false },
    { id: 41, type: "DAMAGE_DEALT", playerId: "p1", amount: 250, sourceCardId: "attacker:2" },
    { id: 42, type: "BATTLE_RESOLVED", playerId: "p2", rivalId: "p1", attackerCardId: "attacker:2", targetCardId: "target:1", declarationEventId: 40, outcome: { kind: "attackWin", finalDamage: 300, damagePlayerId: "p1" } }
  ];
  assert.deepEqual(onlineActionCue(view, events), {
    id: 42,
    kind: "attack",
    actor: "ai",
    rival: "player",
    cardId: "attacker:2",
    targetCardId: "target:1",
    direct: false,
    label: "攻击宣言",
    resultType: "BATTLE_RESOLVED",
    outcome: { kind: "attackWin", finalDamage: 300, damagePlayerId: "p1" },
    damage: 250,
    damagePlayerId: "p1"
  });
});

test("multi-link chain cues replay every link in resolution order and explain negations", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.grave = [
    { id: "nullifier:1", templateId: "chain-nullifier", type: "trap", name: "断链裁决" },
    { id: "nullifier:2", templateId: "chain-nullifier", type: "trap", name: "断链裁决" }
  ];
  view.players.p2.grave = [
    { id: "mirror:1", templateId: "mirror-snare", type: "trap", name: "镜光反制" },
    { id: "nullifier:3", templateId: "chain-nullifier", type: "trap", name: "断链裁决" }
  ];
  view.players.p1.monsterZone[0] = { ...monster("attacker:1"), name: "日冕骑士", atk: 1700 };
  const events = [
    { id: 100, type: "CHAIN_LINK_RESOLVED", playerId: "p1", linkId: 4, cardId: "nullifier:2" },
    { id: 101, type: "EFFECT_SKIPPED", playerId: "p2", cardId: "nullifier:3", sourceCardId: "nullifier:2", reason: "negated" },
    { id: 102, type: "CHAIN_LINK_RESOLVED", playerId: "p2", linkId: 3, cardId: "nullifier:3", skipped: true },
    { id: 103, type: "CHAIN_LINK_RESOLVED", playerId: "p1", linkId: 2, cardId: "nullifier:1" },
    { id: 104, type: "EFFECT_SKIPPED", playerId: "p2", cardId: "mirror:1", sourceCardId: "nullifier:1", reason: "negated" },
    { id: 105, type: "CHAIN_LINK_RESOLVED", playerId: "p2", linkId: 1, cardId: "mirror:1", skipped: true },
    { id: 106, type: "CHAIN_RESOLVED", playerId: "p1" },
    { id: 107, type: "DAMAGE_DEALT", playerId: "p2", amount: 1700, sourceCardId: "attacker:1" },
    { id: 108, type: "BATTLE_RESOLVED", playerId: "p1", rivalId: "p2", attackerCardId: "attacker:1", direct: true, declarationEventId: 90, outcome: { kind: "direct", finalDamage: 1700, damagePlayerId: "p2" } }
  ];

  const cue = onlineChainResolutionCue(view, events);
  assert.equal(cue.kind, "chain");
  assert.equal(cue.resolutionOrder, "CL4 → CL3 → CL2 → CL1");
  assert.equal(cue.summary, "CL4、CL2 生效 · CL3、CL1 被无效");
  assert.equal(cue.outcome, "《日冕骑士》直接命中月见 · 1700 伤害");
  assert.equal(cue.duration, 3830);
  assert.equal(cue.followUp.kind, "impact");
  assert.equal(cue.followUp.cardId, "attacker:1");
  assert.equal(cue.followUp.damage, 1700);
  assert.equal(cue.followUp.damagePlayerId, "p2");
  assert.match(onlineActionPresentation(view, cue.followUp).result, /直接命中 · 1700/);
  assert.deepEqual(cue.links.map(({ chainIndex, actor, status, negatedByChainIndex }) => ({ chainIndex, actor, status, negatedByChainIndex })), [
    { chainIndex: 4, actor: "player", status: "resolved", negatedByChainIndex: null },
    { chainIndex: 3, actor: "ai", status: "negated", negatedByChainIndex: 4 },
    { chainIndex: 2, actor: "player", status: "resolved", negatedByChainIndex: null },
    { chainIndex: 1, actor: "ai", status: "negated", negatedByChainIndex: 2 }
  ]);
  assert.deepEqual(onlineActionCue(view, events), cue, "the chain replay must take priority over a generic trap cue");
});

test("single-trap resolution is brief and a blocked attack never gains phantom damage", () => {
  const view = snapshot();
  const events = [
    { id: 31, type: "CHAIN_LINK_RESOLVED", playerId: "p2", linkId: 1, cardId: "mirror:1" },
    { id: 32, type: "CHAIN_RESOLVED", playerId: "p2" },
    { id: 33, type: "ATTACK_CANCELED", playerId: "p1", attackerCardId: "knight:1", reason: "attackerMissing" }
  ];
  const cue = onlineChainResolutionCue(view, events);
  assert.equal(cue.duration, 1800);
  assert.ok(cue.resultDelay < cue.duration);
  assert.equal(cue.followUp.kind, "guard");
  assert.equal(cue.followUp.damage, 0);
  assert.match(onlineActionPresentation(view, cue.followUp).result, /阻断/);
  assert.equal(onlineChainResolutionCue(view, events.slice(0, 2)).followUp, null);
});

test("chain follow-up damage belongs to the resumed battle and supports either viewing seat", () => {
  const view = snapshot();
  view.viewerSeatId = "p2";
  view.opponentSeatId = "p1";
  const cue = onlineChainResolutionCue(view, [
    { id: 20, type: "DAMAGE_DEALT", playerId: "p1", amount: 400 },
    { id: 21, type: "CHAIN_LINK_RESOLVED", playerId: "p1", linkId: 1 },
    { id: 22, type: "CHAIN_RESOLVED", playerId: "p1" },
    { id: 23, type: "DAMAGE_DEALT", playerId: "p2", amount: 600 },
    { id: 24, type: "BATTLE_RESOLVED", playerId: "p1", rivalId: "p2", direct: true, attackerCardId: "knight:1", outcome: { kind: "direct", finalDamage: 600, damagePlayerId: "p2" } },
    { id: 25, type: "GAME_OVER_DECLARED", playerId: "p1" }
  ]);
  assert.equal(cue.followUp.actor, "ai");
  assert.equal(cue.followUp.damage, 600);
  assert.equal(cue.followUp.damagePlayerId, "p2");
  assert.equal(cue.followUp.resultType, "BATTLE_RESOLVED");
});

test("latest chain replay isolates the newest completed chain from older public history", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.grave = [
    { id: "old:2", type: "trap", name: "旧反制" },
    { id: "new:2", type: "trap", name: "断链裁决" }
  ];
  view.players.p2.grave = [
    { id: "old:1", type: "trap", name: "旧陷阱" },
    { id: "new:1", type: "trap", name: "镜光反制" }
  ];
  const cue = onlineChainResolutionCue(view, [
    { id: 10, type: "CHAIN_LINK_RESOLVED", playerId: "p1", linkId: 2, cardId: "old:2" },
    { id: 11, type: "CHAIN_LINK_RESOLVED", playerId: "p2", linkId: 1, cardId: "old:1" },
    { id: 12, type: "CHAIN_RESOLVED", playerId: "p1" },
    { id: 20, type: "CHAIN_LINK_RESOLVED", playerId: "p1", linkId: 2, cardId: "new:2" },
    { id: 21, type: "EFFECT_SKIPPED", playerId: "p2", cardId: "new:1", sourceCardId: "new:2", reason: "negated" },
    { id: 22, type: "CHAIN_LINK_RESOLVED", playerId: "p2", linkId: 1, cardId: "new:1", skipped: true },
    { id: 23, type: "CHAIN_RESOLVED", playerId: "p1" }
  ]);
  assert.equal(cue.linkCount, 2);
  assert.equal(cue.resolutionOrder, "CL2 → CL1");
  assert.equal(cue.summary, "CL2 生效 · CL1 被无效");
  assert.deepEqual(cue.links.map((link) => link.name), ["断链裁决", "镜光反制"]);
});

test("reconnect brief restores LP, priority, response status, recent actions, and replay availability", () => {
  const view = snapshot();
  view.roomCode = "ABC123";
  view.duelNumber = 2;
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p1.lp = 2800;
  view.players.p2.lp = 1700;
  view.turn = { playerId: "p1", phase: "battle" };
  view.machine = { responseWindow: { playerId: "p1", eventName: "chain" } };
  view.players.p1.grave = [{ id: "nullifier:1", type: "trap", name: "断链裁决" }];
  view.players.p2.grave = [{ id: "mirror:1", type: "trap", name: "镜光反制" }];
  view.recentEvents = [
    { id: 70, type: "CHAIN_LINK_RESOLVED", playerId: "p1", linkId: 2, cardId: "nullifier:1" },
    { id: 71, type: "EFFECT_SKIPPED", playerId: "p2", cardId: "mirror:1", sourceCardId: "nullifier:1", reason: "negated" },
    { id: 72, type: "CHAIN_LINK_RESOLVED", playerId: "p2", linkId: 1, cardId: "mirror:1", skipped: true },
    { id: 73, type: "CHAIN_RESOLVED", playerId: "p1" }
  ];

  const brief = onlineReconnectBrief(view);
  assert.equal(brief.title, "已恢复至当前战况");
  assert.equal(brief.duelNumber, 2);
  assert.deepEqual([brief.selfName, brief.selfLp, brief.rivalName, brief.rivalLp], ["星野", 2800, "月见", 1700]);
  assert.equal(brief.turnLabel, "你的回合");
  assert.equal(brief.phaseLabel, "战斗阶段");
  assert.equal(brief.status, "响应窗口仍在等待你的选择");
  assert.equal(brief.entries[0].text, "CL2 生效 · CL1 被无效");
  assert.deepEqual(brief.chain, { id: 73, label: "连锁结算 · 2 段", summary: "CL2 生效 · CL1 被无效" });

  view.lastChainEvents = view.recentEvents;
  view.recentEvents = [{ id: 90, type: "TURN_STARTED", playerId: "p1" }];
  assert.deepEqual(onlineReconnectBrief(view).chain, {
    id: 73, label: "连锁结算 · 2 段", summary: "CL2 生效 · CL1 被无效"
  });

  view.viewerRole = "spectator";
  const spectatorBrief = onlineReconnectBrief(view);
  assert.equal(spectatorBrief.title, "已恢复至观战现场");
  assert.equal(spectatorBrief.kicker, "SPECTATOR RESTORED");
  assert.equal(spectatorBrief.turnLabel, "星野的回合");
  assert.equal(spectatorBrief.status, "当前正在等待星野响应");
  assert.deepEqual(onlineTurnActionSummary(view), {
    handCardIds: [], attackCardIds: [], total: 0, label: "只读观战", detail: "观战席位不能执行对局操作"
  });
  assert.equal(selectOnlineCard(view, "nullifier:1"), null);
});

test("completed chains produce a readable receipt and timeline entry", () => {
  const view = snapshot();
  view.players.p1.grave = [{ id: "nullifier:1", type: "trap", name: "断链裁决" }];
  view.players.p2.grave = [{ id: "mirror:1", type: "trap", name: "镜光反制" }];
  view.recentEvents = [
    { id: 70, type: "CHAIN_LINK_RESOLVED", playerId: "p1", linkId: 2, cardId: "nullifier:1" },
    { id: 71, type: "EFFECT_SKIPPED", playerId: "p2", cardId: "mirror:1", sourceCardId: "nullifier:1", reason: "negated" },
    { id: 72, type: "CHAIN_LINK_RESOLVED", playerId: "p2", linkId: 1, cardId: "mirror:1", skipped: true },
    { id: 73, type: "CHAIN_RESOLVED", playerId: "p1" }
  ];

  assert.deepEqual(latestOnlineActionReceipt(view, 69), {
    id: 73,
    type: "CHAIN_RESOLVED",
    actor: "system",
    kind: "chain-result",
    tone: "chain",
    text: "CL2 生效 · CL1 被无效"
  });
  const timeline = onlineEventTimeline(view);
  assert.equal(timeline[0].type, "CHAIN_RESOLVED");
  assert.equal(timeline[0].category, "chain");
  assert.equal(timeline[0].text, "CL2 生效 · CL1 被无效");
});

test("six-star gods use the ace entrance and convergence keeps the tribute monster in focus", () => {
  const view = snapshot();
  view.players.p2.monsterZone[0] = { ...monster("moon"), stars: 6, archetype: "三曜神格" };
  view.players.p2.monsterZone[1] = { ...monster("star"), stars: 6, archetype: "三曜神格" };
  const events = ["moon", "star"].map((cardId, i) => ({
    id: 41 + i, playerId: "p2", type: "MONSTER_SUMMONED", cardId,
    summonType: i ? "trioConvergence" : "normal"
  }));
  assert.equal(onlineActionCue(view, events).cardId, "moon");
  for (const event of events) {
    assert.equal(onlineActionCue(view, [event]).label, "王牌降临");
    assert.equal(onlineEventSound(view, event), "ace");
  }
});

test("online action cues prioritize a completed summon over its supporting activation", () => {
  const view = snapshot();
  view.players.p1.monsterZone[0] = { ...monster("ace:1"), name: "终局星神", stars: 8 };
  view.players.p1.grave.push({ id: "spell:1", type: "spell", name: "星界召集" });
  assert.deepEqual(onlineActionCue(view, [
    { id: 50, type: "CARD_ACTIVATED", playerId: "p1", cardId: "spell:1" },
    { id: 51, type: "MONSTER_SUMMONED", playerId: "p1", cardId: "ace:1" }
  ]), {
    id: 51, kind: "summon", actor: "player", cardId: "ace:1", label: "王牌降临"
  });
});

test("online action cues identify public spell and trap activations without exposing hidden cards", () => {
  const view = snapshot();
  view.players.p2.grave.push({ id: "trap:2", type: "trap", name: "反射镜阵" });
  assert.equal(onlineActionCue(view, [{ id: 60, type: "CARD_ACTIVATED", playerId: "p2", cardId: "trap:2" }]).kind, "trap");
  assert.deepEqual(onlineActionCue(view, [{ id: 61, type: "CARD_ACTIVATED", playerId: "p2", cardId: "hidden:1" }]), {
    id: 61, kind: "effect", actor: "ai", rival: "player", cardId: "hidden:1", targetCardId: null, targetOwner: null, label: "卡牌发动"
  });
});

test("public action presentations explain source, target, and result without an acknowledgement step", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p2.grave.push({ id: "spell:2", templateId: "pierce-line", type: "spell", name: "破阵星线" });
  view.players.p1.monsterZone[0] = { ...monster("guardian:1"), name: "守望铁卫", mode: "defense" };
  const cue = onlineActionCue(view, [{
    id: 62, type: "CARD_ACTIVATED", playerId: "p2", rivalId: "p1", cardId: "spell:2", targetCardId: "guardian:1"
  }]);
  assert.deepEqual(cue, {
    id: 62, kind: "spell", actor: "ai", rival: "player", cardId: "spell:2", targetCardId: "guardian:1", targetOwner: "player", label: "魔法发动"
  });
  const presentation = onlineActionPresentation(view, cue);
  assert.equal(presentation.actorLabel, "月见的行动");
  assert.deepEqual([presentation.source.name, presentation.target.name], ["破阵星线", "守望铁卫"]);
  assert.equal(presentation.result, "目标已锁定 · 效果正在结算");
  assert.equal(presentation.duration, 1850);
  assert.equal(presentation.emphasis, "standard");
  assert.equal(presentation.resultDelay, 260);
  assert.equal("requiresConfirmation" in presentation, false);
});

test("attack presentations describe the resolved public outcome for players and spectators", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p2.monsterZone[0] = { ...monster("attacker:2"), name: "暮影枪兵", atk: 1700 };
  view.players.p1.monsterZone[0] = { ...monster("target:1"), name: "守望铁卫", mode: "attack" };
  const cue = onlineActionCue(view, [
    { id: 63, type: "ATTACK_DECLARED", playerId: "p2", rivalId: "p1", attackerCardId: "attacker:2", targetCardId: "target:1" },
    { id: 64, type: "DAMAGE_DEALT", playerId: "p1", amount: 800 },
    { id: 65, type: "BATTLE_RESOLVED", playerId: "p2", rivalId: "p1", attackerCardId: "attacker:2", targetCardId: "target:1", outcome: { kind: "attackWin" } }
  ]);
  assert.equal(onlineActionPresentation(view, cue).result, "击破目标 · 800 点伤害");
  view.viewerRole = "spectator";
  assert.equal(onlineActionPresentation(view, cue).actorLabel, "2P · 月见");
});

test("delayed battle results retain their damage after an attack response window", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  view.players.p2.monsterZone[0] = { ...monster("attacker:2"), name: "暮影枪兵", atk: 1700 };
  view.players.p1.grave.push({ ...monster("target:1"), name: "守望铁卫", mode: "attack" });
  const cue = onlineActionCue(view, [
    { id: 74, type: "DAMAGE_DEALT", playerId: "p1", amount: 800 },
    {
      id: 75,
      type: "BATTLE_RESOLVED",
      playerId: "p2",
      rivalId: "p1",
      attackerCardId: "attacker:2",
      targetCardId: "target:1",
      outcome: { kind: "attackWin", damagePlayerId: "p1" }
    }
  ]);
  assert.equal(cue.kind, "impact");
  assert.equal(cue.targetOwner, "player");
  assert.equal(cue.damage, 800);
  assert.equal(cue.damagePlayerId, "p1");
  assert.equal(onlineActionPresentation(view, cue).result, "击破目标 · 800 点伤害");
  assert.equal(onlineActionPresentation(view, cue).duration, 2800);
  assert.equal(onlineActionPresentation(view, cue).emphasis, "major");
  assert.equal(onlineActionPresentation(view, cue).resultDelay, 760);

  cue.direct = true;
  cue.targetCardId = null;
  assert.equal(onlineActionPresentation(view, cue).target.name, "星野");
});

test("action presentations keep concealed activation identities private", () => {
  const view = snapshot();
  view.seats = [{ seatId: "p1", name: "星野" }, { seatId: "p2", name: "月见" }];
  const presentation = onlineActionPresentation(view, onlineActionCue(view, [
    { id: 66, type: "CARD_ACTIVATED", playerId: "p2", cardId: "hidden:1" }
  ]));
  assert.equal(presentation.source.public, false);
  assert.equal(presentation.source.name, "公开效果");
  assert.equal(presentation.source.meta, "身份未公开");
});

test("online action cues show set positions and mode changes without requiring a public card name", () => {
  const view = snapshot();
  assert.deepEqual(onlineActionCue(view, [{ id: 70, type: "TRAP_SET", playerId: "p2", index: 3 }]), {
    id: 70, kind: "set", actor: "ai", cardId: null, slotIndex: 3, label: "后场盖放"
  });
  view.players.p1.monsterZone[0] = { ...monster("guardian:1"), mode: "defense" };
  assert.deepEqual(onlineActionCue(view, [{ id: 71, type: "MONSTER_MODE_CHANGED", playerId: "p1", cardId: "guardian:1", to: "defense" }]), {
    id: 71, kind: "mode", actor: "player", cardId: "guardian:1", mode: "defense", label: "转为守备"
  });
});

test("effect draws become compact cues while ordinary turn draws stay with the turn banner", () => {
  const view = snapshot();
  assert.equal(onlineActionCue(view, [{ id: 80, type: "CARDS_DRAWN", playerId: "p1", count: 1 }]), null);
  assert.deepEqual(onlineActionCue(view, [{ id: 81, type: "CARDS_DRAWN", playerId: "p2", count: 2, sourceCardId: "seer:2" }]), {
    id: 81, kind: "draw", actor: "ai", count: 2, label: "对手抽卡"
  });
  const presentation = onlineActionPresentation(view, onlineActionCue(view, [{ id: 81, type: "CARDS_DRAWN", playerId: "p2", count: 2, sourceCardId: "seer:2" }]));
  assert.equal(presentation.duration, 1350);
  assert.equal(presentation.emphasis, "minor");
});

test("a selected attack-position monster can carry its intent from main into battle", () => {
  const view = snapshot();
  view.players.p1.monsterZone[0] = monster("attacker:1");
  view.legalActions.can = { endTurn: true };
  const model = onlineSelectionModel(view, selectOnlineCard(view, "attacker:1"));
  assert.deepEqual(onlineAttackIntent(view, model), {
    available: true, requiresBattlePhase: true, attackCount: 0, label: "进入战斗并攻击"
  });
  view.turn.phase = "battle";
  view.legalActions.actions.declareAttack = [{ type: "DECLARE_ATTACK", attackerCardId: "attacker:1" }];
  const battleModel = onlineSelectionModel(view, selectOnlineCard(view, "attacker:1"));
  assert.deepEqual(onlineAttackIntent(view, battleModel), {
    available: true, requiresBattlePhase: false, attackCount: 1, label: "攻击"
  });
});

test("shared cards use template art while retaining instance identity without changing the snapshot", () => {
  const card = monster("p1:card-4");
  assert.deepEqual(onlineDisplayCard(card), { ...card, id: "iron-guardian", uid: "p1:card-4" });
  assert.equal(card.id, "p1:card-4");
  const hidden = { id: "hidden:0", hidden: true };
  assert.equal(onlineDisplayCard(hidden), hidden);
  const view = snapshot();
  view.players.p2.hand = [hidden];
  assert.equal(onlineCard(view, hidden.id), null);
  assert.deepEqual(onlineBoardState(view, null).ai.hand, [hidden]);
  assert.equal(onlineBoardState(view, null).selected, null, "empty slots must not become phantom selections");
});

test("card selection toggles cancel, switches targets and ignores unavailable cards without mutating snapshots", () => {
  const view = snapshot();
  view.players.p1.hand = [{ id: "buff", type: "spell" }];
  view.players.p1.monsterZone[0] = monster("one");
  view.players.p1.monsterZone[1] = monster("two");
  view.legalActions.actions.activateCard = ["one", "two"].map((targetCardId) => ({ type: "ACTIVATE_CARD", cardId: "buff", targetCardId }));
  const before = structuredClone(view);
  const selected = chooseOnlineCard(view, null, "buff");
  const target1 = chooseOnlineCard(view, selected, "one");
  const target2 = chooseOnlineCard(view, target1, "two");
  assert.equal(selected.targetCardId, null);
  assert.equal(target1.targetCardId, "one");
  assert.equal(target2.targetCardId, "two");
  assert.equal(chooseOnlineCard(view, target2, "not-playable"), target2);
  assert.equal(chooseOnlineCard(view, target2, "buff"), null);
  assert.deepEqual(view, before);
});

test("attack previews cover direct damage, counterattack, defense, ties and live modifiers using public cards", () => {
  const view = snapshot();
  view.turn.phase = "battle";
  const attacker = { ...monster("attacker"), atk: 1800, tempAtk: -150, battleWear: 150 };
  const target = { ...monster("target"), atk: 1200, def: 1900, mode: "attack" };
  view.players.p1.monsterZone[0] = attacker;
  view.players.p2.monsterZone[0] = target;
  view.players.p1.lp = 4000;
  view.players.p2.lp = 3000;
  view.legalActions.actions.declareAttack = [{ type: "DECLARE_ATTACK", attackerCardId: "attacker", targetCardId: "target" }];
  const preview = () => onlineBattlePreview(view, onlineSelectionModel(view, selectOnlineCard(view, "attacker", "DECLARE_ATTACK")));
  assert.equal(preview().compare.attackerValue, 1650, "battle wear is already included in tempAtk");
  assert.equal(preview().compare.diff, 450);
  target.mode = "defense";
  assert.equal(preview().badge, "守备反击");
  assert.deepEqual(preview().rows.find((row) => row.label === "我方 LP"), { label: "我方 LP", value: "4000 → 3750" });
  target.def = 1000;
  assert.equal(preview().badge, "破防");
  assert.deepEqual(preview().rows.find((row) => row.label === "对手 LP"), { label: "对手 LP", value: "3000 → 3000" });
  target.mode = "attack";
  target.atk = 1650;
  assert.equal(preview().badge, "相杀");
  target.atk = 2000;
  assert.equal(preview().badge, "受反击");
  view.legalActions.actions.declareAttack[0] = { type: "DECLARE_ATTACK", attackerCardId: "attacker" };
  view.players.p2.lp = 500;
  assert.equal(preview().mode, "direct");
  assert.deepEqual(preview().rows.find((row) => row.label === "对手 LP"), { label: "对手 LP", value: "500 → 0" });
  assert.equal(onlineBattlePreview(view, null), null);
});

test("selecting a card does not issue a command; confirmation retains its server instance ID and chosen slot", () => {
  const view = snapshot();
  view.players.p1.hand = [monster("p1:card-4")];
  view.players.p1.monsterZone[0] = monster("p1:card-1");
  view.legalActions.actions.summon = [{ type: "SUMMON_MONSTER", playerId: "p1", cardId: "p1:card-4", index: 1 }];
  const selection = selectOnlineCard(view, "p1:card-4");
  selection.index = 4;
  const before = structuredClone(view);
  const model = onlineSelectionModel(view, selection);
  assert.equal(model.stage, "placement");
  assert.deepEqual(model.slots, [1, 2, 3, 4]);
  assert.equal(model.action.cardId, "p1:card-4");
  assert.equal(model.action.index, 4);
  assert.deepEqual(view, before);
  selection.index = 0;
  assert.equal(onlineSelectionModel(view, selection).index, 1, "occupied slots cannot become summon destinations");
});

test("multi-target effects require a chosen legal target; a unique target is preselected", () => {
  const view = snapshot();
  view.players.p1.hand = [{ id: "spell:1", type: "spell", name: "强化" }];
  view.players.p1.monsterZone = [monster("own:1"), monster("own:2"), null, null, null];
  view.legalActions.actions.activateCard = ["own:1", "own:2"].map((targetCardId) => ({ type: "ACTIVATE_CARD", cardId: "spell:1", targetCardId }));
  const selection = selectOnlineCard(view, "spell:1");
  assert.equal(onlineSelectionModel(view, selection).action, null);
  selection.targetCardId = "enemy:illegal";
  assert.equal(onlineSelectionModel(view, selection).action, null);
  selection.targetCardId = "own:2";
  assert.equal(onlineSelectionModel(view, selection).action.targetCardId, "own:2");
  view.legalActions.actions.activateCard.pop();
  const unique = onlineSelectionModel(view, selection);
  assert.equal(unique.targetCardId, "own:1");
  assert.deepEqual(onlineInteractionView(unique, { inHand: true }).choice, {
    target: true,
    targetSingle: true,
    targetList: false,
    single: false,
    multiple: false,
    placement: false,
    material: false,
    selectionMode: "single",
    targetStep: "single"
  });
});

test("interaction projection keeps hand placement, multi-target picking and direct attacks distinct", () => {
  const placement = onlineInteractionView({ stage: "placement", targetIds: [], action: { type: "SUMMON_MONSTER" } }, { inHand: true });
  assert.equal(placement.focus, "placement");
  assert.equal(placement.selection, "hand");
  assert.equal(placement.targeting, "placement");
  assert.equal(placement.choice.placement, true);

  const targets = onlineInteractionView({ stage: "target", targetIds: ["one", "two"], action: null }, { inHand: true });
  assert.equal(targets.selection, "target");
  assert.equal(targets.choice.targetList, true);
  assert.equal(targets.choice.targetStep, "select");

  const attack = onlineInteractionView({ stage: "command", targetIds: [], action: { type: "DECLARE_ATTACK" } }, { isAttack: true });
  assert.equal(attack.focus, "attack");
  assert.equal(attack.selection, "playerField");
  assert.equal(attack.targeting, "attack");
});

test("tribute selection requires the full cost and allows the released slot as a destination", () => {
  const view = snapshot();
  view.players.p1.hand = [monster("boss:1")];
  view.players.p1.monsterZone = [monster("own:1"), monster("own:2"), monster("own:3"), null, null];
  view.legalActions.actions.summon = [{ type: "SUMMON_MONSTER", cardId: "boss:1", tributeCardIds: ["own:1", "own:2"] }];
  const selection = selectOnlineCard(view, "boss:1");
  assert.equal(onlineSelectionModel(view, selection).stage, "material");
  assert.equal(onlineSelectionModel(view, selection).action, null);
  selection.tributeCardIds = ["own:2", "wrong:1"];
  assert.equal(onlineSelectionModel(view, selection).action, null);
  selection.tributeCardIds = ["own:2", "own:3"];
  selection.index = 2;
  const model = onlineSelectionModel(view, selection);
  assert.equal(model.stage, "placement");
  assert.deepEqual(model.slots, [1, 2, 3, 4]);
  assert.deepEqual(model.action.tributeCardIds, ["own:2", "own:3"]);
  assert.equal(model.action.index, 2);
});

test("field selection separates mode change, attack intent and target confirmation", () => {
  const view = snapshot();
  view.turn.phase = "battle";
  view.players.p1.monsterZone[2] = monster("attacker:1");
  view.players.p2.monsterZone[0] = monster("enemy:1");
  view.legalActions.actions.declareAttack = [{ type: "DECLARE_ATTACK", attackerCardId: "attacker:1", targetCardId: "enemy:1" }];
  const inspect = selectOnlineCard(view, "attacker:1");
  assert.equal(onlineSelectionModel(view, inspect).action, null);
  assert.deepEqual(onlineBoardState(view, inspect).selected, { zone: "playerField", index: 2 });
  const attack = selectOnlineCard(view, "attacker:1", "DECLARE_ATTACK");
  assert.equal(onlineSelectionModel(view, attack).action.attackerCardId, "attacker:1");
  assert.equal(onlineSelectionModel(view, attack).action.targetCardId, "enemy:1");
  view.revision++;
  assert.equal(onlineSelectionModel(view, attack), null, "a new server revision cancels stale target choices");
  view.turn.playerId = "p2";
  assert.deepEqual(onlineCardActions(view, "attacker:1"), []);
});

test("a shared UI summon at a non-default slot is accepted and mirrored to the other player", () => {
  const room = new DuelRoom({
    code: "ABC234",
    createState: (config) => createOnlineDuelState({ ...config, openingHands: {
      p1: ["solar-knight", "twin-summon", "gale-mage", "iron-guardian", "void-hound"],
      p2: ["mirror-snare", "weakening-web", "storm-shift", "guard-sigil", "iron-guardian"]
    } })
  });
  room.join({ name: "星野", connectionId: "one" });
  room.join({ name: "月见", connectionId: "two" });
  room.setReady("one", true); room.setReady("two", true);
  const view = room.viewFor("p1");
  const legal = view.legalActions.actions.summon[0];
  assert.ok(legal);
  const selection = selectOnlineCard(view, legal.cardId);
  selection.index = 3;
  const action = onlineSelectionModel(view, selection).action;
  room.submit("one", { revision: view.revision, commandId: "ui-summon", action });
  assert.equal(room.viewFor("p1").players.p1.monsterZone[3]?.id, legal.cardId);
  assert.equal(room.viewFor("p2").players.p1.monsterZone[3]?.id, legal.cardId);

  const afterFirstSummon = room.viewFor("p1");
  room.submit("one", { revision: afterFirstSummon.revision, commandId: "ui-end-p1", action: { type: "END_TURN" } });
  const secondView = room.viewFor("p2");
  assert.equal(secondView.turn.playerId, "p2");
  const secondLegal = secondView.legalActions.actions.summon[0];
  assert.ok(secondLegal, "2P receives a summon action on their own turn");
  const secondSelection = selectOnlineCard(secondView, secondLegal.cardId);
  secondSelection.index = 4;
  const secondAction = onlineSelectionModel(secondView, secondSelection).action;
  room.submit("two", { revision: secondView.revision, commandId: "ui-summon-p2", action: secondAction });
  assert.equal(room.viewFor("p2").players.p2.monsterZone[4]?.id, secondLegal.cardId);
  assert.equal(room.viewFor("p1").players.p2.monsterZone[4]?.id, secondLegal.cardId);
});
