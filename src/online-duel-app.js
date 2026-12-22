import { createCardElement } from "./card-renderer.js";
import { createLiveBattleVfx } from "./live-battle-vfx.js";
import { renderHandCards } from "./hand-renderer.js?v=20261125-landscape-hand-1";
import { renderMonsterZones, renderSupportZones } from "./field-renderer.js?v=20261111-monster-status-1";
import { buildDuelControlsView } from "./control-renderer.js";
import { renderOnlineAttackPreview } from "./online-attack-preview-renderer.js?v=20261111-attack-choice-1";
import { createOnlineActionRunner } from "./online-action-runner.js?v=20261116-rapid-commands-1";
import { createDirectActivationTracker } from "./direct-activation.js";
import { createAudioController, createAudioSettings } from "./audio.js";
import { createAnimationController } from "./animation.js";
import { buildLifeDisplay } from "./life-display.js";
import { createPhaseStageController, phaseStageCue } from "./phase-stage.js";
import { renderTrapResponsePanel, buildTrapResponseView } from "./trap-response-renderer.js?v=20261202-chain-order-1";
import { selectTrapResponse } from "./response-state.js";
import { trapActivationText, trapResponsePreviewText } from "./traps.js?v=20261118-response-summary-1";
import { reconcileHandOrder, shiftHandCard, insertHandCard, sortHandCardsByType } from "./hand-order.js";
import { monsterAssets } from "./data.js";
import { OnlineDuelClient } from "./online-duel-client.js?v=20261114-network-recovery-1";
import { installOnlineLifecycle } from "./online-lifecycle.js?v=20261114-network-recovery-1";
import { installPublicReport } from "./public-report.js?v=20261203-export-retry-1";
import { readCustomDecks } from "./custom-decks.js";
import { normalizeOnlineDeckChoice, onlineDeckOptions } from "./online-decks.js?v=20261107-online-decks-1";
import { OnlineAuthClient } from "./online-auth-client.js?v=20261114-network-recovery-1";
import { onlineDisplayCard, onlineCard, onlineCardActions, onlineHandActionView, onlineTurnActionSummary, onlineTurnControlView, selectOnlineCard, onlineSelectionModel, onlineSelectionResetView, onlineBoardState, onlineInteractionView, onlineIdentityView, onlineSeriesView, onlineCardDetailView, onlineAttackIntent, onlineMonsterStatus, onlineResponseBattleView, onlinePendingCommandView, onlineInterruptedTrapResponseHint, onlineChainResponseDecisionView, onlineGameResultView, onlineRematchView, latestOnlineActionReceipt, chooseOnlineCard, onlineAttackDecisionView, onlineEffectDecisionView, onlineGraveChoiceView, onlineTributeDecisionView, onlineEventSound, onlineActionCue, onlineActionPresentation, onlineChainResolutionCue, onlineReconnectBrief, onlineEventTimeline, onlineConnectionView, onlineResponseTimerView, onlineTurnTimerView, onlineTrapResponseChoice } from "./online-duel-ui.js?v=20261127-response-retry-1";

const elements = Object.fromEntries([
  "authPanel", "authTitle", "authLead", "authLoginTab", "authRegisterTab", "authForm", "authHandle", "authDisplayField", "authDisplayName", "authPassword", "authSubmit", "authError", "accountBadge", "accountName", "accountHandle", "logoutButton",
  "app", "onlineTools", "onlineToolsToggle", "connectionStatus", "lobbyPanel", "playerName", "roomCodeInput", "createRoom", "joinRoom", "lobbyError",
  "roomPanel", "copyRoomCode", "readyButton", "seatGrid", "roomHint", "roomDeckSelect", "roomDeckRefresh", "roomDeckStatus", "roomDeckError", "spectatorConsent", "spectatorStatus", "watchRoomLink", "watchEntry", "onlineSpectatorCount", "duelPanel", "aiPanel", "playerPanel",
  "duelField", "aiTraps", "aiField", "playerField", "playerTraps", "turnLabel", "phaseLabel", "turnClock", "eventLog", "eventLogList", "eventLogClose", "logToggle", "logUnread", "logSelfGrave", "logSelfGraveCount", "logRivalGrave", "logRivalGraveCount",
  "handPanel", "hand", "handCount", "handReadyCount", "handReadyJump", "handGuide", "handSortType", "handNavigation", "handPrevious", "handNext", "handVisibleRange", "duelHint", "duelError", "versusStage", "versusPhase",
  "battleButton", "endTurnButton", "rivalDeckCount", "playerDeckCount", "rivalGraveLabel", "rivalGraveCount", "playerGraveLabel", "playerGraveCount", "rivalGrave", "playerGrave",
  "handCommand", "commandSignal", "commandIdle", "commandTitle", "commandHint", "fieldActionBar", "fieldActionName", "fieldActionStatus",
  "fieldAttackBtn", "fieldModeBtn", "fieldDetailBtn", "fieldCancelBtn", "choiceActions", "choiceText", "fieldTargets", "choiceConfirmBtn", "choiceCancelBtn",
  "cardInspector", "inspectorTitle", "inspectorKicker", "inspectorContext", "inspectorContent", "inspectorBack", "inspectorClose", "inspectorBackdrop", "graveChoiceActions", "graveChoiceStatus", "graveChoiceConfirm", "graveChoiceCancel", "viewerIdentity", "viewerName", "viewerSeatLabel", "onlineBattlePreview",
  "onlineResponse", "responseKicker", "responseTitle", "responseLead", "responseBattle", "responseAttackerName", "responseAttackerStat", "responseBattleBadge", "responseTargetName", "responseTargetStat", "responseBattleSummary", "responseCountdown", "responsePreview", "responseChain", "responseChoices", "responseStatus", "responseActivate", "responsePass", "responseError",
  "onlineResult", "resultKicker", "resultTitle", "resultSummary", "resultSelfLabel", "resultSelfName", "resultSelfLp", "resultRivalLabel", "resultRivalName", "resultRivalLp", "resultSeries", "resultSeriesScore", "resultSeriesDetail", "resultReview", "resultLobby", "resultRematch", "resultRematchStatus",
  "forfeitButton", "resultReopenButton", "onlineForfeit", "forfeitTitle", "forfeitSummary", "forfeitError", "forfeitCancel", "forfeitConfirm",
  "connectionOverlay", "connectionKicker", "connectionTitle", "connectionSummary", "connectionDetail", "connectionActions", "connectionRetry", "connectionLobby", "soundBtn", "lastChainButton", "effectLayer", "actionStage", "chainResolutionStage", "phaseStage",
  "recoveryBrief", "recoveryKicker", "recoveryTitle", "recoveryClose", "recoveryContent", "recoverySelfLabel", "recoverySelfName", "recoverySelfLp", "recoveryTurn", "recoveryPhase", "recoveryRivalLabel", "recoveryRivalName", "recoveryRivalLp", "recoveryStatus", "recoveryEvents", "recoveryLog", "recoveryReplay", "recoveryContinue"
].map((id) => [id, document.getElementById(id)]));

const STORAGE_KEY_PREFIX = "star-card-duel:online-session:v2";
const AUDIO_STORAGE_KEY = "star-card-duel:online-audio:v1";
const CHAIN_REPLAY_WAITING_LABEL = "响应结束后可回放";
const compactLandscapeVfx = window.matchMedia("(orientation: landscape) and (max-width: 1040px) and (max-height: 400px)");
const client = new OnlineDuelClient();
const publicReport = installPublicReport(client);
const authClient = new OnlineAuthClient();
let currentAccount = null;
let authMode = "login";
let authPending = false;
let actionPending = false;
let pendingCommand = null;
let interruptedCommand = null;
let selection = null;
let selectionView = null;
let trapChoice = null;
let handOrder = [];
let handNavigationFrame = null;
let locatedReadyCardId = null;
let inspectorReturnFocus = null;
let observedReceiptRoomCode = null;
let lastObservedEventId = 0;
let actionReceipt = null;
let pendingBattleReceipt = null;
let pendingAttackFocus = null;
let actionReceiptTimer = null;
let lastResponseSoundId = null;
let responseCountdownInterval = null;
let turnCountdownInterval = null;
let connectionCountdownInterval = null;
let pendingActionCue = null;
let deferredArrival = null;
let lastFieldPositions = new Map();
let cueCleanupTimer = null;
let actionStageTimer = null;
let actionStageCurrentKey = null;
let actionStageQueue = [];
const actionVfxTimers = new Set();
let chainResolutionTimer = null;
let chainResolutionActive = false;
let lastResultKey = null;
let resultRevealTimer = null;
let inspectorCollection = null;
let eventLogRoomCode = null;
let eventReadThroughId = 0;
let eventLogReturnFocus = null;
let transportState = "connecting";
let reconnectAttempt = 0;
let reconnectTimer = null;
let reconnectInFlight = false;
let recoveryResumePending = false;
let recoveryFailed = false;
let intentionalDisconnect = false;
let forfeitPending = false;
let rematchPending = false;
let rematchError = "";
let endTurnConfirmation = null;
let endTurnConfirmationTimer = null;
let roomDeckRoomCode = null;
let roomDeckDraft = null;
let roomDeckDirty = false;
let roomDeckPending = false;
let spectatorConsentPending = false;
let roomDeckChoices = [];
const directActivationTracker = createDirectActivationTracker();
const audioSettings = loadAudioSettings();
const audioController = createAudioController({
  getSettings: () => audioSettings,
  setSettings: (patch) => {
    Object.assign(audioSettings, patch);
    try { localStorage.setItem(AUDIO_STORAGE_KEY, JSON.stringify({ soundOn: audioSettings.soundOn })); } catch {}
    renderSoundButton();
  },
  announce: () => {}
});
const { playSound, toggleSound: toggleAudioSound, unlock: unlockAudio } = audioController;
const animationController = createAnimationController({
  document,
  window,
  els: {
    effectLayer: elements.effectLayer,
    playerField: elements.playerField,
    aiField: elements.aiField,
    playerTraps: elements.playerTraps,
    aiTraps: elements.aiTraps,
    playerPanel: elements.playerPanel,
    aiPanel: elements.aiPanel
  },
  monsterAssets,
  duelistName: (owner) => {
    const view = client.view;
    if (!view) return owner === "player" ? "你" : "对手";
    return seatName(view, owner === "player" ? view.viewerSeatId : view.opponentSeatId);
  },
  totalAtk: (card) => Math.max(0, Number(card?.atk || 0) + Number(card?.tempAtk || 0)),
  battleValue: (card) => card?.mode === "defense"
    ? Math.max(0, Number(card?.def || 0) + Number(card?.tempDef || 0))
    : Math.max(0, Number(card?.atk || 0) + Number(card?.tempAtk || 0)),
  playSound
});
const phaseStageController = createPhaseStageController({
  root: elements.phaseStage,
  window,
  canPlay: () => !actionStageTimer && elements.actionStage.hidden && !chainResolutionActive,
  onIdle: () => pumpActionStageQueue()
});
const runCommand = createOnlineActionRunner((pending, context) => {
  actionPending = pending;
  pendingCommand = pending ? context : null;
  render(client.view);
});
const assetForCard = (card) => monsterAssets[card.id] || "";
const arrivalVfx = createLiveBattleVfx({ root: elements.effectLayer, assetForCard });
function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}
function loadAudioSettings() {
  const settings = createAudioSettings();
  try {
    const saved = JSON.parse(localStorage.getItem(AUDIO_STORAGE_KEY) || "null");
    if (typeof saved?.soundOn === "boolean") settings.soundOn = saved.soundOn;
  } catch {}
  settings.voiceOn = false;
  return settings;
}
function renderSoundButton() {
  if (!elements.soundBtn) return;
  elements.soundBtn.textContent = `音效 ${audioSettings.soundOn ? "开" : "关"}`;
  elements.soundBtn.setAttribute("aria-pressed", String(audioSettings.soundOn));
}
function setConnection(state, text) {
  transportState = state;
  document.body.dataset.onlineConnection = state;
  elements.connectionStatus.dataset.state = state;
  elements.connectionStatus.textContent = text;
  elements.connectionStatus.title = text;
}

function connectionPanel(view = client.view) {
  return onlineConnectionView(view, { transportState, reconnectAttempt, recoveryFailed });
}

function connectionPaused(view = client.view) {
  return Boolean(connectionPanel(view));
}

function clearConnectionCountdown() {
  if (connectionCountdownInterval) window.clearInterval(connectionCountdownInterval);
  connectionCountdownInterval = null;
}

function syncConnectionCountdown(panel) {
  if (panel?.kind !== "opponent" || panel.deadlineAt == null) {
    clearConnectionCountdown();
    return;
  }
  if (connectionCountdownInterval) return;
  connectionCountdownInterval = window.setInterval(() => {
    if (!client.view) return clearConnectionCountdown();
    renderConnectionState(client.view);
  }, 1_000);
}

function renderConnectionState(view = client.view) {
  const panel = connectionPanel(view);
  const paused = Boolean(panel);
  document.body.dataset.onlinePaused = String(paused);
  elements.connectionOverlay.hidden = !paused;
  elements.handPanel.inert = paused || chainResolutionActive;
  elements.duelPanel.dataset.connectionPaused = String(paused);
  elements.forfeitButton.disabled = panel?.kind === "self" || actionPending || forfeitPending;
  syncConnectionCountdown(panel);
  if (!paused) return;
  selection = null;
  elements.connectionOverlay.dataset.connectionKind = panel.kind;
  elements.connectionKicker.textContent = panel.kicker;
  elements.connectionTitle.textContent = panel.title;
  elements.connectionSummary.textContent = panel.summary;
  elements.connectionDetail.textContent = panel.status;
  elements.connectionActions.hidden = !panel.showActions;
  elements.battleButton.disabled = true;
  elements.endTurnButton.disabled = true;
  elements.responseActivate.disabled = true;
  elements.responsePass.disabled = true;
  if (elements.onlineResponse.open) {
    elements.responseChoices.querySelectorAll("button").forEach((button) => { button.disabled = true; });
    elements.responseStatus.textContent = panel.title;
  }
}

function clearReconnectTimer() {
  if (reconnectTimer) window.clearTimeout(reconnectTimer);
  reconnectTimer = null;
}

function scheduleReconnect(delay = Math.min(6000, 700 * Math.max(1, reconnectAttempt + 1))) {
  if (intentionalDisconnect || reconnectTimer || reconnectInFlight || !storedSession()) return;
  reconnectTimer = window.setTimeout(() => {
    reconnectTimer = null;
    void attemptReconnect();
  }, delay);
}

async function attemptReconnect({ immediate = false } = {}) {
  if (intentionalDisconnect || reconnectInFlight) return false;
  const session = storedSession();
  if (!session) return false;
  clearReconnectTimer();
  reconnectInFlight = true;
  reconnectAttempt += 1;
  recoveryFailed = false;
  setConnection("reconnecting", `正在恢复身份 · 第 ${reconnectAttempt} 次尝试`);
  renderConnectionState();
  try {
    await client.connect();
    recoveryResumePending = true;
    const result = await client.resumeRoom(session);
    saveSession();
    reconnectAttempt = 0;
    recoveryFailed = false;
    setConnection("connected", `连接已恢复 · ${seatName(result.view, result.seatId)}`);
    setError();
    render(result.view);
    return true;
  } catch (error) {
    recoveryResumePending = false;
    const terminal = ["ROOM_NOT_FOUND", "UNKNOWN_SEAT", "INVALID_MESSAGE", "ACCOUNT_MISMATCH", "AUTH_REQUIRED"].includes(error.code);
    recoveryFailed = terminal || reconnectAttempt >= 8;
    setConnection(recoveryFailed ? "error" : "reconnecting", recoveryFailed ? "无法恢复原房间" : "连接中断 · 正在重试");
    if (terminal) setError(error.message);
    renderConnectionState();
    if (!recoveryFailed) scheduleReconnect(immediate ? 700 : undefined);
    return false;
  } finally {
    reconnectInFlight = false;
    if (!recoveryFailed && transportState !== "connected") scheduleReconnect();
  }
}
function setError(message = "") {
  (client.view?.status === "playing" ? elements.duelError : elements.lobbyError).textContent = message;
  elements.roomDeckError.textContent = message;
  elements.responseError.textContent = message;
}
function roomStorageKey() {
  return currentAccount?.id ? `${STORAGE_KEY_PREFIX}:${currentAccount.id}` : "";
}
function saveSession() {
  const key = roomStorageKey();
  if (key && client.session) localStorage.setItem(key, JSON.stringify(client.session));
}
function syncRoomUrl(roomCode) {
  if (!roomCode) return;
  const url = new URL(window.location.href);
  if (url.searchParams.get("room") === roomCode) return;
  url.searchParams.set("room", roomCode);
  window.history.replaceState(null, "", url);
  if (window.frameElement?.id === "phoneTable") window.parent.history.replaceState(null, "", url);
}
function storedSession() {
  const key = roomStorageKey();
  if (!key) return null;
  try { return JSON.parse(localStorage.getItem(key) || "null"); } catch { return null; }
}
function clearStoredSession() {
  interruptedCommand = null;
  const key = roomStorageKey();
  if (!key) return;
  try { localStorage.removeItem(key); } catch {}
}
function renderAccountState() {
  const signedIn = Boolean(currentAccount);
  document.body.dataset.onlineAuth = signedIn ? "signed-in" : "signed-out";
  elements.authPanel.hidden = signedIn;
  elements.accountBadge.hidden = !signedIn;
  elements.accountName.textContent = currentAccount ? `@${currentAccount.handle}` : "";
  elements.accountHandle.textContent = currentAccount ? `@${currentAccount.handle}` : "";
  elements.accountBadge.title = currentAccount ? `${currentAccount.displayName} · @${currentAccount.handle}` : "";
  elements.playerName.readOnly = !currentAccount?.guest;
  elements.playerName.value = currentAccount?.displayName || "决斗者";
  if (!signedIn) {
    publicReport.close();
    elements.lobbyPanel.hidden = true;
    elements.roomPanel.hidden = true;
    elements.duelPanel.hidden = true;
    elements.handPanel.hidden = true;
    elements.viewerIdentity.hidden = true;
    elements.copyRoomCode.hidden = true;
    elements.onlineSpectatorCount.hidden = true;
    setConnection("error", "请先登录");
    return;
  }
  if (!client.view) elements.lobbyPanel.hidden = false;
}

