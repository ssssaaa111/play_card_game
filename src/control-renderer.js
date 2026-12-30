import { isSupportTargetSelection } from "./target-selection.js";

function pending(value) {
  return Boolean(value);
}

export function buildDuelControlsView({
  opponentTurn = false,
  started = false,
  gameOver = false,
  paused = false,
  setupModalOpen = false,
  actions = {},
  canUseTurnControls = false,
  turnStatus = "",
  canAct = false,
  pendingTarget = null,
  pendingFusion = null,
  pendingTribute = null,
  selectedHandReady = false,
  selectedHandName = "",
  selectedHandReason = "",
  targetPrompt = "",
  targetSelectionStatus = null,
  fusionStatus = null,
  selectionPrompt = "",
  selectionCompactText = "",
  confirmLabel = "确认",
  selectionMode = "",
  placementKind = "",
  touchArena = false,
  phase = "ready",
  selectedPlayerMonster = false,
  selectedPlayerMonsterName = "",
  selectedPlayerMonsterMode = "attack",
  selectedPlayerMonsterCanAttack = false,
  selectedPlayerMonsterAttackReason = "",
  selectedPlayerMonsterAttackIntent = false,
  attackConfirmation = false,
  attackTargetChosen = false,
  selectedPlayerMonsterCanChangeMode = selectedPlayerMonster,
  selectedPlayerMonsterModeReason = "",
  focusedCard = null,
  soundOn = true,
  musicOn = true,
  musicMode = "idle",
  musicPlaying = false,
  musicVolume = 1,
  voiceOn = true
} = {}) {
  const hasTarget = pending(pendingTarget);
  const hasFusion = pending(pendingFusion);
  const hasTribute = pending(pendingTribute);
  const hasPendingSelection = hasTarget || hasFusion || hasTribute;
  const turnControlsDisabled = !canUseTurnControls || hasPendingSelection || opponentTurn;
  const currentConfirmLabel = hasTarget
    ? targetSelectionStatus?.confirmLabel || "确认发动"
    : confirmLabel;
  const singleTarget = hasTarget && Boolean(targetSelectionStatus?.singleTarget);
  const singleChoice = !hasTarget && selectionMode === "single";
  const multipleChoice = !hasTarget && selectionMode === "multiple";
  const cancelLabel = singleTarget || singleChoice ? "取消" : hasTarget ? "取消目标" : "取消选择";
  const showChoiceActions = canAct && (hasPendingSelection || selectedHandReady);
  const selectedMonsterInDefense = selectedPlayerMonsterMode === "defense";
  const attackDisabled = hasPendingSelection || !canAct || !selectedPlayerMonsterCanAttack || (attackConfirmation && !attackTargetChosen);
  const attackTitle = attackConfirmation
    ? attackTargetChosen ? "按当前目标确认攻击" : "请先点选攻击目标"
    : selectedPlayerMonsterAttackIntent
    ? "正在选择攻击目标"
    : selectedPlayerMonsterAttackReason || "选择攻击目标";
  const attackText = attackConfirmation ? "确认攻击" : attackDisabled
    ? (selectedMonsterInDefense ? "守备中" : "不可攻击")
    : selectedPlayerMonsterAttackIntent ? "选目标中" : "攻击";
  const modeDisabled = hasPendingSelection || !canAct || phase !== "main" || !selectedPlayerMonsterCanChangeMode;
  const modeTitle = selectedPlayerMonsterModeReason || "切换所选怪兽的攻击／守备表示";
  const modeActionText = selectedMonsterInDefense ? "转攻击" : "转守备";
  let choiceText = "";
  let compactChoiceText = selectionCompactText;
  const graveTarget = touchArena && hasTarget && ["ownGraveMonster", "ownGraveCard"].includes(pendingTarget.mode);
  const supportTarget = touchArena && isSupportTargetSelection(pendingTarget);
  const monsterTarget = hasTarget && pendingTarget.effect !== "splitToken" &&
    ["ownMonster", "enemyMonster"].includes(pendingTarget.mode);

  if (hasTarget) {
    choiceText = targetSelectionStatus?.text || targetPrompt;
    compactChoiceText = "";
    if (graveTarget) {
      const action = pendingTarget.mode === "ownGraveMonster" ? "特殊召唤" : "回卡组顶再抽 1";
      compactChoiceText = targetSelectionStatus?.complete
        ? `${pendingTarget.cardName}\n${targetSelectionStatus.selectedTarget?.card.name || targetSelectionStatus.selectedName}\n${action}`
        : `${pendingTarget.cardName}\n点选墓地卡\n${targetSelectionStatus?.legalCount ?? 0} 张可选`;
    } else if (supportTarget) {
      // selectedName already masks face-down cards and includes the slot number.
      compactChoiceText = pendingTarget.cardName + "\n" + (targetSelectionStatus?.selectedName?.replace("（", "\n").replace(/）$/, "") ||
        `点选敌方魔陷\n${targetSelectionStatus?.legalCount ?? 0} 张可选`);
    } else if (touchArena && monsterTarget) {
      const target = targetSelectionStatus?.selectedTarget;
      const side = pendingTarget.mode === "ownMonster" ? "我方" : "敌方";
      compactChoiceText = target
        ? `${pendingTarget.cardName}\n${target.card.name}\n${side}怪兽区 ${target.index + 1}`
        : `${pendingTarget.cardName}\n点选${side}怪兽\n${targetSelectionStatus?.legalCount ?? 0} 个可选`;
    } else if (pendingTarget.effect !== "splitToken") {
      compactChoiceText = targetSelectionStatus?.complete
        ? `${pendingTarget.cardName} → ${targetSelectionStatus.selectedName}`
        : `${pendingTarget.cardName} · ${targetSelectionStatus?.legalCount ?? 0} 个可选`;
    }
  } else if (hasFusion) {
    const fusionName = pendingFusion?.cardName || selectedHandName;
    choiceText = selectionPrompt || (fusionStatus?.needsResult
      ? `${fusionName}：先选择融合结果。`
      : `${fusionName}：选择融合素材 ${fusionStatus?.selectedCount || 0}/${fusionStatus?.requiredCount || 0}。`);
  } else if (hasTribute && selectionPrompt) {
    choiceText = selectionPrompt;
  } else if (showChoiceActions) {
    if (placementKind) {
      const zone = placementKind === "summon" ? "召唤区" : "魔陷区";
      compactChoiceText = `${selectedHandName}\n点选${zone}\n点空白取消`;
    }
    choiceText = placementKind && selectedHandReason
      ? selectedHandReason
      : `${selectedHandName}：${selectedHandReason || "确认后发动。"}`;
  }

  const volumePercent = Math.round(Number(musicVolume) * 100);
  const commandActive = showChoiceActions || selectedPlayerMonster;
  const commandMode = commandActive && !opponentTurn && canAct ? "selection"
    : turnControlsDisabled ? "waiting" : "turn";
  const commandTitle = commandMode !== "selection" ? "操作区"
    : attackConfirmation && attackTargetChosen ? "攻击预览"
    : hasTarget || attackConfirmation ? "选择目标"
    : hasFusion || hasTribute ? "选择素材"
    : selectedPlayerMonster ? "怪兽操作" : "手牌操作";

  return {
    mobileCommands: {
      mode: commandMode,
      title: commandTitle,
      wait: gameOver ? "对局结束" : paused ? "已暂停" : opponentTurn ? "对方回合" : "处理中…"
    },
    start: {
      disabled: setupModalOpen || (started && !gameOver),
      title: setupModalOpen ? "请点击准备面板里的开始决斗" : "开始决斗"
    },
    pause: {
      disabled: !started || gameOver,
      text: paused ? "继续" : "暂停"
    },
    skipAttack: {
      disabled: turnControlsDisabled || !actions.attack,
      title: turnControlsDisabled ? turnStatus || "放弃本回合剩余攻击机会"
        : actions.attack ? "放弃本回合剩余攻击机会" : "没有可跳过的攻击"
    },
    endTurn: {
      disabled: turnControlsDisabled,
      text: "结束回合",
      title: turnControlsDisabled ? turnStatus || "结束你的回合" : "结束你的回合"
    },
    sound: {
      text: soundOn ? "音效 开" : "音效 关",
      off: !soundOn
    },
    music: {
      text: musicOn ? (musicMode === "critical" ? "音乐 紧张" : "音乐 开") : "音乐 关",
      off: !musicOn,
      critical: musicOn && musicMode === "critical",
      mode: musicMode,
      playing: musicPlaying,
      pressed: musicOn,
      volumePercent,
      volumeDisabled: !musicOn
    },
    voice: {
      text: voiceOn ? "语音 开" : "语音 关",
      off: !voiceOn
    },
    hand: {
      confirmText: currentConfirmLabel,
      confirmDisabled: hasTarget ? !targetSelectionStatus?.complete : !selectedHandReady,
      cancelText: cancelLabel,
      cancelDisabled: !canAct || (!hasPendingSelection && !selectedHandReady)
    },
    choice: {
      hidden: !showChoiceActions,
      text: choiceText,
      compactText: touchArena && (hasFusion || hasTribute)
        ? compactChoiceText.replace(" · ", "\n") : compactChoiceText,
      confirmText: currentConfirmLabel,
      confirmDisabled: hasTarget ? !targetSelectionStatus?.complete : !selectedHandReady,
      cancelText: cancelLabel,
      cancelDisabled: !canAct,
      target: hasTarget,
      targetSingle: singleTarget,
      single: singleChoice,
      multiple: multipleChoice,
      selectionMode: singleTarget ? "single" : selectionMode || "none",
      targetStep: hasTarget ? (singleTarget ? "single" : targetSelectionStatus?.complete ? "confirm" : "select") : "none",
      fusion: hasFusion,
      placement: Boolean(placementKind),
      boardChoice: Boolean(placementKind) || hasFusion || hasTribute || monsterTarget || graveTarget || supportTarget,
      placementKind,
      material: hasFusion || hasTribute,
      split: pendingTarget?.effect === "splitToken"
    },
    modeDisabled,
    modeTitle,
    modeText: modeActionText,
    fieldAction: {
      hidden: !selectedPlayerMonster || hasPendingSelection,
      name: selectedPlayerMonsterName || "所选怪兽",
      confirmation: attackConfirmation,
      status: attackConfirmation && attackTargetChosen
        ? "目标已选 · 可确认攻击"
        : selectedPlayerMonsterAttackIntent
        ? "请选择高亮目标"
        : selectedPlayerMonsterCanAttack
          ? "可攻击 · 选择目标"
          : selectedPlayerMonsterAttackReason || "选择下一步行动",
      attack: {
        disabled: attackDisabled,
        text: attackText,
        title: attackTitle,
        active: selectedPlayerMonsterAttackIntent
      },
      cancelText: selectedPlayerMonsterAttackIntent ? "取消攻击" : "取消",
      detailDisabled: !focusedCard
    },
    fieldMode: {
      hidden: false,
      disabled: modeDisabled,
      text: modeDisabled ? (selectedMonsterInDefense ? "守备中" : "攻击中") : modeActionText,
      title: modeTitle,
      defense: selectedMonsterInDefense
    },
    detailDisabled: !focusedCard
  };
}

