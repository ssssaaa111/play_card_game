/* A separate viewport keeps landscape media queries, fixed dialogs and touch
   coordinates in the same coordinate system even in portrait-only WebViews. */
const launch = document.querySelector("#gameModules");
const phone = matchMedia("(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px)");

const lobby = document.querySelector("#lobbyTemplate");
const params = new URLSearchParams(location.search);
if (lobby && !params.has("test") && !params.has("tableFrame") && !["solo", "deck", "guide"].includes(params.get("mode"))) {
  document.title = "星魂决斗 · 决斗大厅";
  document.body.classList.add("in-lobby");
  document.body.replaceChildren(lobby.content);
  document.querySelector(".lobby-art img").src = "assets/monster-celestial-origin-dragon.png";
} else if (window === top && phone.matches) {
  const frame = document.createElement("iframe");
  frame.id = "phoneTable";
  frame.title = document.title;
  frame.style.cssText = "position:fixed;inset:0;border:0;width:100%;height:100%;transform-origin:0 0";
  const url = new URL(location.href);
  url.searchParams.set("tableFrame", "1");
  frame.src = url.href;
  document.documentElement.style.overflow = "hidden";
  document.body.replaceChildren(frame);
} else {
  if (window.frameElement?.id === "phoneTable") {
    const url = new URL(location.href);
    url.searchParams.delete("tableFrame");
    history.replaceState(null, "", url);
    parent.history.replaceState(null, "", url);
    const base = document.createElement("base");
    base.target = "_top";
    document.head.append(base);
    installTableRotation(window.frameElement);
    installArenaMenu();
  }
  for (const entry of launch.content.querySelectorAll("script")) {
    const script = document.createElement("script");
    script.type = "module";
    script.async = false;
    script.src = entry.src;
    document.body.append(script);
  }
}

function installArenaMenu() {
  const menu = document.querySelector("#utilityMenu");
  const guide = menu?.querySelector("#guideBtn");
  if (!guide || !document.querySelector("#handSortType")) return;
  const compact = matchMedia("(orientation:landscape) and (pointer:coarse) and (max-height:540px) and (min-width:480px) and (max-width:1040px)");
  // Move the real controls so their state and listeners survive rotation.
  const controls = [...document.querySelectorAll("#handSortType,#handResetOrder,#aiHistoryToggle,.duel-hud .piles")].map(node => {
    const anchor = document.createComment("arena control");
    node.before(anchor);
    return { node, anchor };
  });
  function sync() {
    for (const { node, anchor } of controls) {
      if (compact.matches) guide.before(node);
      else anchor.after(node);
    }
  }
  compact.addEventListener("change", sync);
  sync();
  installFieldMenus(compact);
  const toggle = document.querySelector("#expandHand");
  if (!toggle) return;
  const commands = toggle.parentElement;
  function setExpanded(open) {
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "收起手牌" : "展开手牌";
  }
  toggle.addEventListener("click", () => setExpanded(toggle.getAttribute("aria-expanded") !== "true"));
  // Wait for click so a swipe or a reorder never collapses the hand.
  document.addEventListener("click", event => {
    if (toggle.getAttribute("aria-expanded") !== "true" || event.target.closest("#expandHand,.hand-page,.hand-reorder-grip")) return;
    setExpanded(false);
  }, true);
  compact.addEventListener("change", () => setExpanded(false));
  new MutationObserver(() => {
    if (commands.dataset.mode !== "turn") setExpanded(false);
  }).observe(commands, { attributes:true, attributeFilter:["data-mode"] });
}

function installFieldMenus(compact) {
  const monster = document.querySelector("#fieldActionBar");
  const choice = document.querySelector("#choiceActions");
  const field = document.querySelector("#duelField");
  const lane = field.querySelector(".center-line");
  const panel = document.querySelector("#aiPanel");
  const placing = () => !choice.hidden && choice.classList.contains("placement-choice");
  field.addEventListener("click", event => {
    if (!compact.matches || !placing() || event.target.closest(".slot,.trap-slot,.card,button")) return;
    document.querySelector("#choiceCancelBtn").click();
  });
  // Use the inner viewport's coordinates, including on rotated phones.
  function position() {
    if (!compact.matches) return;
    const bar = placing() ? choice : monster;
    if (bar.hidden) return;
    const anchor = bar === choice ? field : field.querySelector("#aiField .slot.attack-target-chosen")
      || (panel.classList.contains("attack-target-chosen") && panel)
      || field.querySelector("#playerField .card.selected");
    const bounds = field.getBoundingClientRect();
    const target = (anchor || field).getBoundingClientRect();
    const row = lane.getBoundingClientRect();
    const left = Math.max(bounds.left, Math.min(bounds.right - bar.offsetWidth,
      target.left + (target.width - bar.offsetWidth) / 2));
    bar.style.setProperty("--menu-left", left + "px");
    bar.style.setProperty("--menu-top", (row.top + (row.height - bar.offsetHeight) / 2) + "px");
  }
  const resize = new ResizeObserver(position);
  for (const node of [field, lane, monster, choice]) resize.observe(node);
  const changes = new MutationObserver(position);
  changes.observe(field, { childList:true, subtree:true, attributes:true, attributeFilter:["class"] });
  changes.observe(monster, { attributes:true, attributeFilter:["hidden","data-attack-confirmation"] });
  changes.observe(choice, { attributes:true, attributeFilter:["hidden","class"] });
  changes.observe(panel, { attributes:true, attributeFilter:["class"] });
  window.addEventListener("resize", position);
}

