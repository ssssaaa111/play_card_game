import test from "node:test";
import assert from "node:assert/strict";

import { buildDuelControlsView } from "../src/control-renderer.js";

test("opponent turn replaces the turn controls even if previous actions are still available", () => {
  const view = buildDuelControlsView({
    started: true, opponentTurn: true, canUseTurnControls: true, actions: { attack: true }
  });
  assert.equal(view.endTurn.disabled, true);
  assert.equal(view.skipAttack.disabled, true);
  assert.equal(view.mobileCommands.mode, "waiting");
  assert.equal(view.mobileCommands.wait, "对方回合");
});

test("phone commands switch from turn to selection and back after cancellation", () => {
  const turn = { started: true, canAct: true, canUseTurnControls: true };
  assert.equal(buildDuelControlsView(turn).mobileCommands.mode, "turn");
  const monster = { ...turn, selectedPlayerMonster: true };
  assert.equal(buildDuelControlsView(monster).mobileCommands.title, "怪兽操作");
  assert.equal(buildDuelControlsView({ ...monster, attackConfirmation: true }).mobileCommands.title, "选择目标");
  assert.equal(buildDuelControlsView({ ...turn, selectedHandReady: true }).mobileCommands.mode, "selection");
  assert.equal(buildDuelControlsView({ ...turn, selectedHandReady: false }).mobileCommands.mode, "turn");
});

test("setup modal keeps the header start action blocked and reflects media settings", () => {
  const view = buildDuelControlsView({
    setupModalOpen: true,
    soundOn: false,
    musicOn: true,
    musicMode: "critical",
    musicPlaying: true,
    musicVolume: 0.42,
    voiceOn: false
  });

  assert.deepEqual(view.start, {
    disabled: true,
    title: "请点击准备面板里的开始决斗"
  });
  assert.equal(view.pause.disabled, true);
  assert.deepEqual(view.sound, { text: "音效 关", off: true });
  assert.equal(view.music.text, "音乐 紧张");
  assert.equal(view.music.critical, true);
  assert.equal(view.music.playing, true);
  assert.equal(view.music.volumePercent, 42);
  assert.deepEqual(view.voice, { text: "语音 关", off: true });
});

test("open battle window enables manual turn controls without a pending selection", () => {
  const view = buildDuelControlsView({
    started: true,
    actions: { attack: true },
    canUseTurnControls: true,
    canAct: true,
    selectedHandReady: true,
    selectedHandName: "战意高扬",
    selectedHandReason: "再次点击即可发动",
    confirmLabel: "发动魔法",
    phase: "main",
    selectedPlayerMonster: true,
    selectedPlayerMonsterName: "赤焰幼龙",
    selectedPlayerMonsterMode: "attack",
    selectedPlayerMonsterCanAttack: true,
    focusedCard: { id: "war-chant" }
  });

  assert.equal(view.start.disabled, true);
  assert.equal(view.pause.disabled, false);
  assert.equal(view.skipAttack.disabled, false);
  assert.equal(view.endTurn.disabled, false);
  assert.deepEqual(view.hand, {
    confirmText: "发动魔法",
    confirmDisabled: false,
    cancelText: "取消选择",
    cancelDisabled: false
  });
  assert.equal(view.choice.hidden, false);
  assert.equal(view.choice.text, "战意高扬：再次点击即可发动");
  assert.equal(view.modeDisabled, false);
  assert.deepEqual(view.fieldAction, {
    hidden: false,
    name: "赤焰幼龙",
    confirmation: false,
    status: "可攻击 · 选择目标",
    attack: {
      disabled: false,
      text: "攻击",
      title: "选择攻击目标",
      active: false
    },
    cancelText: "取消",
    detailDisabled: false
  });
  assert.deepEqual(view.fieldMode, {
    hidden: false,
    disabled: false,
    text: "转守备",
    title: "切换所选怪兽的攻击／守备表示",
    defense: false
  });
  assert.equal(view.detailDisabled, false);
});

test("mode button is disabled after the selected monster already changed position", () => {
  const view = buildDuelControlsView({
    started: true,
    canAct: true,
    phase: "main",
    selectedPlayerMonster: true,
    selectedPlayerMonsterName: "铁壁守卫",
    selectedPlayerMonsterMode: "defense",
    selectedPlayerMonsterCanAttack: false,
    selectedPlayerMonsterAttackReason: "守备表示怪兽不能攻击。",
    selectedPlayerMonsterCanChangeMode: false,
    selectedPlayerMonsterModeReason: "这只怪兽本回合已经切换过表示。"
  });

  assert.equal(view.modeDisabled, true);
  assert.equal(view.modeText, "转攻击");
  assert.deepEqual(view.fieldAction, {
    hidden: false,
    name: "铁壁守卫",
    confirmation: false,
    status: "守备表示怪兽不能攻击。",
    attack: {
      disabled: true,
      text: "守备中",
      title: "守备表示怪兽不能攻击。",
      active: false
    },
    cancelText: "取消",
    detailDisabled: true
  });
  assert.deepEqual(view.fieldMode, {
    hidden: false,
    disabled: true,
    text: "守备中",
    title: "这只怪兽本回合已经切换过表示。",
    defense: true
  });
});

