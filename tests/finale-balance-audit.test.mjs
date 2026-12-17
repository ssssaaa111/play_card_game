import test from "node:test";
import assert from "node:assert/strict";

import { createDuelist } from "../src/deck.js";
import { buildEngineStateFromUiState } from "../src/engine-adapter.js";
import { GameEngine, Phase } from "../src/game-engine.js";
import { buildScenarioState } from "../src/scenario-state.js";
import {
  analyzeFinaleBalance,
  auditAscensionStarProgress,
  compareAscensionRebuildRuns,
  summarizeAscensionDuel,
  summarizeAscensionLateRuns,
  summarizeAscensionRuns,
  summarizeFinalePressureSamples,
  simulateFinaleDeployment
} from "../src/finale-balance-audit.js";

test("Star audit separates too few tributes, a spent normal summon and an extra summon window", () => {
  const setup = buildScenarioState({
    playerDeck: [],
    aiDeck: [],
    aiField: ["trio-moon-warden", "iron-guardian", "nova-squire"],
    aiHand: ["trio-star-herald", "ember-drake", "twin-summon"]
  });
  const initial = buildEngineStateFromUiState({
    player: { ...createDuelist("player"), ...setup.player },
    ai: { ...createDuelist("ai"), ...setup.ai },
    turn: "ai",
    phase: Phase.main
  });
  const [star, drake, doubleSummon] = initial.players.ai.hand;
  const [, guardian, squire] = initial.players.ai.monsterZone;
  const engine = new GameEngine(initial);
  engine.dispatch({ type: "SUMMON_MONSTER", playerId: "ai", cardId: drake, index: 3 });
  engine.dispatch({ type: "ACTIVATE_CARD", playerId: "ai", cardId: doubleSummon });
  engine.dispatch({ type: "SUMMON_MONSTER", playerId: "ai", cardId: star, index: 1, tributeCardIds: [guardian, squire, drake] });

  const report = auditAscensionStarProgress(initial, engine.getState().events);
  const samples = report.turns[0].samples;
  assert.deepEqual(samples.map(({ status }) => status), ["insufficient-tributes", "no-summon-left", "legal"]);
  assert.deepEqual(samples.map(({ tributeCandidates }) => tributeCandidates.length), [2, 3, 3]);
  assert.deepEqual(samples.map(({ normalSummonAvailable }) => normalSummonAvailable), [true, false, false]);
  assert.deepEqual(samples.map(({ extraSummons }) => extraSummons), [0, 0, 1]);
  assert.equal(report.firstStarInHand.eventId, null);
  assert.equal(report.starSummonedAiTurn, report.moonAiTurn);
});