export function renderDuelControls(elements, view) {
  if (!elements || !view) return false;

  elements.startBtn.disabled = view.start.disabled;
  elements.startBtn.title = view.start.title;
  elements.pauseBtn.disabled = view.pause.disabled;
  elements.pauseBtn.textContent = view.pause.text;
  elements.skipAttackBtn.disabled = view.skipAttack.disabled;
  elements.skipAttackBtn.title = view.skipAttack.title;
  elements.endTurnBtn.disabled = view.endTurn.disabled;
  elements.endTurnBtn.textContent = view.endTurn.text;
  elements.endTurnBtn.title = view.endTurn.title;
  if (elements.mobileCommands) {
    elements.mobileCommands.dataset.mode = view.mobileCommands.mode;
    if (elements.mobileCommandTitle.textContent !== view.mobileCommands.title) {
      elements.mobileCommandTitle.textContent = view.mobileCommands.title;
    }
    elements.mobileCommandWait.textContent = view.mobileCommands.mode === "waiting" ? view.mobileCommands.wait : "";
  }

  elements.soundBtn.textContent = view.sound.text;
  elements.soundBtn.classList.toggle("sound-off", view.sound.off);
  elements.musicBtn.textContent = view.music.text;
  elements.musicBtn.classList.toggle("sound-off", view.music.off);
  elements.musicBtn.classList.toggle("music-critical", view.music.critical);
  elements.musicBtn.dataset.mode = view.music.mode;
  elements.musicBtn.dataset.playing = String(view.music.playing);
  elements.musicBtn.setAttribute("aria-pressed", String(view.music.pressed));
  elements.musicVolume.value = String(view.music.volumePercent);
  elements.musicVolume.disabled = view.music.volumeDisabled;
  elements.musicVolume.style.setProperty("--music-volume", `${view.music.volumePercent}%`);
  elements.voiceBtn.textContent = view.voice.text;
  elements.voiceBtn.classList.toggle("sound-off", view.voice.off);

  elements.handConfirmBtn.textContent = view.hand.confirmText;
  elements.handConfirmBtn.disabled = view.hand.confirmDisabled;
  elements.handCancelBtn.textContent = view.hand.cancelText;
  elements.handCancelBtn.disabled = view.hand.cancelDisabled;

  if (elements.choiceActions) {
    elements.choiceActions.hidden = view.choice.hidden;
    if (!view.choice.hidden) {
      elements.choiceText.textContent = view.choice.text;
      elements.choiceConfirmBtn.textContent = view.choice.confirmText;
      elements.choiceConfirmBtn.disabled = view.choice.confirmDisabled;
      elements.choiceCancelBtn.textContent = view.choice.cancelText;
      elements.choiceCancelBtn.disabled = view.choice.cancelDisabled;
    }
    if (elements.compactChoiceText) {
      elements.compactChoiceText.hidden = view.choice.hidden || !view.choice.compactText;
      if (elements.compactChoiceText.textContent !== view.choice.compactText) {
        elements.compactChoiceText.textContent = view.choice.compactText;
      }
    }
    elements.choiceActions.classList.toggle("fusion-choice", view.choice.fusion);
    elements.choiceActions.classList.toggle("material-choice", view.choice.material);
    elements.choiceActions.classList.toggle("target-choice", view.choice.target);
    elements.choiceActions.classList.toggle("single-target", view.choice.targetSingle);
    elements.choiceActions.classList.toggle("single-choice", view.choice.single);
    elements.choiceActions.classList.toggle("multiple-choice", view.choice.multiple);
    elements.choiceActions.classList.toggle("placement-choice", view.choice.placement);
    elements.choiceActions.classList.toggle("board-choice", view.choice.boardChoice);
    elements.choiceActions.dataset.selectionMode = view.choice.selectionMode;
    elements.choiceActions.dataset.placementKind = view.choice.placementKind;
    elements.choiceActions.dataset.targetStep = view.choice.targetStep;
    elements.choiceActions.classList.toggle("split-choice", view.choice.split);
  }

  elements.modeBtn.disabled = view.modeDisabled;
  elements.modeBtn.title = view.modeTitle;
  elements.modeBtn.textContent = view.modeText;
  if (elements.detailAttackBtn) {
    elements.detailAttackBtn.hidden = view.fieldAction.hidden;
    elements.detailAttackBtn.disabled = view.fieldAction.attack.disabled;
    elements.detailAttackBtn.title = view.fieldAction.attack.title;
    elements.detailAttackBtn.classList.toggle("is-active", view.fieldAction.attack.active);
    elements.detailAttackBtn.setAttribute("aria-pressed", String(view.fieldAction.attack.active));
    elements.detailAttackBtn.textContent = view.fieldAction.attack.text;
  }
  if (elements.detailSelectionCancelBtn) {
    elements.detailSelectionCancelBtn.hidden = view.fieldAction.hidden;
    elements.detailSelectionCancelBtn.textContent = view.fieldAction.cancelText;
  }
  if (elements.fieldActionBar) {
    elements.fieldActionBar.hidden = view.fieldAction.hidden;
    elements.fieldActionBar.dataset.attackConfirmation = String(view.fieldAction.confirmation);
    elements.fieldActionName.textContent = view.fieldAction.name;
    elements.fieldActionStatus.textContent = view.fieldAction.status;
    elements.fieldAttackBtn.disabled = view.fieldAction.attack.disabled;
    elements.fieldAttackBtn.title = view.fieldAction.attack.title;
    elements.fieldAttackBtn.classList.toggle("is-active", view.fieldAction.attack.active);
    if (view.fieldAction.confirmation) elements.fieldAttackBtn.removeAttribute("aria-pressed");
    else elements.fieldAttackBtn.setAttribute("aria-pressed", String(view.fieldAction.attack.active));
    elements.fieldAttackLabel.textContent = view.fieldAction.attack.text;
    if (elements.fieldCancelLabel) elements.fieldCancelLabel.textContent = view.fieldAction.cancelText;
    elements.fieldDetailBtn.disabled = view.fieldAction.detailDisabled;
  }
  if (elements.fieldModeBtn) {
    elements.fieldModeBtn.disabled = view.fieldMode.disabled;
    elements.fieldModeBtn.title = view.fieldMode.title;
    elements.fieldModeBtn.dataset.mode = view.fieldMode.defense ? "defense" : "attack";
    elements.fieldModeBtn.classList.toggle("is-defense", view.fieldMode.defense);
    elements.fieldModeBtn.setAttribute("aria-pressed", String(view.fieldMode.defense));
    if (elements.fieldModeLabel) elements.fieldModeLabel.textContent = view.fieldMode.text;
  }
  elements.detailBtn.disabled = view.detailDisabled;
  return true;
}
