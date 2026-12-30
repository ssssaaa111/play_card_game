import { createAudioController, createAudioSettings } from './audio.js';
import { createLifeCounter } from './life-counter.js';
import { createAnimationController } from './animation.js';
import { battlePresentation, createLiveBattleVfx } from './live-battle-vfx.js';
import { createFieldStrikeController } from './field-strike.js';
import { createMusicController, createMusicSettings, musicModeForDuel } from './music.js';
import { monsterAssets, roleProfiles, aiProfiles, deckPresets, characterProfiles, scenarioSetups } from './data.js';
import {
  aiSetupOptions,
  deckSetupOptions,
  roleSetupOptions,
  scenarioSetupOptions
} from './setup-options.js';
import { actionsForPhase, shouldRunPlayerIdleCountdown, summarizePlayerActions } from './actions.js';
import {
  aiSupportZoneReserve,
  aiTrapSetLimit,
  collectAiAttackBlockers,
  chooseAiAfterAttackSupportTarget,
  chooseAiAttackAction,
  chooseAiFusionAction,
  chooseAiGodDefenseAction,
  chooseAiTrapResponseAction,
  chooseAiSetTrapAction,
  chooseAiSpellAction,
  chooseAiSummonAction,
  chooseAiTurnGoal,
  shouldSwitchSummonedMonsterToDefense
} from './ai.js';
import { trioBossCounterPlan, trioBossPhaseTransitions } from './boss-tactics.js';
import { battleLogText, describeBattleOutcome } from './battle.js';
import { createBattleLogEntry, logEntryMessage } from './battle-log.js';
import { renderBattlePreviewElement } from './battle-preview-renderer.js';
import { renderAttackRouteLayer } from './attack-route-renderer.js';
import { createTestSnapshot, scheduleBrowserSmoke } from './browser-smoke.js';
import { getCardEffectDefinition } from './game-engine.js';
import { cardDefinitionById, cardInspectorViewModel } from './card-detail.js';
import { bindCardInspector, renderCardInspector } from './card-inspector-renderer.js';
import { buildDuelControlsView, renderDuelControls } from './control-renderer.js?v=board-choice-3';
import { createDirectActivationTracker } from './direct-activation.js';
import {
  hideCardDetailModal,
  renderAiRevealModal,
  renderCardDetailModal,
  renderGameOverDuelModal,
  renderSetupDuelModal,
  resetDuelModal,
  showDuelModal
} from './duel-modal-renderer.js';
import { renderMonsterZones, renderSupportZones } from './field-renderer.js';
import { projectHandAction } from './hand-action-projection.js';
import { renderHandCards } from './hand-renderer.js';
import { renderTargetOptions } from './target-picker-renderer.js';
import {
  reconcileHandOrder,
  shiftHandCard,
  insertHandCard,
  sortHandCardsByType
} from './hand-order.js';
import {
  deckBrowserSwipeOffset,
  hideDeckBrowser,
  moveDeckBrowserIndex,
  renderDeckBrowser
} from './deck-browser.js';
import { buildDeck, createDuelist } from './deck.js';
import { createDuelSessionConfig } from './duel-session.js';
import {
  campaignChapterDefinition,
  campaignChapterRatingMaxLp,
  campaignDefinitionById,
  campaignChapterStates,
  recordCampaignChapterResult,
  unlockedCampaignRewards
} from './campaign.js';
import { loadCampaignProgress, saveCampaignProgress } from './campaign-storage.js';
import {
  campaignGameOverModalView,
  campaignHubView,
  campaignMissionView,
  renderCampaignHub,
  renderCampaignMission
} from './campaign-renderer.js';
import { evaluateScenarioObjectives, scenarioTriggerProgress } from './scenario-triggers.js';
import {
  createCustomDeck,
  deckDefinitionMap,
  normalizeDeckName,
  parseCustomDeckBackup,
  readCustomDecks,
  removeCustomDeck,
  serializeCustomDeckBackup,
  upsertCustomDeck
} from './custom-decks.js?v=20261204-deck-backup-1';
import { buildDeckEditorView } from './deck-editor.js?v=20261107-deck-search-1';
import { bindDeckEditorEvents, renderDeckEditor } from './deck-editor-renderer.js?v=20261204-deck-backup-1';
import { aceLine, duelistLabel, duelistName, lineFor } from './duelist-lines.js';
import {
  afterAttackBackrowDestroyedText,
  afterAttackDamageAndGrowthText,
  afterAttackLockedTargetLostText,
  battleDamageAmount,
  createCombatHudDamageStage,
  findAfterAttackDamageAndGrowthEvents,
  isContinuousReleaseStat,
  negatedActivatedTrapText,
  shouldLogGenericDestroyedEvent,
  statChangeText
} from './effect-feedback.js';
import { effectMarkersForCard } from './effect-markers.js';
import { duelFocusView } from './duel-focus.js';
import { buildAiCardReveal, withAiRevealQueuePosition } from './ai-card-reveal.js';
import {
  createAiActionPlayback,
  aiAttackResolutionEvents,
  aiActionConsequences,
  aiActionStageAt,
  aiActionStageSummary,
  aiActionSummary
} from './ai-action-playback.js?v=phone-1';
import { forcedFusionMaterialSelection, fusionOptionsForCard } from './fusion.js';
import { buildFusionSelectionView, renderFusionSelectionPanel } from './fusion-selection-renderer.js';
import {
  buildEngineStateFromUiState,
  canDispatchSummonEffectFromUiState,
  canDispatchSpellFromUiState,
  canDispatchTrapFromUiState,
  dispatchActivateTrapFromUiState,
  dispatchActivateSpellFromUiState,
  dispatchCancelAttackFromUiState,
  dispatchCancelAutoEndFromUiState,
  dispatchChangePhaseFromUiState,
  dispatchChangeMonsterModeFromUiState,
  dispatchCloseResponseWindowFromUiState,
  dispatchCommitAutoEndFromUiState,
  dispatchDeclareAttackFromUiState,
  dispatchDrawCardsFromUiState,
  dispatchEndTurnFromUiState,
  dispatchFusionSummonFromUiState,
  dispatchOpenResponseWindowFromUiState,
  dispatchOpenActionWindowFromUiState,
  dispatchPassResponsePriorityFromUiState,
  dispatchQueueTrapResponseFromUiState,
  dispatchRequestAutoEndFromUiState,
  dispatchResolveBattleFromUiState,
  dispatchResolveChainFromUiState,
  dispatchResolveElementCombosFromUiState,
  dispatchResolveTurnDrawFromUiState,
  dispatchSkipRemainingAttacksFromUiState,
  dispatchSetTrapFromUiState,
  dispatchSpecialSummonFromDeckFromUiState,
  dispatchStartTurnFromUiState,
  dispatchSummonMonsterFromUiState,
  dispatchTrapResponseFromUiState,
  explainActivateSpellFromUiState,
  explainChangeMonsterModeFromUiState,
  explainDeclareAttackFromUiState,
  explainFusionSummonFromUiState,
  explainMonsterAttackReadinessFromUiState,
  explainSetTrapFromUiState,
  explainSummonMonsterFromUiState,
  getLegalFusionActionsFromUiState,
  projectBattleFromUiState
} from './engine-adapter.js';
import { renderChainHistoryPanel, renderTimelinePanel } from './timeline-renderer.js?v=20261210-portrait-record-1';
import {
  createPhaseStageController,
  phaseStageCue,
  phaseStageCuesFromEvents
} from './phase-stage.js';
import { spellDefinitions } from './spells.js';
import { nextTimelineState } from './timeline.js';
import { selectRedirectTarget, trapActivationText, trapCanResolve, trapConsumesAttack } from './traps.js?v=20261209-short-response-1';
import {
  canActivateTrapResponse,
  createTrapResponse,
  resolveTrapResponse,
  selectTrapResponse
} from './response-state.js';
import {
  beginPendingSelection,
  clearPendingSelection,
  clearTransientSelection,
  createSelectionState,
  selectionStateSnapshot
} from './selection-state.js';
import {
  buildTargetSelectionDisplay,
  collectLegalTargetSelections,
  isSelectedTargetSelection,
  isSupportTargetSelection,
  pendingTargetForCard,
  prepareDefaultTargetSelection,
  resolveSelectedTargetSelection,
  selectTargetSelection,
  spellNeedsManualTarget,
  targetSelectionConfirmationText,
  targetSelectionTargetLabel,
  targetSelectionPrompt,
  targetSelectionScope,
  targetSelectionTimeoutFeedback,
  targetSelectionTimeoutLogMetadata,
  validateTargetSelection
} from './target-selection.js';
import {
  prepareTributeSelection,
  selectedTributeIndexes as collectSelectedTributeIndexes,
  toggleTributeIndex,
  tributeCost,
  tributeSelectionAction,
  validateTributeSummonSelection
} from './tribute-selection.js';
import { buildScenarioState } from './scenario-state.js';
import { scenarioTacticalGoal } from './scenario-guidance.js';
import {
  definitionLabel,
  formatDuelStats,
  initializeSetupControlOptions,
  renderSetupPanel,
  syncSetupControlValues
} from './setup-renderer.js';
import { renderCombatHud } from './hud-renderer.js';
import { clearTrapResponsePanel, renderTrapResponsePanel } from './trap-response-renderer.js?v=phone-1';
import {
  ACTION_WINDOWS,
  PHASES,
  TIMINGS,
  actionWindowTimeoutSeconds,
  canLocalSeatActState,
  canUseLocalTurnControls,
  drawToMainPatch,
  localActionWindowDecision,
  mainToBattlePatch,
  sessionResumeStep,
  shouldRunLocalIdleCountdownForState,
  turnStartAttackLockReleases,
  turnStartPatch
} from './turn-state.js';
import {
  buildFusionSelectionDisplay,
  buildSplitTokenDisplay,
  buildTributeSelectionDisplay,
  describeHandAction,
  describeFusionMaterialTarget,
  describeSplitTokenTarget,
  describeTributeTarget,
  duelHintView,
  phaseLabel,
  fusionSummonFailureMessage,
  splitTokenFailureMessage,
  tributeSummonFailureMessage,
  turnStatusView
} from './view-model.js?v=20261210-turn-handoff-1';
import {
  STARTING_LP,
  MONSTER_ZONE_SIZE,
  battlePreviewText,
  battleValue,
  fieldCards,
  fieldElements,
  makeAttackIntentPreview,
  makeBattlePreview,
  strongestMonster,
  totalAtk,
  weakestMonster
} from './rules.js?v=phone-1';

const BROWSER_PARAMS = new URLSearchParams(window.location.search);
const BROWSER_TEST_MODE = BROWSER_PARAMS.has("test");
const lobbyMode = BROWSER_TEST_MODE ? null : BROWSER_PARAMS.get("mode");
const BROWSER_MANUAL_VALUE = BROWSER_TEST_MODE ? BROWSER_PARAMS.get("manual") || "" : "";
const BROWSER_MANUAL_MODE = BROWSER_TEST_MODE && BROWSER_PARAMS.has("manual");
const BROWSER_MANUAL_SCENARIO = scenarioIdFromParam(BROWSER_MANUAL_VALUE);
const BROWSER_SMOKE = BROWSER_TEST_MODE ? BROWSER_PARAMS.get("smoke") || "" : "";
const aiSpellDecisionsForSmoke = /^trio-(ascension-(attack|hold)-rebuild|star-pressured-rebuild)$/.test(BROWSER_SMOKE) ? [] : null;
const AUTO_END_DELAY_MS = 2800;
const ATTACK_TIMING_MS = Object.freeze({
  preview: 360,
  ace: 360,
  declaration: 520,
  impact: 620
});

function scenarioIdFromParam(value) {
  if (!value) return "";
  if (scenarioSetups[value]) return value;
  const camelValue = value.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase());
  return scenarioSetups[camelValue] ? camelValue : "";
}

const state = {
  cardDefinitionsComplete: true,
  ...createDuelSessionConfig(),
  player: createDuelist("player"),
  ai: createDuelist("ai"),
  turn: "player",
  phase: PHASES.draw,
  timing: TIMINGS.draw,
  ...createSelectionState(),
  focusedCard: null,
  attackIntentIndex: null,
  attackPreviewTargetIndex: null,
  attackRequiresConfirmation: false,
  autoEnding: false,
  autoEndTimer: null,
  actionWindow: ACTION_WINDOWS.setup,
  pendingOpeningDraw: false,
  pendingTrapChoice: null,
  resumeResolvers: [],
  idleTimer: null,
  countdownTimer: null,
  actionDeadline: 0,
  actionWindowId: null,
  actionWindowReason: "",
  started: false,
  paused: false,
  aiRunning: false,
  roleId: "star",
  deckPreset: "balanced",
  aiStyle: "balanced",
  scenarioId: BROWSER_MANUAL_SCENARIO || "normal",
  gauntlet: null,
  campaignProgress: loadCampaignProgress(),
  activeCampaign: null,
  campaignObjectivesAnnounced: {},
  bossCounterAnnounced: {},
  bossPhaseAnnounced: {},
  stats: loadDuelStats(),
  statsRecorded: false,
  ...createAudioSettings({ testMode: BROWSER_TEST_MODE }),
  ...createMusicSettings({ testMode: BROWSER_TEST_MODE }),
  gameOver: false,
  gameOverWinner: null,
  gameOverLosers: [],
  gameOverReason: "",
  gameOverAnnounced: false,
  log: [],
  logSequence: 0,
  timeline: [],
  timelineStep: 0,
  gameEvents: [],
  battlePreview: null,
  ruleCheckIssue: null
};

let pendingTrapChoiceResolver = null;
let attackResponseNoticeTimer = null;
let scenarioHintsVisible = false;
let pendingAiReveal = null;
let aiActionHistory = [];
let aiPlaybackStage = aiActionStageAt(0);
let aiPlaybackPaused = false;
let aiHistoryOpen = false;
let aiHistoryRevision = "";
let preDuelPreviewModel = null;
let deckBrowserIndex = 0;
let deckBrowserPointerStartX = null;
let handDisplayOrder = [];
let handOrderMode = "draw";
let chainHistoryExpanded = false;
let cardDetailReturn = null;
const directActivationTracker = createDirectActivationTracker();
const shortLandscapeViewport = window.matchMedia("(orientation: landscape) and (max-height: 520px) and (max-width: 1040px)");
const touchArena = window.matchMedia("(orientation: landscape) and (pointer: coarse) and (min-width: 480px) and (max-width: 1040px) and (max-height: 540px)");
const combatHudDamageStage = createCombatHudDamageStage();

const els = {
  phaseText: document.querySelector("#phaseText"),
  turnText: document.querySelector("#turnText"),
  versusStage: document.querySelector("#versusStage"),
  versusTurn: document.querySelector("#versusTurn"),
  versusPhase: document.querySelector("#versusPhase"),
  timerText: document.querySelector("#timerText"),
  timerProgress: document.querySelector("#timerProgress"),
  timerProgressFill: document.querySelector("#timerProgressFill"),
  guideBtn: document.querySelector("#guideBtn"),
  startBtn: document.querySelector("#startBtn"),
  pauseBtn: document.querySelector("#pauseBtn"),
  skipAttackBtn: document.querySelector("#skipAttackBtn"),
  endTurnBtn: document.querySelector("#endTurnBtn"),
  mobileCommands: document.querySelector("#mobileCommands"),
  mobileCommandTitle: document.querySelector("#mobileCommandTitle"),
  mobileCommandWait: document.querySelector("#mobileCommandWait"),
  soundBtn: document.querySelector("#soundBtn"),
  musicBtn: document.querySelector("#musicBtn"),
  musicVolume: document.querySelector("#musicVolume"),
  voiceBtn: document.querySelector("#voiceBtn"),
  restartBtn: document.querySelector("#restartBtn"),
  playerLp: document.querySelector("#playerLp"),
  aiLp: document.querySelector("#aiLp"),
  playerLifeBar: document.querySelector("#playerLifeBar"),
  aiLifeBar: document.querySelector("#aiLifeBar"),
  playerVitalStatus: document.querySelector("#playerVitalStatus"),
  aiVitalStatus: document.querySelector("#aiVitalStatus"),
  playerName: document.querySelector("#playerName"),
  aiName: document.querySelector("#aiName"),
  playerSkill: document.querySelector("#playerSkill"),
  aiSkill: document.querySelector("#aiSkill"),
  profileStats: document.querySelector("#profileStats"),
  playerPanel: document.querySelector("#playerPanel"),
  aiPanel: document.querySelector("#aiPanel"),
  playerAvatar: document.querySelector("#playerAvatar"),
  aiAvatar: document.querySelector("#aiAvatar"),
  playerFigure: document.querySelector("#playerFigure"),
  aiFigure: document.querySelector("#aiFigure"),
  playerLife: document.querySelector("#playerLife"),
  aiLife: document.querySelector("#aiLife"),
  playerDeckCount: document.querySelector("#playerDeckCount"),
  aiDeckCount: document.querySelector("#aiDeckCount"),
  playerGraveCount: document.querySelector("#playerGraveCount"),
  aiGraveCount: document.querySelector("#aiGraveCount"),
  playerField: document.querySelector("#playerField"),
  aiField: document.querySelector("#aiField"),
  duelField: document.querySelector("#duelField"),
  playerTraps: document.querySelector("#playerTraps"),
  aiTraps: document.querySelector("#aiTraps"),
  hand: document.querySelector("#hand"),
  handToolbar: document.querySelector("#handToolbar"),
  handOrderStatus: document.querySelector("#handOrderStatus"),
  handSortType: document.querySelector("#handSortType"),
  handResetOrder: document.querySelector("#handResetOrder"),
  graveTargets: document.querySelector("#graveTargets"),
  fieldTargets: document.querySelector("#fieldTargets"),
  timeline: document.querySelector("#timeline"),
  timelineCount: document.querySelector("#timelineCount"),
  timelineAudit: document.querySelector("#timelineAudit"),
  timelineLatestStep: document.querySelector("#timelineLatestStep"),
  timelineLatestKind: document.querySelector("#timelineLatestKind"),
  timelineActionCount: document.querySelector("#timelineActionCount"),
  chainHistoryToggle: document.querySelector("#chainHistoryToggle"),
  chainHistoryCount: document.querySelector("#chainHistoryCount"),
  chainHistoryList: document.querySelector("#chainHistoryList"),
  battlePreview: document.querySelector("#battlePreview"),
  fieldBattlePreview: document.querySelector("#fieldBattlePreview"),
  duelArena: document.querySelector(".arena.duel-table"),
  attackRouteLayer: document.querySelector("#attackRouteLayer"),
  handConfirmBtn: document.querySelector("#handConfirmBtn"),
  handCancelBtn: document.querySelector("#handCancelBtn"),
  detailAttackBtn: document.querySelector("#detailAttackBtn"),
  detailSelectionCancelBtn: document.querySelector("#detailSelectionCancelBtn"),
  modeBtn: document.querySelector("#modeBtn"),
  fieldActionBar: document.querySelector("#fieldActionBar"),
  fieldActionName: document.querySelector("#fieldActionName"),
  fieldActionStatus: document.querySelector("#fieldActionStatus"),
  fieldAttackBtn: document.querySelector("#fieldAttackBtn"),
  fieldAttackLabel: document.querySelector("#fieldAttackLabel"),
  fieldModeBtn: document.querySelector("#fieldModeBtn"),
  fieldModeLabel: document.querySelector("#fieldModeLabel"),
  fieldDetailBtn: document.querySelector("#fieldDetailBtn"),
  fieldCancelBtn: document.querySelector("#fieldCancelBtn"),
  fieldCancelLabel: document.querySelector("#fieldCancelLabel"),
  detailBtn: document.querySelector("#detailBtn"),
  duelHint: document.querySelector("#duelHint"),
  toast: document.querySelector("#toast"),
  phaseStage: document.querySelector("#phaseStage"),
  effectLayer: document.querySelector("#effectLayer"),
  choiceActions: document.querySelector("#choiceActions"),
  choiceText: document.querySelector("#choiceText"),
  compactChoiceText: document.querySelector("#compactChoiceText"),
  choiceConfirmBtn: document.querySelector("#choiceConfirmBtn"),
  choiceCancelBtn: document.querySelector("#choiceCancelBtn"),
  fusionPreview: document.querySelector("#fusionPreview"),
  fusionPreviewKicker: document.querySelector("#fusionPreviewKicker"),
  fusionPreviewName: document.querySelector("#fusionPreviewName"),
  fusionPreviewStats: document.querySelector("#fusionPreviewStats"),
  fusionResultChoices: document.querySelector("#fusionResultChoices"),
  fusionPreviewMaterials: document.querySelector("#fusionPreviewMaterials"),
  fusionPreviewDetail: document.querySelector("#fusionPreviewDetail"),
  aceOverlay: document.querySelector("#aceOverlay"),
  aceName: document.querySelector("#aceName"),
  aceIcon: document.querySelector("#aceIcon"),
  aceLine: document.querySelector("#aceLine"),
  modal: document.querySelector("#modal"),
  modalTitle: document.querySelector("#modalTitle"),
  modalText: document.querySelector("#modalText"),
  modalRestart: document.querySelector("#modalRestart"),
  modalReviewLog: document.querySelector("#modalReviewLog"),
  setupPanel: document.querySelector("#setupPanel"),
  roleSelect: document.querySelector("#roleSelect"),
  deckSelect: document.querySelector("#deckSelect"),
  deckEditBtn: document.querySelector("#deckEditBtn"),
  deckEditorModal: document.querySelector("#deckEditorModal"),
  deckEditorClose: document.querySelector("#deckEditorClose"),
  deckEditorDeckList: document.querySelector("#deckEditorDeckList"),
  deckEditorNew: document.querySelector("#deckEditorNew"),
  deckEditorPresetSelect: document.querySelector("#deckEditorPresetSelect"),
  deckEditorImportPreset: document.querySelector("#deckEditorImportPreset"),
  deckEditorImportBackup: document.querySelector("#deckEditorImportBackup"),
  deckEditorBackupFile: document.querySelector("#deckEditorBackupFile"),
  deckEditorExportBackup: document.querySelector("#deckEditorExportBackup"),
  deckEditorBackupStatus: document.querySelector("#deckEditorBackupStatus"),
  deckEditorName: document.querySelector("#deckEditorName"),
  deckEditorSize: document.querySelector("#deckEditorSize"),
  deckEditorValidation: document.querySelector("#deckEditorValidation"),
  deckEditorDraftList: document.querySelector("#deckEditorDraftList"),
  deckEditorLibrary: document.querySelector("#deckEditorLibrary"),
  deckEditorSearch: document.querySelector("#deckEditorSearch"),
  deckEditorType: document.querySelector("#deckEditorType"),
  deckEditorClearFilters: document.querySelector("#deckEditorClearFilters"),
  deckEditorLibraryStatus: document.querySelector("#deckEditorLibraryStatus"),
  deckEditorSave: document.querySelector("#deckEditorSave"),
  deckEditorDelete: document.querySelector("#deckEditorDelete"),
  aiSelect: document.querySelector("#aiSelect"),
  scenarioSelect: document.querySelector("#scenarioSelect"),
  scenarioSelectLabel: document.querySelector("#scenarioSelectLabel"),
  campaignPanel: document.querySelector("#campaignPanel"),
  campaignList: document.querySelector("#campaignList"),
  campaignMission: document.querySelector("#campaignMission"),
  campaignMissionKicker: document.querySelector("#campaignMissionKicker"),
  campaignMissionTitle: document.querySelector("#campaignMissionTitle"),
  campaignMissionProgress: document.querySelector("#campaignMissionProgress"),
  campaignMissionList: document.querySelector("#campaignMissionList"),
  campaignMissionHint: document.querySelector("#campaignMissionHint"),
  setupStats: document.querySelector("#setupStats"),
  scenarioBrief: document.querySelector("#scenarioBrief"),
  scenarioBriefTitle: document.querySelector("#scenarioBriefTitle"),
  scenarioDifficulty: document.querySelector("#scenarioDifficulty"),
  scenarioObjectives: document.querySelector("#scenarioObjectives"),
  scenarioHintToggle: document.querySelector("#scenarioHintToggle"),
  scenarioHints: document.querySelector("#scenarioHints"),
  preDuelPreview: document.querySelector("#preDuelPreview"),
  preDuelLp: document.querySelector("#preDuelLp"),
  preDuelSkillName: document.querySelector("#preDuelSkillName"),
  preDuelSkillText: document.querySelector("#preDuelSkillText"),
  preDuelRecommended: document.querySelector("#preDuelRecommended"),
  preDuelRecommendedList: document.querySelector("#preDuelRecommendedList"),
  preDuelDeckCount: document.querySelector("#preDuelDeckCount"),
  preDuelDeckToggle: document.querySelector("#preDuelDeckToggle"),
  deckBrowserModal: document.querySelector("#deckBrowserModal"),
  deckBrowserClose: document.querySelector("#deckBrowserClose"),
  deckBrowserStage: document.querySelector("#deckBrowserStage"),
  deckBrowserName: document.querySelector("#deckBrowserName"),
  deckBrowserPosition: document.querySelector("#deckBrowserPosition"),
  deckBrowserCard: document.querySelector("#deckBrowserCard"),
  deckBrowserZone: document.querySelector("#deckBrowserZone"),
  deckBrowserCopy: document.querySelector("#deckBrowserCopy"),
  deckBrowserText: document.querySelector("#deckBrowserText"),
  deckBrowserMeta: document.querySelector("#deckBrowserMeta"),
  deckBrowserPrev: document.querySelector("#deckBrowserPrev"),
  deckBrowserNext: document.querySelector("#deckBrowserNext"),
  deckBrowserRail: document.querySelector("#deckBrowserRail"),
  guideModal: document.querySelector("#guideModal"),
  guideClose: document.querySelector("#guideClose"),
  aiRevealModal: document.querySelector("#aiRevealModal"),
  aiRevealTitle: document.querySelector("#aiRevealTitle"),
  aiRevealProgress: document.querySelector("#aiRevealProgress"),
  aiRevealType: document.querySelector("#aiRevealType"),
  aiRevealSummary: document.querySelector("#aiRevealSummary"),
  aiRevealDetail: document.querySelector("#aiRevealDetail"),
  aiRevealContinue: document.querySelector("#aiRevealContinue"),
  aiActionDock: document.querySelector("#aiActionDock"),
  aiActionStatus: document.querySelector("#aiActionStatus"),
  aiActionStage: document.querySelector("#aiActionStage"),
  aiActionBeats: document.querySelector("#aiActionBeats"),
  aiActionMeter: document.querySelector("#aiActionMeter"),
  aiActionPause: document.querySelector("#aiActionPause"),
  aiActionHistory: document.querySelector("#aiActionHistory"),
  aiHistoryToggle: document.querySelector("#aiHistoryToggle"),
  aiHistoryClose: document.querySelector("#aiHistoryClose"),
  cardModal: document.querySelector("#cardModal"),
  zoomName: document.querySelector("#zoomName"),
  zoomCard: document.querySelector("#zoomCard"),
  zoomSummary: document.querySelector("#zoomSummary"),
  zoomText: document.querySelector("#zoomEffect"),
  zoomMeta: document.querySelector("#zoomMeta"),
  zoomClose: document.querySelector("#zoomClose"),
  chainModal: document.querySelector("#chainModal"),
  chainText: document.querySelector("#chainText"),
  chainCompactText: document.querySelector("#chainCompactText"),
  chainTimer: document.querySelector("#chainTimer"),
  chainStack: document.querySelector("#chainStack"),
  chainChoices: document.querySelector("#chainChoices"),
  chainStatus: document.querySelector("#chainStatus"),
  chainYes: document.querySelector("#chainYes"),
  chainNo: document.querySelector("#chainNo"),
  attackResponseNotice: document.querySelector("#attackResponseNotice")
};

const cardInspectorElements = bindCardInspector(document);

const phaseStageController = createPhaseStageController({
  root: els.phaseStage,
  window
});

function queuePhaseStage(input) {
  phaseStageController.enqueue(input);
}

function queuePhaseStageEvents(events = []) {
  queuePhaseStage(phaseStageCuesFromEvents(events));
}

const musicController = createMusicController({
  getSettings: () => ({
    musicOn: state.musicOn,
    musicVolume: state.musicVolume
  }),
  setSettings: (musicSettings) => Object.assign(state, musicSettings)
});

const {
  pause: pauseMusic,
  play: playMusic,
  setMode: setMusicMode,
  setVoiceActive: setMusicVoiceActive,
  setVolume: setMusicVolume,
  status: musicStatus,
  stop: stopMusic,
  toggleMusic: toggleBackgroundMusic,
  unlock: unlockMusic
} = musicController;

const audioController = createAudioController({
  getSettings: () => ({
    soundOn: state.soundOn,
    voiceOn: state.voiceOn,
    voiceReady: state.voiceReady
  }),
  setSettings: (audioSettings) => Object.assign(state, audioSettings),
  announce,
  onVoiceActivity: setMusicVoiceActive
});

const {
  isVoiceReady,
  playSound,
  playVoice,
  stopAll,
  speak,
  cue,
  toggleSound: toggleAudioSound,
  toggleVoice: toggleAudioVoice,
  unlock: unlockAudio
} = audioController;

const {
  fieldElement,
  trapElement,
  panelElement,
  animateAvatar,
  playDuelistLine,
  playDrawSequence,
  playArrow,
  playEpicAction,
  playLifeDelta,
  playAttackCloseup,
  playAceStrike,
  playSlashBurst,
  playGuardShield,
  shakeScreen,
  playCenterCardEffect,
  playSupportReveal,
  playAttackCutIn,
  playMonsterMotion,
  playMonsterPhantom,
  playMonsterCounterPhantom,
  playImpactExplosion,
  playDuelistImpact,
  playMonsterBurst,
  monsterAsset
} = createAnimationController({
  document,
  window,
  els,
  monsterAssets,
  duelistName,
  totalAtk,
  battleValue,
  speak,
  playVoice,
  playSound
});

const battleVfx = createLiveBattleVfx({ document, window, root: els.effectLayer, assetForCard: monsterAsset });
const fieldStrike = createFieldStrikeController({
  document, window, root: els.effectLayer,
  onBusyChange: (busy) => { state.presentationBusy = busy; }
});
let duelRunId = 0;


function showBattlePreview(attacker, target, owner = null, rival = null) {
  state.battlePreview = makeBattlePreview(attacker, target, owner, rival);
}

function clearBattlePreview({ preserveAttackIntent = false } = {}) {
  state.battlePreview = null;
  state.attackPreviewTargetIndex = null;
  if (!preserveAttackIntent) {
    state.attackIntentIndex = null;
    state.attackRequiresConfirmation = false;
  }
}

function hasSelectedAttackIntent() {
  return Number.isInteger(state.attackIntentIndex) &&
    state.selected?.zone === "playerField" &&
    state.selected.index === state.attackIntentIndex &&
    Boolean(state.player.field[state.attackIntentIndex]);
}

function hasAttackConfirmation() {
  return state.attackRequiresConfirmation && hasSelectedAttackIntent();
}

function selectedAttackPreview() {
  if (!canPlayerAct() || !hasSelectedAttackIntent()) return null;
  const attackerIndex = state.selected.index;
  const attacker = state.player.field[attackerIndex];
  if (!attacker) return null;
  const projection = projectBattleFromUiState(state, "player", { attackerIndex });
  if (!projection.inAttackIntentWindow || !projection.attackActions.length) return null;
  const selectedTarget = projection.attackActions.find(({ targetIndex }) => targetIndex === state.attackPreviewTargetIndex);
  if (selectedTarget || projection.attackActions.length === 1) {
    const { targetIndex } = selectedTarget || projection.attackActions[0];
    return makeBattlePreview(attacker, targetIndex >= 0 ? state.ai.field[targetIndex] : null, state.player, state.ai);
  }
  return makeAttackIntentPreview(attacker, {
    targetCount: projection.targetIndexes.length,
    canDirectAttack: projection.canDirectAttack
  });
}

function loadDuelStats() {
  try {
    const raw = window.localStorage?.getItem("starDuelStats");
    return raw ? { duels: 0, wins: 0, losses: 0, streak: 0, bestStreak: 0, ...JSON.parse(raw) } : {
      duels: 0,
      wins: 0,
      losses: 0,
      streak: 0,
      bestStreak: 0
    };
  } catch (error) {
    return { duels: 0, wins: 0, losses: 0, streak: 0, bestStreak: 0 };
  }
}

function saveDuelStats() {
  try {
    window.localStorage?.setItem("starDuelStats", JSON.stringify(state.stats));
  } catch (error) {
    // Local storage is optional.
  }
}

function initializeSetupControls() {
  initializeSetupControlOptions(document, els, {
    roleOptions: roleSetupOptions(roleProfiles),
    deckOptions: deckSetupOptions(deckPresets, { testMode: BROWSER_TEST_MODE, customDecks: currentCustomDecks() }),
    aiOptions: aiSetupOptions(aiProfiles),
    scenarioOptions: scenarioSetupOptions(scenarioSetups, { testMode: BROWSER_TEST_MODE }),
    testMode: BROWSER_TEST_MODE,
    values: state
  });
}

const deckEditorState = {
  open: false,
  selectedId: null,
  draftName: "",
  draftIds: [],
  backupRead: null,
  libraryQuery: "",
  libraryType: "all"
};

function currentCustomDecks() {
  return readCustomDecks();
}

function currentDeckDefinitions() {
  return deckDefinitionMap(deckPresets, currentCustomDecks());
}

function deckEditorPresetOptions() {
  return Object.entries(deckPresets)
    .filter(([, definition]) => definition.setupVisibility !== "internal")
    .map(([id, definition]) => ({ id, label: definition.label || id }));
}

function refreshDeckSelect() {
  initializeSetupControls();
}

function openDeckEditor() {
  deckEditorState.open = true;
  if (!deckEditorState.selectedId) {
    deckEditorState.draftName = "";
    deckEditorState.draftIds = [];
  }
  els.deckEditorModal?.classList.add("show");
  renderDeckEditorPanel();
}

function closeDeckEditor() {
  if (lobbyMode === "deck") return window.top.location.replace("/");
  deckEditorState.open = false;
  deckEditorState.backupRead = null;
  setDeckBackupStatus("");
  els.deckEditorModal?.classList.remove("show");
}

function setDeckBackupStatus(message, error = false) {
  els.deckEditorBackupStatus.toggleAttribute("data-error", error);
  els.deckEditorBackupStatus.textContent = message;
}

function loadDeckEditorDraft(name, ids, selectedId = null) {
  deckEditorState.selectedId = selectedId;
  deckEditorState.draftName = name;
  deckEditorState.draftIds = [...ids];
  deckEditorState.backupRead = null;
  setDeckBackupStatus("");
  renderDeckEditorPanel();
}

function renderDeckEditorPanel() {
  const view = buildDeckEditorView({
    customDecks: currentCustomDecks(),
    draftIds: deckEditorState.draftIds,
    selectedId: deckEditorState.selectedId,
    draftName: deckEditorState.draftName,
    libraryQuery: deckEditorState.libraryQuery,
    libraryType: deckEditorState.libraryType
  });
  renderDeckEditor(document, els, view, deckEditorHandlers, {
    presetOptions: deckEditorPresetOptions()
  });
}