function setAuthMode(mode) {
  authMode = mode === "register" ? "register" : "login";
  const registering = authMode === "register";
  elements.authLoginTab.setAttribute("aria-selected", String(!registering));
  elements.authRegisterTab.setAttribute("aria-selected", String(registering));
  elements.authDisplayField.hidden = !registering;
  elements.authDisplayName.required = registering;
  elements.authPassword.autocomplete = registering ? "new-password" : "current-password";
  elements.authTitle.textContent = registering ? "创建决斗账号" : "登录决斗账号";
  elements.authLead.textContent = registering
    ? "注册后由服务端保存账号，当前浏览器会自动保持登录。"
    : "登录后刷新或重新打开浏览器，仍会恢复当前账号。";
  elements.authSubmit.textContent = registering ? "创建账号并登录" : "登录";
  elements.authError.textContent = "";
}

async function connectOnlineService() {
  setConnection("connecting", "连接对战服务");
  await client.connect();
  setConnection("connected", "服务已连接");
  const session = storedSession();
  if (!session) {
    elements.lobbyPanel.hidden = false;
    return;
  }
  try {
    recoveryResumePending = true;
    const result = await client.resumeRoom(session);
    saveSession();
    setConnection("connected", `房间已恢复 · ${seatName(result.view, result.seatId)}`);
    render(result.view);
  } catch (error) {
    recoveryResumePending = false;
    if (["ROOM_NOT_FOUND", "UNKNOWN_SEAT", "INVALID_MESSAGE", "ACCOUNT_MISMATCH"].includes(error.code)) {
      clearStoredSession();
      elements.lobbyPanel.hidden = false;
      return;
    }
    throw error;
  }
}

async function submitAuth(event) {
  event.preventDefault();
  if (authPending) return;
  authPending = true;
  elements.authError.textContent = "";
  elements.authSubmit.disabled = true;
  elements.authSubmit.textContent = authMode === "register" ? "正在创建…" : "正在登录…";
  try {
    const credentials = { handle: elements.authHandle.value, password: elements.authPassword.value };
    const result = authMode === "register"
      ? await authClient.register({ ...credentials, displayName: elements.authDisplayName.value })
      : await authClient.login(credentials);
    currentAccount = result.account;
    elements.authPassword.value = "";
    renderAccountState();
    await connectOnlineService();
  } catch (error) {
    if (currentAccount) {
      setConnection("error", "对战服务不可用");
      elements.lobbyPanel.hidden = false;
      setError(error.message);
    } else {
      elements.authError.textContent = error.message;
    }
  } finally {
    authPending = false;
    elements.authSubmit.disabled = false;
    elements.authSubmit.textContent = authMode === "register" ? "创建账号并登录" : "登录";
  }
}

async function logoutAccount() {
  if (!currentAccount || authPending) return;
  authPending = true;
  elements.logoutButton.disabled = true;
  intentionalDisconnect = true;
  clearReconnectTimer();
  clearConnectionCountdown();
  try { if (client.view) await client.leaveRoom(); } catch {}
  clearStoredSession();
  client.disconnect();
  client.view = null;
  client.session = null;
  try { await authClient.logout(); } catch (error) { elements.authError.textContent = error.message; }
  currentAccount = null;
  const url = new URL(window.location.href);
  url.searchParams.delete("room");
  window.history.replaceState(null, "", url);
  if (window.frameElement?.id === "phoneTable") window.parent.history.replaceState(null, "", url);
  intentionalDisconnect = false;
  authPending = false;
  elements.logoutButton.disabled = false;
  renderAccountState();
  setAuthMode("login");
}
function seatName(view, id) { return view.seats?.find((seat) => seat.seatId === id)?.name || id; }
function cardName(view, id) { return onlineCard(view, id)?.name || "盖放卡牌"; }

function clearActionReceipt() {
  actionReceipt = null;
  pendingBattleReceipt = null;
  if (actionReceiptTimer) clearTimeout(actionReceiptTimer);
  actionReceiptTimer = null;
}

function presentationPending() {
  return Boolean(pendingActionCue || chainResolutionActive || actionStageTimer
    || actionStageQueue.length || phaseStageController.hasWork());
}

function releaseBattleReceipt() {
  if (!pendingBattleReceipt || presentationPending()) return false;
  showActionReceipt(pendingBattleReceipt);
  return true;
}

function showActionReceipt(receipt) {
  clearActionReceipt();
  actionReceipt = receipt;
  actionReceiptTimer = setTimeout(() => {
    actionReceipt = null;
    actionReceiptTimer = null;
    render(client.view);
  }, receipt.kind === "battle-result" ? 3800 : 2800);
}

function clearEndTurnConfirmation() {
  endTurnConfirmation = null;
  if (endTurnConfirmationTimer) window.clearTimeout(endTurnConfirmationTimer);
  endTurnConfirmationTimer = null;
}

function endTurnConfirmationActive(view = client.view) {
  return Boolean(
    endTurnConfirmation
    && view
    && endTurnConfirmation.revision === view.revision
  );
}

function requestEndTurn() {
  const view = client.view;
  if (!view || actionPending || chainResolutionActive || selection || connectionPaused()) return;
  if (elements.endTurnButton.dataset.confirming === "true" || endTurnConfirmationActive(view)) {
    clearEndTurnConfirmation();
    sendAction({ type: "END_TURN" });
    return;
  }
  const control = onlineTurnControlView(view);
  if (control.requiresEndTurnConfirmation) {
    clearEndTurnConfirmation();
    endTurnConfirmation = { revision: view.revision };
    endTurnConfirmationTimer = window.setTimeout(() => {
      clearEndTurnConfirmation();
      if (client.view) render(client.view);
    }, 3_650);
    playSound("click");
    render(view);
    elements.endTurnButton.focus({ preventScroll: true });
    return;
  }
  clearEndTurnConfirmation();
  sendAction({ type: "END_TURN" });
}

function syncActionReceipt(view) {
  const events = view?.recentEvents || [];
  const newestId = events.reduce((max, event) => Math.max(max, Number(event.id) || 0), 0);
  if (observedReceiptRoomCode !== view.roomCode || newestId < lastObservedEventId) {
    observedReceiptRoomCode = view.roomCode;
    deferredArrival = null;
    lastObservedEventId = newestId;
    clearActionReceipt();
    pendingAttackFocus = null;
    pendingActionCue = null;
    lastFieldPositions = new Map();
    clearActionStage();
    clearChainResolutionStage();
    phaseStageController.reset();
    return;
  }
  const freshEvents = events.filter((event) => Number(event.id) > Number(lastObservedEventId || 0));
  if (freshEvents.length) hideRecoveryBrief();
  const cue = onlineActionCue(view, freshEvents);
  const turnEvent = [...freshEvents].reverse().find((event) => event.type === "TURN_STARTED");
  if (turnEvent) pendingAttackFocus = null;
  const phaseEvent = !cue ? [...freshEvents].reverse().find((event) => event.type === "PHASE_CHANGED") : null;
  const stageEvent = turnEvent || phaseEvent;
  if (stageEvent) {
    const stagePhase = turnEvent ? view.turn?.phase || turnEvent.phase || "main" : phaseEvent.to || view.turn?.phase;
    phaseStageController.enqueue(phaseStageCue(stagePhase, ownerForSeat(view, stageEvent.playerId)));
  }
  if (cue) {
    const previousSource = lastFieldPositions.get(cue.cardId);
    const previousTarget = lastFieldPositions.get(cue.targetCardId);
    pendingActionCue = {
      ...cue,
      sourceIndex: previousSource?.index ?? null,
      targetIndex: previousTarget?.index ?? null
    };
    if (cue.followUp) pendingActionCue.followUp = {
      ...cue.followUp,
      sourceIndex: lastFieldPositions.get(cue.followUp.cardId)?.index ?? null,
      targetIndex: lastFieldPositions.get(cue.followUp.targetCardId)?.index ?? null
    };
  }
  const receipt = latestOnlineActionReceipt(view, lastObservedEventId);
  lastObservedEventId = Math.max(lastObservedEventId, newestId);
  const eventSound = [...freshEvents].reverse().map((event) => onlineEventSound(view, event)).find(Boolean);
  if (eventSound) playSound(eventSound);
  if (!receipt) return;
  if (receipt.kind === "battle-result" && presentationPending()) {
    clearActionReceipt();
    pendingBattleReceipt = receipt;
  } else {
    showActionReceipt(receipt);
  }
}

function ownerForSeat(view, seatId) {
  return seatId === view.viewerSeatId ? "player" : "ai";
}

function cardFieldIndex(view, cardId, owner) {
  if (!cardId) return -1;
  const seatId = owner === "player" ? view.viewerSeatId : view.opponentSeatId;
  return view.players[seatId].monsterZone.findIndex((card) => card?.id === cardId);
}

function cardAnchor(view, cardId, owner) {
  if (!cardId) return null;
  const seatId = owner === "player" ? view.viewerSeatId : view.opponentSeatId;
  const player = view.players[seatId];
  const monsterIndex = player.monsterZone.findIndex((card) => card?.id === cardId);
  if (monsterIndex >= 0) return animationController.fieldElement(owner, monsterIndex);
  const trapIndex = player.spellTrapZone.findIndex((card) => card?.id === cardId);
  if (trapIndex >= 0) return animationController.trapElement(owner, trapIndex);
  return null;
}

function pulseActionAnchor(anchor, kind) {
  if (!anchor) return;
  anchor.classList.remove("online-action-focus", "summon", "spell", "trap", "effect", "set", "mode");
  void anchor.offsetWidth;
  anchor.classList.add("online-action-focus", kind);
  window.setTimeout(() => anchor.classList.remove("online-action-focus", "summon", "spell", "trap", "effect", "set", "mode"), 1100);
}

function clearActionStage({ clearQueue = true } = {}) {
  arrivalVfx.reset();
  if (actionStageTimer) window.clearTimeout(actionStageTimer);
  actionStageTimer = null;
  actionStageCurrentKey = null;
  if (clearQueue) {
    actionStageQueue = [];
    for (const timer of actionVfxTimers) window.clearTimeout(timer);
    actionVfxTimers.clear();
    if (cueCleanupTimer) window.clearTimeout(cueCleanupTimer);
    cueCleanupTimer = null;
    elements.effectLayer?.replaceChildren();
    if (elements.effectLayer) {
      delete elements.effectLayer.dataset.onlineCue;
      delete elements.effectLayer.dataset.onlineActor;
    }
  }
  if (!elements.actionStage) return;
  elements.actionStage.hidden = true;
  elements.actionStage.replaceChildren();
  delete elements.actionStage.dataset.kind;
  delete elements.actionStage.dataset.actor;
  delete elements.actionStage.dataset.emphasis;
  elements.actionStage.style.removeProperty("--online-compact-action-top");
  elements.actionStage.dataset.queueDepth = String(actionStageQueue.length);
  document.body.dataset.onlineActionStage = "false";
}

function actionStageVisual(view, item, role) {
  const visual = document.createElement("div");
  visual.className = `online-action-stage-visual ${role}`;
  const card = item?.cardId ? onlineCard(view, item.cardId) : null;
  if (card && item.public) {
    const display = onlineDisplayCard(card);
    const face = createCardElement(document, display, { asset: assetForCard(display), showStateRail: false });
    face.classList.add("online-action-stage-card");
    visual.appendChild(face);
  } else {
    const sigil = document.createElement("span");
    sigil.className = "online-action-stage-sigil";
    sigil.textContent = role === "source" ? "✦" : "◎";
    sigil.setAttribute("aria-hidden", "true");
    visual.appendChild(sigil);
  }
  const copy = document.createElement("div");
  const label = document.createElement("small");
  label.textContent = role === "source" ? "来源" : "目标";
  const name = document.createElement("strong");
  name.textContent = item?.name || (role === "source" ? "公开行动" : "效果结算");
  const meta = document.createElement("span");
  meta.textContent = item?.meta || "";
  copy.append(label, name, meta);
  visual.appendChild(copy);
  return visual;
}

function finishActionStage() {
  clearActionStage({ clearQueue: false });
  phaseStageController.resume();
  if (!phaseStageController.hasWork()) pumpActionStageQueue();
}

function queueActionStage(key, view, cue, model) {
  if (actionStageQueue.length >= 4) actionStageQueue.shift();
  actionStageQueue.push({ key, view, cue, model });
  elements.actionStage.dataset.queueDepth = String(actionStageQueue.length);
}

function pumpActionStageQueue() {
  if (actionStageTimer || !elements.actionStage.hidden || chainResolutionActive || phaseStageController.hasWork()) return;
  const next = actionStageQueue.shift();
  if (next) showActionStage(next.view, next.cue, next.model);
  else if (releaseBattleReceipt() && client.view) render(client.view);
  else if (client.view) restoreAttackFocus(client.view);
}

function showActionStage(view, cue, model) {
  if (!model || !elements.actionStage) return;
  const frame = document.createElement("article");
  frame.className = "online-action-stage-frame";
  const header = document.createElement("header");
  const kicker = document.createElement("span");
  kicker.textContent = model.kicker;
  const title = document.createElement("h2");
  title.textContent = model.title;
  header.append(kicker, title);
  const route = document.createElement("div");
  route.className = "online-action-stage-route";
  const arrow = document.createElement("div");
  arrow.className = "online-action-stage-arrow";
  const arrowLine = document.createElement("i");
  const arrowHead = document.createElement("b");
  arrowHead.textContent = "›";
  arrowHead.setAttribute("aria-hidden", "true");
  arrow.append(arrowLine, arrowHead);
  route.append(actionStageVisual(view, model.source, "source"), arrow, actionStageVisual(view, model.target, "target"));
  const result = document.createElement("p");
  result.className = "online-action-stage-result";
  result.textContent = model.result;
  frame.style.setProperty("--online-action-result-delay", `${model.resultDelay}ms`);
  frame.append(header, route, result);
  elements.actionStage.dataset.kind = model.tone;
  elements.actionStage.dataset.actor = cue.actor;
  elements.actionStage.dataset.emphasis = model.emphasis;
  elements.actionStage.dataset.queueDepth = String(actionStageQueue.length);
  if (model.tone === "attack" && compactLandscapeVfx.matches) {
    const hudBottom = Math.max(elements.aiPanel.getBoundingClientRect().bottom, elements.playerPanel.getBoundingClientRect().bottom);
    // Leave room for the damage number and its entry animation below the HUD.
    elements.actionStage.style.setProperty("--online-compact-action-top", `${hudBottom + 39}px`);
  }
  elements.actionStage.appendChild(frame);
  elements.actionStage.hidden = false;
  document.body.dataset.onlineActionStage = "true";
  actionStageCurrentKey = `${model.id}:${model.kind}`;
  const arrival = playActionVfx(view, cue);
  if (arrival) {
    // Allow the artwork to arrive before timing out the clip, without holding up a response.
    const timer = window.setTimeout(finishActionStage, 4300);
    actionStageTimer = timer;
    arrival.then(({ played }) => {
      if (actionStageTimer !== timer) return;
      if (played) finishActionStage();
      else {
        window.clearTimeout(timer);
        actionStageTimer = window.setTimeout(finishActionStage, 1050);
      }
    });
  } else actionStageTimer = window.setTimeout(finishActionStage, model.duration);
}

function playActionStage(view, cue) {
  const model = onlineActionPresentation(view, cue);
  if (!model || !elements.actionStage) return;
  const key = `${model.id}:${model.kind}`;
  if (actionStageCurrentKey === key || actionStageQueue.some((entry) => entry.key === key)) return;
  if (actionStageTimer || !elements.actionStage.hidden || chainResolutionActive || phaseStageController.hasWork()) {
    queueActionStage(key, view, cue, model);
    return;
  }
  showActionStage(view, cue, model);
}

function clearChainResolutionStage({ rerender = false } = {}) {
  if (chainResolutionTimer) window.clearTimeout(chainResolutionTimer);
  chainResolutionTimer = null;
  chainResolutionActive = false;
  document.body.dataset.onlineChainPlayback = "false";
  elements.chainResolutionStage.hidden = true;
  elements.chainResolutionStage.replaceChildren();
  elements.duelPanel.inert = false;
  elements.handPanel.inert = connectionPaused();
  if (rerender) {
    phaseStageController.resume();
    if (!phaseStageController.hasWork()) pumpActionStageQueue();
    if (client.view) render(client.view);
  }
}