test("ascension audit separates actual tributes, opening disruption and gods absent at game end", () => {
  const sun = "trio-sun-judicator";
  const moon = "trio-moon-warden";
  const cards = {
    sun: { templateId: sun, type: "monster", ownerId: "ai" },
    moon: { templateId: moon, type: "monster", ownerId: "ai" },
    pawn: { templateId: "nova-squire", type: "monster", ownerId: "ai" },
    runner: { templateId: "spark-runner", type: "monster", ownerId: "player" }
  };
  const events = [
    { type: "CARD_DESTROYED", playerId: "ai", cardId: "pawn", sourceCardId: "runner" },
    { type: "CARDS_DRAWN", playerId: "ai", count: 5 },
    { type: "TURN_STARTED", playerId: "ai" },
    { type: "CARD_TRIBUTED", playerId: "ai", cardTemplateId: "iron-guardian", tributeKind: "normal", summonCardId: "sun" },
    { type: "CARD_TRIBUTED", playerId: "ai", cardTemplateId: "spark-split-token", tributeKind: "token", summonCardId: "sun" },
    { type: "CARD_TRIBUTED", playerId: "ai", cardTemplateId: "flare-gale-archon", tributeKind: "fusion", summonCardId: "sun" },
    { type: "MONSTER_SUMMONED", playerId: "ai", cardId: "sun", summonType: "tribute" },
    { type: "MONSTER_SUMMONED", playerId: "ai", cardId: "moon", summonType: "special" },
    { type: "CARD_ACTIVATED", playerId: "ai", cardType: "trap" },
    { type: "TURN_STARTED", playerId: "player" },
    { type: "CARD_DESTROYED", playerId: "ai", cardId: "sun", sourceCardId: "runner" },
    { type: "GAME_OVER_DECLARED", winnerId: "player", reason: "lp-zero" }
  ];
  const duel = summarizeAscensionDuel(events, cards);
  assert.equal(duel.turns, 3);
  assert.equal(duel.aiTurns, 1);
  assert.equal(duel.aiCardsDrawn, 5);
  assert.equal(duel.openingTributeBodiesDestroyed, 1);
  assert.equal(duel.godsDestroyed, 1);
  assert.equal(duel.aiTrapActivations, 1);
  assert.equal(duel.deployments.length, 1);
  assert.equal(duel.deployments[0].aiTurn, 1);

  const summary = summarizeAscensionRuns([duel, { ...duel, winner: "ai", deployments: [] }]);
  assert.equal(summary.playerWinRate, 0.5);
  assert.equal(summary.averageTurns, 3);
  assert.deepEqual(summary.tributeKinds, { normal: 1, token: 1, fusion: 1 });
  assert.deepEqual(summary.gods[sun], { games: 1, rate: 0.5, averageFirstAiTurn: 1 });
  assert.deepEqual(summary.gods[moon], { games: 0, rate: 0, averageFirstAiTurn: null });
});

test("rebuild audit attributes removals after Moon and identifies a draw from the original shuffled tail", () => {
  const cards = {
    moon: { templateId: "trio-moon-warden", type: "monster", ownerId: "ai" },
    star: { templateId: "trio-star-herald", type: "monster", ownerId: "ai" },
    runner: { templateId: "spark-runner", type: "monster", ownerId: "player" },
    novice: { templateId: "nova-squire", type: "monster", ownerId: "ai" }
  };
  const report = summarizeAscensionDuel([
    { type: "TURN_STARTED", playerId: "ai" },
    { type: "CARDS_DRAWN", playerId: "ai", cardIds: ["returned"], count: 13 },
    { type: "MONSTER_SUMMONED", playerId: "ai", cardId: "moon", summonType: "tribute" },
    { type: "CARD_CREATED", cardId: "token", card: { templateId: "spark-fragment-token", type: "monster", ownerId: "ai" } },
    { type: "CARD_DESTROYED", playerId: "ai", cardId: "token", sourceCardId: "runner" },
    { type: "TURN_STARTED", playerId: "ai" },
    { type: "CARDS_DRAWN", playerId: "ai", cardIds: ["original-tail"], count: 1 },
    { type: "MONSTER_SUMMONED", playerId: "ai", cardId: "star", summonType: "tribute" },
    { type: "CARD_DESTROYED", playerId: "ai", cardId: "novice", sourceCardId: "runner" }
  ], cards, { tailCardIds: new Set(["original-tail"]) });

  assert.equal(report.aiCardsDrawn, 14);
  assert.equal(report.firstTailDrawAiTurn, 2);
  assert.deepEqual(report.rebuildBodiesDestroyed, [{ cardId: "spark-fragment-token", aiTurnsElapsed: 1 }]);
});

