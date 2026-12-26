const COMPACT_WORKSPACE_QUERY = "(max-width: 1040px)";
const SPACIOUS_SETTINGS_QUERY = "(min-width: 1440px) and (min-height: 680px)";
const SPACIOUS_WORKSPACE_QUERY = "(min-width: 1600px) and (min-height: 900px)";
const GUTTER_WORKSPACE_QUERY = "(min-width: 2400px) and (min-height: 1200px)";
const EMPTY_DETAIL_TITLE = "选择一张卡";

function setControlExpanded(control, expanded) {
  if (!control) return;
  control.setAttribute("aria-expanded", String(expanded));
}

export function createDuelTableController(documentRef = document) {
  const body = documentRef.body;
  const utilityToggle = documentRef.querySelector("#utilityMenuToggle");
  const utilityMenu = documentRef.querySelector("#utilityMenu");
  const detailDrawer = documentRef.querySelector("#detailDrawer");
  const timelineDrawer = documentRef.querySelector("#timelineDrawer");
  const detailToggle = documentRef.querySelector("#detailDrawerToggle");
  const timelineToggle = documentRef.querySelector("#timelineDrawerToggle");
  const reviewLog = documentRef.querySelector("#modalReviewLog");
  const detailClose = documentRef.querySelector("#detailDrawerClose");
  const timelineClose = documentRef.querySelector("#timelineDrawerClose");
  const detailName = documentRef.querySelector("#detailName");
  const detailDrawerTitle = documentRef.querySelector("#detailDrawerTitle");
  const timelineCount = documentRef.querySelector("#timelineCount");
  const timelineBadge = documentRef.querySelector("#timelineDrawerBadge");
  const timeline = documentRef.querySelector("#timeline");
  const timelineZoomOut = documentRef.querySelector("#timelineZoomOut");
  const timelineZoomIn = documentRef.querySelector("#timelineZoomIn");
  const timelineZoomValue = documentRef.querySelector("#timelineZoomValue");
  const timelineFollowLatest = documentRef.querySelector("#timelineFollowLatest");
  const timelinePendingCount = documentRef.querySelector("#timelinePendingCount");
  const timelineFilters = [...documentRef.querySelectorAll("[data-timeline-filter]")];
  const chainHistoryToggle = documentRef.querySelector("#chainHistoryToggle");
  const field = documentRef.querySelector(".duel-table .field");
  const hand = documentRef.querySelector("#hand");
  const handStack = documentRef.querySelector(".hand-stack");
  const handPageBack = documentRef.querySelector("#handPageBack");
  const handPageNext = documentRef.querySelector("#handPageNext");
  const handReadiness = documentRef.querySelector("#handReadiness");
  const readyCards = () => hand?.querySelectorAll(".card.action-ready:not(.action-blocked)") || [];
  let locatedUid = "";
  let highlightTimer;
  const handPanel = documentRef.querySelector(".hand-panel");
  const handGuide = documentRef.querySelector("#handGuide");
  const handReadyCount = documentRef.querySelector("#handReadyCount");
  const handReadyLabel = documentRef.querySelector("#handReadyLabel");
  const handCommand = documentRef.querySelector("#handCommand");
  const handCommandTitle = documentRef.querySelector("#handCommandTitle");
  const handCommandHint = documentRef.querySelector("#handCommandHint");
  const handCommandSignal = documentRef.querySelector("#handCommandSignal");
  const choiceActions = documentRef.querySelector("#choiceActions");
  const fieldActionBar = documentRef.querySelector("#fieldActionBar");
  const phaseSteps = [...documentRef.querySelectorAll("[data-phase-step]")];
  const roleSelect = documentRef.querySelector("#roleSelect");
  const deckSelect = documentRef.querySelector("#deckSelect");
  const aiSelect = documentRef.querySelector("#aiSelect");
  const scenarioSelect = documentRef.querySelector("#scenarioSelect");
  const setupSelects = [roleSelect, deckSelect, aiSelect, scenarioSelect].filter(Boolean);
  const prepNav = documentRef.querySelector(".prep-nav");
  const prepMatch = documentRef.querySelector(".prep-match");
  const prepModal = prepNav?.closest("#modal");
  function selectPrepView(view) {
    if (!prepModal) return;
    prepModal.dataset.prep = view;
    for (const button of prepNav.querySelectorAll("button")) {
      button.setAttribute("aria-pressed", String(button.dataset.view === view));
    }
    prepModal.querySelector("#setupPanel").scrollTop = 0;
  }
  function changePrepView(event) {
    const view = event.target.closest("button")?.dataset.view;
    if (view) selectPrepView(view);
  }
  if (prepModal) {
    selectPrepView("quick");
    prepNav.addEventListener("click", changePrepView);
  }
  const setupReadySummary = documentRef.querySelector("#setupReadySummary");
  const setupReadyMode = documentRef.querySelector("#setupReadyMode");
  const compactWorkspace = window.matchMedia(COMPACT_WORKSPACE_QUERY);
  const spaciousSettings = window.matchMedia(SPACIOUS_SETTINGS_QUERY);
  const spaciousWorkspace = window.matchMedia(SPACIOUS_WORKSPACE_QUERY);
  const gutterWorkspace = window.matchMedia(GUTTER_WORKSPACE_QUERY);
  const drawers = {
    detail: { root: detailDrawer, toggle: detailToggle },
    timeline: { root: timelineDrawer, toggle: timelineToggle }
  };
  let openDrawer = "";
  let lastDetailName = "";
  let chainHistoryVisible = Boolean(chainHistoryToggle && !chainHistoryToggle.hidden);
  const timelineScales = [85, 100, 115, 130];
  let timelineScaleIndex = 1;
  let timelineDrag = null;
  let latestTimelineStep = Number(timeline?.dataset.timelineLatestStep) || 0;
  let pendingTimelineCount = 0;
  let lastAutoFocusedHandUid = "";
  let handViewportFrame = 0;

  function setUtilityMenu(open) {
    const expanded = spaciousSettings.matches || Boolean(open);
    if (utilityMenu) utilityMenu.hidden = !expanded;
    if (utilityToggle) utilityToggle.hidden = spaciousSettings.matches;
    setControlExpanded(utilityToggle, expanded);
  }

  function setDrawer(name, open) {
    if (spaciousWorkspace.matches) return false;
    const next = drawers[name];
    if (!next?.root) return false;
    const expanded = Boolean(open);

    if (expanded) {
      for (const [otherName, drawer] of Object.entries(drawers)) {
        const active = otherName === name;
        drawer.root?.classList.toggle("is-open", active);
        drawer.root?.setAttribute("aria-hidden", String(!active));
        setControlExpanded(drawer.toggle, active);
      }
      openDrawer = name;
      next.toggle?.classList.remove("has-update");
    } else {
      next.root.classList.remove("is-open");
      next.root.setAttribute("aria-hidden", "true");
      setControlExpanded(next.toggle, false);
      if (openDrawer === name) openDrawer = "";
    }

    if (body) body.dataset.workspaceDrawer = openDrawer || "none";
    return true;
  }

  function toggleDrawer(name) {
    setUtilityMenu(false);
    setDrawer(name, openDrawer !== name);
  }

  function syncResponsiveWorkspace() {
    const spacious = spaciousWorkspace.matches;
    const gutter = spacious && gutterWorkspace.matches;
    if (body) body.dataset.workspaceLayout = gutter ? "gutter" : spacious ? "expanded" : "drawer";
    for (const drawer of Object.values(drawers)) {
      drawer.root?.classList.toggle("is-docked", spacious);
      drawer.root?.classList.toggle("is-open", spacious);
      drawer.root?.setAttribute("aria-hidden", String(!spacious));
      if (drawer.toggle) {
        drawer.toggle.hidden = spacious;
        setControlExpanded(drawer.toggle, spacious);
      }
    }
    for (const close of [detailClose, timelineClose]) {
      if (close) close.hidden = spacious;
    }
    openDrawer = "";
    if (body) body.dataset.workspaceDrawer = spacious ? "docked" : "none";
    setUtilityMenu(false);
  }

  function syncTimelineBadge() {
    if (!timelineBadge || !timelineCount) return;
    timelineBadge.textContent = timelineCount.textContent?.trim() || "0";
  }

  function setTimelineFilter(filter = "all") {
    const valid = timelineFilters.some((button) => button.dataset.timelineFilter === filter);
    const nextFilter = valid ? filter : "all";
    if (timelineDrawer) timelineDrawer.dataset.timelineView = nextFilter;
    for (const button of timelineFilters) {
      button.setAttribute("aria-pressed", String(button.dataset.timelineFilter === nextFilter));
    }
    if (timeline?.scrollTo) timeline.scrollTo({ top: 0, left: 0 });
    else if (timeline) {
      timeline.scrollTop = 0;
      timeline.scrollLeft = 0;
    }
    clearPendingTimeline();
  }

  function clearPendingTimeline() {
    pendingTimelineCount = 0;
    if (timelinePendingCount) timelinePendingCount.textContent = "0";
    if (timelineFollowLatest) timelineFollowLatest.hidden = true;
  }

  function showPendingTimeline(count) {
    pendingTimelineCount += Math.max(1, Number(count) || 1);
    if (timelinePendingCount) timelinePendingCount.textContent = String(pendingTimelineCount);
    if (timelineFollowLatest) {
      timelineFollowLatest.hidden = false;
      timelineFollowLatest.setAttribute("aria-label", `回到最新，${pendingTimelineCount} 条新记录`);
    }
  }

  function followLatestTimeline() {
    if (timeline?.scrollTo) {
      timeline.scrollTo({ top: 0, left: timeline.scrollLeft });
    } else if (timeline) {
      timeline.scrollTop = 0;
    }
    clearPendingTimeline();
  }

  function syncTimelineFollow() {
    const nextStep = Number(timeline?.dataset.timelineLatestStep) || 0;
    if (!latestTimelineStep) {
      latestTimelineStep = nextStep;
      return;
    }
    if (!nextStep || nextStep < latestTimelineStep) {
      latestTimelineStep = nextStep;
      clearPendingTimeline();
      return;
    }
    if (nextStep === latestTimelineStep) return;
    const addedCount = nextStep - latestTimelineStep;
    latestTimelineStep = nextStep;
    if (timeline?.dataset.timelineWasFollowing === "true" || (timeline?.scrollTop || 0) <= 12) {
      clearPendingTimeline();
      return;
    }
    showPendingTimeline(addedCount);
  }

  function syncTimelineScrollPosition() {
    if ((timeline?.scrollTop || 0) <= 12) clearPendingTimeline();
  }

  function syncTimelineScale() {
    const scale = timelineScales[timelineScaleIndex];
    if (timelineDrawer) timelineDrawer.dataset.timelineScale = String(scale);
    if (timelineZoomValue) timelineZoomValue.textContent = `${scale}%`;
    if (timelineZoomOut) timelineZoomOut.disabled = timelineScaleIndex === 0;
    if (timelineZoomIn) timelineZoomIn.disabled = timelineScaleIndex === timelineScales.length - 1;
  }

  function changeTimelineScale(direction) {
    timelineScaleIndex = Math.max(0, Math.min(timelineScales.length - 1, timelineScaleIndex + direction));
    syncTimelineScale();
  }

  function stopTimelineDrag(event) {
    if (!timelineDrag || (event?.pointerId != null && event.pointerId !== timelineDrag.pointerId)) return;
    timeline?.classList.remove("is-dragging");
    timelineDrag = null;
  }

  function startTimelineDrag(event) {
    if (!timeline || event.pointerType === "touch" || event.button !== 0 || event.target.closest("button, a, input, select")) return;
    if (timeline.scrollHeight <= timeline.clientHeight && timeline.scrollWidth <= timeline.clientWidth) return;
    timelineDrag = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      scrollLeft: timeline.scrollLeft,
      scrollTop: timeline.scrollTop,
      moved: false
    };
    timeline.setPointerCapture?.(event.pointerId);
  }

  function moveTimelineDrag(event) {
    if (!timeline || !timelineDrag || event.pointerId !== timelineDrag.pointerId) return;
    const dx = event.clientX - timelineDrag.x;
    const dy = event.clientY - timelineDrag.y;
    if (!timelineDrag.moved && Math.hypot(dx, dy) < 4) return;
    timelineDrag.moved = true;
    timeline.classList.add("is-dragging");
    timeline.scrollLeft = timelineDrag.scrollLeft - dx;
    timeline.scrollTop = timelineDrag.scrollTop - dy;
    event.preventDefault();
  }

  function syncChainHistoryAttention() {
    const visible = Boolean(chainHistoryToggle && !chainHistoryToggle.hidden);
    if (visible && !chainHistoryVisible && openDrawer !== "timeline") {
      timelineToggle?.classList.add("has-update");
    }
    if (!visible) timelineToggle?.classList.remove("has-update");
    chainHistoryVisible = visible;
  }

  function syncHandViewport() {
    if (!hand || !handStack) return;
    const maxScroll = Math.max(0, hand.scrollWidth - hand.clientWidth);
    const scrollable = maxScroll > 4;
    handStack.dataset.scrollable = String(scrollable);
    handStack.dataset.scrollStart = String(!scrollable || hand.scrollLeft <= 4);
    handStack.dataset.scrollEnd = String(!scrollable || hand.scrollLeft >= maxScroll - 4);
    if (handPageBack && handPageNext) {
      handPageBack.hidden = handPageNext.hidden = !scrollable;
      handPageBack.disabled = handStack.dataset.scrollStart === "true";
      handPageNext.disabled = handStack.dataset.scrollEnd === "true";
    }
  }

  function pageHand(event) {
    const cardWidth = hand.querySelector(".card")?.offsetWidth || 0;
    const step = Math.max(cardWidth, hand.clientWidth - cardWidth);
    hand.scrollLeft += event.currentTarget === handPageNext ? step : -step;
  }
  handPageBack?.addEventListener("click", pageHand);
  handPageNext?.addEventListener("click", pageHand);
  function locateReadyCard() {
    const cards = [...readyCards()];
    if (!cards.length) return;
    const index = cards.findIndex(card => card.dataset.cardUid === locatedUid);
    const next = cards[(index + 1) % cards.length];
    locatedUid = next.dataset.cardUid;
    const bounds = hand.getBoundingClientRect();
    const rect = next.getBoundingClientRect();
    if (getComputedStyle(hand).flexDirection === "column") {
      hand.scrollTop += rect.top - bounds.top + (rect.height - bounds.height) / 2;
    } else {
      hand.scrollLeft += rect.left - bounds.left + (rect.width - bounds.width) / 2;
    }
    hand.querySelector("[data-located]")?.removeAttribute("data-located");
    next.setAttribute("data-located", "");
    clearTimeout(highlightTimer);
    highlightTimer = setTimeout(() => next.removeAttribute("data-located"), 1600);
  }
  handReadiness?.addEventListener("click", locateReadyCard);

  function focusSelectedHandCard(selectedCard) {
    if (!hand) return;
    const selectedUid = selectedCard?.dataset.cardUid || "";
    if (!selectedUid) {
      lastAutoFocusedHandUid = "";
      syncHandViewport();
      return;
    }
    if (selectedUid === lastAutoFocusedHandUid) {
      syncHandViewport();
      return;
    }
    lastAutoFocusedHandUid = selectedUid;
    if (handViewportFrame) cancelAnimationFrame(handViewportFrame);
    handViewportFrame = requestAnimationFrame(() => {
      handViewportFrame = 0;
      if (!selectedCard.isConnected) return;
      const handRect = hand.getBoundingClientRect();
      const cardRect = selectedCard.getBoundingClientRect();
      const edgePadding = Math.min(28, Math.max(10, handRect.width * 0.04));
      const clipped = cardRect.left < handRect.left + edgePadding
        || cardRect.right > handRect.right - edgePadding;
      if (clipped) {
        const centeredOffset = cardRect.left + cardRect.width / 2 - (handRect.left + handRect.width / 2);
        const maxScroll = Math.max(0, hand.scrollWidth - hand.clientWidth);
        hand.scrollLeft = Math.max(0, Math.min(maxScroll, hand.scrollLeft + centeredOffset));
      }
      syncHandViewport();
    });
  }

  function syncCombatAttention() {
    const phase = body?.dataset.duelPhase || "setup";
    const canAct = body?.dataset.duelCanAct === "true";
    const selection = body?.dataset.duelSelection || "none";
    const readyCount = readyCards().length;
    if (handReadiness) handReadiness.disabled = !canAct || !readyCount || selection !== "none";
    const selectedCard = hand?.querySelector(".card.selected");
    const selectedName = selectedCard?.dataset.cardName || "";
    const choiceActive = Boolean(choiceActions && !choiceActions.hidden);
    const fieldActionActive = Boolean(fieldActionBar && !fieldActionBar.hidden);
    const commandActive = choiceActive || fieldActionActive;
    const locating = ["target", "fusion", "tribute"].includes(selection);

    for (const step of phaseSteps) {
      const current = step.dataset.phaseStep === phase;
      step.classList.toggle("is-current", current);
      if (current) step.setAttribute("aria-current", "step");
      else step.removeAttribute("aria-current");
    }

    if (handPanel) {
      handPanel.dataset.readyCount = String(readyCount);
      handPanel.dataset.hasSelection = String(Boolean(selectedCard));
      handPanel.dataset.attention = selection;
      handPanel.dataset.commandActive = String(commandActive);
    }
    focusSelectedHandCard(selectedCard);
    if (handReadyCount) handReadyCount.textContent = String(readyCount);
    if (handReadyLabel) {
      handReadyLabel.textContent = phase === "setup"
        ? "待开局"
        : selection === "target"
          ? "选目标"
          : selection === "fusion"
            ? "选素材"
            : selection === "tribute"
              ? "选解放"
              : canAct
                ? "可操作"
                : "等待";
    }
    if (handCommand) {
      handCommand.dataset.active = String(commandActive);
      handCommand.dataset.signal = commandActive
        ? "active"
        : canAct && readyCount > 0
          ? "ready"
          : "waiting";
      handCommand.dataset.step = locating
        ? "locate"
        : commandActive || Boolean(selectedCard)
          ? "execute"
          : "select";
    }
    if (handCommandSignal) {
      handCommandSignal.textContent = commandActive
        ? "确认中"
        : canAct && readyCount > 0
          ? "可行动"
          : "等待";
    }
    if (handCommandTitle) {
      handCommandTitle.textContent = selectedName
        ? `准备执行「${selectedName}」`
        : readyCount > 0
          ? `${readyCount} 张卡牌等待指令`
          : phase === "setup"
            ? "等待决斗部署"
            : canAct
              ? "查看场上状态"
              : "等待行动窗口";
    }
    if (handCommandHint) {
      handCommandHint.textContent = selectedName
        ? "使用指令区确认当前行动，或继续选择场上的落点与目标。"
        : readyCount > 0
          ? "选择手牌后，召唤、发动和目标确认会集中显示在这里。"
          : canAct
            ? "当前没有可直接使用的手牌，可以查看场上怪兽或结束回合。"
            : "对手行动与连锁响应出现时，指令区会自动切换为可操作状态。";
    }
    if (!handGuide) return;
    handGuide.textContent = selection === "target"
      ? "在场上选择高亮目标"
      : selection === "fusion"
        ? "选择符合条件的融合素材"
        : selection === "tribute"
          ? "选择场上的解放素材"
          : selectedName
            ? `已选择「${selectedName}」`
            : canAct && readyCount > 0
              ? `${readyCount} 张手牌现在可以行动`
              : phase === "setup"
                ? "开局后显示可用行动"
                : canAct
                  ? "查看场上怪兽或结束回合"
                  : "等待当前行动窗口";
  }

  function selectedOptionLabel(select, fallback) {
    return select?.selectedOptions?.[0]?.textContent?.trim() || fallback;
  }

  function syncSetupSummary() {
    if (!setupReadySummary || !setupReadyMode) return;
    const role = selectedOptionLabel(roleSelect, "角色待选择");
    const deck = selectedOptionLabel(deckSelect, "卡组待选择");
    const rival = selectedOptionLabel(aiSelect, "对手待选择");
    const scenario = selectedOptionLabel(scenarioSelect, "玩法待选择");
    setupReadySummary.textContent = `${role} · ${deck}`;
    setupReadyMode.textContent = `对手：${rival} · ${scenario}`;
    if (prepMatch) {
      prepMatch.querySelector("#prepRole").textContent = role;
      prepMatch.querySelector("#prepDeck").textContent = deck;
      prepMatch.querySelector("#prepRival").textContent = rival;
      prepMatch.querySelector("#prepMode").textContent = scenario;
    }
  }

  function syncDetailDrawer() {
    const name = detailName?.textContent?.trim() || EMPTY_DETAIL_TITLE;
    const hasDetail = name !== EMPTY_DETAIL_TITLE;
    if (detailDrawerTitle) {
      detailDrawerTitle.textContent = hasDetail ? name : "卡牌详情";
    }

    const selectedNewCard = hasDetail && name !== lastDetailName;
    if (detailToggle) {
      detailToggle.classList.toggle("has-detail", hasDetail);
      detailToggle.title = hasDetail ? `查看「${name}」详情` : "选择卡牌后查看详情";
      if (selectedNewCard && openDrawer !== "detail") detailToggle.classList.add("has-update");
      if (!hasDetail) detailToggle.classList.remove("has-update");
    }
    lastDetailName = name;
  }

  function closeCompactDrawer() {
    if (compactWorkspace.matches && openDrawer) setDrawer(openDrawer, false);
  }

  utilityToggle?.addEventListener("click", () => {
    setUtilityMenu(Boolean(utilityMenu?.hidden));
  });

  utilityMenu?.addEventListener("click", (event) => {
    if (!spaciousSettings.matches && event.target.closest("button")) setUtilityMenu(false);
  });

  detailToggle?.addEventListener("click", () => toggleDrawer("detail"));
  timelineToggle?.addEventListener("click", () => toggleDrawer("timeline"));
  function reviewFinishedDuel() {
    setUtilityMenu(false);
    setDrawer("timeline", true);
    setTimelineFilter("all");
    timeline?.focus({ preventScroll: true });
  }
  reviewLog?.addEventListener("click", reviewFinishedDuel);
  detailClose?.addEventListener("click", () => {
    if (setDrawer("detail", false)) detailToggle?.focus({ preventScroll: true });
  });
  timelineClose?.addEventListener("click", () => {
    if (setDrawer("timeline", false)) timelineToggle?.focus({ preventScroll: true });
  });
  const timelineFilterHandler = (event) => setTimelineFilter(event.currentTarget.dataset.timelineFilter);
  for (const button of timelineFilters) button.addEventListener("click", timelineFilterHandler);
  const timelineZoomOutHandler = () => changeTimelineScale(-1);
  const timelineZoomInHandler = () => changeTimelineScale(1);
  timelineZoomOut?.addEventListener("click", timelineZoomOutHandler);
  timelineZoomIn?.addEventListener("click", timelineZoomInHandler);
  timelineFollowLatest?.addEventListener("click", followLatestTimeline);
  timeline?.addEventListener("pointerdown", startTimelineDrag);
  timeline?.addEventListener("pointermove", moveTimelineDrag);
  timeline?.addEventListener("pointerup", stopTimelineDrag);
  timeline?.addEventListener("pointercancel", stopTimelineDrag);
  timeline?.addEventListener("scroll", syncTimelineScrollPosition, { passive: true });
  field?.addEventListener("click", closeCompactDrawer, { capture: true });
  hand?.addEventListener("click", closeCompactDrawer);
  hand?.addEventListener("scroll", syncHandViewport, { passive: true });
  window.addEventListener("resize", syncHandViewport);

  documentRef.addEventListener("pointerdown", (event) => {
    if (spaciousSettings.matches || !utilityMenu || utilityMenu.hidden) return;
    if (utilityMenu.contains(event.target) || utilityToggle?.contains(event.target)) return;
    setUtilityMenu(false);
  });

  documentRef.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (utilityMenu && !utilityMenu.hidden) {
      setUtilityMenu(false);
      utilityToggle?.focus();
      return;
    }
    if (openDrawer) {
      const closing = openDrawer;
      setDrawer(closing, false);
      drawers[closing]?.toggle?.focus();
    }
  });

  const detailObserver = new MutationObserver(() => requestAnimationFrame(syncDetailDrawer));
  for (const target of [detailName].filter(Boolean)) {
    detailObserver.observe(target, {
      attributes: true,
      attributeFilter: ["class", "hidden", "disabled"],
      childList: true,
      subtree: true
    });
  }

  const timelineObserver = new MutationObserver(() => {
    syncTimelineBadge();
    syncTimelineFollow();
  });
  if (timelineCount) timelineObserver.observe(timelineCount, { childList: true, subtree: true });
  if (timeline) {
    timelineObserver.observe(timeline, {
      attributes: true,
      attributeFilter: ["data-timeline-latest-step"]
    });
  }

  const chainHistoryObserver = new MutationObserver(syncChainHistoryAttention);
  if (chainHistoryToggle) {
    chainHistoryObserver.observe(chainHistoryToggle, {
      attributes: true,
      attributeFilter: ["hidden"]
    });
  }

  const attentionObserver = new MutationObserver(syncCombatAttention);
  if (hand) {
    attentionObserver.observe(hand, {
      attributes: true,
      attributeFilter: ["class", "data-card-name"],
      childList: true,
      subtree: true
    });
  }
  if (body) {
    attentionObserver.observe(body, {
      attributes: true,
      attributeFilter: [
        "data-duel-phase",
        "data-duel-turn",
        "data-duel-action-window",
        "data-duel-selection",
        "data-duel-can-act"
      ]
    });
  }
  if (choiceActions) {
    attentionObserver.observe(choiceActions, {
      attributes: true,
      attributeFilter: ["class", "hidden"],
      childList: true,
      subtree: true
    });
  }
  if (fieldActionBar) {
    attentionObserver.observe(fieldActionBar, {
      attributes: true,
      attributeFilter: ["class", "hidden"]
    });
  }

  let resetPrep;
  const setupObserver = new MutationObserver(() => requestAnimationFrame(syncSetupSummary));
  if (prepModal) {
    resetPrep = new MutationObserver(() => {
      if (!prepModal.classList.contains("setup-modal")) selectPrepView("quick");
      else syncSetupSummary();
    });
    resetPrep.observe(prepModal, { attributes: true, attributeFilter: ["class"] });

  }
  const setupChangeHandler = () => syncSetupSummary();
  for (const select of setupSelects) {
    setupObserver.observe(select, { childList: true, subtree: true });
    select.addEventListener("change", setupChangeHandler);
  }

  const responsiveChangeHandler = () => syncResponsiveWorkspace();
  compactWorkspace.addEventListener("change", responsiveChangeHandler);
  spaciousSettings.addEventListener("change", responsiveChangeHandler);
  spaciousWorkspace.addEventListener("change", responsiveChangeHandler);
  gutterWorkspace.addEventListener("change", responsiveChangeHandler);

  setUtilityMenu(false);
  setDrawer("detail", false);
  setDrawer("timeline", false);
  syncResponsiveWorkspace();
  syncTimelineBadge();
  setTimelineFilter("all");
  syncTimelineScale();
  syncDetailDrawer();
  syncCombatAttention();
  syncHandViewport();
  syncSetupSummary();

  return {
    closeAll() {
      setUtilityMenu(false);
      if (openDrawer) setDrawer(openDrawer, false);
    },
    destroy() {
      reviewLog?.removeEventListener("click", reviewFinishedDuel);
      detailObserver.disconnect();
      timelineObserver.disconnect();
      chainHistoryObserver.disconnect();
      attentionObserver.disconnect();
      setupObserver.disconnect();
      resetPrep?.disconnect();
      prepNav?.removeEventListener("click", changePrepView);
      compactWorkspace.removeEventListener("change", responsiveChangeHandler);
      spaciousSettings.removeEventListener("change", responsiveChangeHandler);
      spaciousWorkspace.removeEventListener("change", responsiveChangeHandler);
      gutterWorkspace.removeEventListener("change", responsiveChangeHandler);
      for (const select of setupSelects) select.removeEventListener("change", setupChangeHandler);
      for (const button of timelineFilters) button.removeEventListener("click", timelineFilterHandler);
      timelineZoomOut?.removeEventListener("click", timelineZoomOutHandler);
      timelineZoomIn?.removeEventListener("click", timelineZoomInHandler);
      timelineFollowLatest?.removeEventListener("click", followLatestTimeline);
      timeline?.removeEventListener("pointerdown", startTimelineDrag);
      timeline?.removeEventListener("pointermove", moveTimelineDrag);
      timeline?.removeEventListener("pointerup", stopTimelineDrag);
      timeline?.removeEventListener("pointercancel", stopTimelineDrag);
      timeline?.removeEventListener("scroll", syncTimelineScrollPosition);
      field?.removeEventListener("click", closeCompactDrawer, { capture: true });
      hand?.removeEventListener("scroll", syncHandViewport);
      handPageBack?.removeEventListener("click", pageHand);
      handPageNext?.removeEventListener("click", pageHand);
      handReadiness?.removeEventListener("click", locateReadyCard);
      clearTimeout(highlightTimer);
      window.removeEventListener("resize", syncHandViewport);
      if (handViewportFrame) cancelAnimationFrame(handViewportFrame);
    },
    openDrawer(name) {
      return setDrawer(name, true);
    },
    toggleDrawer,
    update() {
      syncDetailDrawer();
      syncTimelineBadge();
      syncCombatAttention();
      syncSetupSummary();
    }
  };
}

if (typeof document !== "undefined") {
  createDuelTableController(document);
}