function playChainResolutionStage(view, cue, { replay = false, returnFocus = null } = {}) {
  if (replay) clearActionReceipt();
  clearActionStage();
  clearChainResolutionStage();
  phaseStageController.reset();
  closeOnlineResponse();
  clearResponseCountdown();
  document.body.dataset.onlineResponse = "none";
  const stage = elements.chainResolutionStage;
  const frame = document.createElement("div");
  frame.className = "online-chain-resolution-frame";
  const header = document.createElement("header");
  const kicker = document.createElement("span");
  kicker.textContent = "CHAIN RESOLUTION";
  const title = document.createElement("h2");
  title.textContent = cue.label;
  const order = document.createElement("p");
  order.textContent = `结算顺序：${cue.resolutionOrder}`;
  header.append(kicker, title, order);

  const track = document.createElement("div");
  track.className = "online-chain-resolution-track";
  track.setAttribute("role", "list");
  cue.links.forEach((link, index) => {
    const entry = document.createElement("article");
    entry.className = `online-chain-resolution-link ${link.status}`;
    entry.style.setProperty("--resolve-step", String(index));
    entry.dataset.chainIndex = String(link.chainIndex);
    entry.dataset.status = link.status;
    entry.setAttribute("role", "listitem");
    const marker = document.createElement("b");
    marker.textContent = `CL${link.chainIndex}`;
    const card = onlineCard(view, link.cardId);
    const visual = document.createElement("div");
    visual.className = "online-chain-resolution-card";
    if (card) {
      const display = onlineDisplayCard(card);
      const face = createCardElement(document, display, { asset: assetForCard(display), showStateRail: false });
      face.classList.add("online-chain-resolution-card-face");
      visual.appendChild(face);
    } else {
      visual.textContent = link.name.slice(0, 1);
    }
    const copy = document.createElement("div");
    const owner = document.createElement("span");
    owner.textContent = link.ownerLabel;
    const name = document.createElement("strong");
    name.textContent = link.name;
    const status = document.createElement("em");
    status.textContent = link.status === "negated" && link.negatedByChainIndex
      ? `被 CL${link.negatedByChainIndex} 无效`
      : link.statusLabel;
    copy.append(owner, name, status);
    entry.append(marker, visual, copy);
    track.appendChild(entry);
  });

  const result = document.createElement("footer");
  result.className = "online-chain-resolution-result";
  result.style.setProperty("--chain-result-delay", `${cue.resultDelay}ms`);
  const resultKicker = document.createElement("span");
  resultKicker.textContent = "RESOLUTION COMPLETE";
  const resultSummary = document.createElement("strong");
  resultSummary.textContent = cue.summary;
  result.append(resultKicker, resultSummary);
  if (cue.outcome && (replay || !cue.followUp)) {
    const outcome = document.createElement("p");
    outcome.textContent = cue.outcome;
    result.appendChild(outcome);
  }
  frame.append(header, track, result);
  stage.appendChild(frame);
  stage.setAttribute("aria-label", `${cue.label}。${cue.summary}${cue.outcome ? `。${cue.outcome}` : ""}`);
  stage.hidden = false;
  document.body.dataset.onlineChainPlayback = "true";
  chainResolutionActive = true;
  elements.duelPanel.inert = true;
  elements.handPanel.inert = true;
  renderCommands(view, onlineSelectionModel(view, selection));
  chainResolutionTimer = window.setTimeout(() => {
    clearChainResolutionStage();
    if (!replay && cue.followUp) playActionStage(view, cue.followUp);
    phaseStageController.resume();
    if (!phaseStageController.hasWork()) pumpActionStageQueue();
    if (client.view) render(client.view);
    if (returnFocus && document.activeElement === document.body) focusDuelControl(returnFocus);
  }, cue.duration);
}

function latestChainCue(view = client.view) {
  return onlineChainResolutionCue(view, view?.lastChainEvents?.length ? view.lastChainEvents : view?.recentEvents || []);
}

function focusDuelControl(preferred = elements.hand) {
  if (document.querySelector("dialog[open]")) return;
  const target = [preferred, elements.onlineToolsToggle].find(element => !element.matches(":disabled")
    && !element.closest("[hidden],[inert]") && element.getClientRects().length);
  target?.focus({ preventScroll: true });
}

function hideRecoveryBrief({ focus = false } = {}) {
  if (elements.recoveryBrief.hidden) return;
  elements.recoveryBrief.hidden = true;
  document.body.dataset.onlineRecovery = "false";
  if (focus) focusDuelControl();
}

function rebaseRecoveredView(view) {
  deferredArrival = null;
  const newestId = (view?.recentEvents || []).reduce((max, event) => Math.max(max, Number(event.id) || 0), 0);
  observedReceiptRoomCode = view?.roomCode || null;
  lastObservedEventId = newestId;
  pendingActionCue = null;
  pendingAttackFocus = null;
  selection = null;
  clearActionReceipt();
  clearActionStage();
  clearChainResolutionStage();
  phaseStageController.reset();
  lastFieldPositions = new Map();
}

function showRecoveryBrief(view) {
  const brief = onlineReconnectBrief(view);
  if (!brief) {
    hideRecoveryBrief();
    return;
  }
  elements.recoveryKicker.textContent = `${brief.kicker} · DUEL ${brief.duelNumber}`;
  elements.recoveryTitle.textContent = brief.title;
  elements.recoverySelfLabel.textContent = "你";
  elements.recoverySelfName.textContent = brief.selfName;
  elements.recoverySelfLp.textContent = `${brief.selfLp} LP`;
  elements.recoveryTurn.textContent = brief.turnLabel;
  elements.recoveryPhase.textContent = brief.phaseLabel;
  elements.recoveryRivalLabel.textContent = "对手";
  elements.recoveryRivalName.textContent = brief.rivalName;
  elements.recoveryRivalLp.textContent = `${brief.rivalLp} LP`;
  elements.recoveryStatus.textContent = brief.status;
  elements.recoveryStatus.dataset.responsePending = String(brief.responsePending);
  elements.recoveryEvents.replaceChildren();
  if (!brief.entries.length) {
    const empty = document.createElement("li");
    empty.className = "online-recovery-empty";
    empty.textContent = "当前还没有需要补看的关键行动";
    elements.recoveryEvents.appendChild(empty);
  } else {
    for (const entry of brief.entries) {
      const item = document.createElement("li");
      item.dataset.category = entry.category;
      item.dataset.tone = entry.tone;
      const label = document.createElement("span");
      label.textContent = entry.label;
      const text = document.createElement("strong");
      text.textContent = entry.text;
      item.append(label, text);
      elements.recoveryEvents.appendChild(item);
    }
  }
  elements.recoveryContinue.textContent = brief.responsePending ? "返回牌桌" : "继续决斗";
  elements.recoveryReplay.hidden = !brief.chain;
  elements.recoveryReplay.disabled = brief.responsePending;
  elements.recoveryReplay.textContent = brief.responsePending ? CHAIN_REPLAY_WAITING_LABEL
    : brief.chain?.label.replace("连锁结算", "连锁回放") || "连锁回放";
  elements.recoveryReplay.title = brief.responsePending ? CHAIN_REPLAY_WAITING_LABEL : brief.chain?.summary || "";
  elements.recoveryBrief.hidden = false;
  elements.recoveryContent.scrollTop = 0;
  document.body.dataset.onlineRecovery = "true";
}

function replayLatestChain(event) {
  const cue = latestChainCue();
  if (!cue || chainResolutionActive || client.view?.machine?.responseWindow) return;
  const fromMenu = event.currentTarget === elements.lastChainButton;
  hideRecoveryBrief();
  setEventLogOpen(false);
  const returnFocus = fromMenu ? elements.onlineToolsToggle : elements.hand;
  playChainResolutionStage(client.view, cue, { replay: true, returnFocus });
}

function captureFieldPositions(view) {
  const positions = new Map();
  for (const seatId of [view.viewerSeatId, view.opponentSeatId]) {
    view.players[seatId].monsterZone.forEach((card, index) => {
      if (card?.id) positions.set(card.id, { owner: ownerForSeat(view, seatId), index });
    });
  }
  lastFieldPositions = positions;
}

function scheduleActionVfx(callback, delay) {
  const timer = window.setTimeout(() => {
    actionVfxTimers.delete(timer);
    callback();
  }, delay);
  actionVfxTimers.add(timer);
}

function playOnlineLifeDelta(owner, amount) {
  animationController.playLifeDelta(owner, amount);
  const delta = elements.effectLayer.lastElementChild;
  if (!delta?.classList.contains("life-delta")) return;
  if (compactLandscapeVfx.matches) {
    const panel = animationController.panelElement(owner).getBoundingClientRect();
    delta.classList.add("online-compact-life-delta");
    delta.style.setProperty("--x", `${panel.left + panel.width / 2}px`);
    delta.style.setProperty("--y", `${panel.bottom + 6}px`);
    return;
  }
  if (elements.actionStage.hidden) return;
  const bottom = elements.actionStage.getBoundingClientRect().bottom;
  // The number rises 28px; keep its whole motion below the action card.
  delta.style.setProperty("--y", `${Math.min(window.innerHeight - 64, Math.max(parseFloat(delta.style.getPropertyValue("--y")) || 0, bottom + 40))}px`);
}

function playActionVfx(view, cue) {
  const currentSourceIndex = cardFieldIndex(view, cue.cardId, cue.actor);
  const sourceIndex = currentSourceIndex >= 0 ? currentSourceIndex : cue.sourceIndex;
  const targetOwner = cue.targetOwner || cue.rival;
  const currentTargetIndex = cardFieldIndex(view, cue.targetCardId, targetOwner);
  const targetIndex = currentTargetIndex >= 0 ? currentTargetIndex : cue.targetIndex;
  const source = sourceIndex >= 0 ? animationController.fieldElement(cue.actor, sourceIndex) : animationController.panelElement(cue.actor);
  const target = targetIndex >= 0 ? animationController.fieldElement(targetOwner, targetIndex) : animationController.panelElement(targetOwner);
  elements.effectLayer.dataset.onlineCue = cue.kind;
  elements.effectLayer.dataset.onlineActor = cue.actor;
  if (cueCleanupTimer) clearTimeout(cueCleanupTimer);
  cueCleanupTimer = window.setTimeout(() => {
    if (elements.effectLayer.dataset.onlineCue === cue.kind) {
      delete elements.effectLayer.dataset.onlineCue;
      delete elements.effectLayer.dataset.onlineActor;
    }
    cueCleanupTimer = null;
  }, 1500);

  if (cue.kind === "attack") {
    animationController.playArrow(source, target, "attack", cue.label);
    animationController.playEpicAction(cue.label, "attack", 1050);
    if (sourceIndex >= 0) animationController.playMonsterMotion(cue.actor, sourceIndex, "attack");
    if (cue.resultType) scheduleActionVfx(() => {
      if (cue.resultType === "ATTACK_CANCELED" || ["guardHold", "guardCounter"].includes(cue.outcome?.kind)) {
        animationController.playGuardShield(target);
      } else {
        animationController.playSlashBurst(source, target);
        const attackerOnlyDestroyed = Boolean(cue.outcome?.destroysAttacker && !cue.outcome?.destroysTarget);
        animationController.playImpactExplosion(attackerOnlyDestroyed ? source : target);
        if (cue.outcome?.destroysAttacker && cue.outcome?.destroysTarget) animationController.playImpactExplosion(source);
        animationController.shakeScreen();
      }
      if (cue.damage) scheduleActionVfx(() => {
        playOnlineLifeDelta(cue.damagePlayerId ? ownerForSeat(view, cue.damagePlayerId) : cue.rival, -cue.damage);
      }, 760);
    }, 320);
  } else if (cue.kind === "summon") {
    const anchor = cardAnchor(view, cue.cardId, cue.actor);
    pulseActionAnchor(anchor, "summon");
    if (cue.label === "王牌降临") {
      const card = onlineDisplayCard(onlineCard(view, cue.cardId));
      if (card && !card.hidden) return arrivalVfx.playSummon(card, cue.actor);
    }
  } else if (["spell", "trap", "effect"].includes(cue.kind)) {
    const card = onlineCard(view, cue.cardId);
    pulseActionAnchor(cardAnchor(view, cue.cardId, cue.actor), cue.kind);
    if (cue.targetCardId) animationController.playArrow(source, target, cue.kind === "trap" ? "trap" : "spell", cue.label);
    if (card) animationController.playCenterCardEffect(card, cue.actor === "player" ? "我方效果发动" : "对手效果发动");
  } else if (cue.kind === "set") {
    const anchor = cue.slotIndex != null ? animationController.trapElement(cue.actor, cue.slotIndex) : animationController.panelElement(cue.actor);
    pulseActionAnchor(anchor, "set");
  } else if (cue.kind === "mode") {
    const anchor = cardAnchor(view, cue.cardId, cue.actor);
    pulseActionAnchor(anchor, "mode");
    if (sourceIndex >= 0) animationController.playMonsterMotion(cue.actor, sourceIndex, cue.mode === "defense" ? "guard" : "stand");
  } else if (cue.kind === "guard") {
    animationController.playEpicAction(cue.label, "guard", 1000);
    animationController.playGuardShield(target);
  } else if (cue.kind === "impact") {
    animationController.playEpicAction(cue.label, "attack", 900);
    animationController.playImpactExplosion(target);
    animationController.shakeScreen();
    if (cue.damage) scheduleActionVfx(() => {
      playOnlineLifeDelta(cue.damagePlayerId ? ownerForSeat(view, cue.damagePlayerId) : cue.rival, -cue.damage);
    }, 940);
  }
}

function playPendingActionCue(view) {
  const cue = pendingActionCue;
  pendingActionCue = null;
  if (!elements.effectLayer || view.machine?.responseWindow) {
    if (cue?.kind === "summon" && cue.label === "王牌降临") deferredArrival = cue;
    captureFieldPositions(view);
    return;
  }

  // Chain playback clears the queue, so enqueue a surviving summon only after it starts.
  if (cue?.kind === "chain") playChainResolutionStage(view, cue);
  if (deferredArrival) {
    const arrival = deferredArrival;
    deferredArrival = null;
    if (!view.gameOver && cardFieldIndex(view, arrival.cardId, arrival.actor) >= 0) {
      playActionStage(view, arrival);
    }
  }
  if (cue && cue.kind !== "chain") playActionStage(view, cue);
  captureFieldPositions(view);
}

function battleImpactForSeat(seatId) {
  if (actionReceipt?.kind !== "battle-result") return "none";
  if (actionReceipt.destroyedSeatIds?.includes(seatId)) return "destroyed";
  if (actionReceipt.damagePlayerId === seatId && actionReceipt.damage > 0) return "damage";
  return actionReceipt.result === "canceled" && actionReceipt.actor === (seatId === client.view?.viewerSeatId ? "self" : "opponent")
    ? "blocked" : "none";
}

function setEventLogOpen(open) {
  if (open && elements.eventLog.hidden) {
    eventLogReturnFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }
  elements.eventLog.hidden = !open;
  elements.logToggle.setAttribute("aria-expanded", String(open));
  if (open) {
    eventReadThroughId = Math.max(eventReadThroughId, ...onlineEventTimeline(client.view).map((entry) => entry.id));
    renderEvents(client.view);
    elements.eventLogClose.focus({ preventScroll: true });
  }
}

function cancelSelection() {
  if (actionPending || !selection) return false;
  clearEndTurnConfirmation();
  selection = null;
  directActivationTracker.reset();
  playSound("click");
  render(client.view);
  return true;
}

function cancelChoice() {
  if (actionPending || !selection) return false;
  const view = client.view;
  if (selection.actionType !== "DECLARE_ATTACK"
    || !view.players[view.viewerSeatId].monsterZone.some(card => card?.id === selection.cardId)) return cancelSelection();
  clearEndTurnConfirmation();
  selection = selectOnlineCard(view, selection.cardId);
  directActivationTracker.reset();
  playSound("click");
  render(view);
  [elements.fieldAttackBtn, elements.fieldModeBtn, elements.fieldDetailBtn]
    .find(button => !button.disabled && button.getClientRects().length && !button.closest("[hidden],[inert]"))?.focus({ preventScroll: true });
  return true;
}

function closeInspector() {
  if (elements.cardInspector.open) elements.cardInspector.close();
}

function closeOnlineResponse() {
  if (!elements.onlineResponse.open) return;
  if (inspectorReturnFocus?.fromResponse) {
    inspectorReturnFocus = null;
    closeInspector();
  }
  elements.onlineResponse.close();
}

function appendCardDetail(card) {
  const display = onlineDisplayCard(card);
  const detail = onlineCardDetailView(card);
  const primaryState = onlineMonsterStatus(client.view, card.id);
  if (primaryState) detail.rows.unshift(["行动状态", primaryState.detail]);
  const entry = document.createElement("article");
  entry.className = "online-inspector-entry";
  entry.appendChild(createCardElement(document, display, { asset: assetForCard(display), showStateRail: true, primaryState, effectMarkers: card.effectMarkers || [] }));
  const copy = document.createElement("section");
  copy.className = "online-inspector-copy";
  const kicker = document.createElement("span");
  kicker.className = "online-inspector-kicker";
  kicker.textContent = `${detail.typeLabel} · 效果说明`;
  const effect = document.createElement("p");
  effect.className = "online-inspector-effect";
  effect.textContent = detail.effectText;
  const meta = document.createElement("dl");
  meta.className = "online-inspector-meta";
  for (const [label, value] of detail.rows) {
    const row = document.createElement("div");
    const term = document.createElement("dt");
    const description = document.createElement("dd");
    term.textContent = label;
    description.textContent = value;
    row.append(term, description);
    meta.appendChild(row);
  }
  copy.append(kicker, effect, meta);
  entry.appendChild(copy);
  elements.inspectorContent.appendChild(entry);
}

function appendCardCollection(cards, title, choice = null) {
  const visibleCards = cards.filter((entry) => entry && !entry.hidden);
  const summary = document.createElement("p");
  summary.className = "online-zone-summary";
  summary.innerHTML = choice
    ? `<strong>${choice.count} 个可选 · ${visibleCards.length} 张公开卡牌</strong><span>${escapeHtml(choice.effect)}</span>`
    : `<strong>${visibleCards.length} 张公开卡牌</strong><span>最新入墓在前 · 点击查看详情</span>`;
  const grid = document.createElement("section");
  grid.className = "online-zone-browser";
  grid.setAttribute("aria-label", title);
  const ordered = [...visibleCards].reverse();
  if (choice) ordered.sort((left, right) => Number(choice.cards.find(entry => entry.card.id === right.id).eligible) - Number(choice.cards.find(entry => entry.card.id === left.id).eligible));
  for (const card of ordered) {
    const display = onlineDisplayCard(card);
    const detail = onlineCardDetailView(card);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "online-zone-card";
    button.dataset.cardId = card.id;
    const candidate = choice?.cards.find(entry => entry.card.id === card.id);
    button.setAttribute("aria-label", choice ? `选择${card.name}，${candidate.reason}` : `查看${card.name}详情`);
    if (choice) {
      button.dataset.graveSelect = "true";
      button.disabled = !candidate.eligible || actionPending;
      button.setAttribute("aria-pressed", String(candidate.selected));
      if (candidate.timingHint) button.setAttribute("aria-description", candidate.timingHint);
    }
    button.appendChild(createCardElement(document, display, { asset: assetForCard(display), showStateRail: false }));
    const caption = document.createElement("span");
    caption.className = "online-zone-card-caption";
    caption.innerHTML = `<strong>${escapeHtml(card.name)}</strong><small>${escapeHtml(detail.typeLabel)}${card.type === "monster" ? ` · ATK ${Math.max(0, Number(card.atk || 0) + Number(card.tempAtk || 0))}` : ""}</small>`;
    button.appendChild(caption);
    if (choice) {
      const reason = document.createElement("small");
      reason.className = "online-grave-reason";
      reason.textContent = [candidate.reason, candidate.timingHint].filter(Boolean).join(" · ");
      caption.appendChild(reason);
      const entry = document.createElement("article");
      entry.className = "online-grave-entry";
      entry.dataset.eligible = String(candidate.eligible);
      entry.dataset.selected = String(candidate.selected);
      const detailButton = document.createElement("button");
      detailButton.type = "button";
      detailButton.className = "btn online-grave-detail";
      detailButton.dataset.cardId = card.id;
      detailButton.setAttribute("aria-label", `查看${card.name}详情`);
      detailButton.textContent = "查看详情";
      entry.append(button, detailButton);
      grid.appendChild(entry);
    } else grid.appendChild(button);
  }
  elements.inspectorContent.append(summary, grid);
}