test("late audit distinguishes matching copies, a distinct hand overlap and resolved convergence", () => {
  const setup = buildScenarioState({
    playerDeck: [],
    aiDeck: ["trio-star-herald"],
    aiField: ["iron-guardian", "nova-squire", "void-hound"],
    aiHand: ["trio-moon-warden", "trio-moon-warden"]
  });
  const initial = buildEngineStateFromUiState({
    player: { ...createDuelist("player"), ...setup.player },
    ai: { ...createDuelist("ai"), ...setup.ai },
    turn: "ai",
    phase: Phase.draw
  });
  const [moon] = initial.players.ai.hand;
  const [star] = initial.players.ai.deck;
  const tailCardIds = new Set([star]);
  const engine = new GameEngine(initial);
  engine.dispatch({ type: "RESOLVE_TURN_DRAW", playerId: "ai" });
  const drawEvents = engine.getState().events;
  const beforeSummon = auditAscensionStarProgress(initial, drawEvents, { tailCardIds });
  assert.deepEqual(beforeSummon.lateConvergence.firstOverlap.gods, ["trio-moon-warden", "trio-star-herald"]);
  assert.equal(beforeSummon.lateConvergence.firstOverlap.eventId, drawEvents.find(({ type }) => type === "CARDS_DRAWN").id);
  assert.equal(beforeSummon.lateConvergence.firstLegalSummon, null);
  assert.equal(summarizeAscensionDuel(drawEvents, initial.cards, { tailCardIds }).convergences, 0);

  engine.dispatch({ type: "SUMMON_MONSTER", playerId: "ai", cardId: moon, index: 0, tributeCardIds: initial.players.ai.monsterZone });
  const events = engine.getState().events;
  const starProgress = auditAscensionStarProgress(initial, events, { tailCardIds });
  const duel = summarizeAscensionDuel(events, initial.cards, { tailCardIds });
  assert.equal(starProgress.lateConvergence.firstLegalSummon.sourceGod, "trio-moon-warden");
  assert.equal(starProgress.starSummonedAiTurn, null);
  assert.deepEqual(duel.convergenceEvents, [{
    aiTurn: 0,
    afterTailDraw: true,
    sourceGod: "trio-moon-warden",
    joinedGods: ["trio-star-herald"]
  }]);
  assert.equal(summarizeAscensionDuel(events, initial.cards).convergenceEvents[0].afterTailDraw, false);

  const summary = summarizeAscensionLateRuns([
    { ...duel, starProgress, turns: 19, winner: "ai" },
    { ...summarizeAscensionDuel(drawEvents, initial.cards, { tailCardIds }), starProgress: beforeSummon, turns: 41 }
  ]);
  assert.deepEqual(summary, {
    games: 2,
    completedGames: 1,
    averageCompletedTurns: 19,
    averageObservedTurns: 30,
    starDebuts: 1,
    starDebutRate: 0.5,
    independentStarDebuts: 0,
    reachedTail: 2,
    tailHandOverlap: 2,
    tailLegalSummon: 1,
    tailConvergenceGames: 1,
    preTailConvergenceGames: 0
  });
});

test("rebuild comparison reports an exact delay only for matching checkpoints and observed Star deployments", () => {
  const checkpoint = { aiTurns: 4, player: { lp: 2400 }, ai: { lp: 5300 } };
  const hold = { seed: 20, rebuildCheckpoint: checkpoint, rebuildBodiesDestroyed: [], deployments: [{ god: "trio-star-herald", aiTurn: 7 }] };
  const attack = {
    ...hold,
    aiTurns: 9,
    rebuildBodiesDestroyed: [{ cardId: "nova-squire" }],
    deployments: [{ god: "trio-star-herald", aiTurn: 9 }]
  };
  assert.equal(compareAscensionRebuildRuns(attack, hold).exactDelay, 2);
  assert.equal(compareAscensionRebuildRuns({ ...attack, rebuildCheckpoint: null }, hold).exactDelay, null);
  assert.equal(compareAscensionRebuildRuns({ ...attack, deployments: [], rebuildStop: "observation-limit" }, hold).minimumDelay, 3);
  assert.equal(compareAscensionRebuildRuns({ ...attack, deployments: [], rebuildStop: "game-over" }, hold).minimumDelay, null);
});

