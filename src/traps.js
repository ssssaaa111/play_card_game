import { totalAtk, totalDef } from './rules.js';

export const trapDefinitions = {
  attackDestroy: {
    handSummary: "对手攻击时 · 破坏攻击怪兽",
    event: "attack",
    caption: "破坏攻击怪兽",
    triggerText: "对手攻击时",
    cancelsEvent: true,
    consumesAttack: false
  },
  counterBoost: {
    handSummary: "取消攻击 · 最低 ATK +400",
    event: "attack",
    caption: "取消攻击并强化防线",
    triggerText: "对手攻击时",
    cancelsEvent: true,
    consumesAttack: true
  },
  attackShift: {
    handSummary: "取消攻击 · LP +400",
    event: "attack",
    caption: "取消攻击并回复生命",
    triggerText: "对手攻击时",
    cancelsEvent: true,
    consumesAttack: true
  },
  attackNegate: {
    handSummary: "无效攻击 · 消耗攻击机会",
    event: "attack",
    caption: "无效本次攻击",
    triggerText: "对手攻击时",
    cancelsEvent: true,
    consumesAttack: true
  },
  aceGuard: {
    handSummary: "无效攻击 · 最高 ATK +900",
    event: "attack",
    caption: "无效攻击并强化王牌",
    triggerText: "对手攻击时",
    cancelsEvent: true,
    consumesAttack: true
  },
  redirectAttack: {
    handSummary: "攻击改向另一只最高 DEF 怪兽",
    event: "attack",
    caption: "改为攻击另一只怪兽",
    triggerText: "对手攻击时",
    cancelsEvent: false,
    consumesAttack: false
  },
  weakenAttack: {
    handSummary: "攻击继续 · 敌方 ATK/DEF -500",
    event: "attack",
    caption: "削弱攻击怪兽",
    triggerText: "对手攻击时",
    cancelsEvent: false,
    consumesAttack: false
  },
  soulParry: {
    handSummary: "攻击继续 · 敌方 ATK -300 · LP +300",
    event: "attack",
    caption: "削弱攻击怪兽并回复生命",
    triggerText: "对手攻击时",
    cancelsEvent: false,
    consumesAttack: false
  },
  directShield: {
    handSummary: "直击伤害归零 · 抽牌 ×1",
    event: "direct",
    caption: "直击伤害归零",
    triggerText: "受到直接攻击时",
    cancelsEvent: true,
    consumesAttack: true
  },
  directRebound: {
    handSummary: "直击归零 · 反弹 500",
    event: "direct",
    caption: "直击反弹",
    triggerText: "受到直接攻击时",
    cancelsEvent: true,
    consumesAttack: true
  },
  summonBurn: {
    handSummary: "对手召唤时 · LP -400",
    event: "summon",
    caption: "召唤惩罚",
    triggerText: "对手召唤时",
    cancelsEvent: false,
    consumesAttack: false
  },
  chainNegate: {
    handSummary: "连锁 · 无效对手陷阱",
    event: "chain",
    caption: "无效该陷阱效果",
    triggerText: "对手发动陷阱时",
    cancelsEvent: false,
    consumesAttack: false
  }
};

export function trapDefinition(trigger) {
  return trapDefinitions[trigger] || null;
}

export function trapMatchesEvent(card, eventName) {
  const definition = trapDefinition(card?.trigger);
  const events = definition?.events || [definition?.event];
  return Boolean(definition && events.includes(eventName));
}

export function selectRedirectTarget(field = [], currentTargetIndex = -1) {
  return field
    .map((card, index) => ({ card, index }))
    .filter(({ card, index }) => card && index !== currentTargetIndex)
    .sort((a, b) => totalDef(b.card) - totalDef(a.card))[0]?.index ?? -1;
}

export function trapCanResolve(card, eventName, { owner = null, context = {} } = {}) {
  if (!trapMatchesEvent(card, eventName)) return false;
  if (card?.trigger === "redirectAttack") {
    return selectRedirectTarget(owner?.field || [], context.targetIndex ?? -1) >= 0;
  }
  if (card?.trigger === "chainNegate") {
    return Boolean(context.targetEffectId);
  }
  return true;
}

export function trapTriggerText(trigger) {
  return trapDefinition(trigger)?.triggerText || "未知触发";
}

export function trapConsumesAttack(trigger) {
  return Boolean(trapDefinition(trigger)?.consumesAttack);
}

export function trapSummaryText(trigger) {
  const definition = trapDefinition(trigger);
  if (!definition) return "未知触发";
  const attackCost = definition.consumesAttack ? " / 消耗攻击" : "";
  return `${definition.triggerText} / ${definition.caption}${attackCost}`;
}

function monsterText(card) {
  if (!card) return "未知目标";
  return `${card.name}（攻击 ${totalAtk(card)} / 守备 ${totalDef(card)}）`;
}

function attackEventText({ owner = null, rival = null, context = {} } = {}) {
  const attacker = rival?.field?.[context.attackerIndex];
  const target = context.targetIndex >= 0 ? owner?.field?.[context.targetIndex] : null;
  const targetText = target ? `你的${monsterText(target)}` : "你本人";
  return `对手的${monsterText(attacker)}正在攻击${targetText}`;
}

export function trapResponsePreviewText(trap, { owner = null, context = {} } = {}) {
  if (trap?.trigger !== "redirectAttack") return "";
  const currentTarget = context.targetIndex >= 0 ? owner?.field?.[context.targetIndex] : null;
  const redirectIndex = selectRedirectTarget(owner?.field || [], context.targetIndex ?? -1);
  const redirectTarget = owner?.field?.[redirectIndex];
  if (!redirectTarget) return "当前没有可换位的其他怪兽。";
  const warning = currentTarget && totalDef(redirectTarget) < totalDef(currentTarget)
    ? ` 注意：换位目标守备 ${totalDef(redirectTarget)} 低于当前目标守备 ${totalDef(currentTarget)}。`
    : "";
  return `发动后会把攻击改为你的${monsterText(redirectTarget)}。${warning}`;
}

export function trapResponseEventText(eventName, { owner = null, rival = null, context = {} } = {}, { compact = false } = {}) {
  if (eventName === "attack" || eventName === "direct") {
    if (!compact) return attackEventText({ owner, rival, context });
    const attacker = rival?.field?.[context.attackerIndex];
    const target = context.targetIndex >= 0 ? owner?.field?.[context.targetIndex] : null;
    return `${attacker?.name || "对手怪兽"} → ${target?.name || "我方玩家"}`;
  }
  if (eventName === "chain") {
    return `对手发动了陷阱${context.sourceTrap?.name ? `「${context.sourceTrap.name}」` : ""}`;
  }
  return `对手召唤了 ${compact ? context.summoned?.name || "怪兽" : monsterText(context.summoned)}`;
}

export function trapActivationText(trap, eventName, details = {}) {
  const eventText = trapResponseEventText(eventName, details);
  const preview = trapResponsePreviewText(trap, details);
  return `${eventText}。${preview ? `${preview} ` : ""}是否连锁发动「${trap.name}」？${trap.text}`;
}