test("attack intent remains cancellable without leaving the main phase", () => {
  const view = buildDuelControlsView({
    started: true,
    canAct: true,
    phase: "main",
    selectedPlayerMonster: true,
    selectedPlayerMonsterName: "赤焰幼龙",
    selectedPlayerMonsterCanAttack: true,
    selectedPlayerMonsterCanChangeMode: true,
    selectedPlayerMonsterAttackIntent: true
  });

  assert.equal(view.fieldAction.status, "请选择高亮目标");
  assert.deepEqual(view.fieldAction.attack, {
    disabled: false,
    text: "选目标中",
    title: "正在选择攻击目标",
    active: true
  });
  assert.equal(view.fieldAction.cancelText, "取消攻击");
  assert.equal(view.fieldMode.disabled, false);
});

test("field action bar stays hidden until an own monster is selected", () => {
  const view = buildDuelControlsView({
    started: true,
    canAct: true,
    phase: "main"
  });

  assert.equal(view.fieldAction.hidden, true);
  assert.equal(view.fieldMode.disabled, true);
});

test("pending target selection takes exclusive command focus from the selected monster", () => {
  const choosingTarget = buildDuelControlsView({
    started: true,
    canAct: true,
    phase: "main",
    pendingTarget: { purpose: "afterAttackTarget", cardName: "曜冕裁决者" },
    targetSelectionStatus: {
      complete: false,
      confirmLabel: "请选择目标",
      text: "请选择本次攻击后要破坏的对手魔陷。"
    },
    selectedPlayerMonster: true,
    selectedPlayerMonsterName: "曜冕裁决者",
    selectedPlayerMonsterCanAttack: true
  });
  const restoredMonster = buildDuelControlsView({
    started: true,
    canAct: true,
    phase: "main",
    selectedPlayerMonster: true,
    selectedPlayerMonsterName: "曜冕裁决者",
    selectedPlayerMonsterCanAttack: true
  });

  assert.equal(choosingTarget.choice.hidden, false);
  assert.equal(choosingTarget.choice.targetStep, "select");
  assert.equal(choosingTarget.fieldAction.hidden, true);
  assert.equal(restoredMonster.choice.hidden, true);
  assert.equal(restoredMonster.fieldAction.hidden, false);
});

test("target and fusion selections block turn controls and expose the correct prompt", () => {
  const target = buildDuelControlsView({
    started: true,
    actions: { attack: true },
    canUseTurnControls: true,
    canAct: true,
    pendingTarget: { cardName: "破阵星芒" },
    targetPrompt: "选择对方攻击力最高怪兽。",
    targetSelectionStatus: {
      complete: true,
      singleTarget: true,
      confirmLabel: "发动",
      text: "破阵星芒 → 苍穹骑手（敌方怪兽区 2）"
    }
  });

  assert.equal(target.skipAttack.disabled, true);
  assert.equal(target.endTurn.disabled, true);
  assert.equal(target.hand.confirmText, "发动");
  assert.equal(target.hand.confirmDisabled, false);
  assert.equal(target.choice.text, "破阵星芒 → 苍穹骑手（敌方怪兽区 2）");
  assert.equal(target.choice.target, true);
  assert.equal(target.choice.targetSingle, true);
  assert.equal(target.choice.cancelText, "取消");
  assert.equal(target.choice.targetStep, "single");

  const staleTarget = buildDuelControlsView({
    started: true,
    canAct: true,
    pendingTarget: { cardName: "破阵星芒" },
    targetSelectionStatus: {
      complete: false,
      confirmLabel: "请选择目标",
      text: "原目标已失效，请重新选择。"
    }
  });
  assert.equal(staleTarget.choice.confirmDisabled, true);
  assert.equal(staleTarget.choice.confirmText, "请选择目标");
  assert.equal(staleTarget.choice.targetStep, "select");

  const fusion = buildDuelControlsView({
    started: true,
    canAct: true,
    pendingFusion: { cardName: "星魂融合" },
    fusionStatus: {
      needsResult: false,
      selectedCount: 1,
      requiredCount: 2
    }
  });

  assert.equal(fusion.choice.hidden, false);
  assert.equal(fusion.choice.target, false);
  assert.equal(fusion.choice.fusion, true);
  assert.equal(fusion.choice.material, true);
  assert.equal(fusion.choice.boardChoice, true);
  assert.equal(fusion.choice.text, "星魂融合：选择融合素材 1/2。");
});

