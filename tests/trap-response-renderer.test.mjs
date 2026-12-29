import test from "node:test";
import assert from "node:assert/strict";

import {
  buildTrapResponseView,
  trapResponsePromptText
} from "../src/trap-response-renderer.js";

const traps = [
  {
    id: "counter-array",
    uid: "counter:1",
    type: "trap",
    name: "反击阵列",
    text: "对手攻击时，取消这次攻击。"
  },
  {
    id: "chain-nullifier",
    uid: "nullifier:1",
    type: "trap",
    name: "断链裁决",
    text: "无效上一段连锁。"
  }
];

const activationText = (card, eventName) => `${eventName}：是否连锁发动「${card.name}」？${card.text}`;

test("unselected response lists every legal trap without enabling activation", () => {
  const choice = {
    eventName: "attack",
    details: {},
    trapIndexes: [0, 1],
    selectedIndex: -1
  };
  const view = buildTrapResponseView({ choice, traps, activationText });

  assert.equal(view.visible, true);
  assert.equal(view.choices.length, 2);
  assert.equal(view.actionDisabled, true);
  assert.equal(view.actionText, "发动陷阱");
  assert.equal(view.singleChoice, false);
  assert.equal(view.statusText, "可响应 2 张 · 本事件限发动 1 张");
  assert.match(view.detailsText, /反击阵列、断链裁决/);
});

test("phone response prompts for a choice and keeps the condition and result", () => {
  const card = { ...traps[0], text: "盖放后自动触发：对手攻击时，取消攻击并回复 400 LP。" };
  const choice = { eventName:"attack", trapIndexes:[0,1], selectedIndex:-1 };
  const options = { choice, traps:[card, traps[1]], touchArena:true };
  const view = buildTrapResponseView(options);
  assert.equal(view.actionDisabled, true);
  assert.equal(view.actionText, "请先选一张陷阱");
  assert.equal(view.choices[0].effectText, "对手攻击时，取消攻击并回复 400 LP。");
  assert.doesNotMatch(view.choices[0].ariaLabel, /自动触发/);
  assert.equal(buildTrapResponseView({...options, touchArena:false}).choices[0].effectText, card.text);
  const selected = buildTrapResponseView({...options, choice:{...choice, selectedIndex:0}});
  assert.equal(selected.actionDisabled, false);
  assert.match(selected.actionText, /反击阵列 · CL1/);
});

test("selected first response labels its exact chain position", () => {
  const choice = {
    eventName: "attack",
    details: {},
    trapIndexes: [0],
    selectedIndex: 0
  };
  const view = buildTrapResponseView({ choice, traps, activationText });

  assert.equal(view.actionDisabled, false);
  assert.equal(view.singleChoice, true);
  assert.equal(view.actionText, "发动《反击阵列》");
  assert.equal(view.statusText, "唯一可发动：反击阵列 · 已自动选中");
  assert.equal(view.stackEntries.length, 0);
});

test("selected counter response appears as the pending next chain link", () => {
  const choice = {
    eventName: "chain",
    details: {},
    trapIndexes: [1],
    selectedIndex: 1
  };
  const chain = [
    { linkId: 1, playerId: "player", cardId: "counter:1" },
    { linkId: 2, playerId: "ai", cardId: "nullifier:ai" }
  ];
  const runtimeCards = new Map([
    ["counter:1", { card: traps[0], owner: "player" }],
    ["nullifier:ai", { card: traps[1], owner: "ai" }]
  ]);
  const view = buildTrapResponseView({
    choice,
    traps,
    chain,
    activationText,
    findCard: (cardId) => runtimeCards.get(cardId)
  });

  assert.equal(view.actionText, "发动 断链裁决 · CL3");
  assert.equal(view.statusText, "已选择：断链裁决 · 将加入 CL3");
  assert.equal(view.stackEntries.length, 3);
  assert.equal(view.stackEntries[2].pending, true);
  assert.equal(view.resolutionOrder, "CL3 → CL2 → CL1");
});

test("compact attack prompt preserves the redirect target and its defense warning", () => {
  const redirect = { ...traps[0], trigger: "redirectAttack" };
  const choice = {
    eventName: "attack",
    details: {
      owner: { field: [{ name: "铁壁守卫", def: 1700 }, { name: "疾风术士", def: 550 }] },
      rival: { field: [{ name: "星辉枪兵", atk: 1800 }] },
      context: { attackerIndex: 0, targetIndex: 0 }
    },
    trapIndexes: [0],
    selectedIndex: 0
  };
  const { compactText } = buildTrapResponseView({ choice, traps: [redirect], activationText });
  assert.match(compactText, /^星辉枪兵 → 铁壁守卫\n发动后会把攻击改为你的疾风术士/);
  assert.match(compactText, /换位目标守备 550 低于当前目标守备 1700/);
});

test("prompt view has a safe empty state", () => {
  assert.equal(trapResponsePromptText(null, traps, activationText), "");
  assert.deepEqual(buildTrapResponseView(), {
    visible: false,
    detailsText: "",
    compactText: "",
    statusText: "",
    actionText: "发动陷阱",
    actionDisabled: false,
    singleChoice: false,
    choices: [],
    stackEntries: [],
    resolutionOrder: ""
  });
});