function showCards(cards, title = "卡牌详情", { collection = false, preserveCollection = false, seatId = null, fromResponse = false } = {}) {
  directActivationTracker.reset();
  const choice = collection && seatId ? onlineGraveChoiceView(client.view, onlineSelectionModel(client.view, selection), seatId) : null;
  if (collection) inspectorCollection = { cards: cards.filter(Boolean), title, seatId, choiceSourceId: choice?.sourceId, scrollTop: inspectorCollection?.seatId === seatId ? inspectorCollection.scrollTop || 0 : 0 };
  else if (!preserveCollection) inspectorCollection = null;
  elements.inspectorTitle.textContent = choice?.title || title;
  elements.inspectorKicker.textContent = choice ? "GRAVE TARGET" : collection ? "PUBLIC ZONE" : "CARD ARCHIVE";
  elements.inspectorBack.hidden = !(!collection && inspectorCollection);
  elements.inspectorBack.textContent = inspectorCollection?.choiceSourceId ? "← 返回选目标" : "← 返回墓地";
  const graveContext = !collection && inspectorCollection?.choiceSourceId
    ? onlineGraveChoiceView(client.view, onlineSelectionModel(client.view, selection), inspectorCollection.seatId) : null;
  const contextVisible = Boolean(graveContext && graveContext.sourceId === inspectorCollection.choiceSourceId);
  elements.inspectorContext.hidden = !contextVisible;
  elements.inspectorContext.textContent = contextVisible
    ? `${cardName(client.view, graveContext.sourceId)} · ${graveContext.selectedId ? `已选目标：${cardName(client.view, graveContext.selectedId)}` : "尚未选择目标"}` : "";
  elements.cardInspector.dataset.collection = String(collection);
  elements.cardInspector.dataset.graveChoice = String(Boolean(choice));
  elements.graveChoiceActions.hidden = !choice;
  elements.graveChoiceConfirm.disabled = actionPending || !choice?.canConfirm;
  elements.graveChoiceCancel.disabled = actionPending;
  elements.graveChoiceStatus.textContent = choice?.selectedId
    ? [`已选：${cardName(client.view, choice.selectedId)}`, choice.selectedTimingHint].filter(Boolean).join(" · ")
    : "选择一张高亮卡牌";
  elements.inspectorContent.replaceChildren();
  const visibleCards = cards.filter((entry) => entry && !entry.hidden);
  if (collection && visibleCards.length) appendCardCollection(visibleCards, title, choice);
  else visibleCards.forEach(appendCardDetail);
  if (!elements.inspectorContent.childElementCount) {
    const empty = document.createElement("div");
    empty.className = "online-zone-empty";
    empty.innerHTML = "<b>墓地还是空的</b><span>被破坏或结算后的公开卡牌会出现在这里。</span>";
    elements.inspectorContent.appendChild(empty);
  }
  if (!elements.cardInspector.open) {
    const origin = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const handCard = origin?.closest("#hand .card[data-card-uid]");
    inspectorReturnFocus = { element: origin, handCardId: handCard?.dataset.cardUid, detail: Boolean(origin?.closest(".card-detail-entry")), viewport: inspectorViewportKey(), fromResponse };
    document.body.dataset.onlineOverlay = "detail";
    elements.cardInspector.showModal();
    elements.inspectorClose.focus({ preventScroll: true });
  } else if (preserveCollection && !elements.inspectorBack.hidden) {
    elements.inspectorBack.focus({ preventScroll: true });
  }
  elements.inspectorContent.scrollTop = collection ? inspectorCollection.scrollTop : 0;
}

function showGrave(seatId) {
  showCards(client.view.players[seatId].grave, seatId === client.view.viewerSeatId ? "我方墓地" : "对手墓地", { collection: true, seatId });
}

function inspectorViewportKey() {
  return `${window.innerWidth}x${window.innerHeight}`;
}

function revealInspectorEntry(scroller, entry, returnPoint) {
  if (returnPoint.viewportChanged || returnPoint.viewport !== inspectorViewportKey()) revealScrolledEntry(scroller, entry);
}

function revealScrolledEntry(scroller, entry) {
  const frame = scroller.getBoundingClientRect();
  const box = entry.getBoundingClientRect();
  const leftEdge = frame.left + scroller.clientLeft;
  const topEdge = frame.top + scroller.clientTop;
  const left = box.left < leftEdge - 1 ? box.left - leftEdge : Math.max(0, box.right - leftEdge - scroller.clientWidth);
  const top = box.top < topEdge - 1 ? box.top - topEdge : Math.max(0, box.bottom - topEdge - scroller.clientHeight);
  if (Math.abs(left) > 1 || Math.abs(top) > 1) scroller.scrollBy({ left, top, behavior: "instant" });
}

function activeGraveChoice(view, model) {
  return Object.keys(view.players).map(seatId => onlineGraveChoiceView(view, model, seatId))
    .find(choice => choice && choice.count === model.targetIds.length) || null;
}

function maybeOpenGraveChoice() {
  const choice = activeGraveChoice(client.view, onlineSelectionModel(client.view, selection));
  if (choice?.count > 1) showGrave(choice.seatId);
}

function refreshGraveChoice(view, model) {
  if (!elements.cardInspector.open || !inspectorCollection?.choiceSourceId) return;
  const choice = onlineGraveChoiceView(view, model, inspectorCollection.seatId);
  if (!choice || choice.sourceId !== inspectorCollection.choiceSourceId) {
    closeInspector();
    inspectorCollection = null;
  } else if (elements.cardInspector.dataset.collection === "true") {
    const focused = document.activeElement;
    const focusSelector = focused?.matches(".online-grave-detail") ? ".online-grave-detail" : "[data-grave-select]";
    inspectorCollection.scrollTop = elements.inspectorContent.scrollTop;
    showGrave(choice.seatId);
    [...elements.inspectorContent.querySelectorAll(focusSelector)]
      .find(button => button.dataset.cardId === focused?.dataset.cardId && !button.disabled)?.focus({ preventScroll: true });
  }
}

function chooseCard(id) {
  if (actionPending) return;
  const view = client.view;
  if (view.machine?.responseWindow) return;
  const next = chooseOnlineCard(view, selection, id);
  if (next === selection) return;
  pendingAttackFocus = null;
  clearEndTurnConfirmation();
  clearActionReceipt();
  selection = next;
  if (!selection) directActivationTracker.reset();
  playSound("click");
  render(view);
}

function chooseHandCard(id, { directActivate = false } = {}) {
  if (actionPending || client.view?.machine?.responseWindow) return;
  const feedback = onlineHandActionView(client.view, id);
  if (!feedback.ok) {
    const card = onlineCard(client.view, id);
    if (!card) return;
    clearEndTurnConfirmation();
    clearActionReceipt();
    elements.duelHint.textContent = `${card.name}：${feedback.reason}`;
    elements.duelHint.dataset.kind = "unavailable";
    elements.hand.querySelectorAll(".online-card-explained").forEach((element) => element.classList.remove("online-card-explained"));
    const cardElement = [...elements.hand.querySelectorAll(".card")].find((element) => element.dataset.cardUid === id);
    cardElement?.classList.add("online-card-explained");
    return;
  }
  const alreadySelected = selection?.cardId === id;
  if (!alreadySelected) chooseCard(id);
  if (!directActivate) {
    if (alreadySelected) chooseCard(id);
    else maybeOpenGraveChoice();
    return;
  }
  const model = onlineSelectionModel(client.view, selection);
  if (model?.action && !model.tributeCount) sendAction(model.action);
  else maybeOpenGraveChoice();
}

function chooseSlot(owner, zone, index, { directActivate = false } = {}) {
  const view = client.view;
  const model = onlineSelectionModel(view, selection);
  const cards = view.players[owner === "player" ? view.viewerSeatId : view.opponentSeatId][zone];
  const card = cards[index];
  const placementZone = selection?.actionType === "SET_TRAP" ? "spellTrapZone" : "monsterZone";
  const cardIsCandidate = Boolean(card && (
    model?.targetIds.includes(card.id)
    || (owner === "player" && zone === "monsterZone" && model?.tributeCount)
  ));
  let directCandidate = false;
  if (!actionPending && owner === "player" && model?.stage === "placement" && zone === placementZone && model.slots.includes(index)) {
    clearActionReceipt();
    selection.index = index;
    directCandidate = true;
    playSound("click");
    render(view);
  } else if (card) {
    directCandidate = cardIsCandidate;
    const keepChosenTribute = directActivate && model?.tributeCardIds.includes(card.id);
    if (!keepChosenTribute) chooseCard(card.id);
  }
  else if (selection && !["placement", "material", "target"].includes(model?.stage)) cancelSelection();
  if (directActivate && directCandidate && !model?.tributeCount) {
    const action = onlineSelectionModel(view, selection)?.action;
    if (action) sendAction(action);
  }
}

async function sendAction(action, { returnAttackFocus = false } = {}) {
  if (actionPending || chainResolutionActive || !action || connectionPaused()) return;
  const { roomCode, duelNumber, revision } = client.view;
  interruptedCommand = null;
  if (!client.view.machine.responseWindow) {
    pendingAttackFocus = returnAttackFocus && action.type === "DECLARE_ATTACK"
      ? { attackerId: action.attackerCardId, afterEventId: lastObservedEventId }
      : null;
  }
  directActivationTracker.reset();
  hideRecoveryBrief();
  clearEndTurnConfirmation();
  clearActionReceipt();
  selection = null;
  setError();
  return runCommand(async () => {
    try { await client.sendAction(action); }
    catch (error) {
      if (action.type === "DECLARE_ATTACK") pendingAttackFocus = null;
      if (["CONNECTION_LOST", "RESPONSE_TIMEOUT", "SEND_FAILED"].includes(error.code)) {
        interruptedCommand = { action, roomCode, duelNumber };
      }
      if (error.code === "STALE_REVISION") await client.sync().catch(() => {});
      setError(error.message);
    }
  }, { action, revision });
}

async function prepareSelectedAttack() {
  if (actionPending || !selection?.cardId) return;
  directActivationTracker.reset();
  const cardId = selection.cardId;
  const model = onlineSelectionModel(client.view, selection);
  const intent = onlineAttackIntent(client.view, model);
  if (!intent.available) {
    setError(onlineMonsterStatus(client.view, cardId)?.detail || "这只怪兽当前不能攻击。");
    return;
  }
  if (!intent.requiresBattlePhase) {
    selection = selectOnlineCard(client.view, cardId, "DECLARE_ATTACK");
    playSound("click");
    render(client.view);
    return;
  }

  setError();
  return runCommand(async () => {
    try {
      await client.sendAction({ type: "CHANGE_PHASE", phase: "battle" });
      if (client.view.turn.phase !== "battle") await client.sync();
      const attackSelection = selectOnlineCard(client.view, cardId, "DECLARE_ATTACK");
      const attackModel = onlineSelectionModel(client.view, attackSelection);
      if (!attackModel?.actions.some((action) => action.type === "DECLARE_ATTACK")) {
        selection = selectOnlineCard(client.view, cardId);
        setError(onlineMonsterStatus(client.view, cardId)?.detail || "已进入战斗阶段，但这只怪兽当前不能攻击。");
      } else {
        selection = attackSelection;
      }
    } catch (error) {
      if (error.code === "STALE_REVISION") await client.sync().catch(() => {});
      setError(error.message);
      selection = selectOnlineCard(client.view, cardId);
    }
  }, { action: { type: "CHANGE_PHASE" }, revision: client.view.revision });
}

async function quickAttack(cardId) {
  if (actionPending || !cardId) return;
  if (selection?.cardId !== cardId) {
    selection = selectOnlineCard(client.view, cardId);
    render(client.view);
  }
  await prepareSelectedAttack();
  const model = onlineSelectionModel(client.view, selection);
  const attacks = model?.choices?.filter((action) => action.type === "DECLARE_ATTACK") || [];
  if (attacks.length === 1 && model?.action) await sendAction(model.action);
}

function chooseFieldCard(id, { directActivate = false } = {}) {
  if (directActivate) {
    quickAttack(id);
    return;
  }
  chooseCard(id);
}

function renderDuelist(root, view, seatId, rival) {
  const player = view.players[seatId];
  const life = buildLifeDisplay(player.lp);
  const seat = view.seats.find((entry) => entry.seatId === seatId);
  const active = view.turn.playerId === seatId;
  const identity = onlineIdentityView(view);
  const seatNumber = seatId === "p1" ? "1P" : "2P";
  const name = seatName(view, seatId);
  const safeName = escapeHtml(name);
  root.dataset.battleImpact = battleImpactForSeat(seatId);
  root.dataset.onlineRole = rival ? "opponent" : "self";
  root.innerHTML = `<div class="duelist-face">
    <div class="duelist-figure ${rival ? "ai" : "player"}" aria-hidden="true"><img class="duelist-sprite" src="assets/duelist-${rival ? "ai" : "player"}.png" alt=""></div>
    <div class="online-player-vitals">
      <div class="player-title"><span class="online-player-identity"><b class="online-role-badge">${rival ? "对手" : "你"}</b><span class="online-player-nickname" title="${safeName}">${safeName}</span></span><span class="life-caption">LP</span></div>
      <div class="life-bar" data-tone="${life.tone}"><div class="life-fill" style="width:${life.percent}%"></div><span class="life-value">${life.current} / ${life.starting}</span></div>
      <div class="skill-line"><b class="online-seat-number">${seatNumber}</b> · ${seat?.connected ? "在线" : "断线重连中"} · 手牌 ${player.handCount}${active ? " · 当前回合" : ""}</div>
    </div>
  </div>`;
  root.setAttribute("aria-label", `${rival ? "对手" : "当前玩家"} ${name}，${seatNumber}${!rival && identity ? `，${identity.seatRole}` : ""}`);
  elements[rival ? "rivalDeckCount" : "playerDeckCount"].textContent = player.deckCount;
  elements[rival ? "rivalGraveCount" : "playerGraveCount"].textContent = player.grave.length;
  elements[rival ? "logRivalGraveCount" : "logSelfGraveCount"].textContent = player.grave.length;
  const graveButton = elements[rival ? "rivalGrave" : "playerGrave"];
  graveButton.dataset.empty = String(player.grave.length === 0);
  graveButton.title = player.grave.length ? `查看${rival ? "对手" : "我方"}墓地的 ${player.grave.length} 张卡` : `${rival ? "对手" : "我方"}墓地为空`;
}