test("mechanics readability prompts survive the extracted control renderer", () => {
  const tribute = buildDuelControlsView({
    started: true,
    canAct: true,
    pendingTribute: { cardName: "坠星巨卫" },
    selectionPrompt: "召唤「坠星巨卫」需要解放 2 只怪兽。\n已选择 1 / 2：星火信使"
  });
  assert.match(tribute.choice.text, /已选择 1 \/ 2/);
  assert.equal(tribute.choice.material, true);
  assert.equal(tribute.choice.boardChoice, true);

  const split = buildDuelControlsView({
    started: true,
    canAct: true,
    pendingTarget: { effect: "splitToken", cardName: "星火分裂" },
    targetPrompt: "将生成 2 只「星火衍生体」。"
  });
  assert.equal(split.choice.split, true);
  assert.match(split.choice.text, /将生成 2 只/);
});
test("phone grave choices show the selected name and distinguish revival from recycling", () => {
  const grave = (mode, status) => buildDuelControlsView({
    touchArena:true, pendingTarget:{ mode, cardName:"醒星回召" }, targetSelectionStatus:status
  }).choice;
  const open = grave("ownGraveMonster", {legalCount:2});
  assert.equal(open.boardChoice, true);
  assert.equal(open.confirmDisabled, true);
  assert.match(open.compactText, /2 张可选/);
  const locked = { complete:true, singleTarget:true, selectedTarget:{card:{name:"星火信使"}} };
  assert.equal(grave("ownGraveMonster", locked).compactText, "醒星回召\n星火信使\n特殊召唤");
  assert.match(grave("ownGraveCard", locked).compactText, /回卡组顶再抽 1/);
});
test("phone support targeting uses public slot labels for spells and attack effects", () => {
  const choice = (status, purpose) => buildDuelControlsView({
    touchArena:true, pendingTarget:{mode:"enemySpellTrap", cardName:"解印射线", purpose},
    targetSelectionStatus:status
  }).choice;
  const open = choice({legalCount:3});
  assert.equal(open.boardChoice, true);
  assert.equal(open.confirmDisabled, true);
  assert.match(open.compactText, /点选敌方魔陷\n3 张可选/);
  const locked = choice({complete:true, selectedName:"盖放卡牌（敌方魔陷区 2）",
    selectedTarget:{index:1,card:{name:"镜光反制"}}}, "afterAttackTarget");
  assert.equal(locked.boardChoice, true);
  assert.equal(locked.confirmDisabled, false);
  assert.equal(locked.compactText, "解印射线\n盖放卡牌\n敌方魔陷区 2");
});

test("monster targets use the board except split previews and off-board lists", () => {
  const board = pendingTarget => buildDuelControlsView({ started:true, canAct:true, pendingTarget }).choice.boardChoice;
  assert.equal(board({mode:"ownMonster"}), true);
  assert.equal(board({mode:"enemyMonster"}), true);
  assert.equal(board({mode:"ownMonster", effect:"splitToken"}), false);
  assert.equal(board({mode:"ownGraveCard"}), false);
  assert.equal(board({mode:"enemySpellTrap", purpose:"afterAttackTarget"}), false);
  const target = buildDuelControlsView({
    touchArena: true,
    pendingTarget: { mode: "enemyMonster", cardName: "破阵星芒" },
    targetSelectionStatus: { complete: true, selectedTarget: { card: { name: "苍穹骑手" }, index: 1 } }
  });
  assert.equal(target.choice.compactText, "破阵星芒\n苍穹骑手\n敌方怪兽区 2");
});

test("choice controls distinguish locked and multiple placement candidates", () => {
  const locked = buildDuelControlsView({
    started: true,
    canAct: true,
    selectedHandReady: true,
    selectedHandName: "赤焰幼龙",
    selectedHandReason: "赤焰幼龙 → 召唤区 4（唯一空位）",
    confirmLabel: "召唤",
    selectionMode: "single",
    placementKind: "summon"
  });
  assert.equal(locked.choice.single, true);
  assert.equal(locked.choice.multiple, false);
  assert.equal(locked.choice.selectionMode, "single");
  assert.equal(locked.choice.placement, true);
  assert.equal(locked.choice.compactText, "赤焰幼龙\n点选召唤区\n点空白取消");
  assert.equal(locked.choice.text, "赤焰幼龙 → 召唤区 4（唯一空位）");
  assert.equal(locked.choice.cancelText, "取消");

  const multiple = buildDuelControlsView({
    started: true,
    canAct: true,
    selectedHandReady: true,
    selectedHandName: "赤焰幼龙",
    selectedHandReason: "赤焰幼龙：选择高亮召唤区",
    selectionMode: "multiple",
    placementKind: "summon"
  });
  assert.equal(multiple.choice.single, false);
  assert.equal(multiple.choice.text, "赤焰幼龙：选择高亮召唤区");
  assert.equal(multiple.choice.multiple, true);
  assert.equal(multiple.choice.selectionMode, "multiple");
});

test("trap placement suggests the support row only while selecting the trap", () => {
  const turn = { started: true, canAct: true, selectedHandReady: true, selectedHandName: "弱化力场" };
  const trap = buildDuelControlsView({ ...turn, placementKind: "set" });
  assert.equal(trap.choice.compactText, "弱化力场\n点选魔陷区\n点空白取消");
  assert.equal(buildDuelControlsView(turn).choice.compactText, "");
});
