/* A separate viewport keeps landscape media queries, fixed dialogs and touch
   coordinates in the same coordinate system even in portrait-only WebViews. */
const launch = document.querySelector("#gameModules");
const phone = matchMedia("(pointer: coarse) and (max-width: 600px), (pointer: coarse) and (max-height: 600px)");

if (window === top && phone.matches) {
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
  }
  for (const entry of launch.content.querySelectorAll("script")) {
    const script = document.createElement("script");
    script.type = "module";
    script.async = false;
    script.src = entry.src;
    document.body.append(script);
  }
}

function installTableRotation(frame) {
  const menu = document.querySelector("#utilityMenu, .online-tools-menu");
  const button = document.createElement("button");
  button.type = "button";
  button.className = "btn";
  menu.querySelector("#guideBtn, #soundBtn").before(button);
  let landscape = true;
  try { landscape = localStorage.getItem("tableOrientation") !== "portrait"; } catch {}
  function fit() {
    const { duelPhase, onlineStatus } = document.body.dataset;
    const playing = onlineStatus ? onlineStatus === "playing" : duelPhase && duelPhase !== "setup";
    const { innerWidth: w, innerHeight: h } = parent;
    const rotate = landscape && playing && w < h && w <= 600;
    frame.style.width = rotate ? h + "px" : "100%";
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