function renderBoard(view, model) {
  const state = onlineBoardState(view, selection);
  state.pendingTrapChoice = trapChoice;
  const focusedSlot = document.activeElement?.closest(".slot,.trap-slot");
  const focusedZone = [elements.aiField, elements.aiTraps, elements.playerField, elements.playerTraps]
    .find(root => focusedSlot && root.contains(focusedSlot));
  for (const owner of ["ai", "player"]) {
    const duelist = state[owner];
    const seatId = owner === "player" ? view.viewerSeatId : view.opponentSeatId;
    elements[owner === "ai" ? "aiField" : "playerField"].dataset.battleImpact = battleImpactForSeat(seatId);
    const targeting = model?.stage === "target";
    const attacking = selection?.actionType === "DECLARE_ATTACK";
    const placement = (zone, index) => model?.stage === "placement" ? {
      ok: owner === "player" && zone === (selection.actionType === "SET_TRAP" ? "spellTrapZone" : "monsterZone") && model.slots.includes(index),
      kind: selection.actionType === "SET_TRAP" ? "trap" : "summon",
      reason: owner === "player" && zone === (selection.actionType === "SET_TRAP" ? "spellTrapZone" : "monsterZone") && model.slots.includes(index)
        ? model.index === index ? "已选择此落点，确认后出牌" : "点击选择此落点" : "此区域不能放置所选卡牌"
    } : null;
    const isTarget = (card) => Boolean(card && model?.targetIds.includes(card.uid || card.id));
    const click = (zone, index, directActivate = false) => chooseSlot(owner, zone, index, { directActivate });
    const clickSlot = (zone, index) => click(zone, index, directActivationTracker.register(`slot:${owner}:${zone}:${index}`));
    const monsterClick = (index, directActivate = false) => {
      const card = duelist.field[index];
      const cardId = card?.uid || card?.id;
      const candidate = Boolean(cardId && (model?.targetIds.includes(cardId) || (owner === "player" && model?.tributeCount)));
      if (candidate || owner !== "player") click("monsterZone", index, directActivate);
      else if (cardId) chooseFieldCard(cardId, { directActivate });
    };
    const attackReadiness = (card) => {
      if (owner !== "player" || !card) return null;
      const cardId = card.uid || card.id;
      const cardModel = onlineSelectionModel(view, selectOnlineCard(view, cardId));
      const intent = onlineAttackIntent(view, cardModel);
      return {
        ok: !actionPending && intent.available,
        reason: onlineMonsterStatus(view, cardId)?.detail || "当前不能攻击"
      };
    };
    renderMonsterZones({
      document, root: elements[owner === "ai" ? "aiField" : "playerField"], duelist, owner, state, assetForCard,
      targetableAt: (index) => targeting && !attacking && isTarget(duelist.field[index]),
      attackTargetableAt: (index) => targeting && attacking && isTarget(duelist.field[index]),
      targetSelectedAt: (index) => targeting && duelist.field[index]?.uid === model.targetCardId,
      attackReadinessAt: (index) => attackReadiness(duelist.field[index]),
      primaryStateAt: (index) => duelist.field[index] ? onlineMonsterStatus(view, duelist.field[index].uid) : null,
      effectMarkersAt: (index) => duelist.field[index]?.effectMarkers || [],
      materialTargetAt: (index) => model?.tributeCount ? { ok: owner === "player" && Boolean(duelist.field[index]), reason: "选择召唤祭品" } : null,
      selectedTributeIndexes: duelist.field.flatMap((card, index) => model?.tributeCardIds.includes(card?.uid) ? [index] : []),
      placementTargetAt: (index) => placement("monsterZone", index),
      onSlotClick: (index) => duelist.field[index]
        ? monsterClick(index, directActivationTracker.register(`field:${owner}:${duelist.field[index].uid || duelist.field[index].id}`))
        : clickSlot("monsterZone", index),
      onSlotDoubleClick: (index) => duelist.field[index] ? monsterClick(index, true) : click("monsterZone", index, true),
      onCardClick: (index) => monsterClick(index, directActivationTracker.register(`field:${owner}:${duelist.field[index].uid || duelist.field[index].id}`))
    });
    renderSupportZones({
      document, root: elements[owner === "ai" ? "aiTraps" : "playerTraps"], duelist, owner, state, assetForCard,
      targetableAt: (index) => targeting && isTarget(duelist.traps[index]),
      targetSelectedAt: (index) => targeting && (duelist.traps[index]?.uid || duelist.traps[index]?.id) === model.targetCardId,
      spellTargetAt: (index) => targeting ? { ok: isTarget(duelist.traps[index]), reason: "请选择高亮目标" } : null,
      placementTargetAt: (index) => placement("spellTrapZone", index),
      onSlotClick: (index) => clickSlot("spellTrapZone", index),
      onSlotDoubleClick: (index) => click("spellTrapZone", index, true),
      onCardClick: (_card, index) => click("spellTrapZone", index, directActivationTracker.register(`field:${owner}:spellTrapZone:${index}`)),
      onCardDoubleClick: (_card, index) => click("spellTrapZone", index, true)
    });
  }
  if (selection?.actionType === "DECLARE_ATTACK" && state.selected) {
    const source = elements.playerField.children[state.selected.index];
    source?.classList.add("online-attack-source");
    source?.setAttribute("aria-label", `攻击者：${model.card.name}`);
    const chip = source?.querySelector(".field-state-chip.selected");
    if (chip) chip.textContent = "攻击者";
  }
  if (model?.stage === "placement") {
    const root = selection.actionType === "SET_TRAP" ? elements.playerTraps : elements.playerField;
    const slot = root.children[model.index];
    slot?.classList.add("online-placement-selected");
    slot?.setAttribute("aria-pressed", "true");
  }
  for (const slot of elements.playerField.querySelectorAll(".tribute-selected")) slot.setAttribute("aria-pressed", "true");
  if (focusedZone && !focusedZone.closest("[hidden],[inert]")) {
    const slot = [...focusedZone.children].find(element => element.dataset.index === focusedSlot.dataset.index);
    if (slot && !slot.disabled) slot.focus({ preventScroll: true });
  }
  const canAct = !actionPending && !view.gameOver && !view.machine.responseWindow && state.turn === "player";
  const hand = reconcileHandOrder(state.player.hand, handOrder);
  handOrder = hand.map((card) => card.uid);
  const focusedHandCard = document.activeElement?.closest("#hand .card[data-card-uid]");
  const focusedHandDetail = document.activeElement?.matches(".card-detail-entry");
  const focusedHandIndex = [...elements.hand.children].indexOf(focusedHandCard);
  renderHandCards({
    document, root: elements.hand, cards: hand, assetForCard, started: true, canAct,
    directReorder: true, reorderGrip: true,
    onMoveCard: (card, direction) => { handOrder = shiftHandCard(handOrder, card.uid, direction); render(client.view); },
    onInsertCard: (uid, beforeUid) => { handOrder = insertHandCard(handOrder, uid, beforeUid); render(client.view); },
    selectedZone: "hand", selectedUid: selection?.cardId,
    actionForCard: (card) => onlineHandActionView(view, card.uid),
    onCardClick: (card) => chooseHandCard(card.uid, { directActivate: directActivationTracker.register(`hand:${card.uid}`) }),
    onCardDoubleClick: (card) => chooseHandCard(card.uid, { directActivate: true }),
    onCardDetail: (card) => showCards([onlineCard(view, card.uid)], card.name)
  });
  if (focusedHandCard && !elements.handPanel.inert) {
    const cards = [...elements.hand.querySelectorAll(".card[data-card-uid]")];
    const next = cards.find(card => card.dataset.cardUid === focusedHandCard.dataset.cardUid)
      || cards[Math.min(focusedHandIndex, cards.length - 1)];
    const target = focusedHandDetail ? next?.querySelector(".card-detail-entry") : next;
    (target || elements.hand).focus({ preventScroll: true });
  }
  const actionSummary = onlineTurnActionSummary(view);
  if (![...actionSummary.handCardIds.map((id) => `hand:${id}`), ...actionSummary.attackCardIds.map((id) => `field:${id}`)].includes(locatedReadyCardId)) locatedReadyCardId = null;
  elements.handPanel.dataset.readyCount = String(actionSummary.total);
  elements.handPanel.dataset.hasSelection = String(Boolean(selection));
  elements.handPanel.dataset.attention = model?.stage || "none";
  elements.handCount.textContent = `${state.player.handCount} 张`;
  elements.handReadyCount.textContent = actionSummary.label;
  elements.handReadyJump.disabled = actionSummary.total === 0;
  elements.handReadyJump.title = actionSummary.total ? `定位下一项可行动卡牌 · ${actionSummary.detail}` : "当前没有可执行的回合操作";
  elements.handReadyJump.setAttribute("aria-label", elements.handReadyJump.title);
  elements.aiPanel.classList.remove("online-response-direct-target");
  elements.playerPanel.classList.remove("online-response-direct-target");
  const pendingAttack = view.machine?.pendingAttack;
  if (pendingAttack) {
    const attackerOwner = ownerForSeat(view, pendingAttack.playerId);
    const targetOwner = ownerForSeat(view, pendingAttack.rivalId);
    cardAnchor(view, pendingAttack.attackerCardId, attackerOwner)?.classList.add("online-response-attacker");
    if (pendingAttack.targetCardId) {
      cardAnchor(view, pendingAttack.targetCardId, targetOwner)?.classList.add("online-response-target");
    } else {
      elements[targetOwner === "player" ? "playerPanel" : "aiPanel"].classList.add("online-response-direct-target");
    }
  }
}

function updateHandNavigation() {
  handNavigationFrame = null;
  const root = elements.hand;
  const cards = [...root.children].filter((card) => card.matches('.card'));
  const bounds = root.getBoundingClientRect();
  const overflowing = root.clientWidth > 0 && root.scrollWidth - root.clientWidth > 2;
  const before = overflowing && root.scrollLeft > 2;
  const after = overflowing && root.scrollWidth - root.clientWidth - root.scrollLeft > 2;
  elements.handNavigation.hidden = !overflowing;
  root.dataset.scrollEdges = before && after ? "both" : before ? "left" : after ? "right" : "none";
  const dragging = root.classList.contains("is-reordering");
  elements.handPrevious.disabled = !before || dragging;
  elements.handNext.disabled = !after || dragging;
  const visible = cards.flatMap((card, index) => {
    const box = card.getBoundingClientRect();
    const center = box.left + box.width / 2;
    return center >= bounds.left && center <= bounds.right ? [index + 1] : [];
  });
  const range = visible.length ? `${visible[0]}–${visible.at(-1)}` : "0";
  elements.handVisibleRange.textContent = `${range}/${cards.length}`;
}

function scheduleHandNavigation() {
  if (handNavigationFrame == null) handNavigationFrame = requestAnimationFrame(updateHandNavigation);
}

function scrollHandTo(position, vertical = false) {
  elements.hand.scrollTo({ [vertical ? "top" : "left"]: position, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
}

function browseHand(direction, vertical = false) {
  const root = elements.hand;
  if (root.classList.contains("is-reordering")) return;
  const bounds = root.getBoundingClientRect();
  const cards = [...root.children].filter((card) => card.matches('.card'));
  const near = vertical ? "top" : "left";
  const far = vertical ? "bottom" : "right";
  const card = direction > 0
    ? cards.find((card) => card.getBoundingClientRect()[far] > bounds[far] + 1)
    : cards.reverse().find((card) => card.getBoundingClientRect()[near] < bounds[near] - 1);
  if (!card) return;
  const box = card.getBoundingClientRect();
  const current = vertical ? root.scrollTop : root.scrollLeft;
  scrollHandTo(current + (direction > 0 ? box[near] - bounds[near] - 2 : box[far] - bounds[far] + 2), vertical);
}

function locateNextReadyAction() {
  const actions = [
    ...[...elements.hand.querySelectorAll(".card.action-ready:not(.action-blocked)")].map((element) => ({ key: `hand:${element.dataset.cardUid}`, element })),
    ...[...elements.playerField.querySelectorAll('.slot[data-attack-state="ready"]')].map((element) => ({ key: `field:${element.dataset.cardUid || element.dataset.index}`, element }))
  ];
  if (!actions.length) return;
  const current = actions.findIndex((entry) => entry.key === locatedReadyCardId);
  const next = actions[(current + 1) % actions.length];
  locatedReadyCardId = next.key;
  next.element.focus({ preventScroll: true });
  next.element.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  next.element.classList.remove("online-ready-located");
  requestAnimationFrame(() => next.element.classList.add("online-ready-located"));
}

function restoreAttackFocus(view) {
  if (!pendingAttackFocus) return;
  if (view.gameOver || view.turn.playerId !== view.viewerSeatId) {
    pendingAttackFocus = null;
    return;
  }
  if (actionPending || view.machine.responseWindow || presentationPending() || connectionPaused(view)) return;
  const finishedAttack = view.recentEvents.some(event =>
    event.id > pendingAttackFocus.afterEventId && event.attackerCardId === pendingAttackFocus.attackerId
    && (event.type === "BATTLE_RESOLVED" || event.type === "ATTACK_CANCELED"));
  if (!finishedAttack) return;
  pendingAttackFocus = null;
  if (document.activeElement !== document.body || selection || document.querySelector("dialog[open]")) return;
  elements.playerField.querySelector('.slot[data-attack-state="ready"]:not(:disabled)')?.focus({ preventScroll: true });
}

function renderTurnControlLabel(button, label) {
  const [action, detail] = label.split(" · ");
  button.firstElementChild.textContent = action;
  button.lastElementChild.textContent = detail ? ` · ${detail}` : "";
  button.setAttribute("aria-label", label);
}

function renderCommands(view, model) {
  const ownTurn = view.turn.playerId === view.viewerSeatId;
  const canAct = ownTurn && !actionPending && !chainResolutionActive && !view.gameOver && !view.machine.responseWindow;
  if (endTurnConfirmation && (chainResolutionActive || !ownTurn || Boolean(selection) || view.machine.responseWindow || endTurnConfirmation.revision !== view.revision)) {
    clearEndTurnConfirmation();
  }
  const turnControl = onlineTurnControlView(view, { endTurnArmed: endTurnConfirmationActive(view) });
  const endTurnWarning = turnControl.endTurn.confirming ? `本回合还有 ${turnControl.actionCount} 项可行动，再次点击才会结束回合。` : "";
  const inHand = view.players[view.viewerSeatId].hand.some((card) => card.id === selection?.cardId);
  const attacks = model?.actions.filter((action) => action.type === "DECLARE_ATTACK") || [];
  const attackIntent = onlineAttackIntent(view, model);
  const mode = model?.actions.find((action) => action.type === "CHANGE_MONSTER_MODE");
  const isAttack = selection?.actionType === "DECLARE_ATTACK";
  const targeting = model?.stage === "target";
  const interaction = onlineInteractionView(model, { inHand, isAttack });
  const selectedField = Boolean(model && !inHand && !selection.actionType);
  const monsterStatus = selectedField ? onlineMonsterStatus(view, model.card.id) : null;
  const name = model?.card.name || "";
  const effectDecision = onlineEffectDecisionView(view, model);
  const tributeDecision = onlineTributeDecisionView(view, model);
  const graveChoice = activeGraveChoice(view, model);
  const confirmLabel = isAttack ? model?.targetIds.length ? "确认攻击" : "直接攻击" : inHand ? model?.card.type === "monster" ? "确认召唤" : model?.card.type === "trap" ? "确认盖放" : "确认发动" : "确认";
  const prompt = model?.stage === "material" ? `${name}：选择祭品 ${model.tributeCardIds.length}/${model.tributeCount}。`
    : model?.stage === "placement" ? `${name}：已选第 ${model.index + 1} 格，可点击其他高亮空位。`
      : targeting ? `${name}：${model.targetCardId ? `已选 ${cardName(view, model.targetCardId)}，确认后${isAttack ? "攻击" : "发动"}。` : "点击场上高亮卡牌选择目标。"}`
        : isAttack ? `${name}：对手场上没有怪兽，可直接攻击。`
          : selectedField ? `${name}：${monsterStatus?.detail || "选择攻击、切换表示或查看详情。"}` : `${name}：确认后${confirmLabel.replace("确认", "")}。`;
  const controls = buildDuelControlsView({
    started: true, gameOver: Boolean(view.gameOver), canAct, canUseTurnControls: canAct,
    phase: view.turn.phase, selectedHandReady: inHand && Boolean(model?.action), selectedHandName: name,
    pendingTarget: targeting || model?.stage === "material" || model?.stage === "placement" || isAttack ? {} : null,
    targetSelectionStatus: { complete: Boolean(model?.action), text: prompt, confirmLabel, singleTarget: model?.targetIds.length === 1 },
    confirmLabel, selectedPlayerMonster: selectedField, selectedPlayerMonsterName: name,
    selectedPlayerMonsterMode: model?.card.mode, selectedPlayerMonsterCanAttack: attacks.length > 0,
    selectedPlayerMonsterCanChangeMode: Boolean(mode), focusedCard: model?.card
  });
  elements.fieldActionBar.hidden = !selectedField;
  elements.fieldActionName.textContent = name;
  elements.fieldActionStatus.textContent = monsterStatus?.detail || controls.fieldAction.status;
  elements.fieldAttackBtn.disabled = !canAct || !attackIntent.available;
  elements.fieldAttackBtn.textContent = `⚔ ${attackIntent.label}`;
  elements.fieldAttackBtn.title = monsterStatus?.detail || "选择攻击怪兽";
  elements.fieldAttackBtn.dataset.phaseJump = String(attackIntent.requiresBattlePhase);
  elements.fieldModeBtn.disabled = !canAct || !mode;
  elements.fieldModeBtn.textContent = controls.modeText;
  elements.choiceActions.hidden = !model || selectedField;
  elements.choiceText.textContent = prompt;
  if (effectDecision) {
    elements.choiceText.replaceChildren();
    for (const [tag, className, text] of [["strong", "online-effect-title", effectDecision.title], ["span", "online-effect-summary", effectDecision.effect], ["small", "online-effect-target", effectDecision.hint]]) {
      const line = document.createElement(tag);
      line.className = className;
      line.textContent = text;
      elements.choiceText.appendChild(line);
    }
  }
  if (tributeDecision) {
    elements.choiceText.replaceChildren();
    for (const [tag, className, text] of [["strong", "online-effect-title", tributeDecision.title], ["span", "online-effect-summary", `${tributeDecision.progress} · ${tributeDecision.summary}`], ["small", "online-effect-target", tributeDecision.hint]]) {
      const line = document.createElement(tag);
      line.className = className;
      line.textContent = text;
      elements.choiceText.appendChild(line);
    }
  }
  elements.choiceConfirmBtn.textContent = confirmLabel;
  elements.choiceConfirmBtn.disabled = !canAct || !model?.action;
  const attackDecision = isAttack ? onlineAttackDecisionView(view, model) : null;
  renderOnlineAttackPreview(document, elements.onlineBattlePreview, attackDecision);
  elements.choiceCancelBtn.disabled = actionPending;
  elements.choiceCancelBtn.textContent = isAttack ? "返回操作" : tributeDecision ? "取消召唤" : "取消";
  elements.choiceActions.classList.toggle("target-choice", interaction.choice.target);
  elements.choiceActions.classList.toggle("online-attack-choice", isAttack);
  elements.choiceActions.classList.toggle("online-effect-choice", Boolean(effectDecision || tributeDecision));
  elements.choiceActions.classList.toggle("online-tribute-choice", Boolean(tributeDecision));
  elements.choiceActions.classList.toggle("single-target", interaction.choice.targetSingle);
  elements.choiceActions.classList.toggle("single-choice", interaction.choice.single);
  elements.choiceActions.classList.toggle("multiple-choice", interaction.choice.multiple);
  elements.choiceActions.classList.toggle("placement-choice", interaction.choice.placement);
  elements.choiceActions.classList.toggle("material-choice", interaction.choice.material);
  elements.choiceActions.dataset.selectionMode = interaction.choice.selectionMode;
  elements.choiceActions.dataset.targetStep = interaction.choice.targetStep;
  elements.commandIdle.hidden = Boolean(model);
  elements.handPanel.dataset.commandActive = String(Boolean(model));
  elements.handCommand.dataset.active = String(Boolean(model));
  elements.handCommand.dataset.signal = actionPending || model ? "active" : canAct ? "ready" : "idle";
  elements.handCommand.dataset.step = model ? model.action ? "execute" : "locate" : "select";
  elements.commandSignal.textContent = view.gameOver ? "结束" : chainResolutionActive ? "演出中" : actionPending ? "结算中" : model ? "操作中" : canAct ? "待命" : "等待";
  elements.commandTitle.textContent = view.gameOver ? "决斗结束" : chainResolutionActive ? "连锁演出中" : canAct ? "选择一张手牌或场上怪兽" : "对手正在行动";
  elements.commandHint.textContent = view.gameOver ? "可查看卡牌详情与战斗记录。" : chainResolutionActive ? "连锁演出结束后可继续操作。" : canAct ? "单击选择，双击快捷执行；需要目标时，合法候选会高亮。" : "可以查看公开卡牌和墓地。";
  const fieldPrompt = model?.stage === "placement" ? `选择${model.card.type === "trap" ? "盖放" : "召唤"}位置 · 已选第 ${model.index + 1} 格`
    : model?.stage === "material" ? `选择祭品 · ${model.tributeCardIds.length}/${model.tributeCount}`
      : isAttack ? `${model.card.name} → ${attackDecision?.target.name || "选择目标"}`
        : effectDecision ? effectDecision.target ? `${effectDecision.title} · ${effectDecision.target.location}` : effectDecision.title
        : targeting ? model.targetCardId ? `已选目标 · ${cardName(view, model.targetCardId)}` : `选择效果目标 · ${model.targetIds.length} 个可选`
        : prompt;
  const openingBattleLocked = ownTurn && view.turn.openingBattleLocked;
  const idleHint = openingBattleLocked ? "先手首回合可部署卡牌，不能进入战斗。" : elements.commandTitle.textContent;
  elements.duelHint.textContent = model ? fieldPrompt : endTurnWarning || actionReceipt?.text || idleHint;
  elements.duelHint.dataset.kind = selectedField && !attackIntent.available ? "unavailable" : model ? "action" : endTurnWarning ? "turn-warning" : actionReceipt ? actionReceipt.kind || "receipt" : "status";
  elements.duelHint.dataset.actor = !model && actionReceipt ? actionReceipt.actor || "none" : "none";
  elements.duelHint.dataset.eventType = !model && actionReceipt ? actionReceipt.type || "none" : "none";
  elements.duelHint.dataset.tone = !model && actionReceipt ? actionReceipt.tone || "neutral" : "neutral";
  elements.duelPanel.dataset.battleResult = !model && actionReceipt?.kind === "battle-result" ? actionReceipt.result : "none";
  elements.handGuide.textContent = view.gameOver ? "决斗已结束 · 可查看卡牌详情" : tributeDecision ? "选祭品与落点 · 确认后召唤" : model ? "确认或双击高亮候选执行" : "单击选择 · 双击快捷出牌";
  const inBattle = view.turn.phase === "battle";
  renderTurnControlLabel(elements.battleButton, turnControl.battle.label);
  elements.battleButton.title = chainResolutionActive ? "连锁演出结束后可继续操作。" : turnControl.battle.title;
  elements.battleButton.dataset.currentPhase = String(inBattle);
  elements.battleButton.disabled = !canAct || Boolean(selection) || openingBattleLocked || view.turn.phase !== "main" || !view.legalActions.can.endTurn;
  renderTurnControlLabel(elements.endTurnButton, chainResolutionActive ? "连锁演出中" : turnControl.endTurn.label);
  elements.endTurnButton.title = chainResolutionActive ? "连锁演出结束后可继续操作。" : turnControl.endTurn.title;
  elements.endTurnButton.dataset.pendingActions = String(turnControl.requiresEndTurnConfirmation);
  elements.endTurnButton.dataset.confirming = String(turnControl.endTurn.confirming);
  elements.endTurnButton.disabled = !canAct || Boolean(selection) || !view.legalActions.can.endTurn;
  const directAttackReady = Boolean(isAttack && model?.action && model.targetIds.length === 0);
  elements.aiPanel.classList.toggle("online-direct-target", directAttackReady);
  elements.aiPanel.setAttribute("aria-current", directAttackReady ? "true" : "false");
  elements.fieldTargets.replaceChildren();
  elements.fieldTargets.hidden = !interaction.choice.targetList && !tributeDecision;
  elements.fieldTargets.setAttribute("aria-label", tributeDecision ? "召唤祭品" : "可选目标");
  for (const candidate of tributeDecision?.candidates || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "online-target";
    button.dataset.tributeId = candidate.id;
    button.disabled = actionPending;
    button.setAttribute("aria-pressed", String(candidate.selected));
    const label = document.createElement("strong");
    label.textContent = `${candidate.name}${candidate.selected ? " · 祭品 ✓" : ""}`;
    const detail = document.createElement("small");
    detail.textContent = `${candidate.location} · ${candidate.detail}`;
    button.append(label, detail);
    button.addEventListener("click", () => { directActivationTracker.reset(); chooseCard(candidate.id); });
    elements.fieldTargets.appendChild(button);
  }
  if (graveChoice?.count > 1) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "online-target online-open-grave";
    button.textContent = `打开${graveChoice.seatId === view.viewerSeatId ? "我方" : "对手"}墓地 · ${graveChoice.count} 个可选`;
    button.addEventListener("click", () => showGrave(graveChoice.seatId));
    elements.fieldTargets.appendChild(button);
  }
  elements.playerGrave.classList.toggle("online-pile-target", graveChoice?.seatId === view.viewerSeatId);
  elements.rivalGrave.classList.toggle("online-pile-target", Boolean(graveChoice && graveChoice.seatId !== view.viewerSeatId));
  for (const targetId of graveChoice ? [] : model?.targetIds || []) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "online-target";
    button.disabled = actionPending;
    button.setAttribute("aria-pressed", String(targetId === model.targetCardId));
    const candidate = (attackDecision || effectDecision)?.candidates.find((entry) => entry.id === targetId);
    const label = document.createElement("strong");
    label.textContent = `${candidate?.name || cardName(view, targetId)}${targetId === model.targetCardId ? " · 已选择 ✓" : ""}`;
    button.appendChild(label);
    if (candidate) {
      const detail = document.createElement("small");
      detail.textContent = candidate.location ? `${candidate.location} · ${candidate.detail}` : `${candidate.slot} · ${candidate.stat}`;
      button.appendChild(detail);
    }
    button.addEventListener("click", () => {
      const direct = directActivationTracker.register(`target:${model.card.id}:${targetId}`);
      chooseCard(targetId);
      if (direct) sendAction(onlineSelectionModel(client.view, selection)?.action);
    });
    elements.fieldTargets.appendChild(button);
  }
}