const deckEditorHandlers = {
  onLibraryQueryChange: (query) => {
    deckEditorState.libraryQuery = query;
    renderDeckEditorPanel();
  },
  onLibraryTypeChange: (type) => {
    deckEditorState.libraryType = type;
    renderDeckEditorPanel();
  },
  onClearLibraryFilters: () => {
    deckEditorState.libraryQuery = "";
    deckEditorState.libraryType = "all";
    renderDeckEditorPanel();
  },
  onSelectDeck: (id) => {
    const deck = currentCustomDecks().find((entry) => entry.id === id);
    if (!deck) return;
    loadDeckEditorDraft(deck.name, deck.ids, deck.id);
  },
  onNewDeck: () => {
    loadDeckEditorDraft("", []);
  },
  onImportPreset: (presetId) => {
    const preset = deckPresets[presetId];
    if (!preset) return;
    loadDeckEditorDraft(preset.label || "", preset.ids);
  },
  onImportBackup: async (file) => {
    deckEditorState.backupRead = file;
    setDeckBackupStatus("");
    const text = await file.text().catch(() => null);
    if (deckEditorState.backupRead !== file) return;
    deckEditorState.backupRead = null;
    if (text === null) {
      setDeckBackupStatus("无法读取备份文件，请重新选择。", true);
      return;
    }
    try {
      const { name, ids } = parseCustomDeckBackup(text);
      loadDeckEditorDraft(name, ids);
      setDeckBackupStatus(`已载入 ${ids.length} 张牌。点击「保存卡组」添加到我的卡组。`);
    } catch (error) {
      setDeckBackupStatus(error.message, true);
    }
  },
  onExportBackup: () => {
    const name = normalizeDeckName(deckEditorState.draftName);
    const text = serializeCustomDeckBackup({ name, ids: deckEditorState.draftIds });
    const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `star-duel-${name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDeckBackupStatus(`已开始下载「${name}」的卡组备份。`);
  },
  onAddCard: (id) => {
    deckEditorState.backupRead = null;
    deckEditorState.draftIds.push(id);
    renderDeckEditorPanel();
  },
  onRemoveCard: (id) => {
    deckEditorState.backupRead = null;
    const index = deckEditorState.draftIds.lastIndexOf(id);
    if (index >= 0) deckEditorState.draftIds.splice(index, 1);
    renderDeckEditorPanel();
  },
  onNameChange: (name) => {
    deckEditorState.backupRead = null;
    deckEditorState.draftName = name;
    renderDeckEditorPanel();
  },
  onSave: () => {
    deckEditorState.backupRead = null;
    const deck = deckEditorState.selectedId
      ? { id: deckEditorState.selectedId, name: deckEditorState.draftName, ids: deckEditorState.draftIds }
      : createCustomDeck(deckEditorState.draftName, deckEditorState.draftIds);
    const saved = upsertCustomDeck(deck);
    if (!saved) {
      setDeckBackupStatus("无法保存卡组，请检查浏览器存储空间后重试。", true);
      return;
    }
    setDeckBackupStatus("");
    deckEditorState.selectedId = deck.id;
    state.deckPreset = deck.id;
    refreshDeckSelect();
    syncSetupControls();
    render();
    renderDeckEditorPanel();
  },
  onDelete: () => {
    if (!deckEditorState.selectedId) return;
    const next = removeCustomDeck(deckEditorState.selectedId);
    if (!next) return;
    if (state.deckPreset === deckEditorState.selectedId) {
      state.deckPreset = "balanced";
    }
    loadDeckEditorDraft("", []);
    refreshDeckSelect();
    syncSetupControls();
    render();
  },
  onClose: closeDeckEditor
};

function isAiPlaybackPaused() {
  return state.paused || aiPlaybackPaused || aiHistoryOpen || (!BROWSER_SMOKE && document.hidden)
    || Boolean(document.querySelector(".modal.show:not(#modal)"));
}

const aiActionPlayback = createAiActionPlayback({
  ...(BROWSER_SMOKE ? {
    requestFrame: (callback) => window.setTimeout(callback, 16),
    cancelFrame: (frame) => window.clearTimeout(frame)
  } : {}),
  isPaused: isAiPlaybackPaused,
  onChange: ({ action, history, index, total }) => {
    if (!action || action.sequence !== pendingAiReveal?.sequence) aiPlaybackStage = aiActionStageAt(0);
    pendingAiReveal = withAiRevealQueuePosition(action, { index, total });
    aiActionHistory = history;
    if (action) clearPlayerIdleTimers();
    renderAiReveal();
  },
  onProgress: (progress, paused, action) => {
    els.aiActionMeter.style.transform = `scaleX(${progress})`;
    els.aiActionDock.dataset.paused = String(paused);
    els.aiActionStatus.textContent = paused ? "已暂停" : "自动播放";
    els.aiRevealContinue.disabled = paused;
    const nextStage = aiActionStageAt(progress);
    if (action && nextStage.id !== aiPlaybackStage.id) {
      aiPlaybackStage = nextStage;
      renderAiReveal();
    }
  }
});

function syncDuelFocusState(handPlacement = currentHandPlacementSelection()) {
  const focus = duelFocusView({
    aiActionActive: Boolean(pendingAiReveal && !aiHistoryOpen),
    aiStage: aiPlaybackStage.id,
    responseActive: Boolean(state.pendingTrapChoice),
    targetActive: Boolean(state.pendingTarget),
    materialActive: Boolean(state.pendingFusion || state.pendingTribute),
    placementActive: Boolean(handPlacement),
    attackActive: hasSelectedAttackIntent(),
    selectionActive: Boolean(state.selected)
  });
  document.body.dataset.duelFocus = focus.mode;
  document.body.dataset.duelFocusStage = focus.stage;
  document.body.dataset.duelFocusActor = focus.actor;
  return focus;
}

function renderAiActionCues() {
  document.querySelectorAll("[data-ai-action-cue]").forEach((element) => {
    delete element.dataset.aiActionCue;
    element.querySelectorAll(".ai-action-badge").forEach((badge) => badge.remove());
  });
  if (!pendingAiReveal || aiHistoryOpen) return;
  const cues = new Map();
  const stageId = aiPlaybackStage.id;
  const rolePriority = { source: 0, target: 1, result: 2 };
  const addCue = (element, role, label) => {
    if (!element) return;
    const current = cues.get(element) || { role: "source", labels: [] };
    if (rolePriority[role] > rolePriority[current.role]) current.role = role;
    if (label) current.labels.push(label);
    cues.set(element, current);
  };
  const source = state.ai.field.findIndex((card) => card?.id === pendingAiReveal.cardId);
  const sourceElement = source >= 0 ? fieldElement("ai", source) : panelElement("ai");
  const sourceLabel = stageId === "source"
    ? pendingAiReveal.revealKind === "attack" ? "攻击者" : pendingAiReveal.revealKind.includes("summon") ? "登场" : "发动"
    : stageId === "target" ? "来源" : stageId === "resolve" ? "结算中" : "完成";
  addCue(sourceElement, "source", sourceLabel);
  if (stageId !== "source") {
    for (const entry of pendingAiReveal.consequences || []) {
      const found = entry.cardId ? findRuntimeCard(entry.cardId) : null;
      const fieldIndex = found ? state[found.owner].field.indexOf(found.card) : -1;
      const trapIndex = found ? state[found.owner].traps.indexOf(found.card) : -1;
      const previous = entry.from;
      const previousElement = previous?.zone === "spellTrapZone" ? trapElement(previous.playerId, previous.index)
        : previous?.zone === "monsterZone" ? fieldElement(previous.playerId, previous.index) : null;
      const element = fieldIndex >= 0 ? fieldElement(found.owner, fieldIndex)
        : trapIndex >= 0 ? trapElement(found.owner, trapIndex)
          : previousElement || (entry.playerId ? panelElement(entry.playerId) : null);
      const label = stageId === "target" ? "目标" : stageId === "resolve" ? "结算中" : entry.badge;
      addCue(element, stageId === "result" ? "result" : "target", label);
    }
  }
  for (const [element, cueView] of cues) {
    element.dataset.aiActionCue = cueView.role;
    const badge = document.createElement("span");
    badge.className = "ai-action-badge";
    badge.textContent = [...new Set(cueView.labels)].filter(Boolean).slice(0, 2).join(" · ");
    element.appendChild(badge);
  }
}

function renderAiReveal() {
  syncDuelFocusState();
  const compact = touchArena.matches;
  const reveal = compact && pendingAiReveal ? { ...pendingAiReveal, title: pendingAiReveal.name } : pendingAiReveal;
  renderAiRevealModal(els, reveal, {
    stage: aiPlaybackStage,
    stageSummary: reveal ? aiActionStageSummary(reveal, aiPlaybackStage, compact) : ""
  });
  els.aiActionDock.hidden = !pendingAiReveal && !aiHistoryOpen;
  els.aiActionDock.dataset.history = String(aiHistoryOpen);
  els.aiHistoryToggle.hidden = !aiActionHistory.length;
  if (aiActionHistory.length) els.handToolbar.hidden = false;
  els.aiHistoryClose.hidden = !aiHistoryOpen;
  els.aiActionPause.textContent = aiPlaybackPaused ? "继续" : "暂停";
  els.aiActionPause.setAttribute("aria-pressed", String(aiPlaybackPaused));
  const revision = aiActionHistory.map((entry) => entry.sequence).join(",");
  if (revision !== aiHistoryRevision) {
    aiHistoryRevision = revision;
    els.aiActionHistory.replaceChildren();
    for (const entry of aiActionHistory) {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.cardId = entry.cardId;
      const title = document.createElement("strong");
      title.textContent = entry.title;
      const summary = document.createElement("span");
      summary.textContent = entry.summary;
      button.appendChild(title);
      button.appendChild(summary);
      button.title = `${entry.title}：${entry.summary}`;
      button.addEventListener("click", () => openCardDetail(entry.cardId, { returnToPlayback: button }));
      els.aiActionHistory.appendChild(button);
    }
  }
  renderAiActionCues();
}

function clearAiReveal() {
  aiPlaybackPaused = false;
  aiHistoryOpen = false;
  aiPlaybackStage = aiActionStageAt(0);
  aiActionPlayback.reset();
}

function confirmAiRevealContinue() { aiActionPlayback.skip(); }

function syncAiPlaybackPause() {
  const paused = state.paused || aiPlaybackPaused || aiHistoryOpen;
  fieldStrike.setPaused(paused);
  battleVfx.setPaused(paused);
}

function waitForAiReveal(input) {
  const reveal = buildAiCardReveal(input);
  if (!reveal || (state.gameOver && !input?.allowAfterGameOver)) return Promise.resolve(false);
  const consequences = aiActionConsequences(input.events, { findCard: findRuntimeCard });
  return aiActionPlayback.enqueue({
    ...reveal,
    consequences,
    summary: input.summary || aiActionSummary(consequences) || reveal.summary
  });
}

function recordGameResult(win) {
  if (state.statsRecorded) return;
  state.statsRecorded = true;
  state.stats.duels += 1;
  if (win) {
    state.stats.wins += 1;
    state.stats.streak += 1;
    state.stats.bestStreak = Math.max(state.stats.bestStreak, state.stats.streak);
  } else {
    state.stats.losses += 1;
    state.stats.streak = 0;
  }
  saveDuelStats();
}

function applySetupChoices() {
  state.roleId = els.roleSelect?.value || state.roleId;
  state.deckPreset = els.deckSelect?.value || state.deckPreset;
  state.aiStyle = els.aiSelect?.value || state.aiStyle;
  state.scenarioId = state.gauntlet?.active && state.gauntlet.sourceScenarioId
    ? state.gauntlet.sourceScenarioId
    : els.scenarioSelect?.value || state.scenarioId;
  Object.assign(characterProfiles.player, roleProfiles[state.roleId] || roleProfiles.star);
  Object.assign(characterProfiles.ai, aiProfiles[state.aiStyle]?.profile || aiProfiles.balanced.profile);
}

function syncSetupControls() {
  syncSetupControlValues(els, state);
}

function currentBattleScenarioId() {
  const scenario = scenarioSetups[state.scenarioId];
  if (Array.isArray(scenario?.gauntletChapters) && scenario.gauntletChapters.length > 0) {
    if (!state.gauntlet?.active) {
      state.gauntlet = {
        active: true,
        sourceScenarioId: state.scenarioId,
        chapters: [...scenario.gauntletChapters],
        chapterIndex: 0,
        score: 0,
        supplies: {},
        completed: false
      };
    }
    return scenario.gauntletChapters[Math.min(state.gauntlet.chapterIndex, scenario.gauntletChapters.length - 1)];
  }
  state.gauntlet = null;
  return state.scenarioId;
}

function applyScenarioSetup() {
  const scenario = scenarioSetups[state.scenarioId];
  if (!scenario || state.scenarioId === "normal") return;
  const scenarioAiStyle = scenario.aiStyle || state.aiStyle;
  if (scenario.aiStyle) state.aiStyle = scenario.aiStyle;
  const rawShuffleSeed = BROWSER_PARAMS.get("seed");
  const shuffleSeed = BROWSER_TEST_MODE && rawShuffleSeed != null && Number.isFinite(Number(rawShuffleSeed))
    ? Number(rawShuffleSeed)
    : null;
  const setup = buildScenarioState(scenario, {
    playerPreset: state.deckPreset,
    playerCustomDecks: currentCustomDecks(),
    aiPreset: aiProfiles[scenarioAiStyle]?.deckPreset || "balanced",
    shuffleSeed
  });
  Object.assign(state.player, setup.player);
  Object.assign(state.ai, setup.ai);
  const supply = state.gauntlet?.active ? (state.gauntlet.supplies || {})[state.scenarioId] : null;
  const supplyLife = Math.max(0, Number(supply?.lp ?? supply?.shield) || 0);
  if (supplyLife > 0) {
    state.player.lp += supplyLife;
    addLog(`连战补给：上一战延续的战意回复了 ${supplyLife} LP。`);
  }
  state.gameEvents = Array.isArray(setup.gameEvents) ? setup.gameEvents.map((event) => ({ ...event })) : [];
  const scenarioKind = !BROWSER_TEST_MODE && scenario.setupVisibility === "player" ? "玩法场景" : "规则测试场景";
  addLog(`${scenarioKind}：${scenario.label}。${scenario.text}`);
  if (scenario.goal) {
    addLog(`${scenarioKind === "玩法场景" ? "场景目标" : "测试目标"}：${scenario.goal}`);
  }
  return scenario;
}

function currentMusicMode() {
  return musicModeForDuel({
    started: state.started,
    paused: state.paused,
    gameOver: state.gameOver,
    playerLp: state.player.lp,
    aiLp: state.ai.lp
  });
}

function resetDuelResultState() {
  clearAttackResponseNotice();
  state.gameOver = false;
  state.gameOverWinner = null;
  state.gameOverLosers = [];
  state.gameOverReason = "";
  state.gameOverAnnounced = false;
  state.statsRecorded = false;
  state.gameEvents = [];
}

function startGame() {
  duelRunId++;
  fieldStrike.reset();
  combatHudDamageStage.end();
  battleVfx.reset();
  stopAll();
  stopMusic({ fadeMs: 80 });
  phaseStageController.reset();
  closeTrapChoicePrompt();
  clearAiReveal(false);
  applySetupChoices();
  state.scenarioId = currentBattleScenarioId();
  Object.assign(state.player, createDuelist("player", characterProfiles.player.passive));
  Object.assign(state.ai, createDuelist("ai", characterProfiles.ai.passive));
  state.player.deck = buildDeck(state.deckPreset, currentCustomDecks());
  state.ai.deck = buildDeck(aiProfiles[state.aiStyle]?.deckPreset || "balanced");
  state.turn = "player";
  state.phase = "draw";
  clearTransientSelection(state);
  state.focusedCard = null;
  clearBattlePreview();
  state.autoEnding = false;
  cancelAutoEnd();
  resetDuelResultState();
  state.pendingOpeningDraw = false;
  state.started = true;
  state.paused = false;
  state.aiRunning = false;
  state.resumeResolvers = [];
  clearPlayerIdleTimers();
  state.storyBeatCursor = 0;
  state.storyBeatsFired = {};
  state.campaignObjectivesAnnounced = {};
  state.bossCounterAnnounced = {};
  state.bossPhaseAnnounced = {};
  state.scriptedSummonsFired = {};
  state.pendingScriptedSummons = [];
  state.log = [];
  state.logSequence = 0;
  state.timeline = [];
  state.timelineStep = 0;
  chainHistoryExpanded = false;
  handDisplayOrder = [];
  handOrderMode = "draw";
  closeDeckBrowser();
  resetDuelModal(els);
  if (state.scenarioId === "normal") {
    drawCards(state.player, 5, { announce: false, reason: "opening" });
    drawCards(state.ai, 5, { announce: false, reason: "opening" });
  } else {
    const scenario = applyScenarioSetup();
    const openingDrawCount = Math.max(0, Math.min(10, Number(scenario?.openingDrawCount) || 0));
    if (openingDrawCount > 0) {
      drawCards(state.player, openingDrawCount, { announce: false, reason: "opening" });
      drawCards(state.ai, openingDrawCount, { announce: false, reason: "opening" });
    }
  }
  setActionWindow("draw");
  addLog("决斗开始。你先攻，抽卡后展开第一波攻势。");
  addLog(`基础扩展已启用：${characterProfiles.player.skill} / ${definitionLabel(currentDeckDefinitions(), state.deckPreset)} / ${characterProfiles.ai.name}。`);
  addLog("教学目标：召唤怪兽、发动魔法或盖陷阱，然后完成一次攻击。");
  playMusic(currentMusicMode());
  playVoice("player", "start", "决斗开始。轮到你，先抽卡。", true);
  render();
  queuePhaseStage(phaseStageCue(PHASES.draw, "player"));
  if (!hasSeenGuide()) {
    window.setTimeout(showGuide, 250);
  } else {
    scheduleOpeningDraw();
  }
}

function prepareGame() {
  duelRunId++;
  fieldStrike.reset();
  combatHudDamageStage.end();
  battleVfx.reset();
  stopAll();
  stopMusic({ fadeMs: 220 });
  phaseStageController.reset();
  closeTrapChoicePrompt();
  clearAiReveal(false);
  scenarioHintsVisible = true;
  preDuelPreviewModel = null;
  deckBrowserIndex = 0;
  handDisplayOrder = [];
  handOrderMode = "draw";
  closeDeckBrowser();
  chainHistoryExpanded = false;
  if (BROWSER_MANUAL_SCENARIO && state.scenarioId === BROWSER_MANUAL_SCENARIO) {
    syncSetupControls();
  }
  applySetupChoices();
  state.gauntlet = null;
  syncSetupControls();
  Object.assign(state.player, createDuelist("player", characterProfiles.player.passive));
  Object.assign(state.ai, createDuelist("ai", characterProfiles.ai.passive));
  state.turn = "player";
  state.phase = "ready";
  clearTransientSelection(state);
  state.focusedCard = null;
  clearBattlePreview();
  state.autoEnding = false;
  cancelAutoEnd();
  resetDuelResultState();
  state.pendingOpeningDraw = false;
  state.started = false;
  state.paused = false;
  state.aiRunning = false;
  state.resumeResolvers = [];
  state.campaignObjectivesAnnounced = {};
  state.bossCounterAnnounced = {};
  state.bossPhaseAnnounced = {};
  state.log = ["先查看场景目标、提示和己方卡组，再点击“开始决斗”。"];
  state.logSequence = 0;
  state.timeline = [];
  state.timelineStep = 0;
  clearPlayerIdleTimers();
  setActionWindow("setup");
  renderSetupDuelModal(els);
  render();
}

function drawCard(duelist, announce = true, reason = "effect") {
  return drawCards(duelist, 1, { announce, reason })[0] || null;
}

function applyDrawEventFeedback(duelist, events, announce = true) {
  const drawEvent = events.find((event) => event.type === "CARDS_DRAWN");
  const drawn = (drawEvent?.cardIds || [])
    .map((cardId) => findRuntimeCard(cardId)?.card)
    .filter(Boolean);
  if (announce && drawn.length > 0) {
    playDrawSequence(duelist.owner, drawn);
    addLog(`${duelist.owner === "player" ? "你" : "AI"} 抽了 ${drawn.length} 张卡。`);
    playVoice(duelist.owner, "draw", duelist.owner === "player" ? `抽 ${drawn.length} 张卡。` : `对手抽 ${drawn.length} 张卡。`);
  }

  const failed = events.find((event) => event.type === "DRAW_FAILED");
  const damageEvent = events.find((event) => event.type === "DAMAGE_DEALT");
  if (failed) {
    const dealt = Math.max(0, Number(damageEvent?.amount) || 0);
    if (dealt > 0) {
      playSound("damage");
      playLifeDelta(duelist.owner, -dealt);
      animateAvatar(duelist.owner, "hit");
    }
    addLog(`${duelist.owner === "player" ? "你" : "AI"} 少抽 ${failed.missing} 张卡，受到 ${dealt} 点伤害。`);
    speak(`${duelist.owner === "player" ? "你" : "对手"}无卡可抽，受到伤害。`);
    checkGameOver();
  }
  return drawn;
}

function drawCards(duelist, count, { announce = true, reason = "effect", sourceCardId = null } = {}) {
  let events = [];
  try {
    events = dispatchDrawCardsFromUiState(state, duelist.owner, count, { reason, sourceCardId });
  } catch (error) {
    cue(error.message || "抽卡失败。");
    console.error(error);
    return [];
  }

  return applyDrawEventFeedback(duelist, events, announce);
}

function resolveElementCombos(owner, rival, source = "") {
  let events = [];
  try {
    events = dispatchResolveElementCombosFromUiState(state, owner.owner, rival.owner, source);
  } catch (error) {
    addLog(`组合技结算被规则引擎拒绝：${error.message || "未知错误"}`);
    console.error(error);
    return [];
  }

  const comboEvents = events.filter((event) => event.type === "COMBO_TRIGGERED");
  comboEvents.forEach((event) => {
    playCenterCardEffect({ type: "spell", name: event.title, icon: "连", text: event.text }, event.text);
    playSound("spell-elementEcho");
    playEpicAction("连携", "draw");
    const voiced = playVoice(owner.owner, "combo", `${duelistLabel(owner)}触发组合技，${event.title}。`);
    addLog(`${duelistLabel(owner)}触发组合技：${event.title}。${event.text}`);
    if (!voiced) speak(`${duelistLabel(owner)}触发组合技，${event.title}。`, false, owner.owner);
  });

  events.filter((event) => event.type === "CHARACTER_PASSIVE_TRIGGERED").forEach((event) => {
    playEpicAction("角色技能", "draw");
    addLog(`${event.name}发动：本回合首次组合技触发角色被动。`);
    speak(`角色技能发动，${event.name}。`, false, owner.owner);
  });

  if (comboEvents.length > 0) {
    const effectName = comboEvents.map((event) => event.title).join(" / ");
    resolveEngineSpellFeedback(owner, rival, { name: effectName, effect: "elementCombo" }, events);
    if (events.some((event) => event.type === "DAMAGE_DEALT" && event.amount > 0)) shakeScreen();
  }
  return events;
}

function activeDuelist() {
  return state.turn === "player" ? state.player : state.ai;
}

function opponentDuelist() {
  return state.turn === "player" ? state.ai : state.player;
}

function canPlayerAct() {
  return !pendingAiReveal && !aiHistoryOpen && canLocalSeatActState(state);
}

function canUseLocalTurnButtons() {
  return !state.pendingTrapChoice && canPlayerAct() && canUseLocalTurnControls(state);
}

function canUseHandSpells() {
  return canPlayerAct() && (
    (state.phase === PHASES.main && state.actionWindow === ACTION_WINDOWS.main) ||
    (state.phase === PHASES.battle && state.actionWindow === ACTION_WINDOWS.battle)
  );
}

function canSetHandTraps() {
  return canPlayerAct() && (
    (state.phase === PHASES.main && state.actionWindow === ACTION_WINDOWS.main) ||
    (state.phase === PHASES.battle && state.actionWindow === ACTION_WINDOWS.battle)
  );
}

function handTimingBlockReason(card) {
  if (card?.type === "spell") return "当前时点不能发动这张魔法卡。";
  if (card?.type === "trap") return "当前时点不能盖放这张陷阱卡。";
  return "这张卡只能在主要阶段使用。";
}

function handActionTiming(card) {
  if (!state.started) return { ok: false, label: "待开局", reason: "点击开始决斗后才能操作。" };
  if (state.paused) return { ok: false, label: "暂停中", reason: "继续决斗后才能操作手牌。" };
  if (state.gameOver) return { ok: false, label: "已结束", reason: "本局决斗已经结束。" };
  if (state.turn !== state.localPlayerId) return { ok: false, label: "对手回合", reason: "当前是对手回合；仍可拖动整理手牌。" };
  if (!canPlayerAct()) return { ok: false, label: "结算中", reason: "当前效果正在结算，请稍候。" };
  if (state.pendingTarget) return { ok: true };
  if (canUseHandCards(card)) return { ok: true };
  return { ok: false, label: "时点受限", reason: handTimingBlockReason(card) };
}

function canUseHandCards(card = null) {
  if (card?.type === "spell") return canUseHandSpells();
  if (card?.type === "trap") return canSetHandTraps();
  return canPlayerAct() && state.phase === PHASES.main && state.actionWindow === ACTION_WINDOWS.main;
}

function canUseBattleActions() {
  return canPlayerAct() && projectBattleFromUiState(state, "player").inBattleWindow;
}

function currentEngineMachine() {
  try {
    return buildEngineStateFromUiState(state).machine;
  } catch (error) {
    console.error(error);
    return null;
  }
}

function isAttackFlowPending() {
  const machine = currentEngineMachine();
  return Boolean(
    state.presentationBusy ||
    state.pendingTrapChoice ||
    pendingTrapChoiceResolver ||
    machine?.pendingAttack ||
    machine?.responseWindow ||
    (machine?.chain || []).length > 0
  );
}

function setActionWindow(windowName, options = {}) {
  try {
    const responsePlayerId = windowName === ACTION_WINDOWS.response
      ? currentEngineMachine()?.responseWindow?.playerId
      : null;
    return dispatchOpenActionWindowFromUiState(
      state,
      options.playerId || responsePlayerId || state.turn || "player",
      windowName,
      {
        now: options.now ?? Date.now(),
        reason: options.reason || "",
        timeoutSeconds: options.timeoutSeconds ?? actionWindowTimeoutSeconds(windowName)
      }
    );
  } catch (error) {
    console.error(error);
    return [];
  }
}

function cancelAutoEnd() {
  if (state.autoEndTimer) {
    window.clearTimeout(state.autoEndTimer);
    state.autoEndTimer = null;
  }
  if (state.autoEnding) {
    const wasAutoEndWindow = state.actionWindow === ACTION_WINDOWS.autoEnd;
    try {
      dispatchCancelAutoEndFromUiState(state, state.turn || "player", {
        reason: "cancel auto end"
      });
    } catch (error) {
      console.error(error);
      state.autoEnding = false;
    }
    if (wasAutoEndWindow && canPlayerAct()) {
      setActionWindow(state.phase === PHASES.battle ? ACTION_WINDOWS.battle : ACTION_WINDOWS.main, {
        reason: "cancel auto end"
      });
    }
  }
}

function notePlayerIntent() {
  if (!canPlayerAct()) return;
  clearAnnouncement();
  cancelAutoEnd();
  clearPlayerIdleTimers();
}

function resumePlayerIdleCountdownAfterPassiveIntent() {
  if (shouldRunLocalIdleCountdownForState(state)) {
    resetPlayerIdleCountdown();
  }
}

function currentPlayerActions() {
  const summary = summarizePlayerActions({
    player: state.player,
    pendingTarget: state.pendingTarget,
    summonedThisTurn: state.player.normalSummonsUsed > 0,
    canSpell: (card) => card.type === "spell" && handActionInfo(card).ruleOk
  });
  try {
    const projection = projectBattleFromUiState(state, "player");
    const legal = projection.legal;
    const battleLegal = projection.battleLegal;
    summary.attack = legal.can.declareAttack || battleLegal.can.declareAttack;
    summary.summon = legal.can.summon;
    summary.trap = legal.can.setTrap;
    summary.mode = legal.can.changeMode;
    summary.modeBlocksMain = summary.mode && summary.modeBlocksMain;
    summary.spell = summary.spell && legal.can.activateCard;
    summary.hasAny = summary.targetSelect || summary.attack || summary.spell || summary.summon || summary.trap || summary.mode;
  } catch (error) {
    console.error("Failed to project legal player actions", error);
  }
  const actions = actionsForPhase(summary, state.phase);
  if (canPlayerAct()) return actions;
  return {
    targetSelect: false,
    attack: false,
    spell: false,
    summon: false,
    trap: false,
    mode: false,
    hasMain: false,
    hasBattle: false,
    hasAny: false
  };
}

function currentSplitTokenDisplay(sourceMonster = null) {
  const token = cardDefinitionById("spark-fragment-token");
  return buildSplitTokenDisplay({
    sourceName: state.pendingTarget?.cardName || "星火分裂",
    tokenName: token?.name || "星火衍生体",
    count: 2,
    field: state.player.field,
    sourceMonster
  });
}

function currentTargetSelectionDisplay(pending = state.pendingTarget) {
  const display = buildTargetSelectionDisplay(pending, {
    player: state.player,
    ai: state.ai
  });
  if (pending?.purpose === "afterAttackTarget") {
    return {
      ...display,
      singleTarget: false,
      text: [
        `${pending.cardName}：选择本次攻击后要破坏的对手魔陷。`,
        display.selectedTarget ? `已选择：${display.selectedName}。` : "尚未选择目标。",
        display.selectedTarget ? "可点击其他高亮卡位更换，确认后再发动攻击。" : "请点击一个高亮魔陷卡位。"
      ].join("\n"),
      confirmLabel: display.selectedTarget ? "确认攻击" : "请选择目标"
    };
  }
  if (pending?.effect !== "splitToken") return display;
  const split = currentSplitTokenDisplay(display.selectedTarget?.card || null);
  const selectionText = display.complete
    ? `${display.selectedByDefault ? "已默认选择" : "已选择"}：${display.selectedName}。`
    : "尚未选择分裂来源。";
  return {
    ...display,
    singleTarget: false,
    text: [
      split.text,
      selectionText,
      display.complete ? "点击其他高亮目标可以更换，确认后发动。" : "请点击一个高亮目标。"
    ].join("\n")
  };
}

function clearPendingTarget() {
  clearPendingSelection(state, "target");
  if (state.actionWindow === ACTION_WINDOWS.targetSelect) {
    setActionWindow(state.phase === PHASES.battle ? ACTION_WINDOWS.battle : ACTION_WINDOWS.main, { reason: "target cleared" });
  }
}

function beginSpellTargetSelection(handIndex, card, projection = handActionInfo(card)) {
  const pendingTarget = projection.target?.pending || null;
  if (!pendingTarget) return false;
  const targets = projection.target?.legalTargets || [];
  if (!targets.length) {
    state.selected = null;
    cue(`${card.name} 没有合法目标，不能发动。`);
    render();
    resolvePlayerActionWindow("没有合法目标");
    return false;
  }
  beginPendingSelection(
    state,
    "target",
    pendingTarget,
    { zone: "hand", uid: card.uid }
  );
  setActionWindow(ACTION_WINDOWS.targetSelect, { reason: `target:${card.uid}` });
  const display = currentTargetSelectionDisplay(pendingTarget);
  speak(display.text);
  addLog(display.selectedByDefault
    ? `等待确认 ${card.name} 的目标，唯一合法目标已自动选择：${display.selectedName}。`
    : `等待选择 ${card.name} 的目标，共有 ${display.legalCount} 个合法目标。`);
  render();
  resetPlayerIdleCountdown();
  return true;
}

function attackAfterEffectSelection(attacker, attackerIndex, battleTargetIndex) {
  const definition = getCardEffectDefinition(attacker?.afterAttack);
  if (definition?.attackDeclarationTarget?.zone !== "spellTrapZone") return null;
  return {
    purpose: "afterAttackTarget",
    effect: attacker.afterAttack,
    mode: "enemySpellTrap",
    cardName: attacker.name,
    sourceCard: attacker,
    sourceOwner: "player",
    attackerUid: runtimeCardId(attacker),
    attackerIndex,
    battleTargetIndex
  };
}

function preparePlayerAfterAttackTarget(attacker, attackerIndex, battleTargetIndex) {
  const pendingTarget = attackAfterEffectSelection(attacker, attackerIndex, battleTargetIndex);
  if (!pendingTarget) return { pending: false, targetCardId: null };
  const legalTargets = collectLegalTargetSelections(pendingTarget, {
    player: state.player,
    ai: state.ai
  });
  if (legalTargets.length === 0) return { pending: false, targetCardId: null };
  if (legalTargets.length === 1) {
    return { pending: false, targetCardId: runtimeCardId(legalTargets[0].card) };
  }
  beginPendingSelection(
    state,
    "target",
    pendingTarget,
    { zone: "playerField", index: attackerIndex }
  );
  setActionWindow(ACTION_WINDOWS.targetSelect, { reason: `after-attack-target:${runtimeCardId(attacker)}` });
  addLog(`等待为 ${attacker.name} 选择攻击后效果目标，共有 ${legalTargets.length} 个合法魔陷卡位。`, cardLogMeta(attacker, {
    actor: "player",
    type: "effect"
  }));
  speak(currentTargetSelectionDisplay().text);
  render();
  resetPlayerIdleCountdown();
  return { pending: true, targetCardId: null };
}

function validateCurrentTarget(ownerName, index, zone = "field") {
  if (state.pendingTarget?.effect === "splitToken") {
    const duelist = ownerName === "player" ? state.player : state.ai;
    const splitTarget = describeSplitTokenTarget({
      owner: ownerName,
      card: zone === "field" ? duelist?.field?.[index] : null
    });
    if (!splitTarget.ok) return splitTarget;
  }
  return validateTargetSelection(
    state.pendingTarget,
    { player: state.player, ai: state.ai },
    ownerName,
    index,
    zone
  );
}

function isPendingTargetSlot(ownerName, index) {
  if (!state.pendingTarget) return false;
  return validateCurrentTarget(ownerName, index).ok;
}

function isPendingTrapTargetSlot(ownerName, index) {
  if (!state.pendingTarget) return false;
  return validateCurrentTarget(ownerName, index, "traps").ok;
}

async function resolvePendingSpellTarget(ownerName, index, zone = "field") {
  if (!state.pendingTarget) return false;
  const targetInfo = validateCurrentTarget(ownerName, index, zone);
  if (!targetInfo.ok) {
    cue(targetInfo.reason);
    return true;
  }
  if (state.pendingTarget.purpose === "afterAttackTarget") {
    const pending = state.pendingTarget;
    const attackerIndex = state.player.field.findIndex((card) => runtimeCardId(card) === pending.attackerUid);
    if (attackerIndex < 0) {
      clearPendingTarget();
      clearTransientSelection(state);
      cue(`${pending.cardName} 已不在怪兽区，攻击已取消。`);
      render();
      resolvePlayerActionWindow("攻击来源离场");
      return true;
    }
    clearPendingTarget();
    state.selected = { zone: "playerField", index: attackerIndex };
    return queuePendingAttack(pending.battleTargetIndex, {
      afterAttackTargetCardId: runtimeCardId(targetInfo.card)
    });
  }
  notePlayerIntent();
  const handIndex = state.player.hand.findIndex((card) => card.uid === state.pendingTarget.handUid);
  if (handIndex < 0) {
    clearPendingTarget();
    state.selected = null;
    cue("这张魔法卡已经不在手牌里。");
    render();
    resumePlayerIdleCountdownAfterPassiveIntent();
    return true;
  }
  await playSpell(state.player, state.ai, handIndex, targetInfo);
  return true;
}

function selectPendingSpellTarget(ownerName, index, zone = "field") {
  if (!state.pendingTarget) return false;
  const targetInfo = validateCurrentTarget(ownerName, index, zone);
  if (!targetInfo.ok) {
    cue(targetInfo.reason);
    return true;
  }
  notePlayerIntent();
  state.pendingTarget = selectTargetSelection(state.pendingTarget, targetInfo, { source: "player" });
  const display = currentTargetSelectionDisplay();
  playSound("click");
  const message = targetSelectionConfirmationText(state.pendingTarget, targetInfo);
  if (zone === 'grave') cueSelectionProgress(message);
  else cue(message);
  render();
  resetPlayerIdleCountdown();
  return true;
}

function interactWithPendingSpellTarget(ownerName, index, zone = "field", { directActivate = false } = {}) {
  return directActivate
    ? resolvePendingSpellTarget(ownerName, index, zone)
    : selectPendingSpellTarget(ownerName, index, zone);
}

async function resolvePendingSpellDefault({ directActivate = false } = {}) {
  if (!state.pendingTarget) return false;
  const cardName = state.pendingTarget.cardName;
  const duelists = { player: state.player, ai: state.ai };
  const legalTargets = collectLegalTargetSelections(state.pendingTarget, duelists);
  if (directActivate && legalTargets.length > 1) {
    cue(`${cardName} 有 ${legalTargets.length} 个合法目标，请先点击目标，再使用确认按钮发动。`);
    render();
    resetPlayerIdleCountdown();
    return true;
  }
  let target = resolveSelectedTargetSelection(state.pendingTarget, {
    player: state.player,
    ai: state.ai
  });
  if (!target) {
    const refreshed = prepareDefaultTargetSelection(state.pendingTarget, {
      player: state.player,
      ai: state.ai
    });
    target = resolveSelectedTargetSelection(refreshed, {
      player: state.player,
      ai: state.ai
    });
    if (target) {
      state.pendingTarget = refreshed;
      cue(`原目标已失效，已重新选择 ${targetSelectionTargetLabel(target)}，请再次确认。`);
      render();
      resetPlayerIdleCountdown();
      return true;
    }
    const refreshedTargets = collectLegalTargetSelections(refreshed, duelists);
    if (refreshedTargets.length > 0) {
      state.pendingTarget = refreshed;
      cue(`${cardName} 有 ${refreshedTargets.length} 个合法目标，请先点击一个目标。`);
      render();
      resetPlayerIdleCountdown();
      return true;
    }
    clearPendingTarget();
    state.selected = null;
    clearBattlePreview();
    cue(`${cardName} 没有合法目标，已取消发动。`);
    addLog(`${cardName} 没有合法目标，未发动。`);
    render();
    resolvePlayerActionWindow("目标无效");
    return true;
  }
  cue(`确认目标：${targetSelectionTargetLabel(target)}。`);
  return await resolvePendingSpellTarget(target.owner, target.index, target.zone);
}

function canChangeAnyPlayerMode() {
  return currentPlayerActions().mode;
}

function hasPlayerMainAction() {
  return currentPlayerActions().hasAny;
}

function resolvePlayerActionWindow(reason = "操作完成", animationKey = "") {
  if (isAttackFlowPending()) return;
  const actions = currentPlayerActions();
  const decision = localActionWindowDecision(state, {
    hasMainAction: actions.hasMain,
    hasBattleAction: actions.hasBattle
  });
  if (decision.kind === "ignore") return;
  if (decision.kind === "targetSelect") {
    setActionWindow(decision.actionWindow, { reason });
    resetPlayerIdleCountdown();
    render(animationKey);
    return;
  }
  cancelAutoEnd();
  if (decision.kind === "main") {
    setActionWindow(decision.actionWindow, { reason });
    resetPlayerIdleCountdown();
    if (!actions.attack && actions.spell) {
      cue(`${reason}，还有可发动的卡牌。`);
    }
    render(animationKey);
  } else if (decision.kind === "battle") {
    if (decision.enterBattle) {
      enterPlayerBattlePhase(reason);
      return;
    }
    setActionWindow(decision.actionWindow, { reason });
    resetPlayerIdleCountdown();
    render(animationKey);
  } else if (decision.kind === "autoEnd") {
    scheduleAutoEnd(reason);
  }
}

function hasAvailablePlayerAttack() {
  return projectBattleFromUiState(state, "player").canAttack;
}

async function selectHandCard(uid, { directActivate = false } = {}) {
  const card = state.player.hand.find((item) => item.uid === uid);
  if (!card) return;
  if (!canPlayerAct()) {
    showDetail(card);
    render();
    return;
  }
  if (state.pendingTrapChoice) {
    showDetail(card);
    cue("先选择高亮陷阱，或点击不发动。");
    render();
    resetPlayerIdleCountdown();
    return;
  }
  if (state.pendingTarget) {
    notePlayerIntent();
    const sameCard = state.pendingTarget.handUid === uid;
    if (sameCard) {
      if (directActivate) {
        await resolvePendingSpellDefault({ directActivate: true });
        return;
      }
      showDetail(card);
      speak(currentTargetSelectionDisplay().text);
      playSound("click");
      render();
      resetPlayerIdleCountdown();
      return;
    } else {
      const switchHandIndex = state.player.hand.findIndex((item) => item.uid === uid);
      const switchAction = handActionInfo(card, switchHandIndex);
      if (!switchAction.ok) {
        cue(switchAction.reason);
        playSound("click");
        showDetail(card);
        render();
        resetPlayerIdleCountdown();
        return;
      }
      const previousCardName = state.pendingTarget.cardName;
      clearPendingTarget();
      state.selected = null;
      clearBattlePreview();
      addLog(`已取消 ${previousCardName} 的目标选择，改选 ${card.name}。`);
    }
  }
  if (state.pendingTribute && state.pendingTribute.handUid !== uid) {
    clearPendingSelection(state, "tribute");
    clearBattlePreview();
  }
  if (state.pendingFusion && state.pendingFusion.handUid !== uid) {
    notePlayerIntent();
    toggleFusionHandSelection(uid);
    return;
  }
  const handIndex = state.player.hand.findIndex((item) => item.uid === uid);
  const wasSelected = state.selected?.zone === "hand" && state.selected.uid === uid;
  const action = handActionInfo(card, handIndex);
  if (!action.ok) {
    cue(action.reason);
    playSound("click");
    state.selected = { zone: "hand", uid };
    clearBattlePreview();
    showDetail(card);
    render();
    resolvePlayerActionWindow("查看不可用手牌");
    return;
  }
  notePlayerIntent();
  if (wasSelected) {
    confirmSelectedHandAction();
    return;
  }
  playSound("click");
  state.selected = { zone: "hand", uid };
  clearBattlePreview();
  showDetail(card);
  if (action.target?.required) {
    beginSpellTargetSelection(handIndex, card, action);
    return;
  }
  // Enter the reversible material picker directly. Resolving still needs confirmation.
  if (touchArena.matches && !state.pendingFusion && !state.pendingTribute) {
    if (card.type === "spell" && fusionDefinition(card) && beginFusionSelection(handIndex, card)) return;
    if (card.type === "monster" && tributeCost(card) > 0 && beginTributeSelection(handIndex, card)) return;
  }
  render();
  resumePlayerIdleCountdownAfterPassiveIntent();
}

function selectedHandInfo() {
  if (state.selected?.zone !== "hand") return null;
  const index = state.player.hand.findIndex((card) => card.uid === state.selected.uid);
  if (index < 0) return null;
  return { card: state.player.hand[index], index };
}

function currentHandPlacementSelection() {
  if (!canPlayerAct() || state.pendingTarget || state.pendingFusion || state.pendingTribute) return null;
  const info = selectedHandInfo();
  if (!info || !handActionInfo(info.card).ok) return null;
  const card = info.card;
  const monsterPlacement = card.type === "monster" && tributeCost(card) === 0;
  const trapPlacement = card.type === "trap";
  if (!monsterPlacement && !trapPlacement) return null;
  const zones = monsterPlacement ? state.player.field : state.player.traps;
  const indexes = zones
    .map((slot, index) => (!slot ? index : -1))
    .filter((index) => index >= 0);
  if (indexes.length === 0) return null;
  const kind = monsterPlacement ? "summon" : "set";
  const zoneName = monsterPlacement ? "召唤区" : "魔陷区";
  const verb = monsterPlacement ? "召唤" : "盖放";
  const mode = indexes.length === 1 ? "single" : "multiple";
  return {
    card,
    kind,
    indexes,
    mode,
    text: mode === "single"
      ? `${card.name} → ${zoneName} ${indexes[0] + 1}（唯一空位）`
      : `${card.name}：点选${zoneName}（${indexes.length} 个可选），或自动${verb}。`
  };
}

// The compact picker already shows progress. Keep voice feedback without covering the materials.
function cueSelectionProgress(text) {
  if (!touchArena.matches) return cue(text);
  clearAnnouncement();
  speak(text);
}

function beginTributeSelection(handIndex, card) {
  const prepared = prepareTributeSelection(card, handIndex, state.player.field);
  if (!prepared.handled) return false;
  if (!prepared.ok) {
    cue(prepared.reason);
    resumePlayerIdleCountdownAfterPassiveIntent();
    return true;
  }
  notePlayerIntent();
  clearBattlePreview();
  beginPendingSelection(
    state,
    "tribute",
    prepared.pending,
    { zone: "hand", uid: card.uid }
  );
  cueSelectionProgress(buildTributeSelectionDisplay({
    cardName: card.name,
    cost: prepared.pending.cost,
    field: state.player.field,
    selectedIndexes: prepared.pending.selectedIndexes
  }).text);
  render();
  resetPlayerIdleCountdown();
  return true;
}

function selectedTributeIndexes() {
  return collectSelectedTributeIndexes(state.pendingTribute, state.player.field);
}

function currentTributeSelectionDisplay() {
  if (!state.pendingTribute) return null;
  return buildTributeSelectionDisplay({
    cardName: state.pendingTribute.cardName,
    cost: state.pendingTribute.cost,
    field: state.player.field,
    selectedIndexes: selectedTributeIndexes()
  });
}

function toggleTributeSelection(index) {
  const selected = selectedTributeIndexes();
  const target = describeTributeTarget({
    owner: "player",
    card: state.player.field[index],
    selected: selected.includes(index)
  });
  if (!target.ok) {
    cue(target.reason);
    resetPlayerIdleCountdown();
    return true;
  }
  const selection = toggleTributeIndex(
    state.pendingTribute,
    state.player.hand,
    state.player.field,
    index
  );
  if (!selection.ok) {
    if (selection.expired) {
      clearPendingSelection(state, "tribute");
      render();
      return false;
    }
    cue(selection.reason);
    resetPlayerIdleCountdown();
    return true;
  }
  state.pendingTribute.selectedIndexes = selection.selectedIndexes;
  state.selected = { zone: "hand", uid: selection.handCard.uid };
  showDetail(selection.card);
  const display = currentTributeSelectionDisplay();
  cueSelectionProgress(`${display.selectionText} ${display.instructionText}`);
  render();
  resetPlayerIdleCountdown();
  return true;
}

async function confirmTributeSummon(fieldIndex = null) {
  const selection = validateTributeSummonSelection(
    state.pendingTribute,
    { hand: state.player.hand, field: state.player.field },
    fieldIndex
  );
  if (!selection.ok) {
    if (selection.expired) {
      clearPendingSelection(state, "tribute");
      cue(selection.reason);
      render();
      resumePlayerIdleCountdownAfterPassiveIntent();
      return false;
    }
    cue(currentTributeSelectionDisplay()?.instructionText || selection.reason);
    resetPlayerIdleCountdown();
    return false;
  }
  const summoned = await summonMonster(
    state.player,
    state.ai,
    selection.handIndex,
    selection.summonIndex,
    { tributeIndexes: selection.tributeIndexes }
  );
  if (!summoned) {
    resumePlayerIdleCountdownAfterPassiveIntent();
    return false;
  }
  clearTransientSelection(state);
  render("summon-player-" + selection.summonIndex);
  resolvePlayerActionWindow("祭品召唤完成", "summon-player-" + selection.summonIndex);
  return true;
}

function templateIdForCard(card) {
  return card?.templateId || card?.id || "";
}

function fusionDefinitions(card) {
  return fusionOptionsForCard(card)
    .map((option) => ({ resultId: option.resultTemplateId, materials: option.materials }));
}

function fusionDefinition(card, resultId = "") {
  const options = fusionDefinitions(card);
  if (options.length === 0) return null;
  return options.find((option) => option.resultId === resultId) || options[0];
}

function fusionMaterialCount(materials = []) {
  return materials.reduce((total, entry) => total + Math.max(1, Number(entry.count) || 1), 0);
}

function fusionMaterialNames(materials = []) {
  return materials
    .map((entry) => {
      const definition = cardDefinitionById(entry.templateId);
      const name = definition?.name || entry.templateId;
      return entry.count > 1 ? `${name} ×${entry.count}` : name;
    })
    .join("、");
}

function fusionOptionReady(card, fusion) {
  const available = [
    ...state.player.field.filter(Boolean),
    ...state.player.hand.filter((entry) => entry.uid !== card.uid)
  ].map(templateIdForCard);
  const hasMaterials = fusion.materials.every((requirement) => {
    for (let index = 0; index < requirement.count; index += 1) {
      const found = available.indexOf(requirement.templateId);
      if (found < 0) return false;
      available.splice(found, 1);
    }
    return true;
  });
  return hasMaterials && [...state.player.hand, ...state.player.deck]
    .some((entry) => templateIdForCard(entry) === fusion.resultId);
}

function fusionSummonReady(card) {
  return fusionDefinitions(card).some((fusion) => fusionOptionReady(card, fusion));
}

function beginFusionSelection(handIndex, card) {
  const options = fusionDefinitions(card).filter((fusion) => fusionOptionReady(card, fusion));
  const fusion = options[0];
  if (!fusion) return false;
  if (!fusionSummonReady(card)) {
    cue(`${card.name} 需要手牌或场上的 ${fusionMaterialNames(fusion.materials)}，并且手牌或卡组里要有可登场的融合怪兽。`);
    resumePlayerIdleCountdownAfterPassiveIntent();
    return true;
  }
  notePlayerIntent();
  clearBattlePreview();
  beginPendingSelection(
    state,
    "fusion",
    {
      handUid: card.uid,
      handIndex,
      cardName: card.name,
      resultOptions: options,
      resultId: options.length === 1 ? fusion.resultId : "",
      materials: options.length === 1 ? fusion.materials : [],
      selectedIndexes: [],
      selectedHandUids: []
    },
    { zone: "hand", uid: card.uid }
  );
  if (state.pendingFusion?.resultId) preselectForcedFusionMaterials();
  cueSelectionProgress(currentFusionSelectionDisplay().text);
  render();
  resetPlayerIdleCountdown();
  return true;
}

function availableFusionMaterialCandidates() {
  const sourceUid = state.pendingFusion?.handUid;
  return [
    ...state.player.field.map((card, index) => ({ zone: "field", index, card })),
    ...state.player.hand.map((card) => ({ zone: "hand", uid: card?.uid, card }))
  ].filter((entry) => entry.card?.type === "monster" && entry.card.uid !== sourceUid);
}

function preselectForcedFusionMaterials() {
  const pending = state.pendingFusion;
  if (!pending?.resultId) return null;
  const selection = forcedFusionMaterialSelection(
    pending.materials,
    availableFusionMaterialCandidates()
  );
  pending.selectedIndexes = selection.selected
    .filter((entry) => entry.zone === "field")
    .map((entry) => entry.index);
  pending.selectedHandUids = selection.selected
    .filter((entry) => entry.zone === "hand")
    .map((entry) => entry.uid);
  pending.materialChoiceMode = selection.unique ? "single" : "multiple";
  return selection;
}

function pendingFusionHandInfo() {
  const pending = state.pendingFusion;
  if (!pending) return null;
  const index = state.player.hand.findIndex((card) => card.uid === pending.handUid);
  if (index < 0) return null;
  return { card: state.player.hand[index], index, pending };
}

function selectedFusionIndexes() {
  return (state.pendingFusion?.selectedIndexes || []).filter((index) => Boolean(state.player.field[index]));
}

function selectedFusionHandUids() {
  const sourceUid = state.pendingFusion?.handUid;
  return (state.pendingFusion?.selectedHandUids || [])
    .filter((uid) => uid !== sourceUid && state.player.hand.some((card) => card.uid === uid));
}

function selectedFusionMaterials() {
  return [
    ...selectedFusionIndexes().map((index) => ({ zone: "field", index, card: state.player.field[index] })),
    ...selectedFusionHandUids().map((uid) => ({
      zone: "hand",
      uid,
      card: state.player.hand.find((entry) => entry.uid === uid)
    }))
  ].filter((entry) => entry.card);
}

function fusionSelectionStatus(materials = selectedFusionMaterials()) {
  const info = pendingFusionHandInfo();
  if (!info) return { complete: false, invalid: true, selectedCount: 0, requiredCount: 0, remaining: [] };
  if (!info.pending.resultId) {
    return { complete: false, invalid: false, needsResult: true, selectedCount: 0, requiredCount: 0, remaining: [] };
  }
  const remaining = info.pending.materials.map((entry) => ({ ...entry }));
  let invalid = false;
  materials.forEach(({ card }) => {
    const match = card && remaining.find((entry) => entry.count > 0 && templateIdForCard(card) === entry.templateId);
    if (!match) {
      invalid = true;
      return;
    }
    match.count -= 1;
  });
  const requiredCount = fusionMaterialCount(info.pending.materials);
  return {
    complete: !invalid && materials.length === requiredCount && remaining.every((entry) => entry.count === 0),
    invalid,
    selectedCount: materials.length,
    requiredCount,
    remaining
  };
}

function namedFusionRequirements(materials = state.pendingFusion?.materials || []) {
  return materials.map((entry) => ({
    ...entry,
    name: cardDefinitionById(entry.templateId)?.name || entry.templateId
  }));
}

function currentFusionSelectionDisplay() {
  const info = pendingFusionHandInfo();
  if (!info) return null;
  const result = info.pending.resultId ? cardDefinitionById(info.pending.resultId) : null;
  return buildFusionSelectionDisplay({
    sourceName: info.card.name,
    resultName: result?.name || info.pending.resultId || "",
    requirements: namedFusionRequirements(info.pending.materials),
    selectedMaterials: selectedFusionMaterials().map(({ zone, card }) => ({
      templateId: templateIdForCard(card),
      name: card.name,
      zone
    })),
    needsResult: !info.pending.resultId
  });
}

function currentFusionMaterialTarget(owner, card, selected = false) {
  const info = pendingFusionHandInfo();
  if (!info || !info.pending.resultId) return null;
  const status = fusionSelectionStatus();
  return describeFusionMaterialTarget({
    owner,
    card,
    sourceUid: info.pending.handUid,
    selected,
    requirements: info.pending.materials,
    remaining: status.remaining
  });
}

function selectFusionResult(resultId) {
  const info = pendingFusionHandInfo();
  const option = info?.pending.resultOptions?.find((entry) => entry.resultId === resultId);
  if (!info || !option) return false;
  info.pending.resultId = option.resultId;
  info.pending.materials = option.materials.map((entry) => ({ ...entry }));
  info.pending.selectedIndexes = [];
  info.pending.selectedHandUids = [];
  preselectForcedFusionMaterials();
  state.selected = { zone: "hand", uid: info.card.uid };
  cueSelectionProgress(currentFusionSelectionDisplay().text);
  render();
  resetPlayerIdleCountdown();
  return true;
}

function currentFusionSelectionView() {
  const info = pendingFusionHandInfo();
  return buildFusionSelectionView({
    pendingFusion: info?.pending || null,
    status: info ? fusionSelectionStatus() : null,
    selectedMaterials: info ? selectedFusionMaterials() : [],
    findCard: cardDefinitionById,
    formatMaterials: fusionMaterialNames
  });
}

function isFusionMaterialCandidate(index) {
  const info = pendingFusionHandInfo();
  if (!info) return false;
  const card = state.player.field[index];
  if (!card) return false;
  return Boolean(currentFusionMaterialTarget("player", card, selectedFusionIndexes().includes(index))?.ok);
}

function isFusionHandMaterialCandidate(uid) {
  const info = pendingFusionHandInfo();
  if (!info || uid === info.card.uid) return false;
  const card = state.player.hand.find((entry) => entry.uid === uid);
  if (!card || card.type !== "monster") return false;
  return Boolean(currentFusionMaterialTarget("player", card, selectedFusionHandUids().includes(uid))?.ok);
}

function toggleFusionSelection(index) {
  const info = pendingFusionHandInfo();
  if (!info) {
    clearPendingSelection(state, "fusion");
    render();
    return false;
  }
  const card = state.player.field[index];
  if (!info.pending.resultId) {
    cue(currentFusionSelectionDisplay().requirementText);
    resetPlayerIdleCountdown();
    return true;
  }
  if (!card) {
    cue(describeFusionMaterialTarget({ owner: "player", card }).reason);
    resetPlayerIdleCountdown();
    return true;
  }
  const selected = selectedFusionIndexes();
  const existing = selected.indexOf(index);
  if (existing >= 0) {
    selected.splice(existing, 1);
  } else if (isFusionMaterialCandidate(index)) {
    selected.push(index);
  } else {
    cue(currentFusionMaterialTarget("player", card, false).reason);
    resetPlayerIdleCountdown();
    return true;
  }
  info.pending.selectedIndexes = selected;
  state.selected = { zone: "hand", uid: info.card.uid };
  showDetail(card);
  cueSelectionProgress(currentFusionSelectionDisplay().text);
  render();
  resetPlayerIdleCountdown();
  return true;
}

function toggleFusionHandSelection(uid) {
  const info = pendingFusionHandInfo();
  if (!info) {
    clearPendingSelection(state, "fusion");
    render();
    return false;
  }
  const card = state.player.hand.find((entry) => entry.uid === uid);
  if (!card || uid === info.card.uid) return false;
  if (!info.pending.resultId) {
    cue(currentFusionSelectionDisplay().requirementText);
    resetPlayerIdleCountdown();
    return true;
  }
  const selected = selectedFusionHandUids();
  const existing = selected.indexOf(uid);
  if (existing >= 0) {
    selected.splice(existing, 1);
  } else if (isFusionHandMaterialCandidate(uid)) {
    selected.push(uid);
  } else {
    cue(currentFusionMaterialTarget("player", card, false).reason);
    resetPlayerIdleCountdown();
    return true;
  }
  info.pending.selectedHandUids = selected;
  state.selected = { zone: "hand", uid: info.card.uid };
  showDetail(card);
  cueSelectionProgress(currentFusionSelectionDisplay().text);
  render();
  resetPlayerIdleCountdown();
  return true;
}

async function confirmFusionSummon(fieldIndex = null) {
  const info = pendingFusionHandInfo();
  if (!info) {
    clearPendingSelection(state, "fusion");
    cue("融合召唤已失效。");
    render();
    resumePlayerIdleCountdownAfterPassiveIntent();
    return false;
  }
  const materialIndexes = selectedFusionIndexes();
  const materialHandUids = selectedFusionHandUids();
  const materials = selectedFusionMaterials();
  const status = fusionSelectionStatus(materials);
  if (!info.pending.resultId) {
    cue("请先选择要融合召唤的怪兽。");
    resetPlayerIdleCountdown();
    return false;
  }
  if (!status.complete) {
    cue(currentFusionSelectionDisplay().remainingText);
    resetPlayerIdleCountdown();
    return false;
  }
  const summonIndex = Number.isInteger(fieldIndex)
    ? fieldIndex
    : materialIndexes[0] ?? state.player.field.findIndex((slot) => !slot);
  const materialCards = materials.map((entry) => entry.card);
  const materialCardIds = [
    ...materialIndexes.map((index) => state.player.field[index]?.uid).filter(Boolean),
    ...materialHandUids
  ];
  let fusionEvents = [];
  try {
    fusionEvents = dispatchFusionSummonFromUiState(state, "player", "ai", info.index, {
      fusionResultTemplateId: info.pending.resultId,
      materialIndexes,
      materialCardIds,
      fieldIndex: summonIndex
    });
  } catch (error) {
    cue(fusionSummonFailureMessage(error.message));
    console.error(error);
    resumePlayerIdleCountdownAfterPassiveIntent();
    return false;
  }
  const resultEvent = fusionEvents.find((event) => event.type === "MONSTER_SUMMONED" && event.summonType === "fusion");
  const resultCard = findRuntimeCard(resultEvent?.cardId)?.card || cardDefinitionById(info.pending.resultId);
  playSound(`spell-${info.card.effect}`);
  animateAvatar("player", "cast");
  playCenterCardEffect(info.card, spellCaption(info.card));
  addLog(`你发动魔法卡 ${info.card.name}。`, cardLogMeta(info.card, { actor: "player", type: "spell" }));
  addLog(`你将 ${materialCards.map((material) => `「${material.name}」`).join("、")} 作为融合素材，融合召唤了「${resultCard?.name || info.pending.resultId}」。`, cardLogMeta(info.card, {
    actor: "player",
    type: "fusion-summon",
    relatedCardIds: relatedCardIds(resultCard, ...materialCards)
  }));
  resolveEngineSpellFeedback(state.player, state.ai, info.card, fusionEvents);
  resolveElementCombos(state.player, state.ai, "spell");
  clearTransientSelection(state);
  checkGameOver();
  render("summon-player-" + summonIndex);
  if (!state.gameOver) resolvePlayerActionWindow("融合召唤完成", "summon-player-" + summonIndex);
  return true;
}

async function queuePendingAttack(targetIndex, options = {}) {
  const attackerIndex = state.selected?.zone === "playerField" ? state.selected.index : -1;
  const attacker = state.player.field[attackerIndex];
  if (!attacker) return false;
  if (targetIndex >= 0 && !state.ai.field[targetIndex]) {
    cue("不能攻击空的召唤区。直接攻击请点击对手角色。");
    resetPlayerIdleCountdown();
    return false;
  }
  clearBattlePreview();
  const validation = explainDeclareAttackFromUiState(state, "player", "ai", attackerIndex, targetIndex);
  if (!validation.ok) {
    cue(validation.reason);
    addLog(`攻击无效：${validation.reason}`);
    render();
    resetPlayerIdleCountdown();
    return false;
  }
  let afterAttackTargetCardId = options.afterAttackTargetCardId || null;
  if (!afterAttackTargetCardId) {
    const afterAttackTarget = preparePlayerAfterAttackTarget(attacker, attackerIndex, targetIndex);
    if (afterAttackTarget.pending) return false;
    afterAttackTargetCardId = afterAttackTarget.targetCardId;
  }
  const targetValidation = explainDeclareAttackFromUiState(
    state,
    "player",
    "ai",
    attackerIndex,
    targetIndex,
    { afterAttackTargetCardId }
  );
  if (!targetValidation.ok) {
    cue(targetValidation.reason);
    addLog(`攻击无效：${targetValidation.reason}`);
    render();
    resetPlayerIdleCountdown();
    return false;
  }
  const target = state.ai.field[targetIndex];
  const preview = battlePreviewText(attacker, target, state.player, state.ai);
  cancelAutoEnd();
  clearPlayerIdleTimers();
  setActionWindow(ACTION_WINDOWS.resolution, { reason: "attack-resolution" });
  showBattlePreview(attacker, target, state.player, state.ai);
  addLog(`攻击预判：${preview}`);
  cueSelectionProgress(preview);
  render();
  let resolved = false;
  try {
    await sleep(ATTACK_TIMING_MS.preview);
    resolved = await attack(state.player, state.ai, attackerIndex, targetIndex, { afterAttackTargetCardId });
  } finally {
    if (!state.gameOver && state.actionWindow === ACTION_WINDOWS.resolution) {
      setActionWindow(ACTION_WINDOWS.battle, { reason: "attack-resolved" });
    }
  }
  state.selected = null;
  clearBattlePreview();
  render(targetIndex >= 0 ? "hit-ai-" + targetIndex : "hit-ai-direct");
  if (!state.gameOver && resolved) {
    resolvePlayerActionWindow("攻击完成", targetIndex >= 0 ? "hit-ai-" + targetIndex : "hit-ai-direct");
  } else if (!state.gameOver) {
    resetPlayerIdleCountdown();
  }
  return Boolean(resolved);
}

function canUseAttackIntentWindow() {
  return canPlayerAct() && projectBattleFromUiState(state, "player").inAttackIntentWindow;
}

async function quickAttackOnlyTarget(attackerIndex) {
  if (!canPlayerAct()) return false;
  if (hasAttackConfirmation() && state.selected.index === attackerIndex) return false;
  if (state.pendingTarget) {
    speak(currentTargetSelectionDisplay().text);
    resetPlayerIdleCountdown();
    return false;
  }
  if (!canUseAttackIntentWindow()) {
    cue("当前时点不能攻击。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return false;
  }
  const attacker = state.player.field[attackerIndex];
  if (!attacker) return false;
  state.selected = { zone: "playerField", index: attackerIndex };
  clearBattlePreview();
  showDetail(attacker);
  const targets = projectBattleFromUiState(state, "player", { attackerIndex }).attackActions;
  if (targets.length > 1 || ((shortLandscapeViewport.matches || touchArena.matches) && targets.length === 1)) {
    prepareSelectedMonsterAttack();
    return false;
  }
  if (targets.length === 0) {
    render();
    cue("这只怪兽当前没有合法攻击目标。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return false;
  }
  notePlayerIntent();
  if (!canUseBattleActions()) {
    if (state.phase === PHASES.main) {
      if (!enterPlayerBattlePhase("双击发起攻击", { preserveSelection: true, quiet: true })) return false;
    } else {
      cue("当前时点不能攻击。");
      resumePlayerIdleCountdownAfterPassiveIntent();
      return false;
    }
  }
  return queuePendingAttack(targets[0].targetIndex);
}

function handConfirmLabel(card) {
  if (state.pendingFusion) return "确认融合召唤";
  if (state.pendingTribute) return "确认祭品召唤";
  if (!card) return "确认";
  if (card.type === "spell") {
    if (fusionDefinition(card)) return "确认融合";
    return spellNeedsManualTarget(state.player, card, spellEffects) ? "确认选目标" : "确认发动";
  }
  if (card.type === "monster") return "确认召唤";
  if (card.type === "trap") return "确认盖放";
  return "确认";
}

async function confirmSelectedHandAction() {
  if (state.pendingTarget) {
    await resolvePendingSpellDefault();
    return;
  }
  if (state.pendingFusion) {
    await confirmFusionSummon();
    return;
  }
  if (state.pendingTribute) {
    await confirmTributeSummon();
    return;
  }
  const selected = selectedHandInfo();
  if (!selected) {
    cue("请先选择一张手牌。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  const action = handActionInfo(selected.card, selected.index);
  if (!action.ok) {
    cue(action.reason);
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  if (selected.card.type === "spell") {
    if (fusionDefinition(selected.card)) {
      beginFusionSelection(selected.index, selected.card);
      return;
    }
    await playSpell(state.player, state.ai, selected.index);
    return;
  }
  if (selected.card.type === "monster") {
    if (tributeCost(selected.card) > 0) {
      beginTributeSelection(selected.index, selected.card);
      return;
    }
    const empty = state.player.field.findIndex((slot) => !slot);
    if (empty < 0) {
      cue("召唤区已满。");
      resumePlayerIdleCountdownAfterPassiveIntent();
      return;
    }
    await handlePlayerSlot(empty);
    return;
  }
  if (selected.card.type === "trap") {
    const empty = state.player.traps.findIndex((slot) => !slot);
    if (empty < 0) {
      cue("陷阱区已满。");
      resumePlayerIdleCountdownAfterPassiveIntent();
      return;
    }
    await handlePlayerTrapSlot(empty);
  }
}

function cancelSelectedHandAction() {
  const selectionSnapshot = selectionStateSnapshot(state);
  const hadPendingTarget = selectionSnapshot.pendingKinds.includes("target");
  const hadPendingTribute = selectionSnapshot.pendingKinds.includes("tribute");
  const hadPendingFusion = selectionSnapshot.pendingKinds.includes("fusion");
  const preserveSelectedMonster = state.pendingTarget?.purpose === "afterAttackTarget"
    && state.selected?.zone === "playerField";
  const selected = selectedHandInfo();
  if (!hadPendingTarget && !hadPendingTribute && !hadPendingFusion && !selected) {
    cue("当前没有选中的手牌。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  clearPendingTarget();
  clearTransientSelection(state, { preserveSelected: preserveSelectedMonster });
  clearBattlePreview();
  playSound("click");
  cue(hadPendingTarget ? "已取消目标选择。" : "已取消选择。");
  render();
  resolvePlayerActionWindow(hadPendingTarget ? "取消目标选择" : "取消选择");
}

async function selectPlayerMonster(index, interaction = {}) {
  const card = state.player.field[index];
  if (!card) return;
  if (!canPlayerAct()) {
    showDetail(card);
    render();
    return;
  }
  if (state.pendingTribute) {
    notePlayerIntent();
    toggleTributeSelection(index);
    return;
  }
  if (state.pendingFusion) {
    notePlayerIntent();
    toggleFusionSelection(index);
    return;
  }
  const wasSelected = state.selected?.zone === "playerField" && state.selected.index === index;
  if (wasSelected && !state.pendingTarget && canUseAttackIntentWindow()) {
    quickAttackOnlyTarget(index);
    return;
  }
  if (state.pendingTarget) {
    interactWithPendingSpellTarget("player", index, "field", interaction);
    return;
  }
  notePlayerIntent();
  playSound("click");
  state.selected = { zone: "playerField", index };
  clearBattlePreview();
  showDetail(card);
  render();
  resumePlayerIdleCountdownAfterPassiveIntent();
}

async function handlePlayerSlot(index, interaction = {}) {
  if (state.pendingTarget) {
    interactWithPendingSpellTarget("player", index, "field", interaction);
    return;
  }
  if (state.pendingTribute) {
    notePlayerIntent();
    toggleTributeSelection(index);
    return;
  }
  if (state.pendingFusion) {
    notePlayerIntent();
    toggleFusionSelection(index);
    return;
  }
  if (!canPlayerAct() || !state.selected) return;
  notePlayerIntent();
  if (state.selected.zone !== "hand") {
    await selectPlayerMonster(index);
    return;
  }
  const handIndex = state.player.hand.findIndex((card) => card.uid === state.selected.uid);
  const card = state.player.hand[handIndex];
  if (!card) {
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  const action = handActionInfo(card);
  if (!action.ok) {
    cue(action.reason);
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  if (card.type === "spell") {
    if (fusionDefinition(card)) {
      beginFusionSelection(handIndex, card);
      return;
    }
    await playSpell(state.player, state.ai, handIndex);
    return;
  }
  if (card.type === "trap") {
    cue("陷阱卡需要盖放到陷阱区。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  if (state.player.normalSummonsUsed > 0 && state.player.extraSummon <= 0) {
    announce("本回合已经召唤过怪兽");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  if (tributeCost(card) > 0) {
    beginTributeSelection(handIndex, card);
    return;
  }
  if (state.player.field[index]) {
    announce("这个召唤区已经有怪兽");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  const summoned = await summonMonster(state.player, state.ai, handIndex, index);
  if (!summoned) {
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  state.selected = null;
  render("summon-player-" + index);
  resolvePlayerActionWindow("召唤完成", "summon-player-" + index);
}

function selectPendingTrapChoice(index) {
  const choice = state.pendingTrapChoice;
  if (!choice) return false;
  const nextChoice = selectTrapResponse(choice, index);
  if (!nextChoice) {
    const card = state.player.traps[index];
    if (card) showDetail(card);
    cue("请选择高亮的可发动陷阱，或点击不发动。");
    resetPlayerIdleCountdown();
    return true;
  }
  const card = state.player.traps[index];
  if (!card) return true;
  state.pendingTrapChoice = nextChoice;
  state.selected = null;
  clearBattlePreview();
  showDetail(card);
  updateTrapChoicePrompt();
  playSound("click");
  render();
  resetPlayerIdleCountdown();
  return true;
}

function interactWithPendingTrapChoice(index, { directActivate = false } = {}) {
  return directActivate
    ? activatePendingTrapChoice(index)
    : selectPendingTrapChoice(index);
}

function activatePendingTrapChoice(index) {
  const choice = state.pendingTrapChoice;
  const nextChoice = selectTrapResponse(choice, index);
  if (!nextChoice || !pendingTrapChoiceResolver || !canActivateTrapResponse(nextChoice, state.player.traps)) return false;
  state.pendingTrapChoice = nextChoice;
  answerChain(true);
  return true;
}

async function handlePlayerTrapSlot(index, interaction = {}) {
  if (state.pendingTrapChoice) {
    interactWithPendingTrapChoice(index, interaction);
    return;
  }
  const existing = state.player.traps[index];
  if (state.pendingTarget) {
    interactWithPendingSpellTarget("player", index, "traps", interaction);
    return;
  }
  if (existing && (!canPlayerAct() || !state.selected || state.selected.zone !== "hand")) {
    state.selected = null;
    clearBattlePreview();
    showDetail(existing);
    render();
    if (canPlayerAct()) resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  if (!canPlayerAct()) return;
  if (!state.selected || state.selected.zone !== "hand") {
    state.selected = null;
    clearBattlePreview();
    cue("请选择一张陷阱卡。");
    render();
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  notePlayerIntent();
  const handIndex = state.player.hand.findIndex((card) => card.uid === state.selected.uid);
  const card = state.player.hand[handIndex];
  if (!card || card.type !== "trap") {
    cue("请选择一张陷阱卡。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  const action = handActionInfo(card);
  if (!action.ok) {
    cue(action.reason);
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  if (existing) {
    cue("这个陷阱区已经有盖卡。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  if (!setTrap(state.player, handIndex, index)) {
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  state.selected = null;
  render();
  resolvePlayerActionWindow("陷阱盖放完成");
}

async function handleAiTrapSlot(index, interaction = {}) {
  const card = state.ai.traps[index];
  if (state.pendingTarget) {
    interactWithPendingSpellTarget("ai", index, "traps", interaction);
    return;
  }
  if (card) {
    state.selected = null;
    clearBattlePreview();
    showDetail({ type: "trap", name: "盖放的陷阱", icon: "?", text: "这张卡还没有被公开。", concealed: true });
    render();
  }
}

async function handleAiSlot(index, interaction = {}) {
  const card = state.ai.field[index];
  if (state.pendingTribute && canPlayerAct()) {
    notePlayerIntent();
    cue(describeTributeTarget({ owner: "ai", card }).reason);
    resetPlayerIdleCountdown();
    return;
  }
  if (state.pendingFusion && canPlayerAct()) {
    notePlayerIntent();
    const target = currentFusionMaterialTarget("ai", card, false);
    cue(target?.reason || currentFusionSelectionDisplay().requirementText);
    resetPlayerIdleCountdown();
    return;
  }
  if (state.pendingTarget?.effect === "splitToken" && canPlayerAct()) {
    interactWithPendingSpellTarget("ai", index, "field", interaction);
    return;
  }
  if (state.pendingTarget && canPlayerAct()) {
    if (card) showDetail(card);
    interactWithPendingSpellTarget("ai", index, "field", interaction);
    return;
  }
  if (!card) return;
  if (!canPlayerAct()) {
    showDetail(card);
    return;
  }
  notePlayerIntent();
  if (!state.selected || state.selected.zone !== "playerField") {
    showDetail(card);
    announce("先选择你场上的怪兽");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  await handleAttackTarget(index);
}

async function handleAiPanelAttack() {
  if (!canPlayerAct()) return;
  notePlayerIntent();
  if (state.pendingTarget) {
    speak(currentTargetSelectionDisplay().text);
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  if (!state.selected || state.selected.zone !== "playerField") {
    cue("先选择你场上的怪兽。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  await handleAttackTarget(-1);
}

async function handleAttackTarget(targetIndex) {
  if (hasAttackConfirmation() || shortLandscapeViewport.matches || touchArena.matches) {
    const projection = projectBattleFromUiState(state, "player", { attackerIndex: state.selected.index });
    if (!projection.attackActions.some((action) => action.targetIndex === targetIndex)) {
      cue("请选择高亮的攻击目标。");
      resetPlayerIdleCountdown();
      return;
    }
    const focusedSlot = document.activeElement?.closest("#aiField .attack-target")?.dataset.index;
    if (hasAttackConfirmation()) {
      if (touchArena.matches && state.attackPreviewTargetIndex === targetIndex) {
        return executeSelectedAttack(targetIndex);
      }
      state.attackPreviewTargetIndex = targetIndex;
      render();
      resetPlayerIdleCountdown();
    } else {
      prepareSelectedMonsterAttack({ targetIndex });
    }
    if (focusedSlot != null) els.aiField.querySelector(`[data-index="${focusedSlot}"]`)?.focus({ preventScroll: true });
    return;
  }
  await executeSelectedAttack(targetIndex);
}

async function executeSelectedAttack(targetIndex) {
  if (!canUseBattleActions()) {
    if (state.phase === PHASES.main) {
      if (!enterPlayerBattlePhase("你发动攻击", { preserveSelection: true, quiet: true })) return;
    } else {
      cue("当前时点不能攻击。");
      resumePlayerIdleCountdownAfterPassiveIntent();
      return;
    }
  }
  await queuePendingAttack(targetIndex);
}

async function summonMonster(owner, rival, handIndex, fieldIndex, options = {}) {
  const runId = duelRunId;
  const card = owner.hand[handIndex];
  if (!card) return false;
  const tributeCards = Array.isArray(options.tributeIndexes)
    ? options.tributeIndexes.map((index) => owner.field[index]).filter(Boolean)
    : [];
  let summonEvents = [];
  try {
    summonEvents = dispatchSummonMonsterFromUiState(state, owner.owner, handIndex, fieldIndex, options);
  } catch (error) {
    cue(tributeCost(card) > 0
      ? tributeSummonFailureMessage(error.message)
      : error.message || "怪兽召唤失败。");
    console.error(error);
    return false;
  }
  if (card.stars < 5) playSound("summon");
  animateAvatar(owner.owner, "cast");
  const summonLog = addLog(`${owner.owner === "player" ? "你" : "AI"} 召唤了 ${card.name}。`, cardLogMeta(card, { actor: owner.owner, type: "summon" }));
  if (tributeCards.length) {
    addLog(`${owner.owner === "player" ? "你" : "AI"} 将 ${tributeCards.map((tribute) => `「${tribute.name}」`).join("、")} 作为祭品召唤了「${card.name}」。`, cardLogMeta(card, {
      actor: owner.owner,
      type: "tribute-summon",
      relatedCardIds: relatedCardIds(card, ...tributeCards)
    }));
  }
  const convergenceCards = summonEvents
    .filter((event) => event.type === "MONSTER_SUMMONED" && event.summonType === "trioConvergence")
    .map((event) => findRuntimeCard(event.cardId)?.card)
    .filter(Boolean);
  if (convergenceCards.length) {
    addLog(`「${card.name}」引发三曜共降：${convergenceCards.map((entry) => `「${entry.name}」`).join("、")}从手牌特殊召唤。`, cardLogMeta(card, {
      actor: owner.owner,
      type: "trio-convergence",
      relatedCardIds: relatedCardIds(card, ...convergenceCards)
    }));
    playEpicAction("三曜共降", "summon");
  }
  if (card.stars >= 5) {
    const arrivalBeat = scenarioSetups[state.scenarioId]?.storyBeats?.find((beat) =>
      beat.spokenOnSummon && !state.storyBeatsFired?.[beat.id] && scenarioTriggerProgress(beat, {
        events: summonEvents,
        resolveCardId: resolveScenarioEventCardId
      }).completed
    );
    showAce(card, owner.owner, arrivalBeat?.line);
  } else {
    playDuelistLine(owner.owner, lineFor(owner.owner, "summon", card), false, "summon");
  }
  const summonedEvent = summonEvents.find((event) => event.type === "MONSTER_SUMMONED" && event.cardId === runtimeCardId(card));
  if (summonEvents.some((event) => event.type === "ABILITY_SPENT" && event.ability === "extraSummon")) {
    addLog(`${owner.owner === "player" ? "你" : "AI"} 使用了额外召唤机会。`);
  }
  if (!summonedEvent) {
    cue("召唤事件缺失，已中断后续响应结算。");
    return true;
  }
  const summonContext = {
    summonedPlayerId: owner.owner,
    summonedCardId: runtimeCardId(card)
  };
  const hasRivalSummonResponse = trapCandidates(rival, "summon", {
    summoned: card,
    targetEffectId: summonedEvent.id,
    engineResponse: true,
    ...summonContext
  }).length > 0;
  render("summon-board-" + owner.owner);
  if (owner.owner === "ai" && !hasRivalSummonResponse) {
    if (!await waitForAiReveal({ ...summonLog, revealKind: "summon", events: summonEvents })) return false;
  }
  if (!openTrapResponseWindow(rival.owner, {
    timing: "summon",
    resumeTiming: "mainOpen",
    prompt: "summon",
    triggerEventId: summonedEvent.id,
    context: summonContext
  })) return true;
  await triggerTrap(rival, owner, "summon", {
    summoned: card,
    targetEffectId: summonedEvent.id,
    engineResponse: true
  });
  if (runId !== duelRunId) return false;
  if (state.gameOver) return true;
  if (owner.owner === "ai" && hasRivalSummonResponse) {
    if (!await waitForAiReveal({ ...summonLog, revealKind: "summon", events: summonEvents })) return false;
  }
  if (card.onSummon) {
    if (canDispatchSummonEffectFromUiState(card)) {
      resolveEngineSpellFeedback(owner, rival, card, summonEvents);
    } else {
      reportMissingEngineEffect(card, "summon");
    }
  }
  resolveElementCombos(owner, rival, "summon");
  checkGameOver();
  return true;
}

function setTrap(owner, handIndex, trapIndex) {
  const card = owner.hand[handIndex];
  if (!card) return false;
  try {
    dispatchSetTrapFromUiState(state, owner.owner, handIndex, trapIndex);
  } catch (error) {
    cue(error.message || "陷阱卡盖放失败。");
    console.error(error);
    return false;
  }
  playSound("trap");
  if (owner.owner === "player") {
    addLog(`你盖放了陷阱卡 ${card.name}。`, cardLogMeta(card, { actor: owner.owner, type: "set-trap" }));
  } else {
    addLog("AI 盖放了 1 张陷阱卡。");
  }
  speak(owner.owner === "player" ? "陷阱卡盖放。" : "对手盖放了一张陷阱卡。");
  resolveElementCombos(owner, owner.owner === "player" ? state.ai : state.player, "trap");
  return true;
}

function reportMissingEngineEffect(card, kind) {
  const message = `${card?.name || "Unknown card"} ${kind} effect is not registered in GameEngine.`;
  state.ruleCheckIssue = message;
  addLog(message);
  cue("Rule setup error: card effect is missing from GameEngine.");
  console.error(message);
}

const spellEffects = spellDefinitions;

async function playSpell(owner, rival, handIndex, targetInfo = null) {
  const selectedCard = owner.hand[handIndex];
  if (!selectedCard) {
    if (owner.owner === "player") resumePlayerIdleCountdownAfterPassiveIntent();
    return false;
  }
  if (owner.owner === "player") {
    const action = handActionInfo(selectedCard);
    if (!action.ok) {
      cue(action.reason);
      resumePlayerIdleCountdownAfterPassiveIntent();
      return false;
    }
  }
  const card = selectedCard;
  if (!canDispatchSpellFromUiState(card)) {
    reportMissingEngineEffect(card, "spell");
    if (owner.owner === "player") {
      cue("Rule setup error: spell effect is missing from GameEngine.");
      resumePlayerIdleCountdownAfterPassiveIntent();
    }
    return false;
  }
  const validation = validateSpell(owner, rival, card, handIndex);
  if (!validation.ok) {
    if (owner.owner === "player") cue(card.effect === "splitToken" ? splitTokenFailureMessage(validation.reason) : validation.reason);
    if (owner.owner === "player") resumePlayerIdleCountdownAfterPassiveIntent();
    return false;
  }
  if (spellNeedsManualTarget(owner, selectedCard, spellEffects) && !targetInfo) {
    beginSpellTargetSelection(handIndex, selectedCard, handActionInfo(selectedCard));
    return false;
  }
  let engineEvents = [];
  let result = {};
  try {
    engineEvents = dispatchActivateSpellFromUiState(state, owner.owner, rival.owner, handIndex, targetInfo);
  } catch (error) {
    if (owner.owner === "player") {
      cue(card.effect === "splitToken" ? splitTokenFailureMessage(error.message) : (error.message || "\u9b54\u6cd5\u5361\u53d1\u52a8\u5931\u8d25\u3002"));
    }
    console.error(error);
    if (owner.owner === "player") resumePlayerIdleCountdownAfterPassiveIntent();
    return false;
  }
  playSound(`spell-${card.effect}`);
  animateAvatar(owner.owner, "cast");
  if (owner.owner === "player") {
    playCenterCardEffect(card, spellCaption(card));
    playEpicAction("\u9b54\u6cd5", "draw");
  }
  const spellLog = addLog(`${owner.owner === "player" ? "\u4f60" : "AI"} \u53d1\u52a8\u9b54\u6cd5\u5361 ${card.name}\u3002`, cardLogMeta(card, { actor: owner.owner, type: "spell" }));
  playDuelistLine(owner.owner, lineFor(owner.owner, "spell", card), false, "spell");
  result = resolveEngineSpellFeedback(owner, rival, card, engineEvents, targetInfo);
  if (engineEvents.some((event) => event.type === "DAMAGE_DEALT" && event.amount > 0)) {
    void battleVfx.playSpell({ card, owner: owner.owner, events: engineEvents });
  }
  playSpellEffect(
    owner,
    rival,
    card,
    result.effectTarget || null,
    result.targetOwner || targetInfo?.owner || owner.owner,
    targetInfo
  );
  resolveElementCombos(owner, rival, "spell");
  clearPendingTarget();
  state.selected = null;
  if (owner.owner === "ai") {
    render();
    if (!await waitForAiReveal({ ...spellLog, revealKind: "spell", events: engineEvents, allowAfterGameOver: true })) return false;
  }
  checkGameOver();
  render();
  if (owner.owner === "player" && !state.gameOver) {
    resolvePlayerActionWindow("魔法结算完成");
  }
  return true;
}

function runtimeCardId(card) {
  return card?.uid || card?.engineId || card?.id || null;
}

function findRuntimeCard(cardId) {
  for (const duelist of [state.player, state.ai]) {
    for (const zoneName of ["hand", "deck", "field", "traps", "grave"]) {
      const card = duelist[zoneName].find((item) => runtimeCardId(item) === cardId);
      if (card) return { card, owner: duelist.owner };
    }
  }
  return null;
}

function resolveEngineSpellFeedback(owner, rival, card, events, targetInfo = null) {
  const result = {
    effectTarget: targetInfo?.card || null,
    targetOwner: targetInfo?.owner || owner.owner
  };
  let totalDamageDealt = 0;
  let statModifiedCount = 0;
  const tokenSummonEvents = events.filter((event) =>
    event.type === "MONSTER_SUMMONED" &&
    event.summonType === "token" &&
    event.sourceCardId === runtimeCardId(card)
  );
  events.forEach((event) => {
    if (event.type === "CARD_MOVED" && event.from?.zone === "grave" && event.to?.zone === "monsterZone") {
      const found = findRuntimeCard(event.cardId);
      if (found?.card) {
        result.effectTarget = found.card;
        result.targetOwner = found.owner;
        addLog(`${found.card.name} 因 ${card.name} 从墓地回到场上。`, cardLogMeta(card, { actor: owner.owner, type: "effect", relatedCardIds: relatedCardIds(found.card) }));
        playEpicAction("回召", "draw");
      }
    }
    if (event.type === "CARD_MOVED" && event.from?.zone === "grave" && event.to?.zone === "deck") {
      const found = findRuntimeCard(event.cardId);
      const movedName = found?.card?.name || "墓地卡";
      addLog(`${movedName} 因 ${card.name} 回到卡组顶。`, cardLogMeta(card, { actor: owner.owner, type: "effect", relatedCardIds: relatedCardIds(found?.card) }));
    }
    if (event.type === "MATERIALS_SENT") {
      const names = (event.materialCardIds || [])
        .map((cardId) => findRuntimeCard(cardId)?.card?.name)
        .filter(Boolean)
        .join("、");
      const isFusion = event.purpose === "fusion";
      addLog(`${card.name} 将${names || "素材"}送入墓地，${isFusion ? "融合条件达成" : "进化条件达成"}。`, cardLogMeta(card, {
        actor: owner.owner,
        type: "effect",
        relatedCardIds: (event.materialCardIds || [])
          .map((cardId) => findRuntimeCard(cardId)?.card?.id)
          .filter(Boolean)
      }));
      playEpicAction(isFusion ? "融合素材" : "进化素材", "draw");
    }
    if (
      event.type === "MONSTER_SUMMONED"
      && event.sourceCardId === runtimeCardId(card)
      && !["normal", "tribute"].includes(event.summonType)
    ) {
      const found = findRuntimeCard(event.cardId);
      if (found?.card) {
        const origin = event.originCardId ? findRuntimeCard(event.originCardId) : null;
        result.effectTarget = found.card;
        result.targetOwner = found.owner;
        const isFusion = event.summonType === "fusion";
        const isToken = event.summonType === "token";
        if (isToken) {
          if (event !== tokenSummonEvents[0]) return;
          const tokenCards = tokenSummonEvents
            .map((tokenEvent) => findRuntimeCard(tokenEvent.cardId)?.card)
            .filter(Boolean);
          const sourceMonster = origin?.card || targetInfo?.card || null;
          const tokenName = tokenCards[0]?.name || "衍生物";
          const tokenCount = tokenCards.length || tokenSummonEvents.length;
          addLog(`「${sourceMonster?.name || "己方怪兽"}」通过「${card.name}」生成了 ${tokenCount} 只「${tokenName}」。`, cardLogMeta(card, {
            actor: owner.owner,
            type: "effect",
            relatedCardIds: relatedCardIds(sourceMonster, ...tokenCards)
          }));
          cue(`${currentSplitTokenDisplay(sourceMonster).sourceText} 已生成 ${tokenCount} 只「${tokenName}」。token 离场后会消失。`);
          playEpicAction("衍生物", "summon");
          return;
        }
        addLog(`${found.card.name} 因 ${card.name} ${isFusion ? "融合登场" : isToken ? "作为衍生物生成" : "特殊登场"}。`, cardLogMeta(card, { actor: owner.owner, type: "effect", relatedCardIds: relatedCardIds(found.card, origin?.card) }));
        playEpicAction(isFusion ? "融合召唤" : isToken ? "衍生物" : "王牌进化", "summon");
        if (found.card.stars >= 5) showAce(found.card, found.owner);
      }
    }
    if (event.type === "CARDS_DRAWN" && event.count > 0) {
      const drawn = (event.cardIds || []).map((cardId) => findRuntimeCard(cardId)?.card).filter(Boolean);
      playDrawSequence(owner.owner, drawn);
      addLog(`${owner.owner === "player" ? "你" : "AI"} 抽了 ${event.count} 张卡。`);
      playVoice(owner.owner, "draw", owner.owner === "player" ? `抽 ${event.count} 张卡。` : `对手抽 ${event.count} 张卡。`);
    }
    if (event.type === "LP_HEALED" && event.amount > 0) {
      const target = event.playerId === owner.owner ? owner : rival;
      result.targetOwner = target.owner;
      playSound("spell-heal700");
      playLifeDelta(target.owner, event.amount);
      addLog(`${card.name} 为 ${duelistLabel(target)}回复 ${event.amount} LP。`, cardLogMeta(card, { actor: owner.owner, type: "effect" }));
    }
    if (event.type === "DAMAGE_DEALT") {
      const target = event.playerId === owner.owner ? owner : rival;
      const dealt = Math.max(0, Number(event.amount) || 0);
      result.targetOwner = target.owner;
      if (dealt > 0) {
        totalDamageDealt += dealt;
        playSound("damage");
        playLifeDelta(target.owner, -dealt);
        animateAvatar(target.owner, "hit");
        addLog(`${card.name} 对 ${duelistLabel(target)}造成 ${dealt} 点伤害。`, cardLogMeta(card, { actor: owner.owner, type: "effect" }));
      }
    }
    if (event.type === "STAT_MODIFIED") {
      const found = findRuntimeCard(event.cardId);
      if (!found) return;
      result.effectTarget = found.card;
      result.targetOwner = found.owner;
      statModifiedCount += 1;
      addLog(`${found.card.name} 因 ${card.name} ${statChangeText(event, {
        continuousReleased: isContinuousReleaseStat(events, event)
      })}。`, cardLogMeta(card, { actor: owner.owner, type: "effect", relatedCardIds: relatedCardIds(found.card) }));
    }
    if (event.type === "CONTINUOUS_EFFECT_REGISTERED") {
      const found = findRuntimeCard(event.targetCardId);
      if (found) {
        result.effectTarget = found.card;
        result.targetOwner = found.owner;
        addLog(`${card.name} 对 ${found.card.name} 的持续效果开始生效。`, cardLogMeta(card, { actor: owner.owner, type: "effect", relatedCardIds: relatedCardIds(found.card) }));
        playEpicAction("持续生效", "guard");
      }
    }
    if (event.type === "CONTINUOUS_EFFECT_RELEASED") {
      const source = findRuntimeCard(event.sourceCardId);
      const target = findRuntimeCard(event.targetCardId);
      const sourceName = source?.card?.name || "持续卡";
      const targetText = target?.card?.name ? `，${target.card.name} 的持续修正已解除` : "";
      const lostTargetAndSentToGrave = event.reason === "target-left-zone" && events.some((candidate) =>
        candidate.type === "CARD_DESTROYED" &&
        candidate.cardId === event.sourceCardId &&
        candidate.reason === "continuous-target-left-zone"
      );
      if (target?.card) {
        result.effectTarget = target.card;
        result.targetOwner = target.owner;
      }
      const message = lostTargetAndSentToGrave
        ? `${sourceName} 因 ${target?.card?.name || "目标"} 离开怪兽区而失去目标，持续效果解除并送入墓地。`
        : `${sourceName} 的持续效果失效${targetText}。`;
      addLog(message, {
        actor: owner.owner,
        type: "effect",
        public: true,
        cardId: source?.card?.id || card.id,
        relatedCardIds: relatedCardIds(target?.card)
      });
      playEpicAction("持续失效", "draw");
    }
    if (
      event.type === "CARD_DESTROYED"
      && event.cardId !== runtimeCardId(card)
      && event.reason !== "continuous-target-left-zone"
      && shouldLogGenericDestroyedEvent(card)
    ) {
      const destroyed = findRuntimeCard(event.cardId);
      const destroyedName = destroyed?.card?.name || "目标卡";
      result.effectTarget = destroyed?.card || result.effectTarget;
      result.targetOwner = destroyed?.owner || result.targetOwner;
      addLog(`${card.name} 破坏了 ${destroyedName}。`, cardLogMeta(card, { actor: owner.owner, type: "effect", relatedCardIds: relatedCardIds(destroyed?.card) }));
    }
    if (event.type === "CARD_DESTRUCTION_PREVENTED") {
      const protectedCard = findRuntimeCard(event.cardId);
      const protectedName = protectedCard?.card?.name || "目标卡";
      result.effectTarget = protectedCard?.card || result.effectTarget;
      result.targetOwner = protectedCard?.owner || result.targetOwner;
      addLog(`${protectedName} 的神格守护抵消了 ${card.name} 的破坏。`, {
        actor: owner.owner,
        type: "effect",
        public: true,
        cardId: protectedCard?.card?.id || card.id,
        relatedCardIds: relatedCardIds(card)
      });
      playEpicAction("神格守护", "guard");
      if (protectedCard?.card) {
        const ownerPanel = panelElement(protectedCard.owner);
        const protectedIndex = state[protectedCard.owner]?.field?.indexOf(protectedCard.card) ?? -1;
        playGuardShield(fieldElement(protectedCard.owner, protectedIndex) || ownerPanel);
      }
    }
    if (event.type === "MONSTER_READIED") {
      const found = findRuntimeCard(event.cardId);
      if (!found) return;
      result.effectTarget = found.card;
      result.targetOwner = found.owner;
      addLog(`${found.card.name} 因「${card.name}」重新进入可攻击状态。`, {
        actor: owner.owner,
        type: "effect",
        public: true,
        cardId: found.card.id,
        relatedCardIds: relatedCardIds(card)
      });
      playEpicAction("再攻", "attack");
    }
    if (event.type === "ABILITY_GRANTED" && event.ability === "directAttack") {
      const target = owner.field.find((item) => item && !item.used && item.mode !== "defense") || strongestMonster(owner);
      result.effectTarget = target;
      result.targetOwner = owner.owner;
      addLog(`${duelistLabel(owner)}获得 ${event.uses || 1} 次直接攻击许可。`);
      playEpicAction("直击许可", "attack");
    }
    if (event.type === "ABILITY_GRANTED" && event.ability === "extraSummon") {
      result.targetOwner = owner.owner;
      addLog(`${duelistLabel(owner)}本回合获得 ${event.uses || 1} 次额外通常召唤。`);
      playEpicAction("额外召唤", "draw");
    }
    if (event.type === "ABILITY_GRANTED" && event.ability === "attackReset") {
      const target = findRuntimeCard(event.targetCardId);
      const totalUses = (owner.attackResetEntries || [])
        .filter((entry) => entry.targetCardId === event.targetCardId)
        .reduce((total, entry) => total + Number(entry.uses || 0), 0);
      result.effectTarget = target?.card || result.effectTarget;
      result.targetOwner = target?.owner || owner.owner;
      addLog(`${target?.card?.name || duelistLabel(owner)}因「${card.name}」获得 ${event.uses || 1} 次追加攻击机会（当前 ${totalUses || event.uses || 1} 次）。`, cardLogMeta(card, {
        actor: owner.owner,
        type: "effect",
        relatedCardIds: relatedCardIds(target?.card)
      }));
      playEpicAction("攻击重置", "attack");
    }
  });
  if (card.effect === "fireWindCombo" && statModifiedCount > 0) {
    playEpicAction("炎岚", "attack");
    addLog(`${card.name} 造成 ${totalDamageDealt} 点伤害，并强化我方全体怪兽。`, cardLogMeta(card, { actor: owner.owner, type: "effect" }));
  }
  return result;
}

function validateSpell(owner, rival, card, handIndex) {
  if (!card || card.type !== "spell") return { ok: false, reason: "请选择魔法卡。" };
  const effect = spellEffects[card.effect];
  if (!effect) return { ok: false, reason: "这个魔法效果还没有实现。" };
  const fusionOptions = fusionDefinitions(card);
  if (fusionOptions.length > 0) {
    const checks = fusionOptions.map((option) => explainFusionSummonFromUiState(
      state,
      owner.owner,
      rival.owner,
      handIndex,
      { fusionResultTemplateId: option.resultId }
    ));
    const legalOption = checks.find((entry) => entry.ok);
    return legalOption || { ok: false, reason: checks[0]?.reason || "当前不能进行融合召唤。" };
  }
  const engineLegality = explainActivateSpellFromUiState(state, owner.owner, rival.owner, handIndex);
  return engineLegality;
}

function spellCaption(card) {
  if (spellEffects[card.effect]?.caption) return spellEffects[card.effect].caption;
  return card.text || "魔法发动";
}

function trapCandidates(owner, eventName, context) {
  const committedTrapIds = new Set((currentEngineMachine()?.chain || []).map((link) => link.cardId).filter(Boolean));
  return owner.traps
    .map((card, index) => ({ card, index }))
    .filter(({ card }) => card && !committedTrapIds.has(runtimeCardId(card)))
    .filter(({ card }) => trapCanResolve(card, eventName, { owner, context }));
}

async function chooseTrapIndex(owner, rival, eventName, context) {
  const candidates = trapCandidates(owner, eventName, context);
  if (candidates.length === 0) return { trapIndex: -1, candidates, declined: false };
  if (owner.owner !== "player") {
    const action = chooseAiTrapResponseAction({ candidates, owner, rival, aiStyle: state.aiStyle, eventName, context });
    return { trapIndex: action?.trapIndex ?? -1, candidates, declined: false };
  }
  const choice = await promptTrapChoice(candidates, eventName, { owner, rival, context });
  return { ...choice, candidates, declined: choice.trapIndex < 0 };
}

function announceTrapActivation(owner, trap, chainIndex) {
  const chainLabel = chainIndex > 1 ? `连锁 ${chainIndex}` : "陷阱";
  playSound(`trap-${trap.trigger}`);
  animateAvatar(owner.owner, "cast");
  playCenterCardEffect(trap, chainIndex > 1 ? `陷阱连锁 ${chainIndex}` : "陷阱连锁发动");
  playEpicAction(chainLabel, "guard");
  const trapLog = addLog(`${chainLabel}：${owner.owner === "player" ? "你的" : "AI 的"}陷阱卡 ${trap.name} 触发。`, cardLogMeta(trap, { actor: owner.owner, type: "trap" }));
  playDuelistLine(owner.owner, lineFor(owner.owner, "trap", trap), false, "trap");
  return trapLog;
}

function redirectTrapContext(owner, trap, context = {}) {
  if (trap?.trigger !== "redirectAttack") return { ...context };
  const redirectTargetIndex = Number.isInteger(context.redirectTargetIndex)
    ? context.redirectTargetIndex
    : selectRedirectTarget(owner.field, context.targetIndex);
  const redirectTarget = owner.field[redirectTargetIndex];
  if (!redirectTarget) return { ...context };
  return {
    ...context,
    redirectTargetIndex,
    targetCardId: runtimeCardId(redirectTarget)
  };
}

function queueTrapChainLink(owner, rival, eventName, context, trapIndex, chainIndex) {
  const trap = owner.traps[trapIndex];
  if (!trap) return null;
  const trapSource = trapElement(owner.owner, trapIndex) || panelElement(owner.owner);
  const trapContext = redirectTrapContext(owner, trap, context);
  try {
    const events = dispatchQueueTrapResponseFromUiState(state, owner.owner, rival.owner, trapIndex, {
      ...trapContext,
      targetEffectId: trapContext.targetEffectId || `${trap.uid || trap.id}:${eventName}`
    });
    const revealEntry = announceTrapActivation(owner, trap, chainIndex);
    return { owner, rival, eventName, context: { ...trapContext }, trap, trapIndex, trapSource, chainIndex, events, revealEntry };
  } catch (error) {
    cue(error.message || "陷阱卡加入连锁失败。");
    state.ruleCheckIssue = error.message || "Trap chain queue failed.";
    addLog(`规则引擎拒绝陷阱连锁：${state.ruleCheckIssue}`);
    console.error(error);
    return null;
  }
}

function eventsForTrap(events, trap) {
  const cardId = runtimeCardId(trap);
  return events.filter((event) =>
    event.sourceCardId === cardId ||
    event.cardId === cardId ||
    (event.type === "EFFECT_NEGATED" && event.sourceCardId === cardId)
  );
}

function attackContextCard(rival, context = {}, event = null) {
  return findRuntimeCard(event?.cardId)?.card ||
    findRuntimeCard(context.attackerCardId)?.card ||
    rival.field?.[context.attackerIndex] ||
    context.attacker ||
    null;
}

async function resolveEngineTrapChain(owner, rival, eventName, context, trapIndex) {
  const runId = duelRunId;
  const cancelled = () => ({ cancelled: true, blocked: false, consumesAttack: false, activated: 0 });
  const links = [];
  const firstLink = queueTrapChainLink(owner, rival, eventName, context, trapIndex, 1);
  if (!firstLink) return { cancelled: false, blocked: false, consumesAttack: false, activated: 0 };
  links.push(firstLink);

  let priorityHolder = owner;
  let responder = rival;
  let sourceTrap = firstLink.trap;
  let resolutionPlayerId = owner.owner;

  for (let chainIndex = 2; chainIndex <= 8; chainIndex += 1) {
    try {
      dispatchPassResponsePriorityFromUiState(state, priorityHolder.owner, responder.owner);
    } catch (error) {
      cue(error.message || "连锁响应权转移失败。");
      console.error(error);
      break;
    }
    resolutionPlayerId = responder.owner;
    const chainContext = {
      ...context,
      engineResponse: true,
      sourceTrap,
      targetEffectId: runtimeCardId(sourceTrap)
    };
    const choice = await chooseTrapIndex(responder, priorityHolder, "chain", chainContext);
    if (runId !== duelRunId) return cancelled();
    if (choice.trapIndex < 0) {
      if (choice.declined) {
        addLog(choice.skippedName ? `你没有发动 ${choice.skippedName}。` : "你没有追加陷阱连锁。");
      }
      break;
    }
    if (responder.owner === "ai") {
      addLog(`AI 检测到 ${sourceTrap.name}，准备追加陷阱连锁。`, cardLogMeta(sourceTrap, { actor: "ai", type: "chain-check" }));
      await sleep(620);
      if (runId !== duelRunId) return cancelled();
    }
    const nextLink = queueTrapChainLink(responder, priorityHolder, "chain", chainContext, choice.trapIndex, chainIndex);
    if (!nextLink) break;
    links.push(nextLink);
    sourceTrap = nextLink.trap;
    const previousHolder = priorityHolder;
    priorityHolder = responder;
    responder = previousHolder;
    resolutionPlayerId = priorityHolder.owner;
  }

  let resolutionEvents = [];
  try {
    resolutionEvents = dispatchResolveChainFromUiState(state, resolutionPlayerId);
  } catch (error) {
    cue(error.message || "陷阱连锁结算失败。");
    console.error(error);
    return { cancelled: false, blocked: false, consumesAttack: false, activated: links.length };
  }

  let originalOutcome = { cancelled: false, blocked: false, consumesAttack: false };
  for (const link of links.slice().reverse()) {
    await sleep(320);
    if (runId !== duelRunId) return cancelled();
    if (link.owner.owner === "ai") {
      if (!await waitForAiReveal({ ...link.revealEntry, revealKind: "trap", events: eventsForTrap(resolutionEvents, link.trap), allowAfterGameOver: true })) {
        return { cancelled: true, blocked: false, consumesAttack: false, activated: links.length };
      }
    }
    const outcome = resolveTrapCard(
      link.owner,
      link.rival,
      link.eventName,
      link.context,
      link.trapIndex,
      link.chainIndex,
      {
        trap: link.trap,
        trapSource: link.trapSource,
        events: eventsForTrap(resolutionEvents, link.trap),
        announced: true
      }
    );
    if (link === firstLink) originalOutcome = outcome;
  }

  playScenarioStoryBeats();
  return { ...originalOutcome, activated: links.length, resolved: true };
}

function clearAttackResponseNotice() {
  window.clearTimeout(attackResponseNoticeTimer);
  attackResponseNoticeTimer = null;
  els.attackResponseNotice.hidden = true;
  els.attackResponseNotice.textContent = "";
}

async function presentAttackResponseNotice(text, cancelled = false) {
  clearAttackResponseNotice();
  els.attackResponseNotice.hidden = false;
  els.attackResponseNotice.textContent = `${text} · ${cancelled ? "攻击取消" : "攻击继续"}`;
  if (cancelled) {
    attackResponseNoticeTimer = window.setTimeout(clearAttackResponseNotice, 1500);
    return;
  }
  // Give the response result a readable beat before the existing attack animation.
  await sleep(600);
}

async function triggerTrap(owner, rival, eventName, context) {
  const result = { cancelled: false, blocked: false, consumesAttack: false, activated: 0 };
  if (state.gameOver) return result;
  const runId = duelRunId;
  const engineResponse = Boolean(context?.engineResponse);
  const choice = await chooseTrapIndex(owner, rival, eventName, context);
  if (runId !== duelRunId) return result;
  const showAttackResponse = shortLandscapeViewport.matches && owner.owner === "player" &&
    (eventName === "attack" || eventName === "direct");
  if (!choice) {
    state.ruleCheckIssue = "Trap response choice did not resolve.";
    addLog(`规则引擎拒绝陷阱响应：${state.ruleCheckIssue}`);
    return result;
  }
  if (choice.trapIndex < 0) {
    if (choice.declined) {
      addLog(choice.skippedName ? `你没有发动 ${choice.skippedName}。` : "你没有发动陷阱。");
    }
    if (engineResponse && !closeTrapResponseWindow(owner.owner, choice.declined ? "declined" : "no-legal-trap")) {
      result.cancelled = true;
    }
    if (showAttackResponse && choice.declined && !result.cancelled) {
      await presentAttackResponseNotice("已放弃响应");
    }
    return result;
  }

  const trap = owner.traps[choice.trapIndex];
  let outcome = { cancelled: false, blocked: false, consumesAttack: false };
  try {
    outcome = engineResponse
      ? await resolveEngineTrapChain(owner, rival, eventName, context, choice.trapIndex)
      : resolveTrapCard(owner, rival, eventName, context, choice.trapIndex, 1);
  } catch (error) {
    state.ruleCheckIssue = error.message || "Trap response failed.";
    addLog(`规则引擎拒绝陷阱响应：${state.ruleCheckIssue}`);
    cue(state.ruleCheckIssue);
    console.error(error);
    return result;
  }
  if (runId !== duelRunId) return result;
  result.activated = outcome.activated || 1;
  result.cancelled = Boolean(outcome.cancelled);
  result.blocked = Boolean(outcome.blocked);
  result.consumesAttack = Boolean(outcome.consumesAttack);
  checkGameOver();
  if (showAttackResponse && outcome.resolved && trap && !state.gameOver) {
    const effect = outcome.negated ? "效果被无效" : "效果已结算";
    await presentAttackResponseNotice(`${trap.name} · ${effect}`, result.cancelled);
  }
  return result;
}

function openTrapResponseWindow(playerId, options) {
  try {
    dispatchOpenResponseWindowFromUiState(state, playerId, options);
    return true;
  } catch (error) {
    cue(error.message || "陷阱响应窗口打开失败。");
    console.error(error);
    return false;
  }
}

function closeTrapResponseWindow(playerId, reason) {
  try {
    dispatchCloseResponseWindowFromUiState(state, playerId, reason);
    return true;
  } catch (error) {
    cue(error.message || "攻击响应窗口关闭失败。");
    console.error(error);
    return false;
  }
}

function updateTrapChoicePrompt() {
  if (!state.pendingTrapChoice) return;
  renderTrapResponsePanel({
    touchArena: touchArena.matches,
    document,
    elements: els,
    choice: state.pendingTrapChoice,
    traps: state.player.traps,
    chain: currentEngineMachine()?.chain || [],
    findCard: findRuntimeCard,
    activationText: trapActivationText,
    onSelect: (index) => interactWithPendingTrapChoice(index, {
      directActivate: directActivationTracker.register(`trap-response:${index}`)
    }),
    onActivate: (index) => interactWithPendingTrapChoice(index, { directActivate: true }),
    onCardClick: openCardDetail
  });
}

function closeTrapChoicePrompt() {
  els.chainModal.classList.remove("show");
  state.pendingTrapChoice = null;
  pendingTrapChoiceResolver = null;
  clearTrapResponsePanel(els);
}

function resolveTrapCard(owner, rival, eventName, context, trapIndex, chainIndex = 1, options = {}) {
  const trap = options.trap || owner.traps[trapIndex];
  if (!trap) return { cancelled: false, blocked: false };
  const trapSource = options.trapSource || trapElement(owner.owner, trapIndex) || panelElement(owner.owner);
  const trapContext = redirectTrapContext(owner, trap, context);
  let trapEvents = Array.isArray(options.events) ? options.events : [];
  if (!Array.isArray(options.events) && canDispatchTrapFromUiState(trap)) {
    try {
      const dispatchTrap = context.engineResponse
        ? dispatchTrapResponseFromUiState
        : dispatchActivateTrapFromUiState;
      trapEvents = dispatchTrap(state, owner.owner, rival.owner, trapIndex, {
        ...trapContext,
        targetEffectId: trapContext.targetEffectId || `${trap.uid || trap.id}:${eventName}`
      });
    } catch (error) {
      cue(error.message || "陷阱卡发动失败。");
      console.error(error);
      return { cancelled: false, blocked: false };
    }
  } else {
    if (!Array.isArray(options.events)) {
      reportMissingEngineEffect(trap, "trap");
      return { cancelled: false, blocked: false };
    }
  }
  if (!options.announced) announceTrapActivation(owner, trap, chainIndex);
  const skippedEvent = trapEvents.find((event) =>
    event.type === "EFFECT_SKIPPED" && event.cardId === runtimeCardId(trap) && event.reason === "negated"
  );
  if (skippedEvent) {
    playSound("guard");
    playEpicAction("连锁无效", "guard");
    const sentToGrave = trapEvents.some((event) =>
      event.type === "CARD_MOVED" &&
      event.cardId === runtimeCardId(trap) &&
      event.from?.zone === "spellTrapZone" &&
      event.to?.zone === "grave"
    );
    addLog(
      sentToGrave ? negatedActivatedTrapText(trap.name) : `${trap.name} 的效果被连锁无效。`,
      cardLogMeta(trap, { actor: owner.owner, type: "trap" })
    );
    speak(`${trap.name}，效果无效。`);
    return { cancelled: false, blocked: false, negated: true };
  }
  resolveEngineSpellFeedback(owner, rival, trap, trapEvents);

  if (trap.trigger === "chainNegate") {
    const sourceTrap = context.sourceTrap;
    playArrow(trapSource, panelElement(rival.owner), "trap", trap.name);
    playEpicAction("断链", "guard");
    addLog(`${trap.name} 无效了${sourceTrap?.name ? ` ${sourceTrap.name}` : "上一张陷阱"}的效果。`, cardLogMeta(trap, { actor: owner.owner, type: "trap", relatedCardIds: relatedCardIds(sourceTrap) }));
    speak(`${trap.name}，连锁无效。`);
    return { cancelled: false, blocked: false };
  }

  if (trap.trigger === "attackDestroy") {
    const attackerEl = fieldElement(rival.owner, context.attackerIndex) || panelElement(rival.owner);
    playArrow(trapSource, attackerEl, "trap", trap.name);
    const destroyedEvent = trapEvents.find((event) => event.type === "CARD_DESTROYED");
    const preventedEvent = trapEvents.find((event) => event.type === "CARD_DESTRUCTION_PREVENTED");
    const attacker = destroyedEvent ? findRuntimeCard(destroyedEvent.cardId)?.card : context.attacker;
    if (destroyedEvent && attacker) {
      playMonsterBurst(attackerEl);
      shakeScreen();
      playEpicAction("反制", "guard");
    }
    return { cancelled: Boolean(destroyedEvent && !preventedEvent), consumesAttack: trapConsumesAttack(trap.trigger) };
  }

  if (trap.trigger === "counterBoost") {
    const attackerEl = fieldElement(rival.owner, context.attackerIndex) || panelElement(rival.owner);
    const statEvent = trapEvents.find((event) => event.type === "STAT_MODIFIED");
    const target = statEvent ? findRuntimeCard(statEvent.cardId)?.card : weakestMonster(owner);
    const targetIndex = owner.field.indexOf(target);
    const targetEl = fieldElement(owner.owner, targetIndex) || panelElement(owner.owner);
    playArrow(trapSource, attackerEl, "trap", trap.name);
    if (target) {
      playGuardShield(targetEl);
    }
    playEpicAction("反击阵", "guard");
    addLog(`${trap.name} 取消了攻击，并强化了防线。攻击机会已消耗。`, cardLogMeta(trap, { actor: owner.owner, type: "trap" }));
    speak(`${trap.name} 取消攻击，强化怪兽。`);
    return { cancelled: true, consumesAttack: trapConsumesAttack(trap.trigger) };
  }

  if (trap.trigger === "attackShift") {
    const attackerEl = fieldElement(rival.owner, context.attackerIndex) || panelElement(rival.owner);
    const guardTarget = context.targetIndex >= 0
      ? fieldElement(owner.owner, context.targetIndex) || panelElement(owner.owner)
      : panelElement(owner.owner);
    playArrow(trapSource, attackerEl, "trap", trap.name);
    playGuardShield(guardTarget);
    playEpicAction("转移", "guard");
    addLog(`${trap.name} 转移了攻击，并回复 400 LP。攻击机会已消耗。`, cardLogMeta(trap, { actor: owner.owner, type: "trap" }));
    speak(`${trap.name} 转移攻击，生命回复。`);
    return { cancelled: true, blocked: true, consumesAttack: trapConsumesAttack(trap.trigger) };
  }

  if (trap.trigger === "attackNegate") {
    const attackerEl = fieldElement(rival.owner, context.attackerIndex) || panelElement(rival.owner);
    const targetEl = context.targetIndex >= 0
      ? fieldElement(owner.owner, context.targetIndex) || panelElement(owner.owner)
      : panelElement(owner.owner);
    playArrow(trapSource, attackerEl, "trap", trap.name);
    playGuardShield(targetEl);
    playEpicAction("无效", "guard");
    addLog(`${trap.name} 无效了本次攻击。攻击机会已消耗。`, cardLogMeta(trap, { actor: owner.owner, type: "trap" }));
    speak(`${trap.name} 无效攻击。`);
    return { cancelled: true, blocked: true, consumesAttack: trapConsumesAttack(trap.trigger) };
  }

  if (trap.trigger === "aceGuard") {
    const attackerEl = fieldElement(rival.owner, context.attackerIndex) || panelElement(rival.owner);
    const statEvent = trapEvents.find((event) => event.type === "STAT_MODIFIED" && event.amount > 0);
    const ace = statEvent ? findRuntimeCard(statEvent.cardId)?.card : strongestMonster(owner);
    const aceIndex = owner.field.indexOf(ace);
    const aceEl = aceIndex >= 0 ? fieldElement(owner.owner, aceIndex) || panelElement(owner.owner) : panelElement(owner.owner);
    playArrow(trapSource, attackerEl, "trap", trap.name);
    playGuardShield(aceEl);
    if (aceIndex >= 0) {
      playMonsterMotion(owner.owner, aceIndex, "stand");
    }
    playEpicAction("王牌守护", "guard");
    addLog(`${trap.name} 无效了本次攻击，并让 ${ace?.name || "王牌"} 攻击力提升 900。攻击机会已消耗。`, cardLogMeta(trap, { actor: owner.owner, type: "trap", relatedCardIds: relatedCardIds(ace) }));
    speak(`${trap.name}，守住王牌。`);
    return { cancelled: true, blocked: true, consumesAttack: trapConsumesAttack(trap.trigger) };
  }

  if (trap.trigger === "redirectAttack") {
    const redirectIndex = Number.isInteger(trapContext.redirectTargetIndex)
      ? trapContext.redirectTargetIndex
      : selectRedirectTarget(owner.field, context.targetIndex);
    const redirectTarget = owner.field[redirectIndex];
    const attackerEl = fieldElement(rival.owner, context.attackerIndex) || panelElement(rival.owner);
    const redirectEl = fieldElement(owner.owner, redirectIndex) || panelElement(owner.owner);
    const originalEl = context.targetIndex >= 0
      ? fieldElement(owner.owner, context.targetIndex) || panelElement(owner.owner)
      : panelElement(owner.owner);
    playArrow(trapSource, attackerEl, "trap", trap.name);
    playArrow(originalEl, redirectEl, "trap", "改目标");
    if (redirectTarget) {
      context.targetIndex = redirectIndex;
      trapContext.targetIndex = redirectIndex;
      playGuardShield(redirectEl);
      playMonsterMotion(owner.owner, redirectIndex, "stand");
      playEpicAction("换位", "guard");
      addLog(`${trap.name} 将攻击目标改为 ${redirectTarget.name}。`, cardLogMeta(trap, { actor: owner.owner, type: "trap", relatedCardIds: relatedCardIds(redirectTarget) }));
      speak(`${trap.name} 改变攻击目标。`);
    }
    return { cancelled: false, redirected: Boolean(redirectTarget), targetIndex: context.targetIndex };
  }

  if (trap.trigger === "weakenAttack") {
    const statEvent = trapEvents.find((event) => event.type === "STAT_MODIFIED");
    const attacker = attackContextCard(rival, context, statEvent);
    const attackerEl = fieldElement(rival.owner, context.attackerIndex) || panelElement(rival.owner);
    playArrow(trapSource, attackerEl, "trap", trap.name);
    if (attacker) {
      playGuardShield(attackerEl);
      playEpicAction("弱化", "guard");
      addLog(`${trap.name} 削弱了 ${attacker.name}，攻击继续结算。`, cardLogMeta(trap, { actor: owner.owner, type: "trap", relatedCardIds: relatedCardIds(attacker) }));
      speak(`${trap.name} 削弱攻击怪兽，攻击继续。`);
    }
    return { cancelled: false };
  }

  if (trap.trigger === "soulParry") {
    const statEvent = trapEvents.find((event) => event.type === "STAT_MODIFIED");
    const attacker = attackContextCard(rival, context, statEvent);
    const attackerEl = fieldElement(rival.owner, context.attackerIndex) || panelElement(rival.owner);
    playArrow(trapSource, attackerEl, "trap", trap.name);
    playGuardShield(panelElement(owner.owner));
    if (attacker) {
      playEpicAction("格挡", "guard");
      addLog(`${trap.name} 削弱了 ${attacker.name}，并回复 300 LP。攻击继续结算。`, cardLogMeta(trap, { actor: owner.owner, type: "trap", relatedCardIds: relatedCardIds(attacker) }));
      speak(`${trap.name} 格挡攻击，生命回复。`);
    }
    return { cancelled: false };
  }

  if (trap.trigger === "directShield") {
    const guardTarget = panelElement(owner.owner);
    playArrow(trapSource, guardTarget, "trap", trap.name);
    playSound("guard");
    playGuardShield(guardTarget);
    playEpicAction("防御", "guard");
    addLog(`${trap.name} 让直接攻击伤害变为 0。`, cardLogMeta(trap, { actor: owner.owner, type: "trap" }));
    return { cancelled: true, blocked: true, consumesAttack: trapConsumesAttack(trap.trigger) };
  }

  if (trap.trigger === "directRebound") {
    const attackerEl = fieldElement(rival.owner, context.attackerIndex) || panelElement(rival.owner);
    const guardTarget = panelElement(owner.owner);
    playArrow(trapSource, attackerEl, "trap", trap.name);
    playSound("guard");
    playGuardShield(guardTarget);
    animateAvatar(rival.owner, "hit");
    shakeScreen();
    playEpicAction("反弹", "guard");
    addLog(`${trap.name} 让直接攻击伤害变为 0，并反弹 500 点伤害。`, cardLogMeta(trap, { actor: owner.owner, type: "trap" }));
    speak(`${trap.name} 反弹了直接攻击。`);
    return { cancelled: true, blocked: true, consumesAttack: trapConsumesAttack(trap.trigger) };
  }

  if (trap.trigger === "summonBurn") {
    playArrow(trapSource, panelElement(rival.owner), "trap", trap.name);
    animateAvatar(rival.owner, "hit");
    shakeScreen();
    playEpicAction("灼烧", "attack");
    addLog(`${trap.name} 对召唤者造成 400 点伤害。`, cardLogMeta(trap, { actor: owner.owner, type: "trap" }));
  }

  return { cancelled: false };
}

function playBattleDamageFeedback(events, duelist) {
  const battleDamage = battleDamageAmount(events, { playerId: duelist.owner });
  if (battleDamage > 0) {
    playSound("damage");
    playLifeDelta(duelist.owner, -battleDamage);
  }
  return battleDamage;
}

async function resolveAfterAttackBattleFeedback(owner, attacker, events) {
  const runId = duelRunId;
  const attackerId = runtimeCardId(attacker);
  if (!attackerId) return;
  const destroyedBackrow = events
    .filter((event) => event.type === "CARD_DESTROYED" && event.sourceCardId === attackerId)
    .map((event) => ({ event, found: findRuntimeCard(event.cardId) }))
    .filter(({ found }) => found?.card && ["spell", "trap"].includes(found.card.type));
  const lostBackrow = events
    .filter((event) =>
      event.type === "EFFECT_SKIPPED"
      && event.sourceCardId === attackerId
      && event.reason === "locked-target-left-zone"
    )
    .map((event) => {
      const target = findRuntimeCard(event.targetCardId);
      const targetInPublicZone = target?.owner === "player"
        || target?.card?.type === "spell"
        || state.ai.grave.some((card) => runtimeCardId(card) === event.targetCardId);
      return {
        event,
        target,
        targetInPublicZone,
        targetName: targetInPublicZone && target?.card
          ? target.card.name
          : `魔陷区 ${(Number(event.targetIndex) || 0) + 1} 的盖牌`
      };
    });
  const {
    damageEvent: afterAttackDamageEvent,
    growEvent
  } = findAfterAttackDamageAndGrowthEvents(events, {
    attackerId,
    effectId: attacker.afterAttack
  });
  const publicEffectSummary = lostBackrow[0]
    ? afterAttackLockedTargetLostText(attacker.name, lostBackrow[0].targetName)
    : destroyedBackrow[0]
      ? afterAttackBackrowDestroyedText(attacker.name, destroyedBackrow[0].found.card.name)
      : growEvent && afterAttackDamageEvent
        ? afterAttackDamageAndGrowthText(attacker.name, afterAttackDamageEvent.amount, growEvent.amount)
        : "";
  const resolvedAfterAttackEffect = events.some((event) =>
    event.type === "AFTER_ATTACK_EFFECT_RESOLVED"
    && event.cardId === attackerId
    && event.effectId === attacker.afterAttack
  );
  const hasPublicEffect = resolvedAfterAttackEffect || lostBackrow.length > 0;
  const hasBlockingReveal = owner.owner === "ai" && hasPublicEffect;
  if (hasBlockingReveal) {
    combatHudDamageStage.begin(afterAttackDamageEvent);
    renderCurrentCombatHud();
    try {
      if (!await waitForAiReveal({
        actor: "ai",
        public: true,
        cardId: attacker.id,
        type: "effect",
        revealKind: "monster-effect",
        message: `${attacker.name} 的效果触发。`,
        summary: publicEffectSummary || undefined,
        events: [afterAttackDamageEvent, growEvent].filter(Boolean),
        allowAfterGameOver: true
      })) return;
    } finally {
      if (runId === duelRunId) {
        combatHudDamageStage.end(afterAttackDamageEvent);
        renderCurrentCombatHud();
      }
    }
  } else {
    combatHudDamageStage.end(afterAttackDamageEvent);
    renderCurrentCombatHud();
  }
  if (events.some((event) =>
    event.type === "ABILITY_SPENT" &&
    event.playerId === owner.owner &&
    event.ability === "directAttack"
  )) {
    addLog(`${duelistLabel(owner)}消耗 1 次直接攻击许可。`);
  }
  destroyedBackrow.forEach(({ found }) => {
    playEpicAction("后场破坏", "attack", 900);
    addLog(
      afterAttackBackrowDestroyedText(attacker.name, found.card.name),
      cardLogMeta(attacker, {
        actor: owner.owner,
        type: "effect",
        relatedCardIds: relatedCardIds(found.card)
      })
    );
  });
  lostBackrow
    .forEach(({ target, targetInPublicZone, targetName }) => {
      addLog(
        afterAttackLockedTargetLostText(attacker.name, targetName),
        cardLogMeta(attacker, {
          actor: owner.owner,
          type: "effect",
          relatedCardIds: targetInPublicZone ? relatedCardIds(target?.card) : []
        })
      );
    });
  events
    .filter((event) =>
      event.type === "CONTINUOUS_EFFECT_RELEASED" &&
      event.reason === "target-left-zone" &&
      events.some((candidate) =>
        candidate.type === "CARD_DESTROYED" &&
        candidate.cardId === event.sourceCardId &&
        candidate.reason === "continuous-target-left-zone"
      )
    )
    .forEach((event) => {
      const source = findRuntimeCard(event.sourceCardId);
      const target = findRuntimeCard(event.targetCardId);
      addLog(`${source?.card?.name || "持续卡"} 因 ${target?.card?.name || "目标"} 离开怪兽区而失去目标，送入墓地。`, {
        actor: source?.owner || owner.owner,
        type: "effect",
        public: true,
        cardId: source?.card?.id || null,
        relatedCardIds: relatedCardIds(target?.card)
      });
    });
  if (growEvent) {
    addLog(
      afterAttackDamageEvent
        ? afterAttackDamageAndGrowthText(attacker.name, afterAttackDamageEvent.amount, growEvent.amount)
        : `${attacker.name} 吞噬影子，攻击力提升 ${growEvent.amount}。`,
      cardLogMeta(attacker, { actor: owner.owner, type: "effect" })
    );
  }
  const wearEvent = events.find((event) => event.type === "BATTLE_WEAR_APPLIED");
  if (wearEvent) {
    const found = findRuntimeCard(wearEvent.cardId);
    if (found?.card) {
      playEpicAction("损耗", "guard", 900);
      addLog(`${found.card.name} 承受冲击产生 ${wearEvent.amount} 点战斗损耗，攻击力和守备力下降。`, { actor: found.owner, type: "battle", public: true, cardId: found.card.id });
      speak(`${found.card.name} 承受冲击，战斗力下降。`);
    }
  }
  const drawEvent = events.find((event) => event.type === "CARDS_DRAWN" && event.sourceCardId === attackerId);
  if (drawEvent?.count > 0) {
    const drawn = (drawEvent.cardIds || []).map((cardId) => findRuntimeCard(cardId)?.card).filter(Boolean);
    playDrawSequence(owner.owner, drawn);
    playEpicAction("追风", "draw");
    addLog(`${attacker.name} 追风突袭，攻击后抽 ${drawEvent.count} 张卡。`);
    speak(`${attacker.name} 的追风效果发动，抽一张卡。`);
  }
}

function declareAttackWithEngine(owner, rival, attackerIndex, targetIndex, options = {}) {
  try {
    return dispatchDeclareAttackFromUiState(
      state,
      owner.owner,
      rival.owner,
      attackerIndex,
      targetIndex,
      options
    );
  } catch (error) {
    cue(error.message || "攻击宣言失败。");
    console.error(error);
    return null;
  }
}

function resolveBattleWithEngine(owner, rival, attackerIndex, targetIndex, options = {}) {
  try {
    return dispatchResolveBattleFromUiState(state, owner.owner, rival.owner, attackerIndex, targetIndex, options);
  } catch (error) {
    cue(error.message || "战斗结算失败。");
    console.error(error);
    return null;
  }
}

function pendingAttackTargetIndex(rival, fallbackIndex) {
  const pending = currentEngineMachine()?.pendingAttack;
  if (!pending || pending.direct) return fallbackIndex;
  if (pending.rivalId !== rival.owner || !pending.targetCardId) return fallbackIndex;
  const targetIndex = rival.field.findIndex((card) => runtimeCardId(card) === pending.targetCardId);
  return targetIndex >= 0 ? targetIndex : fallbackIndex;
}

function consumeCancelledAttackWithEngine(owner, attacker, options = {}) {
  try {
    if (!currentEngineMachine()?.pendingAttack) {
      return true;
    }
    const events = dispatchCancelAttackFromUiState(state, owner.owner, {
      declarationEventId: options.declarationEventId,
      consumeAttack: Boolean(options.consumeAttack),
      reason: options.reason || "trap-canceled"
    });
    playAttackResetFeedback(owner, attacker, events);
    return true;
  } catch (error) {
    cue(error.message || "攻击取消结算失败。");
    console.error(error);
    return false;
  }
}

function playAttackResetFeedback(owner, attacker, events = []) {
  const spent = events.find((event) =>
    event.type === "ABILITY_SPENT"
    && event.ability === "attackReset"
    && (event.targetCardId || event.cardId) === runtimeCardId(attacker)
  );
  if (!spent || !events.some((event) => event.type === "MONSTER_READIED" && event.cardId === runtimeCardId(attacker))) {
    return false;
  }
  const source = findRuntimeCard(spent.sourceCardId)?.card;
  const remaining = (owner.attackResetEntries || [])
    .filter((entry) => entry.targetCardId === runtimeCardId(attacker))
    .reduce((total, entry) => total + Number(entry.uses || 0), 0);
  const sourceText = source?.name ? `来自「${source.name}」的` : "";
  playEpicAction("再攻", "attack");
  addLog(`${attacker.name} 消耗${sourceText}追加攻击机会，再次进入可攻击状态${remaining > 0 ? `（还剩 ${remaining} 次）` : ""}。`, {
    actor: owner.owner,
    type: "effect",
    public: true,
    cardId: attacker.id,
    relatedCardIds: relatedCardIds(source)
  });
  speak(`${attacker.name} 攻击重置，可以再次攻击。`, false, owner.owner);
  return true;
}

async function attack(owner, rival, attackerIndex, targetIndex, options = {}) {
  const runId = duelRunId;
  state.ruleCheckIssue = null;
  const attacker = owner.field[attackerIndex];
  if (!attacker || attacker.used) return;
  let afterAttackTargetCardId = options.afterAttackTargetCardId || null;
  if (!afterAttackTargetCardId && owner.owner === "ai") {
    const counterPlan = currentBossCounterPlan();
    const supportTargetIndex = chooseAiAfterAttackSupportTarget({
      attacker,
      traps: rival.traps,
      preferredCardUid: counterPlan?.id === "guard-backrow" ? counterPlan.targetCardId : ""
    });
    if (supportTargetIndex >= 0) {
      afterAttackTargetCardId = runtimeCardId(rival.traps[supportTargetIndex]);
    }
  }
  const attackOptions = { afterAttackTargetCardId };
  const engineLegality = explainDeclareAttackFromUiState(
    state,
    owner.owner,
    rival.owner,
    attackerIndex,
    targetIndex,
    attackOptions
  );
  if (!engineLegality.ok) {
    if (owner.owner === "player") {
      cue(engineLegality.reason);
    }
    addLog(`${duelistLabel(owner)}的攻击被引擎拦截：${engineLegality.reason}`);
    return false;
  }
  const impactBefore = attackImpactSnapshot(owner, rival);
  const attackContext = { attackerIndex, targetIndex, engineResponse: true };
  const declarationEvents = declareAttackWithEngine(
    owner,
    rival,
    attackerIndex,
    targetIndex,
    attackOptions
  );
  if (!declarationEvents) return false;
  clearAttackResponseNotice();
  const attackEvent = declarationEvents.find((event) => event.type === "ATTACK_DECLARED");
  if (attackEvent) {
    attackContext.targetEffectId = attackEvent.id;
    attackContext.attackerCardId = attackEvent.attackerCardId;
  }
  const afterAttackLock = declarationEvents.find((event) => event.type === "AFTER_ATTACK_TARGET_LOCKED");
  if (afterAttackLock) {
    const locked = findRuntimeCard(afterAttackLock.targetCardId);
    const targetIsPublic = locked?.owner === "player" || locked?.card?.type === "spell";
    const targetLabel = targetIsPublic && locked?.card
      ? `「${locked.card.name}」`
      : `对手魔陷区 ${(Number(afterAttackLock.targetIndex) || 0) + 1} 的盖牌`;
    addLog(
      `${attacker.name} 在攻击宣言时选择并锁定了${targetLabel}；攻击后只处理该目标。`,
      cardLogMeta(attacker, {
        actor: owner.owner,
        type: "effect",
        relatedCardIds: targetIsPublic ? relatedCardIds(locked?.card) : []
      })
    );
  }
  const hasAttackTrapResponse = trapCandidates(rival, "attack", attackContext).length > 0;
  let trapResult = { cancelled: false, blocked: false, consumesAttack: false, activated: 0 };
  if (hasAttackTrapResponse) {
    trapResult = await triggerTrap(rival, owner, "attack", attackContext);
  } else if (!closeTrapResponseWindow(rival.owner, "no-legal-trap")) {
    trapResult.cancelled = true;
  }
  if (runId !== duelRunId) return false;
  if (trapResult.cancelled) {
    if (!consumeCancelledAttackWithEngine(owner, attacker, {
      declarationEventId: attackContext.targetEffectId,
      consumeAttack: trapResult.consumesAttack,
      reason: "attack-trap"
    })) return false;
    checkGameOver();
    return assertAttackImpact(owner, rival, impactBefore, `${attacker.name} 的攻击`);
  }
  const resolvedTargetIndex = pendingAttackTargetIndex(rival, attackContext.targetIndex);
  attackContext.targetIndex = resolvedTargetIndex;
  const target = rival.field[resolvedTargetIndex];
  const fieldMode = fieldStrike.supported;
  // Finish every response window before starting an attack that can visibly land.
  if (!target) {
    if (!openTrapResponseWindow(rival.owner, {
      timing: "damageStep",
      resumeTiming: "damageStep",
      prompt: "direct",
      triggerEventId: attackContext.targetEffectId,
      context: {
        attackerPlayerId: owner.owner,
        attackerCardId: runtimeCardId(attacker),
        targetPlayerId: rival.owner,
        direct: true
      }
    })) return false;
    const defenseResult = await triggerTrap(rival, owner, "direct", {
      attackerIndex,
      targetIndex: resolvedTargetIndex,
      targetEffectId: attackContext.targetEffectId,
      engineResponse: true
    });
    if (runId !== duelRunId) return false;
    if (defenseResult.cancelled) {
      if (!consumeCancelledAttackWithEngine(owner, attacker, {
        declarationEventId: attackContext.targetEffectId,
        consumeAttack: defenseResult.consumesAttack,
        reason: "direct-trap"
      })) return false;
      checkGameOver();
      return assertAttackImpact(owner, rival, impactBefore, `${attacker.name} 的直接攻击`);
    }
  }

  // Response UI can rebuild the board. Measure the live cards after it closes.
  const fromEl = fieldElement(owner.owner, attackerIndex);
  const toEl = fieldElement(rival.owner, resolvedTargetIndex) || panelElement(rival.owner);
  const outcome = target ? describeBattleOutcome(attacker, target, owner, rival) : null;
  let battleEvents = [];
  const commitImpact = () => {
    if (runId !== duelRunId) return null;
    clearAttackResponseNotice();
    battleEvents = resolveBattleWithEngine(owner, rival, attackerIndex, resolvedTargetIndex, {
      declarationEventId: attackContext.targetEffectId
    });
    if (!battleEvents) return null;
    if (!target) {
      playSound("attack-impact");
      if (!fieldMode) playImpactExplosion(toEl);
      const dealt = playBattleDamageFeedback(battleEvents, rival);
      playSound("attack-direct");
      animateAvatar(rival.owner, "hit");
      if (!fieldMode) playDuelistImpact(rival.owner, toEl);
      if (!fieldMode) shakeScreen();
      if (!fieldMode) playEpicAction("直击", "attack");
      if (!fieldMode) playArrow(fromEl, toEl, "attack", "直接攻击");
      addLog(`${attacker.name} 直接攻击，造成 ${dealt} 点伤害。`, cardLogMeta(attacker, { actor: owner.owner, type: "battle" }));
      playDuelistLine(owner.owner, lineFor(owner.owner, "direct", attacker), false, "direct");
      playDuelistLine(rival.owner, lineFor(rival.owner, "hit"), false, "hit");
    } else {
      playSound("attack-impact");
      if (!fieldMode) playImpactExplosion(toEl);
      if (outcome.diff > 0) {
        let dealt = 0;
        if (target.mode !== "defense" || outcome.rawDamage > 0) {
          dealt = playBattleDamageFeedback(battleEvents, rival);
          animateAvatar(rival.owner, "hit");
          if (!fieldMode) playMonsterMotion(rival.owner, resolvedTargetIndex, "hit");
        }
        if (target.mode === "defense") {
          playSound("guard");
          if (!fieldMode) playMonsterMotion(rival.owner, resolvedTargetIndex, "guard");
          if (!fieldMode) playMonsterCounterPhantom(target, toEl, fromEl);
          if (!fieldMode) playGuardShield(toEl);
          if (!fieldMode) playEpicAction("防御", "guard");
        }
        if (!fieldMode) playMonsterBurst(toEl);
        playSound("attack-break");
        if (!fieldMode) shakeScreen();
        if (!fieldMode) playEpicAction(outcome.kind === "pierceDefense" ? "神格贯穿" : target.mode === "defense" ? "破防" : "击破", "attack");
        if (!fieldMode) playArrow(fromEl, toEl, "attack", "攻击");
        addLog(battleLogText(attacker, target, outcome, dealt), cardLogMeta(attacker, { actor: owner.owner, type: "battle", relatedCardIds: relatedCardIds(target) }));
        speak(`${attacker.name} 击破目标。`);
        playDuelistLine(owner.owner, lineFor(owner.owner, "break"), false, "break");
      } else if (outcome.diff < 0) {
        const dealt = playBattleDamageFeedback(battleEvents, owner);
        playSound("damage");
        animateAvatar(owner.owner, "hit");
        if (!fieldMode) playMonsterMotion(owner.owner, attackerIndex, "hit");
        if (!fieldMode) shakeScreen();
        if (outcome.destroysAttacker) {
          if (!fieldMode) playMonsterBurst(fromEl);
          if (!fieldMode) playEpicAction("反击", "attack");
        } else {
          playSound("guard");
          if (!fieldMode) playMonsterMotion(rival.owner, resolvedTargetIndex, "guard");
          if (!fieldMode) playGuardShield(toEl);
          if (!fieldMode) playEpicAction("守备反击", "guard");
        }
        if (!fieldMode) playArrow(toEl, fromEl, "attack", "反击");
        addLog(battleLogText(attacker, target, outcome, dealt), cardLogMeta(attacker, { actor: owner.owner, type: "battle", relatedCardIds: relatedCardIds(target) }));
        speak(outcome.destroysAttacker
          ? `${attacker.name} 攻击失败，被反击破坏。`
          : `${attacker.name} 攻击受阻，承受反击伤害。`);
        playDuelistLine(owner.owner, lineFor(owner.owner, "hit"), false, "hit");
      } else if (outcome.kind === "guardHold") {
        playSound("guard");
        if (!fieldMode) playMonsterMotion(rival.owner, resolvedTargetIndex, "guard");
        if (!fieldMode) playMonsterCounterPhantom(target, toEl, fromEl);
        if (!fieldMode) playGuardShield(toEl);
        if (!fieldMode) playEpicAction("防御", "guard");
        if (!fieldMode) playArrow(fromEl, toEl, "attack", "防御");
        addLog(battleLogText(attacker, target, outcome), cardLogMeta(attacker, { actor: owner.owner, type: "battle", relatedCardIds: relatedCardIds(target) }));
        speak(`${target.name} 挡下了攻击。`);
      } else {
        if (!fieldMode) playMonsterBurst(fromEl);
        if (!fieldMode) playMonsterBurst(toEl);
        playSound("attack-clash");
        if (!fieldMode) shakeScreen();
        if (!fieldMode) playEpicAction("相杀", "attack");
        animateAvatar(owner.owner, "hit");
        animateAvatar(rival.owner, "hit");
        if (!fieldMode) playMonsterMotion(owner.owner, attackerIndex, "hit");
        if (!fieldMode) playMonsterMotion(rival.owner, resolvedTargetIndex, "hit");
        if (!fieldMode) playArrow(fromEl, toEl, "attack", "相杀");
        addLog(battleLogText(attacker, target, outcome), cardLogMeta(attacker, { actor: owner.owner, type: "battle", relatedCardIds: relatedCardIds(target) }));
        speak(`${attacker.name} 与 ${target.name} 同归于尽。`);
        playDuelistLine(owner.owner, lineFor(owner.owner, "clash"), false, "clash");
      }
    }
    if (fieldMode) {
      const { damageEvent } = findAfterAttackDamageAndGrowthEvents(battleEvents, {
        attackerId: runtimeCardId(attacker), effectId: attacker.afterAttack
      });
      combatHudDamageStage.begin(damageEvent);
      render();
    }
    return {
      ...battlePresentation({ attacker, target, owner: owner.owner, rival: rival.owner, events: battleEvents }),
      destroyed: { source: Boolean(outcome?.destroysAttacker), target: Boolean(outcome?.destroysTarget) }
    };
  };

  if (fieldMode) {
    clearBattlePreview({ preserveAttackIntent: true });
    renderBattlePreview();
    battleVfx.reset();
    playSound("attack-charge");
    playDuelistLine(owner.owner, lineFor(owner.owner, "attack", attacker), false, "attack");
    const strike = await fieldStrike.play({
      source: fromEl, target: toEl, attacker, defender: target, onImpact: commitImpact,
      resolveSource: () => fieldElement(owner.owner, attackerIndex),
      resolveTarget: () => fieldElement(rival.owner, resolvedTargetIndex) || panelElement(rival.owner)
    });
    if (strike.cancelled || runId !== duelRunId || !battleEvents?.length) return false;
  } else {
    if (attacker.stars >= 5) {
      playSound("ace");
      playAceStrike(attacker, owner.owner, target);
      await sleep(ATTACK_TIMING_MS.ace);
    }
    playSound("attack-charge");
    playAttackCloseup(attacker, target, owner.owner, rival.owner);
    playDuelistLine(owner.owner, lineFor(owner.owner, "attack", attacker), false, "attack");
    await sleep(ATTACK_TIMING_MS.declaration);
    playSound("attack");
    animateAvatar(owner.owner, "attack");
    playMonsterMotion(owner.owner, attackerIndex, "attack");
    playMonsterPhantom(attacker, fromEl, toEl);
    playSlashBurst(fromEl, toEl);
    playAttackCutIn(attacker, target, owner.owner, rival.owner);
    await sleep(ATTACK_TIMING_MS.impact);

    if (!commitImpact()) return false;
  }

  playAttackResetFeedback(owner, attacker, battleEvents);
  if (owner.owner === "ai") {
    const announced = await waitForAiReveal({
      actor: "ai",
      public: true,
      cardId: attacker.id,
      revealKind: "attack",
      type: "attack",
      events: aiAttackResolutionEvents(battleEvents),
      allowAfterGameOver: true
    });
    if (!announced || runId !== duelRunId) return false;
  }
  const afterAttackFeedback = resolveAfterAttackBattleFeedback(owner, attacker, battleEvents);
  if (owner.owner === "ai") {
    await afterAttackFeedback;
  }
  checkGameOver();
  return assertAttackImpact(owner, rival, impactBefore, `${attacker.name} 的攻击`);
}

function cardImpactSignature(card) {
  if (!card) return null;
  return {
    uid: card.uid,
    id: card.id,
    used: Boolean(card.used),
    attackLockReason: card.attackLockReason || null,
    changedMode: Boolean(card.changedMode),
    mode: card.mode || "attack",
    tempAtk: card.tempAtk || 0,
    tempDef: card.tempDef || 0,
    battleWear: card.battleWear || 0
  };
}

function duelistImpactSignature(duelist) {
  return {
    lp: duelist.lp,
    directAttacks: duelist.directAttacks || 0,
    attackResets: duelist.attackResets || 0,
    attackResetEntries: (duelist.attackResetEntries || []).map((entry) => ({ ...entry })),
    hand: duelist.hand.map((card) => card.uid),
    deck: duelist.deck.map((card) => card.uid),
    field: duelist.field.map(cardImpactSignature),
    traps: duelist.traps.map(cardImpactSignature),
    grave: duelist.grave.map((card) => card.uid)
  };
}

function attackImpactSnapshot(owner, rival) {
  return JSON.stringify({
    owner: duelistImpactSignature(owner),
    rival: duelistImpactSignature(rival)
  });
}

function assertAttackImpact(owner, rival, before, label) {
  const after = attackImpactSnapshot(owner, rival);
  if (before !== after || state.gameOver) return true;
  const message = `规则校验：${label}没有产生任何状态影响，已中断后续流程。`;
  state.ruleCheckIssue = message;
  addLog(message);
  cue("规则校验发现攻击没有结算影响，请查看疑点日志。");
  playSound("damage");
  console.error(message);
  return false;
}

function promptTrapChoice(candidates, eventName, details = {}) {
  const previousWindow = {
    actionWindow: state.actionWindow,
    actionWindowReason: state.actionWindowReason
  };
  clearAttackResponseNotice();
  clearPlayerIdleTimers();
  setActionWindow(ACTION_WINDOWS.response, { reason: `trap-choice:${eventName}` });
  state.pendingTrapChoice = createTrapResponse({
    eventName,
    details,
    candidates
  });
  updateTrapChoicePrompt();
  els.chainModal.classList.add("show");
  playSound("trap");
  speak(state.pendingTrapChoice.trapIndexes.length > 1 ? "请选择要发动的陷阱。" : `是否发动陷阱，${candidates[0].card.name}。`);
  render();
  resetPlayerIdleCountdown();
  return new Promise((resolve) => {
    pendingTrapChoiceResolver = (answer) => {
      const choice = state.pendingTrapChoice;
      const resolution = resolveTrapResponse(choice, answer, state.player.traps);
      if (!resolution.ok && resolution.reason === "missing-selection") {
        cue("先选择一张高亮的陷阱卡。");
        resetPlayerIdleCountdown();
        return;
      }
      if (!resolution.ok) {
        cue("选中的陷阱已不在场上，本次响应已取消。");
        addLog("陷阱响应失效：选中的陷阱已离开原槽位。");
      }
      clearPlayerIdleTimers();
      setActionWindow(previousWindow.actionWindow, {
        reason: previousWindow.actionWindowReason || "trap response resolved"
      });
      const resolvedChoice = resolution.ok ? resolution : { trapIndex: -1, skippedName: "" };
      resolve(resolvedChoice);
      try {
        closeTrapChoicePrompt();
        render();
      } catch (error) {
        state.ruleCheckIssue = error.message || "Trap response render failed.";
        addLog(`陷阱响应界面刷新失败：${state.ruleCheckIssue}`);
        console.error(error);
      }
    };
  });
}

function answerChain(answer) {
  if (pendingTrapChoiceResolver) {
    pendingTrapChoiceResolver(answer);
  }
}

function confirmTrapChoice() {
  if (state.pendingTrapChoice) {
    const selectedIndex = state.pendingTrapChoice.selectedIndex;
    if (activatePendingTrapChoice(selectedIndex)) return;
  }
  answerChain(true);
}

function handOffToAiTurn() {
  clearTransientSelection(state);
  clearBattlePreview();
  clearPlayerIdleTimers();
  beginTurn("ai");
  render();
  window.setTimeout(runAiTurn, 950);
}

function endPlayerTurn(reason = "manual") {
  if (!canPlayerAct()) return;
  cancelAutoEnd();
  clearTransientSelection(state);
  clearBattlePreview();
  clearPlayerIdleTimers();
  try {
    const endEvents = dispatchEndTurnFromUiState(state, "player", {
      reason,
      endedBy: reason === "manual" ? "manual" : "system"
    });
    queuePhaseStageEvents(endEvents);
  } catch (error) {
    cue(error.message || "回合结束失败。");
    console.error(error);
    resetPlayerIdleCountdown();
    return;
  }
  handOffToAiTurn();
}

function enterPlayerBattlePhase(reason = "战斗时点", { preserveSelection = false, quiet = false } = {}) {
  if (!canPlayerAct()) return false;
  if (state.phase === PHASES.battle && state.actionWindow === ACTION_WINDOWS.battle) return true;
  if (state.pendingTarget) {
    cue("先完成或取消当前目标选择。");
    resetPlayerIdleCountdown();
    return false;
  }
  if (!currentPlayerActions().hasBattle) {
    scheduleAutoEnd(reason, true);
    return false;
  }
  cancelAutoEnd();
  clearPlayerIdleTimers();
  if (!preserveSelection) state.selected = null;
  clearBattlePreview();
  try {
    const phaseEvents = dispatchChangePhaseFromUiState(state, "player", PHASES.battle);
    queuePhaseStageEvents(phaseEvents);
  } catch (error) {
    cue(error.message || "无法进入战斗阶段。");
    console.error(error);
    return false;
  }
  Object.assign(state, mainToBattlePatch());
  if (!quiet) {
    playSound("click");
    addLog(`${reason}，进入战斗时点。`);
    cue("可以攻击，也可以发动可用魔法卡。");
  }
  render();
  resetPlayerIdleCountdown();
  return true;
}

function skipPlayerAttack() {
  if (!canUseLocalTurnButtons()) {
    cue("现在还不能跳过攻击。");
    return;
  }
  if (state.phase !== PHASES.battle) {
    if (!enterPlayerBattlePhase("你跳过攻击", { preserveSelection: true, quiet: true })) return;
  }
  if (state.pendingTarget) {
    cue("先完成或取消当前目标选择。");
    return;
  }
  notePlayerIntent();
  let skipEvents;
  try {
    skipEvents = dispatchSkipRemainingAttacksFromUiState(state, "player");
  } catch (error) {
    cue(error.message || "本回合没有可跳过的攻击。");
    console.error(error);
    resetPlayerIdleCountdown();
    return;
  }
  const skipped = skipEvents.find((event) => event.type === "ATTACKS_SKIPPED")?.count || 0;
  state.selected = null;
  clearBattlePreview();
  playSound("click");
  addLog(`你跳过了本回合剩余 ${skipped} 次攻击机会。`);
  cue("已跳过本回合攻击。");
  render();
  resolvePlayerActionWindow("跳过攻击完成");
}

function manualEndPlayerTurn() {
  if (pendingAiReveal || aiHistoryOpen) return;
  if (!canUseLocalTurnButtons()) {
    cue(els.endTurnBtn.title);
    return;
  }
  if (state.pendingTarget) {
    cue("先完成或取消当前目标选择。");
    resetPlayerIdleCountdown();
    return;
  }
  if (state.phase === PHASES.main) {
    notePlayerIntent();
  }
  cancelAutoEnd();
  clearPlayerIdleTimers();
  clearTransientSelection(state);
  clearBattlePreview();
  playSound("click");
  addLog("你主动结束回合，放弃后续操作。");
  cue("回合结束。");
  endPlayerTurn();
}

function togglePause() {
  if (!state.started || state.gameOver) {
    cue("决斗还没有开始。");
    return;
  }
  state.paused = !state.paused;
  syncAiPlaybackPause();
  if (state.paused) {
    clearPlayerIdleTimers();
    stopAll();
    pauseMusic({ fadeMs: 180 });
    addLog("决斗已暂停。");
  } else {
    addLog("决斗继续。");
    playMusic(currentMusicMode());
    resumeWaiters();
    const resumeStep = sessionResumeStep(state);
    if (resumeStep === "localDraw") {
      window.setTimeout(autoPlayerDraw, 350);
    } else if (resumeStep === "localMain" || resumeStep === "localBattle") {
      resetPlayerIdleCountdown();
    } else if (resumeStep === "automatedTurn") {
      window.setTimeout(runAiTurn, 350);
    }
  }
  render();
}

function scheduleAutoEnd(reason = "操作完成", force = false) {
  if (!canPlayerAct() || state.autoEnding) return;
  if (state.pendingTarget) return;
  if (isAttackFlowPending()) return;
  const actions = currentPlayerActions();
  if (!force && actions.hasAny) {
    setActionWindow(state.phase === PHASES.battle ? ACTION_WINDOWS.battle : ACTION_WINDOWS.main, { reason });
    resetPlayerIdleCountdown();
    render();
    return;
  }
  try {
    dispatchRequestAutoEndFromUiState(state, "player", {
      reason,
      now: Date.now(),
      timeoutSeconds: actionWindowTimeoutSeconds(ACTION_WINDOWS.autoEnd)
    });
  } catch (error) {
    cue(error.message || "无法进入自动结束。");
    console.error(error);
    return;
  }
  clearTransientSelection(state);
  clearPlayerIdleTimers();
  cue(`${reason}，回合即将结束。`);
  render();
  state.autoEndTimer = window.setTimeout(() => {
    state.autoEndTimer = null;
    if (state.turn === "player" && state.autoEnding && state.actionWindow === "autoEnd" && !state.gameOver) {
      try {
        const endEvents = dispatchCommitAutoEndFromUiState(state, "player", {
          reason,
          now: Date.now()
        });
        queuePhaseStageEvents(endEvents);
      } catch (error) {
        cue(error.message || "自动结束失败。");
        console.error(error);
        resetPlayerIdleCountdown();
        render();
        return;
      }
      handOffToAiTurn();
    }
  }, AUTO_END_DELAY_MS);
}

function beginTurn(owner) {
  let turnEvents = [];
  try {
    turnEvents = dispatchStartTurnFromUiState(state, owner);
  } catch (error) {
    cue(error.message || "回合开始失败。");
    console.error(error);
    return false;
  }
  Object.assign(state, turnStartPatch(owner));
  queuePhaseStageEvents(turnEvents);
  clearBattlePreview();
  cancelAutoEnd();
  clearPlayerIdleTimers();
  playSound("turn");
  addLog(`${owner === "player" ? "你的" : "AI 的"}回合开始。`);
  const releasedCards = turnStartAttackLockReleases(turnEvents)
    .map((release) => ({ ...release, card: findRuntimeCard(release.cardId)?.card || null }))
    .filter((release) => release.card);
  if (releasedCards.length > 0) {
    const cards = releasedCards.map((release) => release.card);
    const convergenceReleased = releasedCards.every((release) => release.reason === "trioConvergence");
    addLog(
      `${cards.map((card) => `「${card.name}」`).join("、")}的${convergenceReleased ? "三曜共降" : "临时"}攻击限制已解除，本回合可以攻击。`,
      cardLogMeta(cards[0], {
        actor: owner,
        type: "status",
        relatedCardIds: relatedCardIds(...cards.slice(1))
      })
    );
  }
  playVoice(owner, "turn", owner === "player" ? "轮到你了。抽卡。" : "对手回合。");
  if (owner === "player") {
    const runId = duelRunId;
    sleep(700).then(() => {
      if (runId === duelRunId) autoPlayerDraw();
    });
  }
  return true;
}

function toggleSelectedMode() {
  if (!canPlayerAct() || !state.selected || state.selected.zone !== "playerField") {
    cue("请选择你场上的怪兽。");
    return;
  }
  if (state.phase !== PHASES.main || state.actionWindow !== ACTION_WINDOWS.main) {
    cue("只能在主要阶段切换表示。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  const card = state.player.field[state.selected.index];
  if (!card) {
    state.selected = null;
    clearBattlePreview();
    render();
    cue("请选择你场上的怪兽。");
    return;
  }
  clearBattlePreview();
  try {
    dispatchChangeMonsterModeFromUiState(state, "player", state.selected.index);
  } catch (error) {
    cue(error.message || "这只怪兽本回合不能切换表示。");
    console.error(error);
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  playSound("click");
  addLog(`${card.name} 切换为${card.mode === "attack" ? "攻击" : "守备"}表示。`);
  speak(`${card.name}，${card.mode === "attack" ? "攻击" : "守备"}表示。`);
  render();
  resolvePlayerActionWindow("切换表示完成");
}

function prepareSelectedMonsterAttack({ targetIndex = null } = {}) {
  if (!canPlayerAct() || state.selected?.zone !== "playerField") {
    cue("请选择你场上的怪兽。");
    return;
  }
  const attackerIndex = state.selected.index;
  const attacker = state.player.field[attackerIndex];
  const readiness = explainMonsterAttackReadinessFromUiState(state, "player", attackerIndex);
  if (!attacker || !readiness.ok) {
    cue(readiness.reason || "这只怪兽当前不能攻击。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  notePlayerIntent();
  const projection = projectBattleFromUiState(state, "player", { attackerIndex });
  clearBattlePreview();
  state.attackIntentIndex = attackerIndex;
  state.attackRequiresConfirmation = shortLandscapeViewport.matches || touchArena.matches;
  if (state.attackRequiresConfirmation) {
    state.attackPreviewTargetIndex = targetIndex ?? (projection.attackActions.length === 1 ? projection.attackActions[0].targetIndex : null);
  }
  playSound("click");
  const targetHint = state.attackRequiresConfirmation
    ? Number.isInteger(state.attackPreviewTargetIndex) ? "查看预计伤害后确认攻击。" : "点选高亮目标查看预计伤害。"
    : projection.canDirectAttack
    ? projection.targetIndexes.length > 0
      ? "点击高亮的敌方怪兽，或点击对手头像直接攻击。"
      : "点击对手头像确认直接攻击。"
    : "点击高亮的敌方怪兽确认攻击目标。";
  if (!state.attackRequiresConfirmation) {
    cue(`${attacker.name} 已准备攻击。${targetHint}`);
  }
  render();
  resetPlayerIdleCountdown();
}

function handleFieldAttackAction() {
  if (!hasAttackConfirmation()) return prepareSelectedMonsterAttack();
  if (!canPlayerAct()) return;
  const { attackActions } = projectBattleFromUiState(state, "player", { attackerIndex: state.selected.index });
  if (attackActions.some(({ targetIndex }) => targetIndex === state.attackPreviewTargetIndex)) {
    return executeSelectedAttack(state.attackPreviewTargetIndex);
  }
}

function openSelectedMonsterDetail() {
  const card = state.selected?.zone === "playerField"
    ? state.player.field[state.selected.index]
    : null;
  if (!card) {
    cue("请选择你场上的怪兽。");
    return;
  }
  openCardDetail(card);
}

function cancelSelectedMonsterAction() {
  if (state.selected?.zone !== "playerField") {
    cue("当前没有选中的怪兽。");
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  if (hasSelectedAttackIntent()) {
    clearBattlePreview();
    playSound("click");
    cue("已取消攻击目标选择，仍可切换表示。");
    render();
    resumePlayerIdleCountdownAfterPassiveIntent();
    return;
  }
  state.selected = null;
  clearBattlePreview();
  playSound("click");
  cue("已取消怪兽选择。");
  render();
  resumePlayerIdleCountdownAfterPassiveIntent();
}

function autoPlayerDraw() {
  if (!canPlayerAct()) return;
  if (state.phase !== PHASES.draw) return;
  state.pendingOpeningDraw = false;
  let events = [];
  try {
    events = dispatchResolveTurnDrawFromUiState(state, "player");
  } catch (error) {
    cue(error.message || "自动抽卡失败。");
    console.error(error);
    return;
  }
  queuePhaseStageEvents(events);
  applyDrawEventFeedback(state.player, events, true);
  if (state.gameOver) {
    render();
    return;
  }
  if (state.phase !== PHASES.main) {
    render();
    return;
  }
  Object.assign(state, drawToMainPatch());
  render("draw-player");
  resetPlayerIdleCountdown();
}

function scheduleOpeningDraw(delay = 700) {
  if (!canPlayerAct() || state.phase !== PHASES.draw) return;
  if (isVoiceReady()) {
    window.setTimeout(autoPlayerDraw, delay);
  } else {
    state.pendingOpeningDraw = true;
    render();
  }
}

function chooseLiveAiTurnGoal() {
  const counterPlan = currentBossCounterPlan();
  return chooseAiTurnGoal({
    hand: state.ai.hand,
    field: state.ai.field,
    owner: state.ai,
    rival: state.player,
    aiStyle: state.aiStyle,
    counterPlan,
    canSummon: (_card, handIndex, options) => explainSummonMonsterFromUiState(
      state,
      "ai",
      handIndex,
      options.fieldIndex,
      { tributeIndexes: options.tributeIndexes }
    ).ok
  });
}

async function runAiTurn() {
  const runId = duelRunId;
  if (state.gameOver || state.paused || !state.started || state.aiRunning) return;
  state.aiRunning = true;
  cue("对手开始行动。");
  try {
    await sleep(950);
    if (runId !== duelRunId) return;
    const drawEvents = dispatchResolveTurnDrawFromUiState(state, "ai");
    queuePhaseStageEvents(drawEvents);
    applyDrawEventFeedback(state.ai, drawEvents, true);
    if (state.gameOver) return;
    if (state.phase !== PHASES.main) return;
    dispatchPendingScriptedSummons();
    render();
    await sleep(1500);
    if (runId !== duelRunId) return;
    let turnGoal = chooseLiveAiTurnGoal();
    if (aiFortifyGods({ turnGoal, counterPlan: currentBossCounterPlan() })) {
      render();
      await sleep(1100);
      if (runId !== duelRunId) return;
      turnGoal = chooseLiveAiTurnGoal();
    }
    await aiPlaySpells({ turnGoal, timing: "beforeSummon", getTurnGoal: chooseLiveAiTurnGoal });
    if (runId !== duelRunId) return;
    if (state.gameOver) return;
    await sleep(850);
    if (runId !== duelRunId) return;
    turnGoal = chooseLiveAiTurnGoal();
    if (aiSetTraps({ turnGoal, getTurnGoal: chooseLiveAiTurnGoal }) > 0) {
      render();
      await sleep(1300);
      if (runId !== duelRunId) return;
    }
    if (state.gameOver) return;
    turnGoal = chooseLiveAiTurnGoal();
    const summonAction = await aiSummon();
    if (runId !== duelRunId) return;
    let summonedThisTurn = Boolean(summonAction);
    let deployedGodThisTurn = summonAction?.card?.archetype === "三曜神格";
    if (summonedThisTurn) {
      render();
      await sleep(250);
      if (runId !== duelRunId) return;
    }
    while (!state.gameOver && state.ai.extraSummon > 0) {
      cue("对手还有额外召唤机会。");
      playEpicAction("额外召唤", "draw", 900);
      playVoice("ai", "summon", "对手准备额外召唤。");
      await sleep(950);
      if (runId !== duelRunId) return;
      turnGoal = chooseLiveAiTurnGoal();
      const extraSummonAction = await aiSummon();
      if (runId !== duelRunId) return;
      if (!extraSummonAction) break;
      deployedGodThisTurn = deployedGodThisTurn || extraSummonAction.card?.archetype === "三曜神格";
      summonedThisTurn = true;
      render();
      await sleep(250);
      if (runId !== duelRunId) return;
    }
    if (state.gameOver) return;
    if (deployedGodThisTurn && summonedThisTurn) {
      turnGoal = chooseLiveAiTurnGoal();
      await aiPlaySpells({ turnGoal, timing: "afterSummon", getTurnGoal: chooseLiveAiTurnGoal });
      if (runId !== duelRunId) return;
    }
    if (state.gameOver) return;
    turnGoal = chooseLiveAiTurnGoal();
    await aiPlayFusion({ turnGoal });
    if (runId !== duelRunId) return;
    if (state.gameOver) return;
    const phaseEvents = dispatchChangePhaseFromUiState(state, "ai", PHASES.battle);
    queuePhaseStageEvents(phaseEvents);
    await aiAttack({ getTurnGoal: chooseLiveAiTurnGoal });
    if (runId !== duelRunId) return;
    if (!state.gameOver) {
      await sleep(1150);
      if (runId !== duelRunId) return;
      try {
        const endEvents = dispatchEndTurnFromUiState(state, "ai", {
          reason: "ai-complete",
          endedBy: "system"
        });
        queuePhaseStageEvents(endEvents);
      } catch (error) {
        cue(error.message || "AI 回合结束失败。");
        console.error(error);
        return;
      }
      beginTurn("player");
      render();
    }
  } finally {
    if (runId === duelRunId) state.aiRunning = false;
  }
}

async function aiPlaySpells({
  turnGoal = "pressure",
  timing = "beforeSummon",
  getTurnGoal = null
} = {}) {
  const runId = duelRunId;
  const liveTurnGoal = () => typeof getTurnGoal === "function" ? getTurnGoal() : turnGoal;
  const chooseSpell = () => {
    const goal = liveTurnGoal();
    return chooseAiSpellAction({
      hand: state.ai.hand,
      owner: state.ai,
      rival: state.player,
      aiStyle: state.aiStyle,
      turnGoal: goal,
      timing,
      canActivateSpell: (card, handIndex) => validateSpell(state.ai, state.player, card, handIndex).ok,
      onDecision: aiSpellDecisionsForSmoke && (({ candidates, selected, minScore }) => {
        const split = candidates.find(({ card }) => card.effect === "splitToken");
        if (!split) return;
        aiSpellDecisionsForSmoke.push({
          aiTurn: state.gameEvents.filter((event) => event.type === "TURN_STARTED" && event.playerId === "ai").length,
          eventId: state.gameEvents.at(-1)?.id ?? null,
          goal,
          timing,
          bossPlan: currentBossCounterPlan()?.id ?? null,
          splitScore: split.score,
          minScore,
          selected: selected && { cardId: selected.card.id, score: selected.score }
        });
      })
    });
  };
  let action = chooseSpell();
  while (action && !state.gameOver) {
    const playedCard = action.card;
    const acted = await playSpell(state.ai, state.player, action.handIndex);
    if (runId !== duelRunId) return;
    if (!acted) return;
    if (action.reason === "trioDeploymentFirst") {
      addLog(
        `对手在三曜部署完成后才发动「${playedCard.name}」，避免把强化浪费在祭品上。`,
        cardLogMeta(playedCard, { actor: "ai", type: "decision" })
      );
    } else if (action.reason === "tributeDevelopment") {
      addLog(
        `对手发动「${playedCard.name}」补充祭品候选，为下一次三祭品降神做准备。`,
        cardLogMeta(playedCard, { actor: "ai", type: "decision" })
      );
    } else if (action.reason === "finaleAcceleration") {
      addLog(
        `Boss 在终战压力线发动「${playedCard.name}」，把资源转为立即进攻。`,
        cardLogMeta(playedCard, { actor: "ai", type: "decision" })
      );
    }
    await sleep(250);
    if (runId !== duelRunId) return;
    action = chooseSpell();
  }
}

async function aiPlayFusion({ turnGoal = "pressure" } = {}) {
  const action = chooseAiFusionAction({
    candidates: getLegalFusionActionsFromUiState(state, "ai", "player"),
    owner: state.ai,
    rival: state.player,
    aiStyle: state.aiStyle,
    turnGoal
  });
  if (!action) return false;
  const fusionCard = state.ai.hand[action.handIndex];
  if (!fusionCard || runtimeCardId(fusionCard) !== action.cardUid) return false;
  const materialCards = action.materialCardIds
    .map((cardId) => findRuntimeCard(cardId)?.card)
    .filter(Boolean);
  let fusionEvents = [];
  try {
    fusionEvents = dispatchFusionSummonFromUiState(state, "ai", "player", action.handIndex, {
      fusionResultTemplateId: action.fusionResultTemplateId,
      materialCardIds: action.materialCardIds,
      fieldIndex: action.fieldIndex
    });
  } catch (error) {
    cue(error.message || "AI 融合召唤失败。");
    console.error(error);
    return false;
  }

  const resultEvent = fusionEvents.find((event) =>
    event.type === "MONSTER_SUMMONED" && event.summonType === "fusion"
  );
  const resultCard = findRuntimeCard(resultEvent?.cardId)?.card || action.resultCard;
  playSound(`spell-${fusionCard.effect}`);
  animateAvatar("ai", "cast");
  const spellLog = addLog(`AI 发动魔法卡 ${fusionCard.name}。`, cardLogMeta(fusionCard, {
    actor: "ai",
    type: "spell"
  }));
  playDuelistLine("ai", lineFor("ai", "spell", fusionCard), false, "spell");

  const reasonText = action.reason === "fusionDefense"
    ? `对手选择「${resultCard?.name || action.fusionResultTemplateId}」建立防线。`
    : action.reason === "fusionTributeDevelopment"
      ? `对手选择「${resultCard?.name || action.fusionResultTemplateId}」，在不减少祭品候选的前提下发展场面。`
      : `对手选择「${resultCard?.name || action.fusionResultTemplateId}」提高场面压力。`;
  addLog(reasonText, cardLogMeta(fusionCard, {
    actor: "ai",
    type: "decision",
    relatedCardIds: relatedCardIds(resultCard, ...materialCards)
  }));
  resolveEngineSpellFeedback(state.ai, state.player, fusionCard, fusionEvents);
  resolveElementCombos(state.ai, state.player, "spell");
  render("summon-ai-" + action.fieldIndex);
  if (!await waitForAiReveal({ ...spellLog, revealKind: "spell", events: fusionEvents, allowAfterGameOver: true })) return false;
  checkGameOver();
  return true;
}

async function aiSummon() {
  const runId = duelRunId;
  const action = chooseAiSummonAction({
    hand: state.ai.hand,
    field: state.ai.field,
    aiStyle: state.aiStyle,
    canSummon: (_card, handIndex, options) => explainSummonMonsterFromUiState(
      state,
      "ai",
      handIndex,
      options.fieldIndex,
      { tributeIndexes: options.tributeIndexes }
    ).ok
  });
  if (!action) return false;
  const didSummon = await summonMonster(state.ai, state.player, action.handIndex, action.fieldIndex, {
    tributeIndexes: action.tributeIndexes
  });
  if (runId !== duelRunId || !didSummon) return false;
  const summoned = state.ai.field[action.fieldIndex];
  if (shouldSwitchSummonedMonsterToDefense({
    monster: summoned,
    ownerLp: state.ai.lp,
    rivalLp: state.player.lp,
    aiStyle: state.aiStyle
  })) {
    try {
      dispatchChangeMonsterModeFromUiState(state, "ai", action.fieldIndex, "defense");
      addLog(`对手将 ${summoned.name} 切换为守备表示。`);
      speak(`对手将 ${summoned.name} 切换为守备表示。`, false, "ai");
    } catch (error) {
      addLog(`${summoned.name} 无法切换表示：${error.message}`);
      console.error(error);
    }
  }
  return { ...action, summoned };
}

function aiSetTraps({ turnGoal = "pressure", getTurnGoal = null } = {}) {
  const liveTurnGoal = () => typeof getTurnGoal === "function" ? getTurnGoal() : turnGoal;
  let setCount = 0;
  while (true) {
    if (state.aiStyle !== "scriptedPressure" && setCount >= 1) break;
    const reservedZones = aiSupportZoneReserve({
      hand: state.ai.hand,
      owner: state.ai,
      rival: state.player,
      aiStyle: state.aiStyle,
      turnGoal: liveTurnGoal(),
      canActivateSpell: (card, handIndex) => validateSpell(state.ai, state.player, card, handIndex).ok
    });
    const remainingSetLimit = aiTrapSetLimit({
      traps: state.ai.traps,
      aiStyle: state.aiStyle,
      reservedZones
    });
    if (remainingSetLimit <= 0) break;
    const action = chooseAiSetTrapAction({
      hand: state.ai.hand,
      traps: state.ai.traps,
      aiStyle: state.aiStyle,
      counterPlan: currentBossCounterPlan(),
      canSetTrap: (_card, handIndex, trapIndex) =>
        explainSetTrapFromUiState(state, "ai", handIndex, trapIndex).ok
    });
    if (!action || !setTrap(state.ai, action.handIndex, action.trapIndex)) break;
    if (action.reason === "counterChainProtection") {
      addLog(
        `Boss 优先盖放「${action.card.name}」，为最新后场戒备建立断链保护。`,
        cardLogMeta(action.card, { actor: "ai", type: "decision" })
      );
    }
    setCount += 1;
  }
  return setCount;
}

function aiFortifyGods({ turnGoal = "pressure", counterPlan = null } = {}) {
  const action = chooseAiGodDefenseAction({
    field: state.ai.field,
    rivalField: state.player.field,
    aiStyle: state.aiStyle,
    turnGoal,
    counterPlan,
    canChangeMode: (_card, fieldIndex) =>
      explainChangeMonsterModeFromUiState(state, "ai", fieldIndex, "defense").ok
  });
  if (!action) return false;
  try {
    dispatchChangeMonsterModeFromUiState(state, "ai", action.fieldIndex, action.mode);
    addLog(
      `Boss 识破直攻路线，将「${action.card.name}」切换为守备表示。`,
      cardLogMeta(action.card, { actor: "ai", type: "decision" })
    );
    cue(`对手意图：神体守护。${action.card.name}转为守备表示。`);
    speak(`对手将${action.card.name}切换为守备表示。`, false, "ai");
    return true;
  } catch (error) {
    addLog(`${action.card.name} 无法执行神体守护：${error.message}`);
    console.error(error);
    return false;
  }
}

async function aiAttack({ getTurnGoal = null } = {}) {
  const runId = duelRunId;
  const skippedAttackers = new Set();
  const maxAttackSteps = MONSTER_ZONE_SIZE * 3;
  for (let step = 0; step < maxAttackSteps; step += 1) {
    const action = chooseAiAttackAction({
      owner: state.ai,
      field: state.ai.field,
      rivalField: state.player.field,
      rivalTraps: state.player.traps,
      rivalLp: state.player.lp,
      aiStyle: state.aiStyle,
      turnGoal: typeof getTurnGoal === "function" ? getTurnGoal() : "pressure",
      skippedAttackers,
      canAttackMonster: (_card, fieldIndex) =>
        explainMonsterAttackReadinessFromUiState(state, "ai", fieldIndex).ok
    });
    if (action.type === "none") {
      const blocked = collectAiAttackBlockers({
        field: state.ai.field,
        skippedAttackers,
        explainReadiness: (_card, fieldIndex) => explainMonsterAttackReadinessFromUiState(state, "ai", fieldIndex)
      });
      if (blocked.length > 0) {
        const convergenceLocked = blocked.filter(({ card, readiness }) =>
          card.attackLockReason === "trioConvergence" || readiness.engineReason === "trioConvergence"
        );
        if (convergenceLocked.length > 0) {
          const cards = convergenceLocked.map(({ card }) => card);
          addLog(
            `${cards.map((card) => `「${card.name}」`).join("、")}受三曜共降限制，本回合不能攻击；会在 AI 的下一个回合开始时解除。`,
            cardLogMeta(cards[0], {
              actor: "ai",
              type: "status",
              relatedCardIds: relatedCardIds(...cards.slice(1))
            })
          );
        } else {
          const cards = blocked.map(({ card }) => card);
          addLog(
            `对手没有可执行的攻击：${blocked.map(({ card, readiness }) => `${card.name}（${readiness.reason}）`).join("、")}。`,
            cardLogMeta(cards[0], {
              actor: "ai",
              type: "status",
              relatedCardIds: relatedCardIds(...cards.slice(1))
            })
          );
        }
      }
      return;
    }
    const { card, attackerIndex, targetIndex, target } = action;
    if (state.gameOver || !state.ai.field[attackerIndex]) return;
    if (action.type === "skipAttack") {
      skippedAttackers.add(action.cardUid);
      addLog(`对手保留 ${card.name} 的攻击机会，避免不利战斗。`, cardLogMeta(card, { actor: "ai", type: "battle" }));
      continue;
    }
    cue(`对手用 ${card.name} 发起攻击。`);
    if (targetIndex < 0) {
      cue(`对手准备让 ${card.name} 直接攻击。`);
      playEpicAction("Direct", "attack", 980);
      playVoice("ai", "direct", "对手准备直接攻击。");
    }
    showBattlePreview(card, target, state.ai, state.player);
    addLog(`对手攻击预判：${battlePreviewText(card, target, state.ai, state.player)}`);
    render();
    await sleep(620);
    if (runId !== duelRunId) return;
    const resolved = await attack(state.ai, state.player, attackerIndex, targetIndex);
    if (runId !== duelRunId) return;
    render();
    if (resolved === false && state.ruleCheckIssue) break;
    await sleep(450);
    if (runId !== duelRunId) return;
  }
  addLog("AI attack loop reached the safety cap.");
}

function checkGameOver() {
  if (state.presentationBusy || state.gameOverAnnounced) return;
  if (state.gameOver || state.player.lp <= 0 || state.ai.lp <= 0) {
    state.gameOver = true;
    state.gameOverAnnounced = true;
    stopMusic({ fadeMs: 900 });
    const win = state.gameOverWinner ? state.gameOverWinner === "player" : state.ai.lp <= 0 && state.player.lp > 0;
    recordGameResult(win);
    const campaignResult = recordCampaignResult(win);
    const resultRunId = duelRunId;
    const announceResult = () => {
      playSound(win ? "win" : "lose");
      playVoice(win ? "player" : "ai", "win", win ? "你赢了。" : "决斗败北。", true);
    };
    const waitForLife = touchArena.matches && (state.player.lp <= 0 || state.ai.lp <= 0);
    if (!waitForLife) announceResult();
    if (state.gauntlet?.active && win && handleGauntletChapterWin()) {
      if (waitForLife) announceResult();
      return;
    }
    renderGameOverDuelModal(els, {
      win,
      statsText: formatDuelStats(state.stats),
      ...gauntletGameOverText(),
      ...campaignGameOverModalView(campaignResult)
    });
    function revealResult() {
      if (resultRunId !== duelRunId || !state.gameOver || !state.gameOverAnnounced) return;
      if (waitForLife) announceResult();
      showDuelModal(els);
    }
    function waitForZero() {
      if (resultRunId !== duelRunId) return;
      if (!document.hidden && (countAiLife.isCounting() || countPlayerLife.isCounting())) {
        requestAnimationFrame(waitForZero);
      } else {
        window.setTimeout(revealResult, 260);
      }
    }
    if (waitForLife) requestAnimationFrame(waitForZero);
    else window.setTimeout(revealResult, 260);
  }
}

function handleGauntletChapterWin() {
  const gauntlet = state.gauntlet;
  if (!gauntlet?.active) return false;
  const chapter = scenarioSetups[gauntlet.chapters[gauntlet.chapterIndex]];
  const remaining = Math.max(0, Number(state.player.lp) || 0);
  const earned = remaining * 10;
  gauntlet.score = (gauntlet.score || 0) + earned;
  const nextIndex = gauntlet.chapterIndex + 1;
  if (nextIndex >= gauntlet.chapters.length) {
    gauntlet.completed = true;
    addLog(`连战完成：${chapter.label} 胜利！战意分 +${earned}，累计 ${gauntlet.score}。`);
    return false;
  }
  const supplyLife = remaining >= 1300 ? 600 : remaining >= 1000 ? 300 : 0;
  if (supplyLife > 0) {
    gauntlet.supplies = {
      ...(gauntlet.supplies || {}),
      [gauntlet.chapters[nextIndex]]: { lp: supplyLife }
    };
  }
  gauntlet.chapterIndex = nextIndex;
  const nextChapter = scenarioSetups[gauntlet.chapters[nextIndex]];
  playEpicAction(`连战 · 第 ${nextIndex + 1} 战`, "win", 1500);
  addLog(`连战推进：${chapter.label} 胜利！战意分 +${earned}${supplyLife > 0 ? `，下一战回复 ${supplyLife} LP。` : "。"} 下一战：${nextChapter.label}。`);
  window.setTimeout(() => advanceGauntletChapter(), 1500);
  return true;
}

function advanceGauntletChapter() {
  if (!state.gauntlet?.active) return;
  startGame();
}

function gauntletGameOverText() {
  const gauntlet = state.gauntlet;
  if (!gauntlet?.active) return {};
  const chapter = scenarioSetups[gauntlet.chapters[Math.min(gauntlet.chapterIndex, gauntlet.chapters.length - 1)]];
  const score = gauntlet.score || 0;
  if (gauntlet.completed) {
    return {
      title: "三曜连战 · 全胜",
      text: `逆转、誓约、终焉——三战全胜！战意分累计 ${score}。星魂回应了你。`,
      actionText: "再来连战"
    };
  }
  return {
    title: "连战中断",
    text: `在第 ${gauntlet.chapterIndex + 1} 战「${chapter.label}」败北。战意分累计 ${score}。调整思路，重新挑战。`,
    actionText: "再来连战"
  };
}

function startCampaignChapter(campaignId, chapterId) {
  const campaign = campaignDefinitionById(campaignId);
  const chapter = campaignChapterDefinition(campaign, chapterId);
  if (!campaign || !chapter) return;
  const states = campaignChapterStates(campaign, state.campaignProgress);
  const entry = states.find((candidate) => candidate.chapterId === chapterId);
  if (!entry?.startable) return;
  state.activeCampaign = { campaignId, chapterId };
  state.gauntlet = null;
  if (els.scenarioSelect) els.scenarioSelect.value = chapter.scenarioId;
  state.scenarioId = chapter.scenarioId;
  startGame();
}

function startCampaignReward(campaignId, rewardId) {
  const campaign = campaignDefinitionById(campaignId);
  const reward = unlockedCampaignRewards(campaign, state.campaignProgress)
    .find((candidate) => candidate.id === rewardId);
  if (!reward?.scenarioId || !scenarioSetups[reward.scenarioId]) return;
  state.activeCampaign = null;
  state.gauntlet = null;
  if (els.scenarioSelect) els.scenarioSelect.value = reward.scenarioId;
  state.scenarioId = reward.scenarioId;
  startGame();
}

function recordCampaignResult(win) {
  if (!state.activeCampaign) return null;
  const campaign = campaignDefinitionById(state.activeCampaign.campaignId);
  const chapter = campaignChapterDefinition(campaign, state.activeCampaign.chapterId);
  if (!campaign || !chapter) return null;
  const remainingLp = Math.max(0, Number(state.player.lp) || 0);
  const objectiveResults = evaluateScenarioObjectives(chapter.objectives, {
    events: state.gameEvents,
    resolveCardId: resolveScenarioEventCardId
  });
  const recorded = recordCampaignChapterResult(state.campaignProgress, campaign.id, chapter.id, {
    win,
    remainingLp,
    maxLp: campaignChapterRatingMaxLp(chapter, scenarioSetups, STARTING_LP),
    recordedAt: new Date().toISOString(),
    objectiveResults
  });
  if (!recorded.result) return null;
  state.campaignProgress = recorded.progress;
  saveCampaignProgress(state.campaignProgress);
  const chapterIndex = campaign.chapters.findIndex((candidate) => candidate.id === chapter.id);
  const nextChapter = campaign.chapters[chapterIndex + 1] || null;
  const nextChapterState = nextChapter
    ? campaignChapterStates(campaign, state.campaignProgress).find((candidate) => candidate.chapterId === nextChapter.id)
    : null;
  return {
    ...recorded.result,
    chapterLabel: chapter.label || chapter.id,
    campaignLabel: campaign.label || campaign.id,
    nextChapter: nextChapter
      ? {
          id: nextChapter.id,
          label: nextChapter.label || nextChapter.id,
          phase: nextChapter.phase || "",
          unlocked: Boolean(nextChapterState?.startable)
        }
      : null
  };
}

function currentCampaignMission() {
  if (!state.activeCampaign) return null;
  const campaign = campaignDefinitionById(state.activeCampaign.campaignId);
  const chapter = campaignChapterDefinition(campaign, state.activeCampaign.chapterId);
  if (!campaign || !chapter) return null;
  return {
    campaign,
    chapter,
    bossIntent: currentBossCounterPlan(),
    objectiveResults: evaluateScenarioObjectives(chapter.objectives, {
      events: state.gameEvents,
      resolveCardId: resolveScenarioEventCardId
    })
  };
}

function currentBossCounterPlan() {
  const scenario = scenarioSetups[state.scenarioId];
  if (!scenario?.adaptiveBossCounter) return null;
  return trioBossCounterPlan({
    events: state.gameEvents,
    resolveCard: (cardId) => findRuntimeCard(cardId)?.card || cardDefinitionById(cardId),
    phase: scenario.adaptiveBossPhase,
    player: state.player,
    ai: state.ai
  });
}

function syncCampaignObjectiveFeedback(mission) {
  if (!mission || !state.started || state.gameOver) return;
  const announced = state.campaignObjectivesAnnounced || (state.campaignObjectivesAnnounced = {});
  const newlyCompleted = mission.objectiveResults.filter((objective) => objective.completed && !announced[objective.id]);
  if (newlyCompleted.length === 0) return;
  newlyCompleted.forEach((objective) => {
    announced[objective.id] = true;
    addLog(`章节目标达成：${objective.label}。`);
  });
  const completedCount = mission.objectiveResults.filter((objective) => objective.completed).length;
  cue(`章节目标 ${completedCount}/${mission.objectiveResults.length}：${newlyCompleted.map((objective) => objective.label).join("、")}`);
}

function syncBossCounterFeedback(intent) {
  if (!intent || !state.started || state.gameOver) return;
  const announced = state.bossCounterAnnounced || (state.bossCounterAnnounced = {});
  const key = `${intent.id}:${intent.eventId}`;
  if (announced[key]) return;
  announced[key] = true;
  const counterText = intent.counterHint ? ` 破解提示：${intent.counterHint}` : "";
  addLog(`Boss 反制意图：${intent.label}。${intent.text}${counterText}`);
  cue(`Boss 反制意图：${intent.label}`);
}

function syncTrioBossPhaseFeedback() {
  const scenario = scenarioSetups[state.scenarioId];
  if (!scenario?.adaptiveBossCounter || !state.started || state.gameOver) return;
  const announced = state.bossPhaseAnnounced || (state.bossPhaseAnnounced = {});
  const transitions = trioBossPhaseTransitions({
    events: state.gameEvents,
    resolveCard: (cardId) => findRuntimeCard(cardId)?.card || cardDefinitionById(cardId)
  });
  const fresh = transitions.filter((transition) => !announced[`${transition.id}:${transition.eventId}`]);
  fresh.forEach((transition) => {
    announced[`${transition.id}:${transition.eventId}`] = true;
    addLog(transition.text, {
      actor: "ai",
      type: "boss-phase",
      public: true,
      cardId: transition.cardId,
      relatedCardIds: transition.relatedCardIds
    });
  });
  const latest = fresh.at(-1);
  if (!latest) return;
  playEpicAction(`${latest.epic} · ${latest.label}`, "summon", 1300);
}

function fieldEffectMarkers(card, duelist) {
  return effectMarkersForCard({
    card,
    duelist,
    gameEvents: state.gameEvents,
    findCard: (cardId) => findRuntimeCard(cardId)?.card || cardDefinitionById(cardId)
  });
}

function focusedCardEffectMarkers(card) {
  const cardId = runtimeCardId(card);
  if (!cardId) return [];
  for (const duelist of [state.player, state.ai]) {
    const fieldCard = duelist.field.find((candidate) =>
      candidate && (candidate === card || runtimeCardId(candidate) === cardId)
    );
    if (fieldCard) return fieldEffectMarkers(fieldCard, duelist);
  }
  return [];
}

function renderFocusedCardInspector() {
  if (!state.focusedCard) return false;
  const runtimeId = state.focusedCard.uid || state.focusedCard.engineId;
  const currentCard = runtimeId ? findRuntimeCard(runtimeId)?.card || state.focusedCard : state.focusedCard;
  const view = cardInspectorViewModel(currentCard, { effectMarkers: focusedCardEffectMarkers(currentCard) });
  if (!view) return false;
  state.focusedCard = currentCard;
  return renderCardInspector(document, cardInspectorElements, view);
}

function showDetail(card) {
  state.focusedCard = card;
  renderFocusedCardInspector();
}

function openCardDetail(cardOrId, { returnToTarget = null, returnToRecord = null, returnToPlayback = null } = {}) {
  const view = cardInspectorViewModel(cardOrId, { effectMarkers: focusedCardEffectMarkers(cardOrId) });
  const card = view?.card;
  if (!card) {
    cue("找不到这张卡的详情。");
    return;
  }
  state.focusedCard = card;
  cardDetailReturn = returnToRecord;
  if (returnToTarget) {
    const { pending, root, key } = returnToTarget;
    cardDetailReturn = () => state.pendingTarget === pending && !root.hidden
      ? [...root.querySelectorAll("[data-target-key]")].find((button) => button.dataset.targetKey === key)
      : null;
    directActivationTracker.reset();
  }
  els.cardModal.dataset.returnTo = returnToTarget ? "target" : returnToRecord ? "record" : "";
  els.zoomClose.textContent = returnToTarget ? "返回目标" : returnToRecord ? "返回记录" : "×";
  els.zoomClose.setAttribute("aria-label", returnToTarget ? "返回目标选择" : returnToRecord ? "返回战斗记录" : "关闭卡牌详情");
  if (returnToPlayback) {
    cardDetailReturn = () => returnToPlayback;
    els.cardModal.dataset.returnTo = "playback";
    els.zoomClose.textContent = "返回播报";
    els.zoomClose.setAttribute("aria-label", "返回对手行动");
  }
  renderCardDetailModal(document, els, view, { asset: monsterAsset(card) });
  if (cardDetailReturn) els.zoomClose.focus({ preventScroll: true });
  clearPlayerIdleTimers();
}

function openFocusedCardDetail() {
  if (!state.focusedCard) {
    cue("先选择一张卡。");
    return;
  }
  openCardDetail(state.focusedCard);
}

function closeCardDetail() {
  const returnFocus = cardDetailReturn;
  cardDetailReturn = null;
  hideCardDetailModal(els);
  const origin = returnFocus?.();
  if (origin?.isConnected && origin.getClientRects().length && !origin.closest('[aria-hidden="true"]')) {
    origin.focus({ preventScroll: true });
  }
  resetPlayerIdleCountdown();
}

function renderCurrentDeckBrowser() {
  if (!preDuelPreviewModel) return null;
  return renderDeckBrowser(document, els, preDuelPreviewModel, deckBrowserIndex, {
    assetForCard: monsterAsset,
    onSelect: (index) => {
      deckBrowserIndex = index;
      renderCurrentDeckBrowser();
    }
  });
}

function openDeckBrowser() {
  if (!preDuelPreviewModel) {
    cue("当前卡组暂时无法预览。");
    return;
  }
  deckBrowserIndex = 0;
  renderCurrentDeckBrowser();
  els.deckBrowserStage?.focus();
}

function closeDeckBrowser() {
  hideDeckBrowser(els);
  deckBrowserPointerStartX = null;
}

function navigateDeckBrowser(offset) {
  const total = preDuelPreviewModel?.displayDeckCards?.length || preDuelPreviewModel?.deckCards?.length || 0;
  deckBrowserIndex = moveDeckBrowserIndex(deckBrowserIndex, total, offset);
  renderCurrentDeckBrowser();
}

function cardLogMeta(card, metadata = {}) {
  return {
    ...metadata,
    cardId: card?.id || metadata.cardId || null,
    public: metadata.public ?? true
  };
}

function relatedCardIds(...cards) {
  return cards
    .map((card) => card?.id || null)
    .filter(Boolean)
    .filter((id, index, list) => list.indexOf(id) === index);
}

function addLog(input, metadata = {}) {
  const hasMetadata = (input && typeof input === "object" && !Array.isArray(input)) || Object.keys(metadata).length > 0;
  const entry = hasMetadata
    ? createBattleLogEntry(input, {
      id: ++state.logSequence,
      turn: state.turn,
      actor: metadata.actor || state.turn,
      ...metadata
    })
    : logEntryMessage(input);
  state.log.unshift(entry);
  addTimeline(entry);
  renderTimeline();
  return entry;
}

function addTimeline(entry) {
  const next = nextTimelineState(state.timeline, entry, state.timelineStep);
  state.timelineStep = next.step;
  state.timeline = next.timeline;
}

function announce(text) {
  els.toast.dataset.targetGuidance = String(Boolean(state.pendingTarget && text.includes("\n")));
  els.toast.textContent = text;
  els.toast.classList.remove("show");
  void els.toast.offsetWidth;
  els.toast.classList.add("show");
}

function clearAnnouncement() {
  els.toast.classList.remove("show");
  els.toast.textContent = "";
}

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms)).then(waitWhilePaused);
}

function waitWhilePaused() {
  const runId = duelRunId;
  if (!isAiPlaybackPaused()) return Promise.resolve();
  return new Promise((resolve) => {
    const check = () => {
      if (runId !== duelRunId || !isAiPlaybackPaused()) resolve();
      else window.setTimeout(check, 60);
    };
    check();
  });
}

function resumeWaiters() {
  const resolvers = state.resumeResolvers.splice(0);
  resolvers.forEach((resolve) => resolve());
}

function clearPlayerIdleTimers() {
  window.clearTimeout(state.idleTimer);
  window.clearInterval(state.countdownTimer);
  state.idleTimer = null;
  state.countdownTimer = null;
  if (els.timerText) {
    els.timerText.textContent = "";
  }
  els.chainTimer.hidden = true;
  els.chainTimer.textContent = "";
  if (els.timerProgress) {
    els.timerProgress.classList.remove("active");
  }
  if (els.timerProgressFill) {
    els.timerProgressFill.style.width = "0%";
  }
}

function timerTextForActionWindow(left) {
  if (state.actionWindow === ACTION_WINDOWS.targetSelect) {
    return left > 0 ? `选目标 ${left}s 后自动处理` : "";
  }
  if (state.actionWindow === ACTION_WINDOWS.response) {
    return left > 0 ? `响应 ${left}s 后默认跳过` : "";
  }
  return left > 0 ? `无操作 ${left}s 后自动交回合` : "";
}

function resetPlayerIdleCountdown() {
  clearPlayerIdleTimers();
  if (pendingAiReveal || aiHistoryOpen || els.cardModal.classList.contains("show")) return;
  if (BROWSER_MANUAL_MODE) return;
  if (!shouldRunLocalIdleCountdownForState(state)) return;
  const seconds = actionWindowTimeoutSeconds(state.actionWindow);
  if (seconds <= 0) return;
  setActionWindow(state.actionWindow, {
    reason: state.actionWindowReason || "countdown reset",
    timeoutSeconds: seconds
  });
  const startedAt = Date.now();
  const totalMs = seconds * 1000;
  const windowId = state.actionWindowId;
  els.timerProgress?.classList.add("active");
  const tick = () => {
    if (!shouldRunLocalIdleCountdownForState(state)) {
      clearPlayerIdleTimers();
      return;
    }
    const leftMs = Math.max(0, state.actionDeadline - Date.now());
    const left = Math.max(0, Math.ceil(leftMs / 1000));
    els.timerText.textContent = timerTextForActionWindow(left);
    if (state.actionWindow === ACTION_WINDOWS.response) {
      els.chainTimer.hidden = left === 0;
      els.chainTimer.textContent = `${left}s`;
    }
    if (els.timerProgressFill) {
      els.timerProgressFill.style.width = `${Math.max(0, Math.min(100, (leftMs / totalMs) * 100))}%`;
    }
  };
  tick();
  state.countdownTimer = window.setInterval(tick, 250);
  state.idleTimer = window.setTimeout(() => {
    handleActionWindowTimeout(windowId);
  }, seconds * 1000);
}

function legalPendingTargets(pending = state.pendingTarget) {
  return collectLegalTargetSelections(pending, {
    player: state.player,
    ai: state.ai
  });
}

function handleTargetSelectionTimeout() {
  if (!state.pendingTarget) {
    resolvePlayerActionWindow("目标选择超时");
    return;
  }

  const pendingTarget = state.pendingTarget;
  const cardName = pendingTarget.cardName;
  const logMetadata = targetSelectionTimeoutLogMetadata(pendingTarget);
  const targets = legalPendingTargets();
  if (targets.length === 1) {
    const targetLabel = targetSelectionTargetLabel(targets[0]);
    addLog(`${cardName} 目标选择超时，自动确认唯一合法目标 ${targetLabel}。`, logMetadata);
    cue(`已自动确认 ${targetLabel}`);
    resolvePendingSpellTarget(targets[0].owner, targets[0].index, targets[0].zone);
    return;
  }

  const feedback = targetSelectionTimeoutFeedback(pendingTarget);
  const preserveSelectedMonster = feedback.preserveSelected && state.selected?.zone === "playerField";
  clearPendingTarget();
  clearTransientSelection(state, { preserveSelected: preserveSelectedMonster });
  cue(feedback.cue);
  addLog(feedback.log, logMetadata);
  render();
  resolvePlayerActionWindow("目标选择超时");
}

function handleActionWindowTimeout(windowId) {
  if (windowId && state.actionWindowId !== windowId) return;
  if (state.paused || state.gameOver || !state.started || state.autoEnding) return;
  if (state.actionWindow === ACTION_WINDOWS.targetSelect) {
    handleTargetSelectionTimeout();
    return;
  }
  if (state.actionWindow === ACTION_WINDOWS.response && pendingTrapChoiceResolver) {
    cue("响应超时，默认不发动。");
    answerChain(false);
    return;
  }
  if (isAttackFlowPending()) return;
  if (canPlayerAct() && state.phase === PHASES.main && state.actionWindow === ACTION_WINDOWS.main) {
    scheduleAutoEnd("暂时没有操作", true);
  }
  if (canPlayerAct() && state.phase === PHASES.battle && state.actionWindow === ACTION_WINDOWS.battle) {
    scheduleAutoEnd("暂时没有操作", true);
  }
}

function playSpellEffect(owner, rival, card, targetCard = null, targetOwner = owner.owner, targetInfo = null) {
  const source = panelElement(owner.owner);
  let target = panelElement(rival.owner);
  if (["heal700", "heal800", "draw2", "extraSummon", "elementEcho", "graveReturn", "battleTrance", "directStrike", "lightShadowCombo"].includes(card.effect)) {
    target = panelElement(owner.owner);
  }
  if (card.effect === "destroySpellTrap" && Number.isInteger(targetInfo?.index)) {
    target = trapElement(targetInfo.owner || targetOwner, targetInfo.index) || target;
    playArrow(source, target, "spell", card.name);
    playSupportReveal(target, targetInfo.card || targetCard, {
      owner: targetInfo.owner || targetOwner,
      index: targetInfo.index,
      sourceName: card.name
    });
    return;
  }
  if (targetCard) {
    const targetDuelist = targetOwner === rival.owner ? rival : owner;
    const index = targetDuelist.field.indexOf(targetCard);
    target = fieldElement(targetDuelist.owner, index) || target;
  }
  playArrow(source, target, "spell", card.name);
}

function currentMonsterSelectionHint() {
  if (!canPlayerAct() || state.selected?.zone !== "playerField") return "";
  const attackerIndex = state.selected.index;
  const card = state.player.field[attackerIndex];
  if (!card) return "";
  const attackReadiness = explainMonsterAttackReadinessFromUiState(state, "player", attackerIndex);
  if (!attackReadiness.ok) {
    const modeReadiness = explainChangeMonsterModeFromUiState(state, "player", attackerIndex);
    return modeReadiness.ok
      ? `已选择「${card.name}」：${attackReadiness.reason} 可切换表示。`
      : `已选择「${card.name}」：${attackReadiness.reason || modeReadiness.reason || "请选择下一步行动。"}`;
  }
  if (hasAttackConfirmation()) {
    if (touchArena.matches && Number.isInteger(state.attackPreviewTargetIndex)) {
      const preview = selectedAttackPreview();
      if (preview && preview.mode !== "intent") {
        const { amount, recipient } = preview.compact;
        const lp = recipient === "我方" ? state.player.lp : state.ai.lp;
        const result = amount ? `${recipient}预计剩余\n${Math.max(0, lp - amount)} LP` : "双方 LP 不变";
        return `${result}\n再点目标确认`;
      }
    }
    if (shortLandscapeViewport.matches) {
      return Number.isInteger(state.attackPreviewTargetIndex)
        ? "确认攻击或更换目标"
        : "点高亮目标预览伤害";
    }
    return Number.isInteger(state.attackPreviewTargetIndex)
      ? "查看预计伤害后确认攻击，也可以更换目标。"
      : "点选高亮目标查看预计伤害。";
  }
  if (!hasSelectedAttackIntent()) {
    if (touchArena.matches) return "点目标预览伤害";
    if (shortLandscapeViewport.matches) return "点“攻击”或高亮目标预览伤害";
    return `已选择「${card.name}」：点“攻击”进入选目标模式，也可直接点红色目标快捷攻击，或切换表示。`;
  }
  const projection = projectBattleFromUiState(state, "player", { attackerIndex });
  if (projection.targetIndexes.length > 0) {
    return projection.canDirectAttack
      ? `已选择「${card.name}」：点红色怪兽攻击，或点对手头像直击。`
      : `已选择「${card.name}」：点击红色高亮目标发动攻击。`;
  }
  if (projection.canDirectAttack) {
    return `已选择「${card.name}」：点击对手头像发动直接攻击。`;
  }
  return `已选择「${card.name}」：点击“攻击”选择目标。`;
}

function handleDuelFieldBackgroundClick(event) {
  if (state.selected?.zone !== "playerField") return;
  if (state.pendingTarget || state.pendingFusion || state.pendingTribute || state.pendingTrapChoice) return;
  if (event.target.closest?.(".slot, .trap-slot, .card")) return;
  cancelSelectedMonsterAction();
}

const reduceCounterMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const countPlayerLife = createLifeCounter(els.playerLp, playSound, reduceCounterMotion);
const countAiLife = createLifeCounter(els.aiLp, playSound, reduceCounterMotion);

function renderCurrentCombatHud() {
  const activeTurn = state.started && !state.gameOver ? state.turn : "idle";
  const directTargetReady = canPlayerTargetAiPanel();
  const hud = renderCombatHud({
    document,
    body: document.body,
    elements: els,
    player: combatHudDamageStage.project(state.player),
    ai: combatHudDamageStage.project(state.ai),
    playerProfile: characterProfiles.player,
    aiProfile: characterProfiles.ai,
    activeTurn,
    paused: state.paused,
    startingLife: STARTING_LP,
    directTargetReady
  });
  const showCounters = touchArena.matches && state.started;
  countPlayerLife(hud.player.life.current, duelRunId, showCounters);
  countAiLife(hud.ai.life.current, duelRunId, showCounters);
  const isChoosingDirect = directTargetReady && hasAttackConfirmation();
  const directChosen = isChoosingDirect && state.attackPreviewTargetIndex === -1;
  els.aiPanel.classList.toggle("attack-target-chosen", directChosen);
  if (isChoosingDirect) els.aiPanel.setAttribute("aria-pressed", String(directChosen));
  else els.aiPanel.removeAttribute("aria-pressed");
}

function render(animationKey = "") {
  const scenario = scenarioSetups[state.scenarioId] || scenarioSetups.normal;
  const targetSelectionDisplay = currentTargetSelectionDisplay();
  const targetPrompt = targetSelectionDisplay.text;
  const selectionHint = currentMonsterSelectionHint();
  const scenarioGoal = scenarioTacticalGoal(state) || scenario.goal;
  const actions = currentPlayerActions();
  const activeTurn = state.started && !state.gameOver ? state.turn : "idle";
  const musicMode = currentMusicMode();
  const bossIntent = currentBossCounterPlan();
  const campaignMission = currentCampaignMission();
  syncCampaignObjectiveFeedback(campaignMission);
  syncBossCounterFeedback(bossIntent);
  syncTrioBossPhaseFeedback();
  setMusicMode(musicMode);
  document.body.dataset.musicMode = musicMode;
  const canUseTurnControls = canUseLocalTurnButtons();
  const canAct = canPlayerAct();
  const turnStatus = turnStatusView(state, {
    canEndTurn: canUseTurnControls && !state.pendingTarget && !state.pendingFusion && !state.pendingTribute,
    hasAction: actions.hasAny,
    viewingOpponentAction: Boolean(pendingAiReveal || aiHistoryOpen)
  });
  const currentPhaseLabel = phaseLabel(state);
  els.phaseText.textContent = currentPhaseLabel;
  if (els.turnText.textContent !== turnStatus.text) els.turnText.textContent = turnStatus.text;
  els.turnText.dataset.kind = turnStatus.kind || "status";
  if (els.versusPhase) els.versusPhase.textContent = currentPhaseLabel;
  if (els.versusTurn) {
    els.versusTurn.textContent = !state.started
      ? "DUEL READY"
      : state.gameOver
        ? "DUEL END"
        : state.paused
          ? "PAUSED"
          : state.turn === "player"
            ? "PLAYER TURN"
            : "RIVAL TURN";
  }
  if (els.versusStage) {
    els.versusStage.dataset.actor = !state.started || state.gameOver || state.paused
      ? "idle"
      : state.turn;
  }
  const duelHint = duelHintView({
    started: state.started,
    paused: state.paused,
    statusHint: turnStatus.hint,
    pendingPrompt: state.pendingTarget
      ? targetSelectionDisplay.singleTarget
        ? `${state.pendingTarget.cardName} · 目标已锁定：${targetSelectionDisplay.selectedName}`
        : `${state.pendingTarget.cardName} · ${targetSelectionScope(state.pendingTarget)} · ${targetSelectionDisplay.legalCount} 个可选`
      : targetPrompt,
    selectionHint,
    scenarioId: state.scenarioId,
    scenarioGoal,
    turn: state.turn,
    autoEnding: state.autoEnding,
    canAttack: actions.attack,
    canSpell: actions.spell,
    canSummon: actions.summon,
    canSetTrap: actions.trap,
    canChangeMode: actions.mode
  });
  els.duelHint.textContent = duelHint.text;
  els.duelHint.dataset.kind = duelHint.kind;
  els.duelHint.title = duelHint.title;
  const setupModalOpen = els.modal?.classList.contains("show") && !state.started && !state.gameOver;
  document.body.dataset.duelPhase = !state.started
    ? "setup"
    : state.gameOver
      ? "end"
      : state.paused
        ? "paused"
        : state.phase || "main";
  document.body.dataset.duelActionWindow = state.actionWindow || "none";
  document.body.dataset.duelSelection = state.pendingTarget
    ? "target"
    : state.pendingFusion
      ? "fusion"
      : state.pendingTribute
        ? "tribute"
        : state.selected?.zone || "none";
  const handPlacement = currentHandPlacementSelection();
  document.body.dataset.duelTargeting = state.pendingTarget
    ? "effect"
    : state.pendingFusion || state.pendingTribute
      ? "material"
      : handPlacement
        ? "placement"
        : hasSelectedAttackIntent()
          ? "attack"
          : "none";
  document.body.dataset.duelTargetZone = state.pendingTarget?.mode || "none";
  syncDuelFocusState(handPlacement);
  document.body.dataset.duelCanAct = String(canAct);
  const selectedHand = selectedHandInfo();
  const selectedHandAction = selectedHand ? handActionInfo(selectedHand.card, selectedHand.index) : null;
  const fusionStatus = state.pendingFusion ? fusionSelectionStatus() : null;
  const tributeDisplay = state.pendingTribute ? currentTributeSelectionDisplay() : null;
  const fusionDisplay = state.pendingFusion ? currentFusionSelectionDisplay() : null;
  const tributeSingleChoice = Boolean(
    state.pendingTribute
    && tributeDisplay?.complete
    && state.player.field.filter(Boolean).length === state.pendingTribute.cost
  );
  const fusionSingleChoice = Boolean(
    state.pendingFusion
    && fusionStatus?.complete
    && state.pendingFusion.materialChoiceMode === "single"
    && state.pendingFusion.resultOptions?.length === 1
  );
  const selectionMode = tributeSingleChoice || fusionSingleChoice
    ? "single"
    : state.pendingTribute || state.pendingFusion
      ? "multiple"
      : handPlacement?.mode || "";
  const selectedHandReady = Boolean(
    selectedHand &&
    selectedHandAction?.ok &&
    (!state.pendingTribute || selectedTributeIndexes().length === state.pendingTribute.cost) &&
    (!state.pendingFusion || fusionStatus?.complete)
  );
  const selectedPlayerMonsterCard = state.selected?.zone === "playerField"
    ? state.player.field[state.selected.index]
    : null;
  const selectedPlayerMonster = Boolean(selectedPlayerMonsterCard);
  const selectedPlayerMonsterAttackValidation = selectedPlayerMonster
    ? explainMonsterAttackReadinessFromUiState(state, "player", state.selected.index)
    : { ok: false, reason: "请选择你场上的怪兽。" };
  const selectedPlayerMonsterModeValidation = selectedPlayerMonster
    ? explainChangeMonsterModeFromUiState(state, "player", state.selected.index)
    : { ok: false, reason: "请选择你场上的怪兽。" };
  renderDuelControls(els, buildDuelControlsView({
    opponentTurn: state.turn === "ai",
    started: state.started,
    gameOver: state.gameOver,
    paused: state.paused,
    setupModalOpen,
    actions,
    canUseTurnControls,
    turnStatus: turnStatus.text,
    canAct,
    pendingTarget: state.pendingTarget,
    pendingFusion: state.pendingFusion,
    pendingTribute: state.pendingTribute,
    selectedHandReady,
    selectedHandName: selectedHand?.card.name || "",
    selectedHandReason: handPlacement?.text || selectedHandAction?.reason || "",
    targetPrompt,
    targetSelectionStatus: targetSelectionDisplay,
    fusionStatus,
    selectionCompactText: tributeDisplay?.compactText || fusionDisplay?.compactText || "",
    selectionPrompt: state.pendingTribute
      ? tributeSingleChoice
        ? `${state.pendingTribute.cardName} · 祭品已锁定：${tributeDisplay.selectedNames.join("、")}`
        : tributeDisplay?.text || ""
      : state.pendingFusion
        ? fusionSingleChoice
          ? `${fusionDisplay.resultName} · 素材已锁定：${fusionDisplay.selectedNames.join("、")}`
          : fusionDisplay?.text || ""
        : "",
    confirmLabel: handPlacement
      ? handPlacement.mode === "single"
        ? handPlacement.kind === "summon" ? "召唤" : "盖放"
        : handPlacement.kind === "summon" ? "自动召唤" : "自动盖放"
      : handConfirmLabel(selectedHand?.card),
    selectionMode,
    placementKind: handPlacement?.kind || "",
    touchArena: touchArena.matches,
    phase: state.phase,
    selectedPlayerMonster,
    selectedPlayerMonsterName: selectedPlayerMonsterCard?.name || "",
    selectedPlayerMonsterMode: selectedPlayerMonster
      ? selectedPlayerMonsterCard?.mode || "attack"
      : "attack",
    selectedPlayerMonsterCanAttack: selectedPlayerMonsterAttackValidation.ok,
    selectedPlayerMonsterAttackReason: selectedPlayerMonsterAttackValidation.reason,
    selectedPlayerMonsterAttackIntent: hasSelectedAttackIntent(),
    attackConfirmation: hasAttackConfirmation(),
    attackTargetChosen: Number.isInteger(state.attackPreviewTargetIndex),
    selectedPlayerMonsterCanChangeMode: selectedPlayerMonsterModeValidation.ok,
    selectedPlayerMonsterModeReason: selectedPlayerMonsterModeValidation.reason,
    focusedCard: state.focusedCard,
    soundOn: state.soundOn,
    musicOn: state.musicOn,
    musicMode,
    musicPlaying: musicStatus().playing,
    musicVolume: state.musicVolume,
    voiceOn: state.voiceOn
  }));
  renderFusionSelectionPanel({
    document,
    elements: els,
    view: currentFusionSelectionView(),
    onSelectResult: selectFusionResult
  });
  const setupView = renderSetupPanel(document, els, {
    state,
    scenario,
    playerProfile: characterProfiles.player,
    aiLabel: aiProfiles[state.aiStyle]?.label || characterProfiles.ai.name,
    deckDefinitions: currentDeckDefinitions(),
    customDecks: currentCustomDecks(),
    statsText: formatDuelStats(state.stats),
    hintsVisible: scenarioHintsVisible
  });
  scenarioHintsVisible = setupView.hintsVisible;
  preDuelPreviewModel = setupView.preview;
  renderCampaignHub(document, els, campaignHubView({
    progress: state.campaignProgress,
    visible: !state.started && !state.gameOver && (!BROWSER_TEST_MODE || [
      "campaign-hub-basic",
      "campaign-objective-tracker-basic",
      "campaign-reward-unlock-basic",
      "trio-omega-ascension-opening-basic"
    ].includes(BROWSER_SMOKE))
  }));
  renderCampaignMission(document, els, campaignMissionView({
    campaign: campaignMission?.campaign,
    chapter: campaignMission?.chapter,
    objectiveResults: campaignMission?.objectiveResults,
    bossIntent: campaignMission?.bossIntent,
    visible: state.started && !state.gameOver,
    win: state.gameOver && state.gameOverWinner === "player"
  }));
  renderCurrentCombatHud();

  renderField(els.playerField, state.player, "player", animationKey);
  renderField(els.aiField, state.ai, "ai", animationKey);
  if (touchArena.matches && state.selected?.zone === "playerField") {
    const attacker = state.player.field[state.selected.index];
    for (const slot of els.aiField.querySelectorAll(".slot.attack-target")) {
      const target = state.ai.field[slot.dataset.index];
      if (!attacker || !target) continue;
      const { compact, badge } = makeBattlePreview(attacker, target, state.player, state.ai);
      const counter = compact.recipient === "我方";
      slot.dataset.damage = compact.amount ? `${counter ? "我" : "敌"}−${compact.amount}` : badge;
      slot.dataset.counter = String(counter);
      slot.setAttribute("aria-label", `${slot.getAttribute("aria-label")}，${compact.detail}`);
    }
  }
  renderTraps(els.playerTraps, state.player, "player");
  renderTraps(els.aiTraps, state.ai, "ai");
  renderHand(animationKey);
  renderGraveTargets();
  renderTimeline();
  renderFocusedCardInspector();
  renderBattlePreview();
  renderAttackRoutes();
  renderAiReveal();
  playScenarioStoryBeats();
  playScenarioScriptedSummons();
}

function playScenarioScriptedSummons() {
  const scenario = scenarioSetups[state.scenarioId];
  const entries = Array.isArray(scenario?.scriptedSummons) ? scenario.scriptedSummons : [];
  if (entries.length === 0 || !state.started || state.gameOver) return;
  if (!state.scriptedSummonsFired) state.scriptedSummonsFired = {};
  if (!Array.isArray(state.pendingScriptedSummons)) state.pendingScriptedSummons = [];
  const events = state.gameEvents || [];
  for (const entry of entries) {
    const key = entry.id || entry.summon?.cardId;
    if (!key || state.scriptedSummonsFired[key]) continue;
    const triggered = scenarioTriggerProgress(entry, {
      events,
      resolveCardId: resolveScenarioEventCardId
    });
    if (!triggered.completed) continue;
    const summon = entry.summon || {};
    const owner = summon.owner === "player" ? state.player : state.ai;
    const alreadyPresent = (owner.field || []).some((card) => card?.id === summon.cardId);
    if (alreadyPresent) {
      state.scriptedSummonsFired[key] = true;
      continue;
    }
    if (entry.delay === "nextAiTurn") {
      state.scriptedSummonsFired[key] = true;
      if (!state.pendingScriptedSummons.some((pending) => pending.id === key)) {
        state.pendingScriptedSummons.push({ id: key, entry });
      }
      continue;
    }
    state.scriptedSummonsFired[key] = true;
    performScriptedSummon(entry);
  }
}

function performScriptedSummon(entry) {
  const summon = entry.summon || {};
  try {
    const summonEvents = dispatchSpecialSummonFromDeckFromUiState(state, summon.owner, summon.cardId, {
      mode: summon.mode || "attack",
      attackLockReason: summon.attackLock || null
    });
    const summonedEvent = summonEvents.find((event) => event.type === "MONSTER_SUMMONED");
    const card = summonedEvent ? findRuntimeCard(summonedEvent.cardId)?.card : null;
    if (card) {
      playSound("summon");
      animateAvatar(summon.owner, "cast");
      playEpicAction("神威再临", "draw", 1300);
      if (card.archetype === "三曜神格" || card.archetype === "神格") {
        showAce(card, summon.owner, `${card.name}，再临！`);
      } else {
        playVoice(summon.owner, "summon", `${card.name}，再临！`);
      }
      addLog(`神殿的意志重新凝聚——${card.name} 降临！`, cardLogMeta(card, { actor: summon.owner, type: "summon" }));
    }
  } catch (error) {
    state.ruleCheckIssue = error.message || "神威再临召唤失败。";
    addLog(`规则引擎拒绝再临召唤：${state.ruleCheckIssue}`);
    console.error(error);
  }
}

function dispatchPendingScriptedSummons() {
  const pending = Array.isArray(state.pendingScriptedSummons) ? state.pendingScriptedSummons.splice(0) : [];
  for (const { entry } of pending) {
    if (state.gameOver) break;
    const summon = entry.summon || {};
    const owner = summon.owner === "player" ? state.player : state.ai;
    const alreadyPresent = (owner.field || []).some((card) => card?.id === summon.cardId);
    if (alreadyPresent) continue;
    performScriptedSummon(entry);
  }
}

function playScenarioStoryBeats() {
  const scenario = scenarioSetups[state.scenarioId];
  const beats = Array.isArray(scenario?.storyBeats) ? scenario.storyBeats : [];
  if (beats.length === 0 || !state.started) return;
  if (!Number.isFinite(state.storyBeatCursor)) state.storyBeatCursor = 0;
  if (!state.storyBeatsFired) state.storyBeatsFired = {};
  const events = state.gameEvents || [];
  let cursor = state.storyBeatCursor;
  for (const beat of beats) {
    if (!beat || !beat.id || !beat.line || state.storyBeatsFired[beat.id]) continue;
    const progress = scenarioTriggerProgress(beat, {
      events,
      afterEventId: cursor,
      resolveCardId: resolveScenarioEventCardId
    });
    if (!progress.completed) continue;
    state.storyBeatsFired[beat.id] = true;
    const speaker = beat.speaker === "player" ? "你" : "对手";
    addLog(`${speaker}：${beat.line}`, {
      actor: beat.speaker === "player" ? "player" : "ai",
      kind: "story"
    });
    announce(beat.line);
    if (!beat.spokenOnSummon) {
      playDuelistLine(beat.speaker === "player" ? "player" : "ai", beat.line, true, "story");
    }
  }
  state.storyBeatCursor = events.reduce((max, event) => Math.max(max, Number(event.id) || 0), cursor);
}

function resolveScenarioEventCardId(cardId) {
  return findRuntimeCard(cardId)?.card?.id || cardDefinitionById(cardId)?.id || cardId;
}

function renderBattlePreview() {
  const preview = state.battlePreview || selectedAttackPreview();
  renderBattlePreviewElement(document, els.battlePreview, preview);
  els.fieldBattlePreview.dataset.compact = String(hasAttackConfirmation());
  renderBattlePreviewElement(document, els.fieldBattlePreview, preview);
}

function renderAttackRoutes() {
  if (!els.attackRouteLayer || !els.duelArena || !hasSelectedAttackIntent()) {
    return renderAttackRouteLayer({ document, root: els.attackRouteLayer });
  }
  const attackerIndex = state.selected.index;
  const projection = projectBattleFromUiState(state, "player", { attackerIndex });
  const attackerSlot = els.playerField.querySelector(`[data-index="${attackerIndex}"]`);
  const attacker = attackerSlot?.querySelector(".field-monster-card") || attackerSlot;
  const targets = projection.attackActions
    .map((action) => ({
      targetIndex: action.targetIndex,
      element: action.targetIndex < 0
        ? els.aiPanel
        : els.aiField.querySelector(`[data-index="${action.targetIndex}"] .field-monster-card`)
    }))
    .filter((entry) => entry.element);
  return renderAttackRouteLayer({
    document,
    root: els.attackRouteLayer,
    reference: els.duelArena,
    attacker,
    targets,
    activeTargetIndex: state.attackPreviewTargetIndex
  });
}

function isAttackTargetSlot(ownerName, index) {
  if (ownerName !== "ai" || state.pendingTarget) return false;
  if (!canPlayerAct() || state.selected?.zone !== "playerField") return false;
  const projection = projectBattleFromUiState(state, "player", { attackerIndex: state.selected.index });
  return projection.inAttackIntentWindow && projection.targetIndexes.includes(index);
}

function canPlayerTargetAiPanel() {
  if (state.pendingTarget || !canPlayerAct() || state.selected?.zone !== "playerField") return false;
  const projection = projectBattleFromUiState(state, "player", { attackerIndex: state.selected.index });
  return projection.inAttackIntentWindow && projection.canDirectAttack;
}

function showSelectedAttackTargetPreview(targetIndex) {
  if (!canPlayerAct() || !hasSelectedAttackIntent() || hasAttackConfirmation()) return;
  const attackerIndex = state.selected.index;
  const attacker = state.player.field[attackerIndex];
  const projection = projectBattleFromUiState(state, "player", { attackerIndex });
  if (!attacker || !projection.attackActions.some((action) => action.targetIndex === targetIndex)) return;
  const target = targetIndex >= 0 ? state.ai.field[targetIndex] : null;
  state.attackPreviewTargetIndex = targetIndex;
  showBattlePreview(attacker, target, state.player, state.ai);
  renderBattlePreview();
  renderAttackRoutes();
}

function restoreSelectedAttackPreview() {
  if (!hasSelectedAttackIntent() || hasAttackConfirmation()) return;
  clearBattlePreview({ preserveAttackIntent: true });
  renderBattlePreview();
  renderAttackRoutes();
}

function renderField(root, duelist, owner, animationKey) {
  const fieldSpellTargetActive = ["ownMonster", "enemyMonster"].includes(state.pendingTarget?.mode)
    && state.pendingTarget?.effect !== "splitToken";
  renderMonsterZones({
    document,
    root,
    duelist,
    owner,
    state,
    animationKey,
    assetForCard: monsterAsset,
    targetableAt: (index) => isPendingTargetSlot(owner, index),
    targetSelectedAt: (index) => isSelectedTargetSelection(state.pendingTarget, owner, index),
    attackTargetableAt: (index) => isAttackTargetSlot(owner, index),
    attackChosenAt: (index) => owner === "ai" && hasAttackConfirmation() && state.attackPreviewTargetIndex === index,
    attackReadinessAt: (index) => explainMonsterAttackReadinessFromUiState(state, owner, index),
    selectedTributeIndexes: owner === "player" ? selectedTributeIndexes() : [],
    selectedFusionIndexes: owner === "player" ? selectedFusionIndexes() : [],
    materialTargetAt: (index) => {
      const card = duelist.field[index];
      const tributeSelected = owner === "player" && selectedTributeIndexes().includes(index);
      if (state.pendingTribute) return describeTributeTarget({ owner, card, selected: tributeSelected });
      const fusionSelected = owner === "player" && selectedFusionIndexes().includes(index);
      if (state.pendingFusion?.resultId) return currentFusionMaterialTarget(owner, card, fusionSelected);
      return null;
    },
    splitTargetAt: (index) => state.pendingTarget?.effect === "splitToken"
      ? describeSplitTokenTarget({ owner, card: duelist.field[index] })
      : null,
    spellTargetAt: (index) => fieldSpellTargetActive
      ? validateCurrentTarget(owner, index, "field")
      : null,
    placementTargetAt: (index) => {
      const placement = currentHandPlacementSelection();
      if (owner !== "player" || placement?.kind !== "summon") return null;
      const open = placement.indexes.includes(index);
      return {
        ok: open,
        kind: placement.kind,
        label: open ? "可召唤" : "不可召唤",
        reason: open
          ? `可将「${placement.card.name}」召唤到怪兽区 ${index + 1}。`
          : `怪兽区 ${index + 1} 已被占用。`
      };
    },
    effectMarkersAt: (index) => fieldEffectMarkers(duelist.field[index], duelist),
    onSlotClick: (index) => {
      const interaction = { directActivate: directActivationTracker.register(`${owner}:field:${index}`) };
      return owner === "player" ? handlePlayerSlot(index, interaction) : handleAiSlot(index, interaction);
    },
    onSlotDoubleClick: (index) => owner === "player"
      ? handlePlayerSlot(index, { directActivate: true })
      : handleAiSlot(index, { directActivate: true }),
    onCardClick: (index) => {
      const interaction = { directActivate: directActivationTracker.register(`${owner}:field:${index}`) };
      return owner === "player" ? selectPlayerMonster(index, interaction) : handleAiSlot(index, interaction);
    },
    onAttackPreview: showSelectedAttackTargetPreview,
    onAttackPreviewRestore: restoreSelectedAttackPreview
  });
}

function renderTraps(root, duelist, owner) {
  const pendingAttack = currentEngineMachine()?.pendingAttack;
  renderSupportZones({
    document,
    root,
    duelist,
    owner,
    state,
    assetForCard: monsterAsset,
    targetableAt: (index) => isPendingTrapTargetSlot(owner, index),
    targetSelectedAt: (index) => isSelectedTargetSelection(state.pendingTarget, owner, index, "traps"),
    spellTargetAt: (index) => isSupportTargetSelection(state.pendingTarget)
      ? validateCurrentTarget(owner, index, "traps")
      : null,
    placementTargetAt: (index) => {
      const placement = currentHandPlacementSelection();
      if (owner !== "player" || placement?.kind !== "set") return null;
      const open = placement.indexes.includes(index);
      return {
        ok: open,
        kind: placement.kind,
        label: open ? "可盖放" : "不可盖放",
        reason: open
          ? `可将「${placement.card.name}」盖放到魔陷区 ${index + 1}。`
          : `魔陷区 ${index + 1} 已被占用。`
      };
    },
    afterAttackLockAt: (index) => {
      if (!pendingAttack?.afterAttackTargetCardId || pendingAttack.afterAttackTargetPlayerId !== owner) return null;
      const cardAtIndex = duelist.traps[index];
      const lockedAtIndex = runtimeCardId(cardAtIndex) === pendingAttack.afterAttackTargetCardId
        || pendingAttack.afterAttackTargetIndex === index;
      if (!lockedAtIndex) return null;
      return {
        sourceName: findRuntimeCard(pendingAttack.attackerCardId)?.card?.name || "攻击怪兽"
      };
    },
    onSlotClick: (index) => {
      const interactionKey = owner === "player" && state.pendingTrapChoice
        ? `trap-response:${index}`
        : `${owner}:traps:${index}`;
      const interaction = { directActivate: directActivationTracker.register(interactionKey) };
      return owner === "player" ? handlePlayerTrapSlot(index, interaction) : handleAiTrapSlot(index, interaction);
    },
    onSlotDoubleClick: (index) => owner === "player"
      ? handlePlayerTrapSlot(index, { directActivate: true })
      : handleAiTrapSlot(index, { directActivate: true }),
    onCardClick: (card, index) => {
      if (owner === "player" && state.pendingTrapChoice) {
        return interactWithPendingTrapChoice(index, {
          directActivate: directActivationTracker.register(`trap-response:${index}`)
        });
      }
      if (touchArena.matches && !state.pendingTarget && !state.pendingTrapChoice) {
        return openCardDetail(card);
      }
      state.selected = null;
      clearBattlePreview();
      showDetail(card);
      render();
      if (canPlayerAct()) resumePlayerIdleCountdownAfterPassiveIntent();
    },
    onCardDoubleClick: (_card, index) => {
      if (owner === "player" && state.pendingTrapChoice) {
        return interactWithPendingTrapChoice(index, { directActivate: true });
      }
      if (state.pendingTarget) {
        return owner === "player"
          ? handlePlayerTrapSlot(index, { directActivate: true })
          : handleAiTrapSlot(index, { directActivate: true });
      }
      if (owner === "player") return activatePendingTrapChoice(index);
      return false;
    }
  });
}

function handActionInfo(card) {
  // Display order can change independently of the engine's hand. Resolve the
  // actual card for every readiness check, just as selection/activation does.
  const handIndex = state.player.hand.findIndex((entry) => entry.uid === card.uid);
  const selected = state.selected?.zone === "hand" && state.selected.uid === card.uid;
  const targetSelection = card.type === "spell"
    ? pendingTargetForCard(card, handIndex, spellEffects)
    : null;
  const needsTarget = spellNeedsManualTarget(state.player, card, spellEffects);
  const activeTargetSelection = state.pendingTarget?.handUid === card.uid;
  const timing = handActionTiming(card);
  let action = describeHandAction(card, {
    started: true,
    canAct: true,
    paused: false,
    pendingTarget: state.pendingTarget,
    selected,
    hasMonsterZone: state.player.field.some((slot) => !slot),
    hasTrapZone: state.player.traps.some((slot) => !slot),
    summonedThisTurn: state.player.normalSummonsUsed > 0,
    extraSummon: state.player.extraSummon,
    monsterValidation: card.type === "monster" ? explainSummonMonsterFromUiState(state, "player", handIndex) : { ok: true },
    trapValidation: card.type === "trap" ? explainSetTrapFromUiState(state, "player", handIndex) : { ok: true },
    spellValidation: card.type === "spell" ? validateSpell(state.player, state.ai, card, handIndex) : { ok: true },
    spellNeedsManualTarget: needsTarget,
    spellTargetPrompt: activeTargetSelection
      ? currentTargetSelectionDisplay().text
      : needsTarget
      ? targetSelection?.effect === "splitToken"
        ? currentSplitTokenDisplay().text
        : targetSelectionPrompt(targetSelection)
      : state.pendingTarget
        ? currentTargetSelectionDisplay().text
        : ""
  });
  if (card.type === "spell" && fusionDefinition(card)) {
    const fusion = fusionDefinition(card);
    if (!fusionSummonReady(card)) {
      action = {
        ok: false,
        label: "素材不足",
        reason: `需要手牌或场上的 ${fusionMaterialNames(fusion.materials)}，并且手牌或卡组里要有融合怪兽。`
      };
    } else {
      const status = state.pendingFusion?.handUid === card.uid ? fusionSelectionStatus() : null;
      const display = status ? currentFusionSelectionDisplay() : null;
      action = {
        ...action,
        label: status?.needsResult ? "选择融合结果" : status ? `融合 ${status.selectedCount}/${status.requiredCount}` : "融合召唤",
        reason: display
          ? display.text
          : `确认后选择 ${fusionMaterialNames(fusion.materials)} 作为融合素材。`
      };
    }
  }
  const tributeAction = tributeSelectionAction(card, state.pendingTribute, state.player.field, action);
  if (tributeAction) {
    action = {
      ...tributeAction,
      reason: state.pendingTribute?.handUid === card.uid
        ? currentTributeSelectionDisplay().text
        : tributeAction.reason
    };
  }
  return projectHandAction({
    card,
    handIndex,
    ruleAction: action,
    timing,
    targetSelection,
    pendingTarget: state.pendingTarget,
    duelists: { player: state.player, ai: state.ai }
  });
}

function orderedPlayerHand() {
  const cards = handOrderMode === "type"
    ? sortHandCardsByType(state.player.hand, handDisplayOrder)
    : reconcileHandOrder(state.player.hand, handDisplayOrder);
  handDisplayOrder = cards.map((card) => card.uid);
  return cards;
}

function moveDisplayedHandCard(card, direction) {
  handOrderMode = "custom";
  handDisplayOrder = shiftHandCard(handDisplayOrder, card.uid, direction);
  if (els.handOrderStatus) els.handOrderStatus.textContent = `已移动「${card.name}」。`;
  renderHand();
}

function insertDisplayedHandCard(sourceUid, beforeUid) {
  const source = state.player.hand.find((card) => card?.uid === sourceUid);
  handOrderMode = "custom";
  const currentOrder = reconcileHandOrder(state.player.hand, handDisplayOrder).map((card) => card.uid);
  handDisplayOrder = insertHandCard(currentOrder, sourceUid, beforeUid);
  if (els.handOrderStatus && source) els.handOrderStatus.textContent = `已将「${source.name}」插入新位置。`;
  renderHand();
}

function sortDisplayedHandByType() {
  const cards = sortHandCardsByType(state.player.hand, handDisplayOrder);
  handOrderMode = "type";
  handDisplayOrder = cards.map((card) => card.uid);
  if (els.handOrderStatus) els.handOrderStatus.textContent = "已按怪兽、魔法、陷阱整理；怪兽按星级从高到低排列。";
  renderHand();
}

function resetDisplayedHandOrder() {
  handOrderMode = "draw";
  handDisplayOrder = state.player.hand.map((card) => card.uid);
  if (els.handOrderStatus) els.handOrderStatus.textContent = "已恢复当前手牌的摸牌顺序。";
  renderHand();
}

function renderHand(animationKey) {
  const cards = orderedPlayerHand();
  const showToolbar = state.started && cards.length > 1;
  if (els.handToolbar) els.handToolbar.hidden = !showToolbar;
  if (els.handOrderStatus) els.handOrderStatus.hidden = !showToolbar;
  if (els.handSortType) {
    const typeSorting = handOrderMode === "type";
    els.handSortType.hidden = !showToolbar;
    els.handSortType.textContent = "按类型";
    els.handSortType.setAttribute("aria-pressed", String(typeSorting));
    els.handSortType.title = typeSorting
      ? "当前按怪兽、魔法、陷阱排列；直接拖动任意卡牌可改为自定义顺序"
      : "立即按怪兽、魔法、陷阱整理；后续抽牌会继续按类型归位";
  }
  if (els.handResetOrder) els.handResetOrder.hidden = !showToolbar || handOrderMode === "draw";
  els.handToolbar?.setAttribute("data-order-mode", handOrderMode);
  els.hand?.setAttribute("data-direct-reorder", String(showToolbar));
  els.hand?.setAttribute("data-order-mode", handOrderMode);
  renderHandCards({
    document,
    root: els.hand,
    cards,
    animationKey,
    assetForCard: monsterAsset,
    actionForCard: handActionInfo,
    selectedZone: state.selected?.zone,
    selectedUid: state.selected?.uid,
    started: state.started,
    canAct: canPlayerAct(),
    fusionTargetForCard: (card) => {
      const selected = Boolean(state.pendingFusion) && selectedFusionHandUids().includes(card.uid);
      return state.pendingFusion?.resultId && card.uid !== state.pendingFusion.handUid
        ? currentFusionMaterialTarget("player", card, selected)
        : null;
    },
    fusionSelectedUids: state.pendingFusion ? selectedFusionHandUids() : [],
    directReorder: showToolbar,
    reorderGrip: true,
    onMoveCard: moveDisplayedHandCard,
    onInsertCard: insertDisplayedHandCard,
    onCardDetail: openCardDetail,
    onCardClick: (card) => selectHandCard(card.uid, {
      directActivate: directActivationTracker.register(`hand:${card.uid}`)
    }),
    onCardDoubleClick: (card) => selectHandCard(card.uid, { directActivate: true })
  });
}

function renderGraveTargets() {
  const pending = state.pendingTarget;
  const grave = ["ownGraveMonster", "ownGraveCard"].includes(pending?.mode);
  const targets = collectLegalTargetSelections(pending, { player: state.player, ai: state.ai });
  const compactTarget = currentTargetSelectionDisplay(pending).singleTarget;
  for (const root of [els.graveTargets, els.fieldTargets]) {
    if (!root) continue;
    const active = Boolean(pending) && !compactTarget && (root === els.graveTargets ? grave : !grave);
    root.hidden = !active;
    if (!active) {
      root.replaceChildren();
      delete root.dataset.summary;
      continue;
    }
    if (grave) {
      const total = state.player.grave.filter(Boolean).length;
      const omitted = total - targets.length;
      root.dataset.summary = `${pending.mode === "ownGraveMonster" ? "可召唤" : "可选择"} ${targets.length} / 墓地 ${total}${omitted ? ` · 已隐藏 ${omitted} 张不符合条件的卡` : ""}`;
      root.setAttribute("aria-label", root.dataset.summary);
    }
    renderTargetOptions({
      document, root, targets, selection: pending,
      selectedAt: (target) => isSelectedTargetSelection(pending, target.owner, target.index, target.zone),
      definitionForCard: (card) => cardDefinitionById(card.id),
      assetForCard: monsterAsset,
      onSelect: (target, doubleClick) => interactWithPendingSpellTarget(target.owner, target.index, target.zone, {
        directActivate: doubleClick || directActivationTracker.register(`${target.owner}:${target.zone}:${target.index}`)
      }),
      onDetail: (card, key) => openCardDetail(cardDefinitionById(card.id) || card, { returnToTarget: { pending, root, key } })
    });
  }
}

function renderChainHistory() {
  renderChainHistoryPanel({
    document,
    elements: els,
    events: state.gameEvents,
    findCard: findRuntimeCard,
    expanded: chainHistoryExpanded,
    onCardClick: openCardDetail
  });
}

function renderTimeline() {
  renderTimelinePanel({
    document,
    elements: els,
    timeline: state.timeline,
    gameEvents: state.gameEvents,
    chainHistoryExpanded,
    findCard: findRuntimeCard,
    findTimelineCard: cardDefinitionById,
    onCardClick: openCardDetail
  });
}

function toggleSound() {
  toggleAudioSound({ previewSound: "turn" });
  render();
}

function toggleMusic() {
  const enabled = toggleBackgroundMusic();
  if (enabled && state.started && !state.paused && !state.gameOver) {
    playMusic(currentMusicMode());
  }
  render();
}

function changeMusicVolume(event) {
  setMusicVolume(Number(event.currentTarget.value) / 100);
  event.currentTarget.style.setProperty("--music-volume", `${event.currentTarget.value}%`);
}

function toggleVoice() {
  toggleAudioVoice({ owner: "player", key: "start", text: "语音提示已开启。", force: true });
  render();
}

function showAce(card, owner = "player", arrivalLine = "") {
  playSound("ace");
  playDuelistLine(owner, arrivalLine || lineFor(owner, "ace", card), true, "ace");
  els.aceOverlay.classList.remove("show");
  void battleVfx.playSummon(card, owner).then(({ played, cancelled }) => {
    if (played || cancelled) return;
    els.aceName.textContent = card.name + " 登场";
    els.aceIcon.textContent = card.icon;
    els.aceLine.textContent = aceLine(card);
    els.aceOverlay.classList.remove("fire", "wind", "shadow", "light");
    if (card.element) els.aceOverlay.classList.add(card.element);
    void els.aceOverlay.offsetWidth;
    els.aceOverlay.classList.add("show");
    window.setTimeout(() => els.aceOverlay.classList.remove("show"), 2300);
  });
}

function showGuide() {
  clearPlayerIdleTimers();
  els.guideModal.classList.add("show");
}

function closeGuide() {
  markGuideSeen();
  if (lobbyMode === "guide") return window.top.location.replace("/");
  els.guideModal.classList.remove("show");
  if (state.started && !state.paused && state.turn === "player" && state.phase === PHASES.draw && !state.gameOver) {
    scheduleOpeningDraw(450);
  } else {
    resetPlayerIdleCountdown();
  }
}

function hasSeenGuide() {
  if (BROWSER_TEST_MODE) return true;
  try {
    return window.localStorage?.getItem("starDuelGuideSeen") === "1";
  } catch (error) {
    return true;
  }
}

function markGuideSeen() {
  try {
    window.localStorage?.setItem("starDuelGuideSeen", "1");
  } catch (error) {
    // Storage is optional; the guide button remains available.
  }
}

document.addEventListener("pointerdown", () => {
  unlockAudio();
  unlockMusic();
  if (state.started && !state.paused && state.pendingOpeningDraw && state.turn === "player" && state.phase === PHASES.draw && !state.gameOver) {
    window.setTimeout(autoPlayerDraw, 250);
  }
}, { capture: true });

els.guideBtn.addEventListener("click", showGuide);
els.guideClose.addEventListener("click", closeGuide);
els.startBtn.addEventListener("click", startGame);
els.pauseBtn.addEventListener("click", togglePause);
els.skipAttackBtn.addEventListener("click", skipPlayerAttack);
els.endTurnBtn.addEventListener("click", manualEndPlayerTurn);
els.soundBtn.addEventListener("click", toggleSound);
els.musicBtn.addEventListener("click", toggleMusic);
els.musicVolume.addEventListener("input", changeMusicVolume);
els.voiceBtn.addEventListener("click", toggleVoice);
els.handConfirmBtn.addEventListener("click", () => {
  confirmSelectedHandAction();
});
els.handCancelBtn.addEventListener("click", cancelSelectedHandAction);
els.choiceConfirmBtn.addEventListener("click", () => {
  confirmSelectedHandAction();
});
els.choiceCancelBtn.addEventListener("click", cancelSelectedHandAction);
els.modeBtn.addEventListener("click", toggleSelectedMode);
els.detailAttackBtn?.addEventListener("click", handleFieldAttackAction);
els.detailSelectionCancelBtn?.addEventListener("click", cancelSelectedMonsterAction);
els.fieldAttackBtn?.addEventListener("click", handleFieldAttackAction);
els.fieldModeBtn?.addEventListener("click", toggleSelectedMode);
els.fieldDetailBtn?.addEventListener("click", openSelectedMonsterDetail);
els.fieldCancelBtn?.addEventListener("click", cancelSelectedMonsterAction);
els.duelField?.addEventListener("click", handleDuelFieldBackgroundClick);
els.detailBtn.addEventListener("click", openFocusedCardDetail);
if (els.fusionPreviewDetail) {
  els.fusionPreviewDetail.addEventListener("click", () => {
    const resultId = state.pendingFusion?.resultId || els.fusionPreviewDetail.dataset.cardId;
    if (resultId) openCardDetail(resultId);
  });
}
els.aiPanel.addEventListener("click", handleAiPanelAttack);
els.aiPanel.addEventListener("pointerenter", () => showSelectedAttackTargetPreview(-1));
els.aiPanel.addEventListener("pointerleave", restoreSelectedAttackPreview);
els.aiPanel.addEventListener("focus", () => showSelectedAttackTargetPreview(-1));
els.aiPanel.addEventListener("blur", restoreSelectedAttackPreview);
window.addEventListener("resize", () => window.requestAnimationFrame(renderAttackRoutes));
els.aiPanel.addEventListener("keydown", (event) => {
  if (!canPlayerTargetAiPanel() || !["Enter", " "].includes(event.key)) return;
  event.preventDefault();
  handleAiPanelAttack();
});
els.zoomClose.addEventListener("click", closeCardDetail);
els.cardModal?.addEventListener("click", (event) => {
  if (event.target === els.cardModal) closeCardDetail();
});
els.cardModal?.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  event.preventDefault();
  closeCardDetail();
});
els.aiRevealDetail.addEventListener("click", () => {
  if (pendingAiReveal?.cardId) openCardDetail(pendingAiReveal.cardId, { returnToPlayback: els.aiRevealDetail });
});
els.aiRevealContinue.addEventListener("click", confirmAiRevealContinue);
els.aiActionPause.addEventListener("click", () => {
  aiPlaybackPaused = !aiPlaybackPaused;
  syncAiPlaybackPause();
  renderAiReveal();
});
els.aiHistoryToggle.addEventListener("click", () => {
  aiHistoryOpen = true;
  syncAiPlaybackPause();
  clearPlayerIdleTimers();
  renderAiReveal();
  els.aiHistoryClose.focus({ preventScroll: true });
});
els.aiHistoryClose.addEventListener("click", () => {
  aiHistoryOpen = false;
  syncAiPlaybackPause();
  renderAiReveal();
  els.aiHistoryToggle.focus({ preventScroll: true });
  resetPlayerIdleCountdown();
});
els.chainYes.addEventListener("click", confirmTrapChoice);
els.chainNo.addEventListener("click", () => answerChain(false));
els.restartBtn.addEventListener("click", prepareGame);
if (els.chainHistoryToggle) {
  els.chainHistoryToggle.addEventListener("click", () => {
    chainHistoryExpanded = !chainHistoryExpanded;
    renderChainHistory();
    resetPlayerIdleCountdown();
  });
}
if (els.scenarioHintToggle) {
  els.scenarioHintToggle.addEventListener("click", () => {
    scenarioHintsVisible = !scenarioHintsVisible;
    render();
  });
}
if (els.preDuelDeckToggle) {
  els.preDuelDeckToggle.addEventListener("click", openDeckBrowser);
}
if (els.deckBrowserClose) els.deckBrowserClose.addEventListener("click", closeDeckBrowser);
if (els.deckBrowserPrev) els.deckBrowserPrev.addEventListener("click", () => navigateDeckBrowser(-1));
if (els.deckBrowserNext) els.deckBrowserNext.addEventListener("click", () => navigateDeckBrowser(1));
if (els.deckBrowserModal) {
  els.deckBrowserModal.addEventListener("click", (event) => {
    if (event.target === els.deckBrowserModal) closeDeckBrowser();
  });
  els.deckBrowserModal.addEventListener("keydown", (event) => {
    if (!els.deckBrowserModal.classList.contains("show")) return;
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      navigateDeckBrowser(-1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      navigateDeckBrowser(1);
    } else if (event.key === "Escape") {
      event.preventDefault();
      closeDeckBrowser();
    }
  });
}
if (els.deckBrowserStage) {
  els.deckBrowserStage.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary) return;
    deckBrowserPointerStartX = event.clientX;
  });
  els.deckBrowserStage.addEventListener("pointerup", (event) => {
    if (deckBrowserPointerStartX == null) return;
    const offset = deckBrowserSwipeOffset(deckBrowserPointerStartX, event.clientX);
    deckBrowserPointerStartX = null;
    if (offset) navigateDeckBrowser(offset);
  });
  els.deckBrowserStage.addEventListener("pointercancel", () => {
    deckBrowserPointerStartX = null;
  });
}
if (els.handSortType) els.handSortType.addEventListener("click", sortDisplayedHandByType);
if (els.handResetOrder) els.handResetOrder.addEventListener("click", resetDisplayedHandOrder);
els.modalRestart.addEventListener("click", () => {
  if (state.gameOver) {
    prepareGame();
  } else {
    startGame();
  }
});
if (els.modalReviewLog) {
  els.modalReviewLog.addEventListener("click", () => {
    els.modal.classList.remove("show");
    resetPlayerIdleCountdown();
  });
}
[els.roleSelect, els.deckSelect, els.aiSelect, els.scenarioSelect].filter(Boolean).forEach((select) => {
  select.addEventListener("change", () => {
    if (select === els.scenarioSelect) {
      scenarioHintsVisible = true;
      closeDeckBrowser();
      state.activeCampaign = null;
    }
    applySetupChoices();
    render();
  });
});

if (els.campaignList) {
  els.campaignList.addEventListener("click", (event) => {
    const reward = event.target.closest("[data-campaign-reward]");
    if (reward && !reward.disabled) {
      startCampaignReward(reward.dataset.campaignId, reward.dataset.campaignReward);
      return;
    }
    const button = event.target.closest("[data-campaign-chapter]");
    if (!button || button.disabled) return;
    startCampaignChapter(button.dataset.campaignId, button.dataset.campaignChapter);
  });
}

if (BROWSER_TEST_MODE) {
  window.__starDuelTest = Object.freeze({
    musicStatus,
    snapshot: createTestSnapshot({
      testMode: BROWSER_TEST_MODE,
      state,
      els,
      currentPlayerActions
    })
  });
}

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    pauseMusic({ fadeMs: 120 });
  } else if (state.started && !state.paused && !state.gameOver && state.musicOn) {
    playMusic(currentMusicMode());
  }
});

if (els.deckEditBtn) {
  els.deckEditBtn.addEventListener("click", openDeckEditor);
}
bindDeckEditorEvents(els, deckEditorHandlers);

initializeSetupControls();
prepareGame();
if (lobbyMode === "deck") {
  els.deckEditorClose.setAttribute("aria-label", "返回大厅");
  openDeckEditor();
} else if (lobbyMode === "guide") {
  els.guideClose.textContent = "返回大厅";
  showGuide();
}
scheduleBrowserSmoke({
  smoke: BROWSER_SMOKE,
  state,
  els,
  currentPlayerActions,
  render,
  aiSpellDecisions: aiSpellDecisionsForSmoke,
  showAiRevealForSmoke: waitForAiReveal
});