function installTableRotation(frame) {
  // Some WebViews pan in screen coordinates even though touch coordinates
  // are already in table space. Only intercept swipes in the rotated hand.
  const hand = document.querySelector("#hand");
  let swipe;
  hand.addEventListener("touchstart", event => {
    swipe = frame.style.transform && hand.scrollWidth > hand.clientWidth &&
      event.touches.length === 1 &&
      !event.target.closest(".hand-reorder-grip")
      ? { x: event.touches[0].clientX, left: hand.scrollLeft }
      : null;
  }, { passive: true });
  hand.addEventListener("touchmove", event => {
    if (!swipe || event.touches.length !== 1) return;
    const dx = swipe.x - event.touches[0].clientX;
    if (Math.abs(dx) < 6 && !swipe.moved) return;
    swipe.moved = true;
    if (event.cancelable) event.preventDefault();
    hand.scrollLeft = swipe.left + dx;
  }, { passive: false });
  const menu = document.querySelector("#utilityMenu, .online-tools-menu");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn";
  menu.querySelector("#guideBtn, #soundBtn").before(button);
  const host = parent.document;
  const full = button.cloneNode();
  const request = host.documentElement.requestFullscreen || host.documentElement.webkitRequestFullscreen;
  const exit = host.exitFullscreen || host.webkitExitFullscreen;
  const active = () => host.fullscreenElement || host.webkitFullscreenElement;
  let noticeTimer;
  let previousFullscreen = Boolean(active());
  async function fullscreen(enter) {
    try {
      if (enter) await request.call(host.documentElement, { navigationUI: "hide" });
      else await exit.call(host);
    } catch {
      // Embedded browsers may deny fullscreen. Keep the rotated table playable.
      full.textContent = "全屏受限";
    }
  }
  if (request && exit) {
    button.after(full);
    const update = () => {
      const enabled = Boolean(active());
      if (enabled === previousFullscreen) return;
      previousFullscreen = enabled;
      full.textContent = enabled ? "退出全屏" : "进入全屏";
      // The browser's fullscreen notice is outside the page and has no dismissal event.
      clearTimeout(noticeTimer);
      noticeTimer = enabled ? setTimeout(() => {
        noticeTimer = undefined;
        fit();
      }, 8000) : undefined;
      fit();
    };
    full.onclick = () => fullscreen(!active());
    host.addEventListener("fullscreenchange", update);
    host.addEventListener("webkitfullscreenchange", update);
    full.textContent = active() ? "退出全屏" : "进入全屏";
  }
  let landscape = true;
  try { landscape = localStorage.getItem("tableOrientation") !== "portrait"; } catch {}
  function fit() {
    const { duelPhase, onlineStatus } = document.body.dataset;
    const playing = onlineStatus ? onlineStatus === "playing" : duelPhase && duelPhase !== "setup";
    const { innerWidth: w, innerHeight: h } = parent;
    const rotate = landscape && playing && w < h && w <= 600;
    // Portrait system bottom becomes the right edge of the rotated table.
    const gutter = rotate && noticeTimer ? Math.min(Math.ceil(h * .16), Math.max(0, h - 480)) : 0;
    frame.style.width = rotate ? (h - gutter) + "px" : "100%";
    frame.style.height = rotate ? w + "px" : "100%";
    frame.style.transform = rotate ? "translateX(" + w + "px) rotate(90deg)" : "";
    button.textContent = landscape ? "切换竖屏" : "自动横屏";
    button.style.display = w < h ? "" : "none";
  }
  button.onclick = () => {
    landscape = !landscape;
    try { localStorage.setItem("tableOrientation", landscape ? "landscape" : "portrait"); } catch {}
    if (menu.id) document.querySelector("#utilityMenuToggle").click();
    else menu.closest("details").open = false;
    fit();
  };
  new MutationObserver(fit).observe(document.body, {
    attributes: true, attributeFilter: ["data-duel-phase", "data-online-status"]
  });
  parent.addEventListener("resize", fit);
  window.addEventListener("pagehide", event => {
    if (!event.persisted) parent.removeEventListener("resize", fit);
  });
  window.addEventListener("pageshow", fit);
  fit();
}