test("finale pressure metrics distinguish effective attacks, trap exchanges, and censored survival", () => {
  const cards = {
    sun: { templateId: "trio-sun-judicator" },
    moon: { templateId: "trio-moon-warden" },
    star: { templateId: "trio-star-herald" },
    snare: { templateId: "trio-solar-snare", type: "trap" }
  };
  const report = summarizeFinalePressureSamples([
    {
      id: "resolved-pressure",
      cards,
      initialTrioCardIds: ["sun", "moon", "star"],
      finalTrioCardIds: ["sun", "moon", "star"],
      fullTrioEstablished: true,
      events: [
        { id: 1, type: "TURN_STARTED", playerId: "ai" },
        { id: 2, type: "ATTACK_DECLARED", playerId: "ai", attackerCardId: "sun", targetCardId: "target" },
        { id: 3, type: "DAMAGE_DEALT", playerId: "player", sourceCardId: "sun", amount: 300 },
        { id: 4, type: "AFTER_ATTACK_EFFECT_RESOLVED", sourceCardId: "sun", resultEventIds: [3] },
        {
          id: 5,
          type: "BATTLE_RESOLVED",
          declarationEventId: 2,
          attackerCardId: "sun",
          outcome: { kind: "attackWin", rawDamage: 400, destroysTarget: true }
        }
      ]
    },
    {
      id: "trap-exchange",
      cards,
      initialTrioCardIds: ["sun", "moon", "star"],
      finalTrioCardIds: ["moon", "star"],
      fullTrioEstablished: true,
      events: [
        { id: 10, type: "ATTACK_DECLARED", playerId: "ai", attackerCardId: "sun", targetCardId: "target" },
        { id: 11, type: "CARD_ACTIVATED", playerId: "player", cardId: "snare", cardType: "trap" },
        { id: 12, type: "CARD_DESTROYED", cardId: "sun", sourceCardId: "snare", reason: "effect" },
        { id: 13, type: "ATTACK_CANCELED", declarationEventId: 10, attackerCardId: "sun" },
        { id: 14, type: "TURN_STARTED", playerId: "ai" }
      ]
    }
  ]);

  assert.deepEqual(report.deployment, {
    probes: 2,
    fullTrioEstablished: 2,
    rate: 1
  });
  assert.deepEqual(report.survival, {
    trackedGods: 6,
    destroyedGods: 1,
    ongoingAtAuditEnd: 5,
    observedTurns: 5,
    averageObservedTurns: 0.8333
  });
  assert.deepEqual(report.attacks, {
    declared: 2,
    resolved: 1,
    effective: 1,
    effectiveRate: 0.5
  });
  assert.deepEqual(report.trapExchanges, {
    responses: 1,
    trioGodsRemoved: 1,
    rate: 1
  });
  assert.deepEqual(report.afterAttackEffects, {
    resolved: 1,
    damageEvents: 1,
    damage: 300
  });
});

test("authored finale opening guarantees a legal three-tribute full trio deployment", () => {
  const report = analyzeFinaleBalance({
    samples: 40,
    seed: "finale-authored-opening"
  });

  assert.deepEqual(report.authored.opening.cards, [
    "trio-moon-dominion",
    "trio-sun-judicator",
    "trio-moon-warden",
    "trio-star-herald",
    "mirror-snare"
  ]);
  assert.equal(report.authored.opening.fullTrioReady, true);
  assert.equal(report.authored.opening.fullPressurePackage, true);
  assert.equal(report.authored.deployment.legal, true);
  assert.equal(report.authored.deployment.tributeCount, 3);
  assert.equal(report.authored.deployment.convergenceCount, 2);
  assert.equal(report.authored.deployment.fullTrioEstablished, true);
  assert.equal(report.authored.deployment.lockedByConvergence, 2);
  assert.equal(report.authored.deployment.immediatelyAttackable, 1);
  assert.equal(report.authored.deployment.totalPrintedAtkOnField, 7500);
  assert.deepEqual(report.pressure.auditWindow, {
    probes: ["next-turn-attacks", "attack-destroy-trap"],
    aiTurnsObservedPerProbe: 1,
    survivalValuesAreLowerBounds: true
  });
  assert.equal(report.pressure.deployment.rate, 1);
  assert.deepEqual(report.pressure.attacks, {
    declared: 4,
    resolved: 3,
    effective: 3,
    effectiveRate: 0.75
  });
  assert.equal(report.pressure.survival.averageObservedTurns, 0.8333);
  assert.deepEqual(report.pressure.afterAttackEffects, {
    resolved: 1,
    damageEvents: 1,
    damage: 300
  });
  assert.deepEqual(report.pressure.trapExchanges, {
    responses: 1,
    trioGodsRemoved: 1,
    rate: 1
  });
});