function clearTurnCountdown() {
  if (turnCountdownInterval) window.clearInterval(turnCountdownInterval);
  turnCountdownInterval = null;
}

function paintTurnCountdown(view = client.view) {
  const clock = onlineTurnTimerView(view);
  elements.turnClock.hidden = !clock;
  if (!clock) {
    clearTurnCountdown();
    return null;
  }
  elements.turnClock.textContent = clock.clock;
  elements.turnClock.title = clock.label;
  elements.turnClock.setAttribute("aria-label", clock.label);
  elements.turnClock.dataset.owner = clock.ownTurn ? "self" : "opponent";
  elements.turnClock.dataset.danger = String(clock.danger);
  elements.turnClock.dataset.paused = String(clock.paused);
  return clock;
}

function renderTurnCountdown(view) {
  clearTurnCountdown();
  const clock = paintTurnCountdown(view);
  if (!clock || clock.paused) return;
  turnCountdownInterval = window.setInterval(() => paintTurnCountdown(), 250);
}

function responseRendererOptions(view) {
  const chain = (view.machine?.chain || []).map((link) => ({
    ...link,
    playerId: ownerForSeat(view, link.playerId)
  }));
  return {
    choice: trapChoice,
    traps: view.players[view.viewerSeatId].spellTrapZone.map(onlineDisplayCard),
    chain,
    findCard: (cardId) => {
      const card = (view.machine?.chain || []).find((link) => link.cardId === cardId)?.card || onlineCard(view, cardId);
      return card ? onlineDisplayCard(card) : null;
    },
    ownerLabels: { player: "你", ai: "对手" },
    activationText: trapActivationText
  };
}

function renderResponseBattle(view) {
  const battle = onlineResponseBattleView(view);
  elements.responseBattle.hidden = !battle;
  elements.responseBattleSummary.hidden = !battle;
  if (!battle) return;
  elements.responseBattle.dataset.tone = battle.tone;
  elements.responseBattle.dataset.direct = String(battle.direct);
  elements.responseAttackerName.textContent = battle.attackerName;
  elements.responseAttackerStat.textContent = battle.attackerStat;
  elements.responseBattleBadge.textContent = battle.badge;
  elements.responseTargetName.textContent = battle.targetName;
  elements.responseTargetStat.textContent = battle.targetStat;
  elements.responseBattleSummary.textContent = `${battle.summaryLabel}：${battle.summary}`;
}

function renderResponsePreview({ choice, traps }) {
  elements.responsePreview.textContent = trapResponsePreviewText(traps[choice.selectedIndex], choice.details);
  elements.responsePreview.hidden = !elements.responsePreview.textContent;
}

function selectResponse(index) {
  if (actionPending || connectionPaused()) return;
  trapChoice = selectTrapResponse(trapChoice, index) || trapChoice;
  // Keep the clicked button mounted so a second click can become a double-click.
  const options = responseRendererOptions(client.view);
  const panel = buildTrapResponseView(options);
  renderResponsePreview(options);
  elements.responseActivate.textContent = panel.actionText;
  elements.responseActivate.disabled = panel.actionDisabled;
  for (const button of elements.responseChoices.children) {
    const selected = Number(button.dataset.trapChoiceIndex) === trapChoice.selectedIndex;
    button.classList.toggle("selected", selected);
    button.dataset.choiceState = selected ? "selected" : "ready";
    button.setAttribute("aria-pressed", String(selected));
    const state = button.querySelector(".trap-choice-state");
    state.textContent = selected ? "已选择" : "可发动";
    state.className = `trap-choice-state ${selected ? "selected" : "ready"}`;
    button.setAttribute("aria-label", `${button.querySelector(".trap-choice-title strong").textContent}，${state.textContent}。${button.querySelector(".trap-choice-effect").textContent}`);
  }
}

function respondToTrap(activate, index = trapChoice?.selectedIndex) {
  const response = client.view?.attackResponse || client.view?.summonResponse || client.view?.chainResponse;
  if (!response || actionPending) return;
  const candidate = response.candidates.find((entry) => entry.index === index);
  if (activate && !candidate) return;
  const summon = response.eventName === "summon";
  const chain = response.eventName === "chain";
  return sendAction({
    type: activate
      ? (chain ? "RESPOND_CHAIN_TRAP" : summon ? "RESPOND_SUMMON_TRAP" : "RESPOND_TRAP")
      : (chain ? "PASS_CHAIN_RESPONSE" : summon ? "PASS_SUMMON_RESPONSE" : "PASS_ATTACK_RESPONSE"),
    ...(summon || chain ? { triggerEventId: response.triggerEventId } : { declarationEventId: response.declarationEventId }),
    ...(activate ? { cardId: candidate.cardId } : {})
  });
}

function clearResponseCountdown() {
  if (responseCountdownInterval) window.clearInterval(responseCountdownInterval);
  responseCountdownInterval = null;
  elements.responseCountdown.textContent = "";
}

function paintResponseCountdown(view = client.view) {
  const countdown = onlineResponseTimerView(view);
  if (!countdown) {
    clearResponseCountdown();
    return null;
  }
  elements.responseCountdown.textContent = countdown.label;
  elements.responseCountdown.dataset.urgent = String(!countdown.paused && countdown.seconds <= 5);
  elements.responseCountdown.dataset.paused = String(countdown.paused);
  if (view.machine?.responseWindow) {
    elements.commandSignal.textContent = countdown.paused ? "已暂停" : `${countdown.seconds}s`;
    if (!countdown.ownResponse) {
      elements.commandHint.textContent = countdown.label;
      elements.duelHint.textContent = actionReceipt?.kind === "selection-reset" ? `原选择已取消 · ${countdown.label}` : countdown.label;
    }
  }
  return countdown;
}

function renderResponseCountdown(view) {
  const countdown = paintResponseCountdown(view);
  if (!countdown || countdown.paused || responseCountdownInterval) return;
  responseCountdownInterval = window.setInterval(() => paintResponseCountdown(), 200);
}

function renderResponse(view) {
  const retryHint = onlineInterruptedTrapResponseHint(view, interruptedCommand);
  if (!retryHint) interruptedCommand = null;
  elements.responseStatus.textContent = !actionPending && !connectionPaused(view) ? retryHint : "";
  if (view.machine.responseWindow) {
    clearActionStage();
    clearChainResolutionStage();
    phaseStageController.reset();
  }
  renderResponseBattle(view);
  const activeResponse = view.attackResponse || view.summonResponse || view.chainResponse;
  const summonResponse = activeResponse?.eventName === "summon";
  const chainResponse = activeResponse?.eventName === "chain";
  const chainDecision = onlineChainResponseDecisionView(view);
  elements.onlineResponse.dataset.responseAvailable = String(Boolean(activeResponse));
  elements.onlineResponse.dataset.responseCandidates = String(activeResponse?.candidates?.length || 0);
  elements.onlineResponse.dataset.responsePrompt = activeResponse?.eventName || view.machine.responseWindow?.prompt || "none";
  const responseEventId = activeResponse?.declarationEventId || activeResponse?.triggerEventId || null;
  const responseSoundId = responseEventId ? `${responseEventId}:${activeResponse.eventName}:${view.machine?.chainLength || 0}` : null;
  if (responseSoundId && responseSoundId !== lastResponseSoundId) {
    lastResponseSoundId = responseSoundId;
    if (!document.hidden) playSound("trap");
  } else if (!responseSoundId) lastResponseSoundId = null;
  if (trapChoice) {
    const options = responseRendererOptions(view);
    const panel = renderTrapResponsePanel({ document, ...options, elements: {
      chainYes: elements.responseActivate,
      chainChoices: elements.responseChoices, chainStack: elements.responseChain
    }, onSelect: selectResponse, onActivate: (index) => respondToTrap(true, index), onCardClick: (_templateId, cardId) => {
      const card = (view.machine?.chain || []).find((link) => link.cardId === cardId)?.card || onlineCard(view, cardId);
      if (card) showCards([card], card.name, { fromResponse: true });
    } });
    renderResponsePreview(options);
    elements.onlineResponse.dataset.responseMode = panel.singleChoice ? "single" : "multiple";
    elements.onlineResponse.classList.toggle("single-response", panel.singleChoice);
    elements.responseChoices.hidden = panel.choices.length === 0;
    elements.responseKicker.textContent = chainResponse ? "CHAIN RESPONSE" : summonResponse ? "SUMMON RESPONSE" : "ATTACK RESPONSE";
    elements.responseTitle.textContent = chainDecision?.title || (chainResponse ? `是否加入 CL${(view.machine?.chainLength || 0) + 1} 反制` : panel.singleChoice
      ? (summonResponse ? "召唤完成 · 可发动一张陷阱" : "可发动一张陷阱")
      : (summonResponse ? "选择本次召唤的响应" : "选择本次攻击的响应"));
    elements.responseLead.textContent = chainDecision?.lead || (chainResponse
      ? "追加反制，或不再连锁并结算现有连锁。"
      : panel.singleChoice
      ? "唯一陷阱已选中，可发动或放弃。"
      : "选择 1 张陷阱，双击可直接发动。");
    elements.responseActivate.disabled ||= actionPending;
    elements.responsePass.disabled = actionPending;
    elements.responsePass.textContent = chainResponse ? "不再连锁" : "放弃响应";
    elements.responsePass.title = chainDecision?.passHint || "";
    elements.responseChoices.querySelectorAll("button").forEach((button) => {
      button.disabled = actionPending || panel.singleChoice;
      button.classList.toggle("single-ready", panel.singleChoice);
      if (panel.singleChoice) button.title = "唯一可用陷阱，已自动选中";
    });
    if (!elements.onlineResponse.open) {
      closeInspector();
      publicReport.close();
      setEventLogOpen(false);
      elements.onlineResponse.showModal();
      elements.onlineResponse.querySelector(".online-response-scroll").scrollTop = 0;
      elements[panel.singleChoice ? "responseActivate" : "responsePass"].focus({ preventScroll: true });
    }
  } else closeOnlineResponse();
  if (!view.machine.responseWindow) {
    clearResponseCountdown();
    document.body.dataset.onlineResponse = "none";
    return;
  }
  const ownResponse = view.machine.responseWindow.playerId === view.viewerSeatId;
  document.body.dataset.onlineResponse = ownResponse ? "acting" : "waiting";
  const responseLabel = chainResponse || view.machine.chainLength > 0 ? "连锁" : view.machine.responseWindow.prompt === "summon" ? "召唤" : "攻击";
  const text = ownResponse
    ? responseLabel === "连锁" ? "对手发动了陷阱，请选择是否追加反制。" : `对手完成${responseLabel}，请选择陷阱或放弃响应。`
    : `等待对手选择是否发动陷阱，${responseLabel}尚未结算。`;
  document.body.dataset.duelFocus = ownResponse ? "response" : "idle";
  elements.commandTitle.textContent = ownResponse ? `轮到你响应${responseLabel}` : "等待对手响应";
  elements.commandHint.textContent = text;
  elements.commandSignal.textContent = "响应中";
  elements.duelHint.textContent = actionReceipt?.kind === "selection-reset" ? `原选择已取消 · ${text}` : text;
  elements.duelHint.dataset.kind = "status";
  renderResponseCountdown(view);
}

function renderPendingCommand(view) {
  const feedback = connectionPaused(view) ? null : onlinePendingCommandView(view, pendingCommand);
  elements.handCommand.setAttribute("aria-busy", String(Boolean(feedback)));
  if (!feedback) return;
  elements.commandSignal.textContent = feedback.signal;
  elements.commandTitle.textContent = feedback.title;
  elements.commandHint.textContent = feedback.hint;
  elements.duelHint.textContent = `${feedback.title} · ${feedback.hint}`;
  elements.duelHint.dataset.kind = "status";
  if (elements.onlineResponse.open) {
    elements.responseStatus.textContent = feedback.hint;
    elements[/^PASS_/.test(pendingCommand.action.type) ? "responsePass" : "responseActivate"].textContent = "正在提交…";
  }
}