test("losing one of four opening tribute bodies still permits the authored trio deployment", () => {
  const report = simulateFinaleDeployment({
    tributeBodies: 3,
    sampleId: "tribute-disruption"
  });

  assert.equal(report.legal, true);
  assert.equal(report.reason, null);
  assert.equal(report.tributeCount, 3);
  assert.equal(report.convergenceCount, 2);
  assert.equal(report.fullTrioEstablished, true);
});

test("losing two opening tribute bodies blocks the authored trio deployment without a partial summon", () => {
  const report = simulateFinaleDeployment({
    tributeBodies: 2,
    sampleId: "double-tribute-disruption"
  });

  assert.equal(report.legal, false);
  assert.equal(report.reason, "insufficient-tributes");
  assert.equal(report.tributeCount, 0);
  assert.equal(report.convergenceCount, 0);
  assert.equal(report.fullTrioEstablished, false);
  assert.deepEqual(report.trioOnField, []);
});

test("existing attack-destroy response can remove the tribute-summoned trio source", () => {
  const report = simulateFinaleDeployment({
    tributeBodies: 3,
    includeAttackDestroyTrap: true,
    sampleId: "trap-vulnerability"
  });

  assert.equal(report.legal, true);
  assert.equal(report.trapResult.trapTemplateId, "trio-solar-snare");
  assert.equal(report.trapResult.sourceGodTemplateId, "trio-sun-judicator");
  assert.equal(report.trapResult.sourceGodDestroyed, true);
  assert.equal(report.trapResult.destroyEvents, 1);
  assert.deepEqual(new Set(report.trapResult.remainingTrioGods), new Set([
    "trio-moon-warden",
    "trio-star-herald"
  ]));
});

test("shuffled finale opening audit is deterministic and checkpoint rates are monotonic", () => {
  const options = {
    samples: 200,
    seed: "finale-shuffle-determinism",
    drawCheckpoints: [5, 6, 8, 10, 12]
  };
  const first = analyzeFinaleBalance(options);
  const second = analyzeFinaleBalance(options);

  assert.deepEqual(first, second);
  assert.equal(first.deck.size, 40);
  assert.deepEqual(first.deck.trioGodCopies, {
    "trio-sun-judicator": 4,
    "trio-moon-warden": 4,
    "trio-star-herald": 4
  });
  let previousAllThreeRate = 0;
  for (const checkpoint of first.drawCheckpoints) {
    const entry = first.shuffled.checkpoints[checkpoint];
    assert.ok(entry.anyGodRate >= entry.twoDistinctGodsRate);
    assert.ok(entry.twoDistinctGodsRate >= entry.allThreeGodsRate);
    assert.ok(entry.allThreeGodsRate >= previousAllThreeRate);
    previousAllThreeRate = entry.allThreeGodsRate;
  }
  assert.ok(first.shuffled.earliestDraw.anyGod.median > 0);
  assert.ok(first.shuffled.earliestDraw.allThreeGods.median >= first.shuffled.earliestDraw.anyGod.median);
});

test("trio protection audit confirms high tribute cost without inherited divine immunity", () => {
  const report = analyzeFinaleBalance({
    samples: 20,
    seed: "finale-protection-profile"
  });

  assert.equal(report.protection.length, 3);
  for (const card of report.protection) {
    assert.equal(card.tributeCost, 3);
    assert.equal(card.destructionProtection, false);
    assert.equal(card.targetResistance, false);
    assert.equal(card.piercingDamage, false);
  }
});