function focusResultAction() {
  (elements.resultRematch.disabled ? elements.resultReview : elements.resultRematch).focus({ preventScroll: true });
}

function renderGameResult(view) {
  const result = onlineGameResultView(view);
  if (!result) {
    rematchError = "";
    document.body.dataset.onlineResult = "none";
    lastResultKey = null;
    if (resultRevealTimer) clearTimeout(resultRevealTimer);
    resultRevealTimer = null;
    if (elements.onlineResult.open) elements.onlineResult.close();
    return;
  }
  document.body.dataset.onlineResult = result.tone;
  elements.onlineResult.dataset.resultTone = result.tone;
  elements.resultKicker.textContent = result.kicker;
  elements.resultTitle.textContent = result.title;
  elements.resultSummary.textContent = result.summary;
  elements.resultSelfLabel.textContent = "你";
  elements.resultSelfName.textContent = result.selfName;
  elements.resultSelfLp.textContent = `${result.selfLp} LP`;
  elements.resultRivalLabel.textContent = "对手";
  elements.resultRivalName.textContent = result.rivalName;
  elements.resultRivalLp.textContent = `${result.rivalLp} LP`;
  const series = onlineSeriesView(view);
  elements.resultSeries.hidden = !series;
  elements.resultSeriesScore.textContent = series?.score || "0 : 0";
  elements.resultSeriesDetail.textContent = series?.detail || "已完成 0 局";
  const rematch = onlineRematchView(view);
  elements.resultRematch.hidden = false;
  elements.resultRematch.disabled = rematchPending || rematch?.disabled || transportState !== "connected";
  elements.resultRematch.textContent = rematchPending ? "正在确认…" : rematch?.label || "再来一局";
  elements.resultRematchStatus.textContent = rematchError || (rematchPending ? "正在向对手发送再战请求…" : rematch?.status || "双方确认后可在当前房间再来一局。");
  elements.resultRematchStatus.dataset.state = rematchError ? "error" : rematchPending ? "ready" : rematch?.selfReady ? "waiting" : rematch?.rivalReady ? "ready" : "idle";
  if (elements.onlineResult.open && elements.resultRematch.disabled &&
    (document.activeElement === elements.resultRematch || document.activeElement === document.body)) focusResultAction();
  if (elements.onlineForfeit.open) elements.onlineForfeit.close();
  elements.duelHint.textContent = presentationPending() ? "战斗结算中" : `${result.title} · ${result.summary}`;
  elements.duelHint.dataset.kind = "status";
  elements.duelHint.dataset.tone = presentationPending() ? "neutral" : result.tone;
  if (lastResultKey === result.key) return;
  lastResultKey = result.key;
  elements.resultReopenButton.hidden = true;
  if (resultRevealTimer) clearTimeout(resultRevealTimer);
  const revealResult = () => {
    if (presentationPending()) {
      resultRevealTimer = window.setTimeout(revealResult, 120);
      return;
    }
    resultRevealTimer = null;
    elements.resultReopenButton.hidden = false;
    if (elements.onlineResult.open) return;
    closeInspector();
    publicReport.close();
    setEventLogOpen(false);
    elements.onlineResult.showModal();
    focusResultAction();
  };
  resultRevealTimer = window.setTimeout(revealResult, 1050);
}

function openOnlineResult() {
  if (!client.view?.gameOver || resultRevealTimer) return;
  closeInspector();
  if (!elements.onlineResult.open) elements.onlineResult.showModal();
  focusResultAction();
}

function reviewFinalBoard() {
  if (elements.onlineResult.open) elements.onlineResult.close();
  elements.resultReopenButton.focus({ preventScroll: true });
}

async function requestOnlineRematch() {
  if (rematchPending || !client.view?.gameOver || transportState !== "connected") return;
  rematchPending = true;
  rematchError = "";
  renderGameResult(client.view);
  try {
    await client.requestRematch();
  } catch (error) {
    rematchError = error.message || "再战请求失败，请稍后重试。";
  } finally {
    rematchPending = false;
    render(client.view);
  }
}

async function returnToOnlineLobby() {
  if (intentionalDisconnect) return;
  intentionalDisconnect = true;
  clearReconnectTimer();
  clearConnectionCountdown();
  elements.resultLobby.disabled = true;
  elements.connectionLobby.disabled = true;
  if (!elements.connectionLobby.hidden) elements.connectionLobby.textContent = "正在返回…";
  elements.resultLobby.textContent = "正在返回…";
  try { await client.leaveRoom(); } catch {}
  clearStoredSession();
  client.disconnect();
  const url = new URL(window.location.href);
  url.searchParams.delete("room");
  const host = window.frameElement?.id === "phoneTable" ? window.parent : window;
  host.location.assign(url.toString());
}

function openForfeitDialog() {
  if (client.view?.status !== "playing" || client.view?.gameOver || forfeitPending || connectionPanel()?.kind === "self") return;
  closeInspector();
  elements.forfeitError.textContent = "";
  elements.forfeitConfirm.disabled = false;
  elements.forfeitConfirm.textContent = "确认认输";
  if (!elements.onlineForfeit.open) elements.onlineForfeit.showModal();
  elements.forfeitCancel.focus({ preventScroll: true });
}

function closeForfeitDialog() {
  if (!forfeitPending && elements.onlineForfeit.open) elements.onlineForfeit.close();
}

async function confirmForfeit() {
  if (forfeitPending || client.view?.status !== "playing" || client.view?.gameOver) return;
  forfeitPending = true;
  elements.forfeitError.textContent = "";
  elements.forfeitCancel.disabled = true;
  elements.forfeitConfirm.disabled = true;
  elements.forfeitConfirm.textContent = "正在结算…";
  elements.forfeitButton.disabled = true;
  try {
    await client.forfeitRoom();
    if (elements.onlineForfeit.open) elements.onlineForfeit.close();
  } catch (error) {
    elements.forfeitError.textContent = error.message;
  } finally {
    forfeitPending = false;
    elements.forfeitCancel.disabled = false;
    elements.forfeitConfirm.disabled = false;
    elements.forfeitConfirm.textContent = "确认认输";
    render(client.view);
  }
}

function sameDeckChoice(left, right) {
  if (!left || !right) return left == null && right == null;
  return left.kind === right.kind && (left.kind === "preset" ? left.id === right.id :
    left.name === right.name && JSON.stringify(left.ids) === JSON.stringify(right.ids));
}

function renderRoomDeck(view, self) {
  if (roomDeckRoomCode !== view.roomCode) {
    roomDeckRoomCode = view.roomCode;
    roomDeckDirty = false;
    elements.roomDeckError.textContent = "";
  }
  if (!roomDeckDirty || self?.ready || view.status !== "waiting") roomDeckDraft = view.deckSelection?.choice || null;
  roomDeckChoices = onlineDeckOptions(readCustomDecks());
  if (!roomDeckChoices.some((option) => sameDeckChoice(option.choice, roomDeckDraft))) {
    const saved = sameDeckChoice(roomDeckDraft, view.deckSelection?.choice);
    roomDeckChoices.push({ value: "current", label: `${roomDeckDraft.name}（${roomDeckDraft.ids.length} 张，${saved ? "已提交" : "待提交"}）`, choice: roomDeckDraft });
  }
  elements.roomDeckSelect.replaceChildren(...roomDeckChoices.map((entry) => {
    const option = document.createElement("option");
    option.value = entry.value;
    option.textContent = entry.label;
    return option;
  }));
  elements.roomDeckSelect.value = roomDeckChoices.find((option) => sameDeckChoice(option.choice, roomDeckDraft)).value;
  const locked = Boolean(self?.ready || view.status !== "waiting");
  let invalid = false;
  try {
    const deck = normalizeOnlineDeckChoice(roomDeckDraft);
    elements.roomDeckStatus.textContent = `${deck?.name || "联机基础卡组"} · ${deck?.ids.length || 40} 张 · ${locked ? "已锁定" : "校验通过，准备后提交服务端"}`;
  } catch (error) {
    invalid = true;
    elements.roomDeckStatus.textContent = error.message;
  }
  elements.roomDeckStatus.dataset.invalid = String(invalid);
  elements.roomDeckSelect.disabled = locked || roomDeckPending || transportState !== "connected";
  elements.roomDeckRefresh.disabled = locked || roomDeckPending || transportState !== "connected";
  elements.readyButton.disabled = roomDeckPending || spectatorConsentPending || transportState !== "connected" || (!self?.ready && invalid);
  elements.readyButton.textContent = roomDeckPending ? "正在提交…" : self?.ready ? "取消准备" : "准备";
}

async function toggleRoomReady() {
  if (roomDeckPending || spectatorConsentPending || transportState !== "connected" || client.view?.status !== "waiting") return;
  const self = client.view.seats.find((seat) => seat.seatId === client.view.viewerSeatId);
  roomDeckPending = true;
  setError();
  renderRoom(client.view);
  try {
    if (self?.ready) {
      await client.setReady(false);
    } else {
      normalizeOnlineDeckChoice(roomDeckDraft);
      await client.setDeck(roomDeckDraft);
      await client.setReady(true);
    }
    roomDeckDirty = false;
  } catch (error) {
    elements.roomDeckError.textContent = error.message;
  } finally {
    roomDeckPending = false;
    if (client.view) renderRoom(client.view);
  }
}

function renderRoom(view) {
  const playing = view.status !== "waiting";
  elements.logoutButton.disabled = view.status === "playing" && !view.gameOver;
  elements.logoutButton.title = elements.logoutButton.disabled ? "对局进行中，请先完成或认输本局" : "退出当前账号";
  document.body.dataset.onlineStatus = playing ? "playing" : "waiting";
  elements.lobbyPanel.hidden = true;
  elements.roomPanel.hidden = playing;
  elements.copyRoomCode.hidden = false;
  elements.copyRoomCode.textContent = view.roomCode;
  elements.onlineSpectatorCount.hidden = !view.spectators?.enabled;
  elements.onlineSpectatorCount.textContent = `观众 ${view.spectators?.count || 0}`;
  elements.forfeitButton.hidden = view.status !== "playing" || Boolean(view.gameOver);
  elements.forfeitButton.disabled = actionPending || forfeitPending || connectionPanel(view)?.kind === "self";
  if (!view.gameOver) elements.resultReopenButton.hidden = true;
  elements.battleButton.hidden = Boolean(view.gameOver);
  elements.endTurnButton.hidden = Boolean(view.gameOver);
  const identity = onlineIdentityView(view);
  const series = onlineSeriesView(view);
  elements.viewerIdentity.hidden = !identity;
  elements.viewerName.textContent = identity?.name || "";
  elements.viewerSeatLabel.textContent = identity
    ? `${identity.seatNumber} · ${identity.seatRole}${series?.duelNumber ? ` · 第 ${series.duelNumber} 局` : ""}`
    : "";
  elements.viewerIdentity.title = series ? `本房间战绩 ${series.score}${series.draws ? `，${series.draws} 场平局` : ""}` : "";
  elements.viewerIdentity.dataset.seat = identity?.seatId || "";
  document.body.dataset.onlineViewerSeat = identity?.seatId || "none";
  elements.seatGrid.innerHTML = view.seats.map((seat) => `<div class="seat-card" data-ready="${seat.ready}"><strong>${escapeHtml(seat.name)}${seat.seatId === view.viewerSeatId ? "（你）" : ""}</strong><span>${seat.connected ? "在线" : "已断线"} · ${seat.ready ? "已准备" : "未准备"}</span></div>`).join("");
  const self = view.seats.find((seat) => seat.seatId === view.viewerSeatId);
  renderRoomDeck(view, self);
  elements.spectatorConsent.checked = Boolean(self?.spectatorConsent);
  elements.spectatorConsent.disabled = spectatorConsentPending || roomDeckPending || Boolean(self?.ready) || playing || transportState !== "connected";
  elements.spectatorStatus.textContent = view.spectators?.enabled
    ? `双方均已同意 · ${view.spectators.count} 位观众`
    : "默认关闭，需要双方同意后开放";
  elements.watchRoomLink.hidden = !view.spectators?.enabled;
  const watchUrl = new URL("watch.html", window.location.href);
  watchUrl.search = window.location.search;
  watchUrl.searchParams.set("room", view.roomCode);
  elements.watchRoomLink.href = watchUrl.href;
  elements.roomHint.textContent = view.seats.length < 2 ? "等待第二名玩家加入，点击上方房间码复制邀请链接。" : "双方准备后自动开局。";
}

function renderEvents(view) {
  const timeline = onlineEventTimeline(view);
  const chainCue = latestChainCue(view);
  const responsePending = Boolean(view.machine?.responseWindow);
  elements.lastChainButton.hidden = !chainCue;
  elements.lastChainButton.disabled = responsePending;
  elements.lastChainButton.textContent = responsePending ? CHAIN_REPLAY_WAITING_LABEL : "连锁回放";
  elements.lastChainButton.title = responsePending ? CHAIN_REPLAY_WAITING_LABEL
    : chainCue ? `${chainCue.label}：${chainCue.summary}` : "当前没有可回放的连锁";
  const latestId = timeline.reduce((max, entry) => Math.max(max, entry.id), 0);
  if (eventLogRoomCode !== view.roomCode || latestId < eventReadThroughId) {
    eventLogRoomCode = view.roomCode;
    eventReadThroughId = latestId;
  }
  if (!elements.eventLog.hidden) eventReadThroughId = latestId;
  const unread = timeline.filter((entry) => entry.id > eventReadThroughId).length;
  elements.logUnread.hidden = unread === 0;
  elements.logUnread.textContent = String(Math.min(99, unread));
  elements.logToggle.dataset.unread = String(unread > 0);
  elements.logToggle.setAttribute("aria-label", unread ? `战斗记录，${unread} 条新事件` : "战斗记录");
  elements.eventLogList.replaceChildren();
  if (!timeline.length) {
    const empty = document.createElement("p");
    empty.className = "online-event-empty";
    empty.textContent = "等待第一步行动";
    elements.eventLogList.appendChild(empty);
    return;
  }
  timeline.forEach((entry, index) => {
    const article = document.createElement("article");
    article.className = "online-event-entry";
    article.dataset.category = entry.category;
    article.dataset.actor = entry.actor;
    article.dataset.tone = entry.tone;
    article.dataset.unread = String(entry.id > eventReadThroughId);
    article.dataset.eventId = String(entry.id);
    article.dataset.latest = String(index === 0);
    if (index === 0) article.tabIndex = -1;
    article.setAttribute("aria-posinset", String(timeline.length - index));
    article.setAttribute("aria-setsize", String(timeline.length));
    const marker = document.createElement("span");
    marker.className = "online-event-marker";
    marker.textContent = entry.label;
    const copy = document.createElement("div");
    copy.className = "online-event-copy";
    const meta = document.createElement("small");
    meta.textContent = `${entry.actor === "self" ? "你的行动" : entry.actor === "opponent" ? "对手行动" : "系统"} · #${entry.id}`;
    const text = document.createElement("strong");
    text.textContent = entry.text;
    copy.append(meta, text);
    if (entry.cardIds.length) {
      const cards = document.createElement("div");
      cards.className = "online-event-cards";
      for (const cardId of entry.cardIds) {
        const card = onlineCard(view, cardId);
        if (!card) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.cardId = cardId;
        button.textContent = card.name;
        button.title = `查看${card.name}详情`;
        cards.appendChild(button);
      }
      copy.appendChild(cards);
    }
    article.append(marker, copy);
    elements.eventLogList.appendChild(article);
  });
}

function render(view) {
  if (!view) return;
  if (currentAccount?.guest) {
    elements.logoutButton.hidden = view.status !== "waiting";
    elements.logoutButton.textContent = "离开房间";
  }
  const restoring = recoveryResumePending;
  if (restoring) {
    recoveryResumePending = false;
    rebaseRecoveredView(view);
  }
  if (document.hidden && !restoring) rebaseRecoveredView(view);
  syncRoomUrl(view.roomCode);
  renderRoom(view);
  syncActionReceipt(view);
  releaseBattleReceipt();
  renderTurnCountdown(view);
  elements.duelPanel.hidden = view.status === "waiting";
  elements.handPanel.hidden = view.status === "waiting";
  if (view.status === "waiting") {
    hideRecoveryBrief();
    elements.lastChainButton.hidden = true;
    return;
  }
  const selectionReset = onlineSelectionResetView(view, selectionView, selection);
  if (selectionReset) {
    showActionReceipt(selectionReset);
    directActivationTracker.reset();
    phaseStageController.reset();
  }
  if (view.machine.responseWindow) selection = null;
  const model = onlineSelectionModel(view, selection);
  if (!model) selection = null;
  selectionView = selection ? view : null;
  const ownTurn = view.turn.playerId === view.viewerSeatId;
  const inHand = view.players[view.viewerSeatId].hand.some((card) => card.id === selection?.cardId);
  const interaction = onlineInteractionView(model, {
    inHand,
    isAttack: selection?.actionType === "DECLARE_ATTACK"
  });
  const phase = { main: "主要阶段", battle: "战斗阶段", end: "结束阶段" }[view.turn.phase] || view.turn.phase;
  document.body.dataset.duelTurn = ownTurn ? "player" : "ai";
  document.body.dataset.duelPhase = view.turn.phase;
  document.body.dataset.duelSelection = interaction.selection;
  document.body.dataset.duelTargeting = interaction.targeting;
  document.body.dataset.duelFocus = interaction.focus;
  elements.app.dataset.revision = view.revision;
  elements.turnLabel.textContent = view.gameOver ? "决斗已结束" : ownTurn ? "你的回合" : "对手回合";
  elements.phaseLabel.textContent = phase;
  elements.versusPhase.textContent = phase;
  elements.versusStage.dataset.actor = ownTurn ? "player" : "ai";
  document.querySelectorAll("[data-phase-step]").forEach((step) => step.classList.toggle("is-current", step.dataset.phaseStep === view.turn.phase));
  renderDuelist(elements.aiPanel, view, view.opponentSeatId, true);
  renderDuelist(elements.playerPanel, view, view.viewerSeatId, false);
  trapChoice = onlineTrapResponseChoice(view, trapChoice);
  renderBoard(view, model);
  renderCommands(view, model);
  refreshGraveChoice(view, model);
  renderResponse(view);
  renderPendingCommand(view);
  renderGameResult(view);
  renderEvents(view);
  renderConnectionState(view);
  playPendingActionCue(view);
  if (elements.onlineResponse.open) hideRecoveryBrief();
  else if (restoring) showRecoveryBrief(view);
  restoreAttackFocus(view);
}

client.on("view", render);
client.on("connection", ({ connected, reason }) => {
  if (connected) {
    if (transportState === "connecting") setConnection("connected", "服务已连接");
    return;
  }
  if (intentionalDisconnect) return;
  recoveryFailed = false;
  setConnection(storedSession() ? "reconnecting" : "error", storedSession() ? "连接中断 · 正在恢复" : "连接已断开");
  if (reason) setError(reason);
  clearEndTurnConfirmation();
  if (client.view) { rebaseRecoveredView(client.view); render(client.view); }
  if (currentAccount) scheduleReconnect(500);
});
client.on("error", (error) => setError(error.message));

installOnlineLifecycle({ client, document, window,
  onSuspend: () => {
    clearEndTurnConfirmation();
    elements.onlineTools.open = false;
    if (client.view) rebaseRecoveredView(client.view);
  },
  onResume: async () => {
    if (intentionalDisconnect || reconnectInFlight || !storedSession()) return;
    if (client.pending.size) client.resetConnection();
    if (client.socket?.readyState !== 1) return attemptReconnect({ immediate: true });
    clearReconnectTimer();
    setConnection("checking", "正在校准最新战况");
    recoveryResumePending = true;
    render(client.view);
    try {
      const result = await client.sync();
      setConnection("connected", "已同步最新战况");
      setError();
      render(result.view);
    } catch {
      recoveryResumePending = false;
      client.resetConnection();
      await attemptReconnect({ immediate: true });
    }
  }
});
elements.authLoginTab.addEventListener("click", () => setAuthMode("login"));
elements.authRegisterTab.addEventListener("click", () => setAuthMode("register"));
elements.authForm.addEventListener("submit", submitAuth);
elements.logoutButton.addEventListener("click", () => {
  if (currentAccount?.guest) {
    if (client.view?.status === "waiting") void returnToOnlineLobby();
    return;
  }
  void logoutAccount();
});
for (const [id, join] of [["createRoom", false], ["joinRoom", true]]) elements[id].addEventListener("click", async () => {
  try {
    setError();
    await client.connect();
    const result = join ? await client.joinRoom(elements.roomCodeInput.value, elements.playerName.value) : await client.createRoom(elements.playerName.value);
    saveSession(); setConnection("connected", `身份已保存 · ${seatName(result.view, result.seatId)}`); render(result.view);
  } catch (error) { setError(error.message); }
});
elements.readyButton.addEventListener("click", () => { void toggleRoomReady(); });
elements.spectatorConsent.addEventListener("change", async () => {
  if (spectatorConsentPending || roomDeckPending || transportState !== "connected" || client.view?.status !== "waiting") return;
  spectatorConsentPending = true;
  const allowed = elements.spectatorConsent.checked;
  elements.spectatorConsent.disabled = true;
  elements.readyButton.disabled = true;
  setError();
  try { await client.setSpectatorConsent(allowed); }
  catch (error) { setError(error.message); }
  finally { spectatorConsentPending = false; if (client.view) renderRoom(client.view); }
});
const watchEntryUrl = new URL("watch.html", window.location.href);
watchEntryUrl.search = window.location.search;
elements.watchEntry.href = watchEntryUrl.href;
elements.watchEntry.addEventListener("click", () => {
  const code = elements.roomCodeInput.value.trim().toUpperCase();
  if (/^[A-Z2-9]{6}$/.test(code)) watchEntryUrl.searchParams.set("room", code);
  else watchEntryUrl.searchParams.delete("room");
  elements.watchEntry.href = watchEntryUrl.href;
});
elements.roomDeckSelect.addEventListener("change", () => {
  roomDeckDraft = roomDeckChoices.find((entry) => entry.value === elements.roomDeckSelect.value)?.choice || null;
  roomDeckDirty = true;
  elements.roomDeckError.textContent = "";
  renderRoom(client.view);
});
elements.roomDeckRefresh.addEventListener("click", () => {
  if (!client.view || roomDeckPending) return;
  const selected = onlineDeckOptions(readCustomDecks()).find((entry) => entry.value === elements.roomDeckSelect.value);
  roomDeckDraft = selected ? selected.choice : client.view.deckSelection?.choice || null;
  roomDeckDirty = Boolean(selected);
  elements.roomDeckError.textContent = "";
  renderRoom(client.view);
});
elements.copyRoomCode.addEventListener("click", async () => {
  const url = new URL(window.location.href); url.searchParams.set("room", client.view.roomCode);
  try { await navigator.clipboard.writeText(url.toString()); elements.copyRoomCode.title = "邀请链接已复制"; }
  catch { elements.copyRoomCode.title = `房间码 ${client.view.roomCode}，可手动复制`; }
});
elements.choiceConfirmBtn.addEventListener("click", (event) => {
  void sendAction(onlineSelectionModel(client.view, selection)?.action, { returnAttackFocus: event.detail === 0 });
});
elements.responseActivate.addEventListener("click", () => respondToTrap(true));
elements.responsePass.addEventListener("click", () => respondToTrap(false));
elements.onlineResponse.addEventListener("cancel", (event) => event.preventDefault());
elements.resultReview.addEventListener("click", reviewFinalBoard);
elements.resultLobby.addEventListener("click", () => { void returnToOnlineLobby(); });
elements.resultRematch.addEventListener("click", () => { void requestOnlineRematch(); });
elements.resultReopenButton.addEventListener("click", openOnlineResult);
elements.forfeitButton.addEventListener("click", openForfeitDialog);
elements.forfeitCancel.addEventListener("click", closeForfeitDialog);
elements.forfeitConfirm.addEventListener("click", () => { void confirmForfeit(); });
elements.onlineForfeit.addEventListener("cancel", (event) => {
  if (forfeitPending) event.preventDefault();
});
elements.connectionRetry.addEventListener("click", () => { recoveryFailed = false; reconnectAttempt = 0; void attemptReconnect({ immediate: true }); });
elements.connectionLobby.addEventListener("click", () => { void returnToOnlineLobby(); });
elements.fieldCancelBtn.addEventListener("click", cancelSelection);
elements.choiceCancelBtn.addEventListener("click", cancelChoice);
elements.fieldAttackBtn.addEventListener("click", prepareSelectedAttack);
elements.fieldModeBtn.addEventListener("click", () => sendAction(onlineCardActions(client.view, selection?.cardId).find((action) => action.type === "CHANGE_MONSTER_MODE")));
elements.fieldDetailBtn.addEventListener("click", () => { const card = onlineCard(client.view, selection?.cardId); if (card) showCards([card], card.name); });
elements.battleButton.addEventListener("click", () => sendAction({ type: "CHANGE_PHASE", phase: "battle" }));
elements.endTurnButton.addEventListener("click", requestEndTurn);
elements.endTurnButton.addEventListener("pointerdown", (event) => {
  if (elements.endTurnButton.dataset.confirming !== "true") return;
  event.preventDefault();
  requestEndTurn();
});
elements.endTurnButton.addEventListener("keydown", (event) => {
  if (!["Enter", " "].includes(event.key) || elements.endTurnButton.dataset.confirming !== "true") return;
  event.preventDefault();
  requestEndTurn();
});
elements.inspectorClose.addEventListener("click", closeInspector);
elements.inspectorBack.addEventListener("click", () => {
  const returnPoint = inspectorCollection?.returnPoint;
  if (inspectorCollection?.seatId) showGrave(inspectorCollection.seatId);
  else if (inspectorCollection) showCards(inspectorCollection.cards, inspectorCollection.title, { collection: true });
  const origin = returnPoint && [...elements.inspectorContent.querySelectorAll(
    returnPoint.detail ? ".online-grave-detail" : ".online-zone-card"
  )].find(button => button.dataset.cardId === returnPoint.cardId && !button.disabled);
  (origin || elements.inspectorClose).focus({ preventScroll: true });
  if (origin) revealInspectorEntry(elements.inspectorContent, origin, returnPoint);
});
elements.graveChoiceConfirm.addEventListener("click", () => {
  const model = onlineSelectionModel(client.view, selection);
  const choice = onlineGraveChoiceView(client.view, model, inspectorCollection?.seatId);
  if (!choice?.canConfirm || actionPending) return;
  closeInspector();
  void sendAction(model.action);
});
elements.graveChoiceCancel.addEventListener("click", () => { if (cancelSelection()) closeInspector(); });
elements.inspectorBackdrop.addEventListener("click", (event) => {
  // The picker can open underneath the second click of a hand double-click.
  if (event.detail > 1 && inspectorCollection?.choiceSourceId) return;
  closeInspector();
});
elements.cardInspector.addEventListener("click", (event) => { if (event.target === elements.cardInspector) closeInspector(); });
elements.cardInspector.addEventListener("close", () => {
  if (elements.cardInspector.open) return;
  document.body.dataset.onlineOverlay = "none";
  const returnPoint = inspectorReturnFocus;
  inspectorReturnFocus = null;
  const available = target => Boolean(target?.isConnected
    && target.matches("button,[href],input,select,textarea,[tabindex]")
    && !target.matches(":disabled") && !target.closest("[hidden],[inert]") && target.getClientRects().length);
  const active = document.activeElement;
  let target = available(active) && !elements.cardInspector.contains(active) ? active : returnPoint?.element;
  if (!available(target) && returnPoint?.handCardId) {
    const card = [...elements.hand.querySelectorAll(".card[data-card-uid]")].find(card => card.dataset.cardUid === returnPoint.handCardId);
    target = returnPoint.detail ? card?.querySelector(".card-detail-entry") : card;
    if (!available(target)) target = elements.hand;
  }
  const dialog = document.querySelector("dialog[open]");
  if (!available(target) || (dialog && !dialog.contains(target))) return;
  if (target !== active) target.focus({ preventScroll: true });
  const handCard = target.closest("#hand .card[data-card-uid]");
  if (handCard && handCard.dataset.cardUid === returnPoint?.handCardId) revealInspectorEntry(elements.hand, handCard, returnPoint);
  if (target === returnPoint?.element && target.matches("#onlineResponse[open] #responseChain .chain-stack-card")) {
    revealInspectorEntry(target.closest(".online-response-scroll"), target, returnPoint);
  }
});
window.addEventListener("resize", () => {
  const viewport = inspectorViewportKey();
  for (const point of [inspectorReturnFocus, inspectorCollection?.returnPoint]) {
    if (point && point.viewport !== viewport) point.viewportChanged = true;
  }
  if (elements.onlineResponse.open && !elements.cardInspector.open) {
    const selected = elements.responseChoices.querySelector('[aria-pressed="true"]');
    if (selected) revealScrolledEntry(selected.closest(".online-response-scroll"), selected);
  }
});
elements.handSortType.addEventListener("click", () => { handOrder = sortHandCardsByType(onlineBoardState(client.view, selection).player.hand, handOrder).map((card) => card.uid); render(client.view); });
elements.handReadyJump.addEventListener("click", locateNextReadyAction);
elements.handPrevious.addEventListener("click", () => browseHand(-1));
elements.handNext.addEventListener("click", () => browseHand(1));
elements.hand.addEventListener("scroll", scheduleHandNavigation, { passive: true });
new ResizeObserver(scheduleHandNavigation).observe(elements.hand);
new MutationObserver(scheduleHandNavigation).observe(elements.hand, { childList: true, attributes: true, attributeFilter: ["class"] });
elements.hand.addEventListener("keydown", (event) => {
  const hand = elements.hand;
  if (event.target !== hand || hand.classList.contains("is-reordering")) return;
  const vertical = getComputedStyle(hand).flexDirection === "column";
  const previous = vertical ? "ArrowUp" : "ArrowLeft";
  const next = vertical ? "ArrowDown" : "ArrowRight";
  if (![previous, next, "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  if (event.key === "End") scrollHandTo(vertical ? hand.scrollHeight : hand.scrollWidth, vertical);
  else if (event.key === "Home") scrollHandTo(0, vertical);
  else browseHand(event.key === next ? 1 : -1, vertical);
});
elements.duelField.addEventListener("keydown", (event) => {
  if (!["Enter", " "].includes(event.key) || !event.target.matches(".slot,.trap-slot")) return;
  if (event.repeat) event.preventDefault();
  else directActivationTracker.reset();
});
elements.hand.addEventListener("keydown", (event) => {
  if (!["Enter", " "].includes(event.key) || event.target.closest("button")) return;
  const card = event.target.closest(".card[data-card-uid]");
  if (!card) return;
  event.preventDefault();
  if (event.repeat) return;
  const cardId = card.dataset.cardUid;
  const model = onlineSelectionModel(client.view, selection);
  if (selection?.cardId === cardId && model?.action) void sendAction(model.action);
  else if (selection?.cardId !== cardId) chooseHandCard(cardId);
});
elements.soundBtn?.addEventListener("click", () => {
  const enabled = toggleAudioSound({ previewSound: "click" });
  elements.soundBtn.title = enabled ? "关闭联机决斗音效" : "开启联机决斗音效";
});

elements.onlineTools.addEventListener("click", (event) => {
  if (event.target.closest("button:not(:disabled), a")) elements.onlineTools.open = false;
});
document.addEventListener("pointerdown", (event) => {
  if (!elements.onlineTools.contains(event.target)) elements.onlineTools.open = false;
});
elements.lastChainButton.addEventListener("click", replayLatestChain);
elements.recoveryClose.addEventListener("click", () => hideRecoveryBrief({ focus: true }));
elements.recoveryContinue.addEventListener("click", () => hideRecoveryBrief({ focus: true }));
elements.recoveryReplay.addEventListener("click", replayLatestChain);
elements.recoveryLog.addEventListener("click", () => {
  hideRecoveryBrief();
  setEventLogOpen(true);
});
document.addEventListener("pointerdown", unlockAudio, { capture: true, once: true });
elements.logToggle.addEventListener("click", () => setEventLogOpen(elements.eventLog.hidden));
elements.eventLogClose.addEventListener("click", () => {
  const returnFocus = eventLogReturnFocus;
  eventLogReturnFocus = null;
  setEventLogOpen(false);
  const focusTarget = returnFocus instanceof HTMLElement
    && returnFocus.matches("button,[href],input,select,textarea,[tabindex]")
    && !returnFocus.closest("[hidden]")
    ? returnFocus
    : elements.logToggle;
  focusTarget.focus({ preventScroll: true });
});
elements.eventLogList.addEventListener("click", (event) => {
  const button = event.target.closest?.("button[data-card-id]");
  const card = button ? onlineCard(client.view, button.dataset.cardId) : null;
  if (card) showCards([card], card.name);
});
document.addEventListener("click", (event) => {
  if (event.composedPath().includes(elements.endTurnButton)) return;
  if (!runCommand.blocksRepeatedClick(event.detail)) return;
  event.preventDefault();
  event.stopImmediatePropagation();
}, true);
elements.duelPanel.addEventListener("click", (event) => {
  if (!elements.eventLog.hidden && !event.target.closest?.("#eventLog, #logToggle")) setEventLogOpen(false);
  if (event.target.closest?.(".slot, .trap-slot, .card, button, a")) return;
  cancelSelection();
});
elements.hand.addEventListener("click", (event) => {
  if (!event.target.closest?.(".card, button")) cancelSelection();
});
for (const [id, own] of [["playerGrave", true], ["rivalGrave", false], ["logSelfGrave", true], ["logRivalGrave", false]]) elements[id].addEventListener("click", () => showGrave(own ? client.view.viewerSeatId : client.view.opponentSeatId));
elements.inspectorContent.addEventListener("click", (event) => {
  const button = event.target.closest?.(".online-zone-card[data-card-id], .online-grave-detail[data-card-id]");
  if (!button) return;
  if (button.dataset.graveSelect) {
    if (!button.disabled) chooseCard(button.dataset.cardId);
    return;
  }
  if (inspectorCollection) {
    inspectorCollection.scrollTop = elements.inspectorContent.scrollTop;
    inspectorCollection.returnPoint = { cardId: button.dataset.cardId, detail: button.classList.contains("online-grave-detail"), viewport: inspectorViewportKey() };
  }
  const card = onlineCard(client.view, button.dataset.cardId);
  if (card) showCards([card], card.name, { preserveCollection: true });
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || elements.cardInspector.open) return;
  if (elements.onlineTools.open) {
    elements.onlineTools.open = false;
    elements.onlineToolsToggle.focus({ preventScroll: true });
    return;
  }
  if (!elements.recoveryBrief.hidden) {
    const active = document.activeElement;
    hideRecoveryBrief({ focus: active === document.body || elements.recoveryBrief.contains(active) });
  } else cancelChoice();
});
elements.roomCodeInput.value = new URLSearchParams(window.location.search).get("room") || "";
renderSoundButton();
setAuthMode("login");
renderAccountState();
try {
  const auth = await authClient.session();
  if (auth.authenticated) {
    currentAccount = auth.account;
    renderAccountState();
    await connectOnlineService();
  }
} catch (error) {
  if (!currentAccount) {
    setConnection("error", "登录服务不可用");
    elements.authError.textContent = `${error.message}，请确认对战服务已启动。`;
  } else {
    const session = storedSession();
    setConnection(session ? "reconnecting" : "error", session ? "服务未连接 · 正在重试" : "服务未启动");
    setError(`${error.message}。${session ? "正在自动恢复。" : "请稍后重试。"}`);
    if (session) scheduleReconnect(700);
  }
}
