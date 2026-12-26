import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

import { WebSocket } from "ws";

import { removeBrowserProfileDir } from "./browser-smoke-cleanup.mjs";
import { DuelClientMessage, DuelServerMessage, OnlineCommandType } from "../src/duel-command.js";

const DEFAULT_FRONTEND_URL = "http://127.0.0.1:5221";
const DEFAULT_DUEL_SERVER_URL = "http://127.0.0.1:5223";
const FIRST_PLAYER = { handle: "browser_vitals_p1", name: "星野连锁研究协会首席跨区决斗挑战参赛选手第三席位" };
const SECOND_PLAYER = { handle: "browser_vitals_p2", name: "MoonlightDuelChallenger2" };

function parseArgs(argv) {
  const result = {
    frontendUrl: process.env.ONLINE_BROWSER_FRONTEND_URL || DEFAULT_FRONTEND_URL,
    duelServerUrl: process.env.ONLINE_BROWSER_DUEL_SERVER_URL || DEFAULT_DUEL_SERVER_URL,
    timeoutMs: Number(process.env.ONLINE_BROWSER_TIMEOUT_MS) || 45_000,
    effectChoices: false,
    tributeChoices: false,
    chainRhythm: false,
    longChain: false,
    responseLoss: "",
    pendingFeedback: false,
    selectionExpiry: false,
    artifactDir: process.env.ONLINE_BROWSER_ARTIFACT_DIR || path.resolve(".tmp", "online-browser-smoke")
  };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index + 1];
    if (argv[index] === "--frontend-url" && value) result.frontendUrl = value, index += 1;
    else if (argv[index] === "--duel-server-url" && value) result.duelServerUrl = value, index += 1;
    else if (argv[index] === "--timeout-ms" && value) result.timeoutMs = Number(value) || result.timeoutMs, index += 1;
    else if (argv[index] === "--artifact-dir" && value) result.artifactDir = path.resolve(value), index += 1;
    else if (argv[index] === "--effect-choices") result.effectChoices = true;
    else if (argv[index] === "--tribute-choices") result.tributeChoices = true;
    else if (argv[index] === "--chain-rhythm") result.chainRhythm = true;
    else if (argv[index] === "--long-chain") result.longChain = true;
    else if (argv[index] === "--response-ack-loss") result.responseLoss = "ack";
    else if (argv[index] === "--response-request-loss") result.responseLoss = "request";
    else if (argv[index] === "--response-request-timeout") result.responseLoss = "timeout";
    else if (argv[index] === "--pending-feedback") result.pendingFeedback = true;
    else if (argv[index] === "--selection-expiry") result.selectionExpiry = true;
  }
  return result;
}

function browserCandidates() {
  const candidates = [];
  if (process.env.BROWSER_BIN) candidates.push(process.env.BROWSER_BIN);
  if (process.platform === "win32") {
    candidates.push(
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe"
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
    );
  } else {
    candidates.push("google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "microsoft-edge");
  }
  return candidates;
}

function resolveBrowserBin() {
  const browser = browserCandidates().find((candidate) => !candidate.includes(path.sep) || existsSync(candidate));
  if (!browser) throw new Error("No Chrome/Edge browser found. Set BROWSER_BIN to a Chromium-compatible executable.");
  return browser;
}

async function waitFor(check, label, timeoutMs, intervalMs = 40) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Timed out waiting for ${label}${lastError ? `: ${lastError.message}` : ""}`);
}

class CdpConnection {
  constructor(socket, timeoutMs) {
    this.socket = socket;
    this.timeoutMs = timeoutMs;
    this.sequence = 0;
    this.pending = new Map();
    this.crashed = false;
    socket.on("message", (raw) => {
      if (process.env.ONLINE_BROWSER_DEBUG === "1") console.error(`CDP ${raw.toString("utf8").slice(0, 1000)}`);
      const message = JSON.parse(raw.toString("utf8"));
      if (message.method === "Inspector.targetCrashed") {
        this.crashed = true;
        for (const pending of this.pending.values()) {
          clearTimeout(pending.timer);
          pending.reject(new Error(`Browser target crashed while waiting for ${pending.method}`));
        }
        this.pending.clear();
        return;
      }
      if (!message.id || !this.pending.has(message.id)) return;
      const pending = this.pending.get(message.id);
      this.pending.delete(message.id);
      clearTimeout(pending.timer);
      if (message.error) pending.reject(new Error(`${pending.method}: ${message.error.message}`));
      else pending.resolve(message.result || {});
    });
    socket.on("close", () => {
      for (const pending of this.pending.values()) {
        clearTimeout(pending.timer);
        pending.reject(new Error(`Browser closed while waiting for ${pending.method}`));
      }
      this.pending.clear();
    });
  }

  static connect(url, timeoutMs) {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(url);
      const timer = setTimeout(() => reject(new Error("Timed out connecting to Chromium DevTools")), timeoutMs);
      socket.once("open", () => {
        clearTimeout(timer);
        resolve(new CdpConnection(socket, timeoutMs));
      });
      socket.once("error", (error) => {
        clearTimeout(timer);
        reject(error);
      });
    });
  }

  send(method, params = {}, sessionId = undefined) {
    if (this.crashed) return Promise.reject(new Error(`Browser target crashed before ${method}`));
    const id = ++this.sequence;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`DevTools command timed out: ${method}`));
      }, this.timeoutMs);
      this.pending.set(id, { method, resolve, reject, timer });
      this.socket.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }

  close() {
    this.socket.close();
  }
}

async function ensureAccount(origin, handle, displayName) {
  const password = "browser-smoke-pass-1";
  let response = await fetch(`${origin}/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ handle, password, displayName })
  });
  let body = await response.json();
  if (response.status === 409) {
    response = await fetch(`${origin}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ handle, password })
    });
    body = await response.json();
  }
  assert.ok([200, 201].includes(response.status), body.error?.message || `Unable to authenticate ${displayName}`);
  const cookie = response.headers.get("set-cookie")?.match(/star_duel_session=([^;]+)/)?.[1] || "";
  assert.ok(cookie, `Registration for ${displayName} did not return a session cookie`);
  return { handle, cookie };
}

async function createPage(browser, cookieOrigin, cookieValue, targetUrl, timeoutMs) {
  const target = await waitFor(async () => {
    const response = await fetch(`${browser.devtoolsHttpOrigin}/json/list`);
    const targets = await response.json();
    if (process.env.ONLINE_BROWSER_DEBUG === "1") console.error(JSON.stringify(targets, null, 2));
    return targets.find((entry) => entry.type === "page" && entry.url?.startsWith("data:text/html") && entry.webSocketDebuggerUrl)
      || targets.find((entry) => entry.type === "page" && entry.webSocketDebuggerUrl)
      || null;
  }, "DevTools page target", timeoutMs, 40);
  const pageCdp = await CdpConnection.connect(target.webSocketDebuggerUrl, timeoutMs);
  const cookieResult = await pageCdp.send("Network.setCookie", {
    name: "star_duel_session",
    value: cookieValue,
    url: cookieOrigin,
    httpOnly: true,
    sameSite: "Lax"
  });
  assert.notEqual(cookieResult.success, false, "Chromium rejected the auth cookie");
  await pageCdp.send("Page.navigate", { url: targetUrl });
  return { targetId: target.id, cdp: pageCdp };
}

async function evaluate(cdp, page, expression) {
  const response = await (page.cdp || cdp).send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true
  });
  if (response.exceptionDetails) {
    throw new Error(response.exceptionDetails.exception?.description || response.exceptionDetails.text || "Browser evaluation failed");
  }
  return response.result?.value;
}

async function waitForPage(cdp, page, expression, label, timeoutMs) {
  return waitFor(() => evaluate(cdp, page, expression), label, timeoutMs);
}

function visibleExpression(selector) {
  return `(() => { const element = document.querySelector(${JSON.stringify(selector)}); return Boolean(element && !element.hidden && element.getClientRects().length); })()`;
}

function textMatchExpression(selector, text) {
  return `(() => [...document.querySelectorAll(${JSON.stringify(selector)})].some((element) => !element.hidden && element.getClientRects().length && ((element.getAttribute("aria-label") || "") + " " + (element.textContent || "")).includes(${JSON.stringify(text)})))()`;
}

async function click(cdp, page, selector) {
  const point = await waitForPage(cdp, page, `(async () => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element || element.disabled || element.hidden || !element.getClientRects().length) return null;
    element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    await new Promise(requestAnimationFrame);
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    return element.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  })()`, `clickable ${selector}`, page.cdp.timeoutMs).catch(async (error) => {
    const state = await evaluate(cdp, page, `(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      const rect = element?.getBoundingClientRect();
      const hit = rect && document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
      return { viewport: [innerWidth, innerHeight], visibility: document.visibilityState,
        disabled: element?.disabled, hidden: element?.hidden,
        rect: rect?.toJSON(), hit: hit ? hit.tagName + '#' + hit.id + '.' + hit.className : null,
        dialogs: [...document.querySelectorAll('dialog[open]')].map(dialog => dialog.id || dialog.className) };
    })()`).catch(() => null);
    throw new Error(`${error.message}; click state: ${JSON.stringify(state)}`, { cause: error });
  });
  await page.cdp.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
  await page.cdp.send("Input.dispatchMouseEvent", { type: "mousePressed", ...point, button: "left", clickCount: 1 });
  await page.cdp.send("Input.dispatchMouseEvent", { type: "mouseReleased", ...point, button: "left", clickCount: 1 });
}

async function wheelToScrollEdge(cdp, page, selector, edge, timeoutMs) {
  const pane = `document.querySelector(${JSON.stringify(selector)})`;
  const { x, y, range } = await evaluate(cdp, page, `(() => {
    const pane = ${pane};
    const box = pane.getBoundingClientRect();
    return { x: box.left + box.width / 2, y: box.top + box.height / 2, range: pane.scrollHeight - pane.clientHeight };
  })()`);
  assert.ok(range > 0, `${selector} must scroll to reach its ${edge}`);
  const expected = edge === 'end' ? range : 0;
  const deltaY = edge === 'end' ? range + 1 : -(range + 1);
  await page.cdp.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY });
  return waitForPage(cdp, page, `(() => {
    const scrollTop = ${pane}.scrollTop;
    return Math.abs(scrollTop - ${expected}) <= 1 ? { scrollTop, range: ${range} } : null;
  })()`, `${selector} scrolls to its ${edge}`, timeoutMs);
}

async function reloadPage(cdp, page, timeoutMs) {
  await evaluate(cdp, page, `window.__onlineSmokeBeforeReload = true`);
  await page.cdp.send("Page.reload");
  await waitForPage(cdp, page, `!window.__onlineSmokeBeforeReload && document.readyState === "complete"`, "fresh document after reload", timeoutMs);
}

async function dispatchDoubleClick(page, point, label) {
  assert.ok(point && Number.isFinite(point.x) && Number.isFinite(point.y), `Unable to locate ${label}`);
  const input = page.cdp;
  await input.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: point.x, y: point.y });
  await input.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 1 });
  await input.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 1 });
  await input.send("Input.dispatchMouseEvent", { type: "mousePressed", x: point.x, y: point.y, button: "left", clickCount: 2 });
  await input.send("Input.dispatchMouseEvent", { type: "mouseReleased", x: point.x, y: point.y, button: "left", clickCount: 2 });
}

async function doubleClickText(cdp, page, selector, text) {
  const point = await waitForPage(cdp, page, `(async () => {
    const element = [...document.querySelectorAll(${JSON.stringify(selector)})]
      .find((entry) => !entry.hidden && entry.getClientRects().length && (entry.getAttribute("aria-label") || entry.textContent || "").includes(${JSON.stringify(text)}));
    if (!element) return null;
    element.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    await new Promise(requestAnimationFrame);
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    return element.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  })()`, `double-clickable ${text}`, page.cdp.timeoutMs);
  await dispatchDoubleClick(page, point, text);
}

async function doubleClick(cdp, page, selector) {
  const point = await waitForPage(cdp, page, `(async () => {
    const element = [...document.querySelectorAll(${JSON.stringify(selector)})]
      .find((entry) => !entry.hidden && entry.getClientRects().length && !entry.disabled);
    if (!element) return null;
    element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    await new Promise(requestAnimationFrame);
    const rect = element.getBoundingClientRect();
    const x = rect.left + rect.width / 2, y = rect.top + rect.height / 2;
    return element.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
  })()`, `double-clickable ${selector}`, page.cdp.timeoutMs);
  await dispatchDoubleClick(page, point, selector);
}

async function fill(cdp, page, selector, value) {
  const result = await evaluate(cdp, page, `(() => {
    const element = document.querySelector(${JSON.stringify(selector)});
    if (!element) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(element, ${JSON.stringify(value)});
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  })()`);
  assert.equal(result, true, `Unable to fill ${selector}`);
}

async function endTurn(cdp, page, timeoutMs) {
  await click(cdp, page, "#endTurnButton");
  const confirmation = await waitForPage(cdp, page, `(() => {
    const button = document.querySelector("#endTurnButton");
    return button?.dataset.confirming === "true" ? "confirm" : document.querySelector("#turnLabel")?.textContent?.trim() !== "你的回合" ? "ended" : "";
  })()`, "end-turn confirmation", timeoutMs);
  if (confirmation === "confirm") await click(cdp, page, "#endTurnButton");
}

async function checkHandLayout(cdp, page) {
  const layout = await evaluate(cdp, page, `(() => ({
    width: innerWidth, selection: document.body.dataset.duelSelection,
    fieldRows: [...document.querySelectorAll('#duelField > .zone-row, #duelField > .trap-row')].map(row => {
      const box = row.getBoundingClientRect(), field = document.querySelector('#duelField').getBoundingClientRect();
      return { id: row.id, height: box.height, inside: box.top >= field.top - 1 && box.bottom <= field.bottom + 1 };
    }),
    cards: [...document.querySelectorAll("#hand > .card")].map(card => {
      const rect = card.getBoundingClientRect();
      const parts = [...card.children].filter(element => getComputedStyle(element).display !== "none")
        .map(element => { const box = element.getBoundingClientRect(); return { name: element.className,
          left: box.left, right: box.right, top: box.top, bottom: box.bottom, height: box.height,
          inside: box.left >= rect.left - 1 && box.right <= rect.right + 1 && box.top >= rect.top - 1 && box.bottom <= rect.bottom + 1 }; });
      const overlaps = parts.flatMap((part, index) => parts.slice(index + 1)
        .filter(other => Math.min(part.right, other.right) - Math.max(part.left, other.left) > 1
          && Math.min(part.bottom, other.bottom) - Math.max(part.top, other.top) > 1)
        .map(other => [part.name, other.name]));
      return { name: card.dataset.cardName, height: rect.height, parts, overlaps };
    })
  }))()`);
  assert.ok(layout.cards.length, "Hand layout has no cards to inspect");
  for (const row of layout.fieldRows) assert.ok(row.inside, `${row.id} clipped behind the hand panel at ${layout.width}px`);
  for (const card of layout.cards) {
    assert.deepEqual(card.overlaps, [], `${card.name} hand content overlaps at ${layout.width}px (${layout.selection})`);
    for (const part of card.parts) assert.ok(part.inside, `${card.name} ${part.name} escaped its card at ${layout.width}px (${layout.selection})`);
    assert.ok(card.parts.find(part => part.name === "card-detail-entry")?.height >= 24, `${card.name} detail button became too small`);
  }
  return layout;
}

async function checkGuidanceLayout(cdp, page) {
  const layout = await evaluate(cdp, page, `(() => {
    const hint = document.querySelector('#duelHint'), rect = hint.getBoundingClientRect(), style = getComputedStyle(hint);
    const above = document.querySelector('#aiTraps').getBoundingClientRect(), below = document.querySelector('#playerTraps').getBoundingClientRect();
    return { width: innerWidth, height: innerHeight, text: hint.textContent, fontSize: parseFloat(style.fontSize),
      rect: rect.toJSON(), aboveBottom: above.bottom, belowTop: below.top,
      clipped: hint.scrollWidth > hint.clientWidth + 1 || hint.scrollHeight > hint.clientHeight + 1,
      pageOverflow: document.documentElement.scrollWidth > innerWidth + 1 };
  })()`);
  const shortLandscape = layout.width <= 1040 && layout.width > layout.height && layout.height <= 400;
  assert.ok(layout.fontSize >= (shortLandscape ? 12 : 13), `Guidance text is too small at ${layout.width}x${layout.height}`);
  if (layout.width >= 2560) assert.ok(layout.fontSize >= 18, 'Large-screen guidance did not scale up');
  assert.equal(layout.clipped, false, `Guidance text is clipped at ${layout.width}x${layout.height}`);
  assert.equal(layout.pageOverflow, false, 'Guidance introduced horizontal page overflow');
  assert.ok(layout.rect.width > 0 && layout.rect.top >= layout.aboveBottom - 1 && layout.rect.bottom <= layout.belowTop + 1,
    `Guidance overlaps a support zone at ${layout.width}x${layout.height}`);
  return layout;
}

async function exerciseGuidanceLayouts(cdp, page, options, roomCode) {
  const layouts = [];
  await waitForPage(cdp, page, `document.querySelector('#phaseStage').hidden && document.querySelector('#actionStage').hidden`, 'guidance without transient presentation', options.timeoutMs);
  for (const [width, height] of [[1440, 900], [1920, 1080], [2560, 1440], [3840, 2160], [390, 844], [320, 720], [844, 390], [568, 320]]) {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await click(cdp, page, '#hand .card[data-card-id="iron-guardian"] .card-name');
    await waitForPage(cdp, page, textMatchExpression('#duelHint', '等待对手行动'), 'long unavailable-card guidance', options.timeoutMs);
    layouts.push(await checkGuidanceLayout(cdp, page));
    if ([3840, 390, 320, 568].includes(width)) {
      await writeFile(path.join(options.artifactDir, `online-guidance-${width}x${height}-${roomCode}.png`), Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    }
  }
  await page.cdp.send('Emulation.clearDeviceMetricsOverride');
  return layouts;
}

async function exerciseHandNavigation(cdp, page, timeoutMs, { selectLast = false, screenshotPath = "" } = {}) {
  const before = await evaluate(cdp, page, `(() => ({
    ids: [...document.querySelectorAll('#hand > .card')].map(card => card.dataset.cardUid),
    turn: document.querySelector('#turnLabel').textContent,
    range: document.querySelector('#handVisibleRange').textContent
  }))()`);
  await waitForPage(cdp, page, visibleExpression('#handNavigation'), "overflow hand navigation", timeoutMs);
  assert.equal(await evaluate(cdp, page, `document.querySelector('#handPrevious').disabled`), true);
  await click(cdp, page, '#handNext');
  await waitForPage(cdp, page, `document.querySelector('#hand').scrollLeft > 2 && !document.querySelector('#handPrevious').disabled`, "hand page moves right", timeoutMs);
  const pressInHand = async (key, keyCode) => {
    await evaluate(cdp, page, `document.querySelector('#hand').focus({ preventScroll: true })`);
    await page.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: keyCode });
    await page.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: keyCode });
  };
  await pressInHand('End', 35);
  await waitForPage(cdp, page, `(() => { const hand = document.querySelector('#hand'); return hand.scrollWidth - hand.clientWidth - hand.scrollLeft <= 2 && document.querySelector('#handNext').disabled; })()`, "keyboard reaches last hand card", timeoutMs);
  const end = await evaluate(cdp, page, `({ scroll: document.querySelector('#hand').scrollLeft, range: document.querySelector('#handVisibleRange').textContent })`);
  assert.notEqual(end.range, before.range);
  await click(cdp, page, '#hand .card:last-child .card-detail-entry');
  await waitForPage(cdp, page, visibleExpression('#cardInspector[open]'), "last hand card details", timeoutMs);
  await click(cdp, page, '#inspectorClose');
  assert.ok(Math.abs(await evaluate(cdp, page, `document.querySelector('#hand').scrollLeft`) - end.scroll) <= 2, "Closing details reset hand browsing position");
  assert.equal(await evaluate(cdp, page, `document.body.dataset.duelSelection`), 'none', "Browsing selected or played a card");
  assert.deepEqual(await evaluate(cdp, page, `[...document.querySelectorAll('#hand > .card')].map(card => card.dataset.cardUid)`), before.ids);
  if (selectLast) {
    await click(cdp, page, '#hand .card:last-child .card-head');
    await waitForPage(cdp, page, visibleExpression('#choiceConfirmBtn'), "selecting the last visible hand card", timeoutMs);
    assert.equal(await evaluate(cdp, page, `document.querySelector('#hand .card.selected')?.dataset.cardUid`), before.ids.at(-1));
    assert.ok(Math.abs(await evaluate(cdp, page, `document.querySelector('#hand').scrollLeft`) - end.scroll) <= 2, "Selecting a card reset hand browsing position");
    await click(cdp, page, '#choiceCancelBtn');
    assert.ok(Math.abs(await evaluate(cdp, page, `document.querySelector('#hand').scrollLeft`) - end.scroll) <= 2, "Canceling a choice reset hand browsing position");
  }
  if (screenshotPath) {
    await mkdir(path.dirname(screenshotPath), { recursive: true });
    await writeFile(screenshotPath, Buffer.from((await page.cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true })).data, "base64"));
  }
  await click(cdp, page, '#handPrevious');
  await waitForPage(cdp, page, `document.querySelector('#hand').scrollLeft < ${end.scroll - 2}`, "hand page moves left", timeoutMs);
  await pressInHand('Home', 36);
  await waitForPage(cdp, page, `document.querySelector('#hand').scrollLeft <= 2 && document.querySelector('#handPrevious').disabled`, "keyboard returns to first hand card", timeoutMs);
  return { turn: before.turn, firstRange: before.range, lastRange: end.range, detailsPreservedScroll: true, selectionPreservedScroll: selectLast, screenshotPath };
}

async function touchPoint(cdp, page, selector) {
  return evaluate(cdp, page, `(() => {
    const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: Math.round(box.left + box.width / 2), y: Math.round(box.top + box.height / 2) };
  })()`);
}

async function moveTouch(page, start, end) {
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
  for (const fraction of [0.25, 0.5, 0.75, 1]) {
    const x = Math.round(start.x + (end.x - start.x) * fraction);
    const y = Math.round(start.y + (end.y - start.y) * fraction);
    await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] });
  }
}

function endTouch(page) {
  return page.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

async function tapTouch(cdp, page, selector) {
  const point = await touchPoint(cdp, page, selector);
  await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await endTouch(page);
}

async function exercisePortraitHandTouch(cdp, page, timeoutMs) {
  const idsExpression = `[...document.querySelectorAll('#hand > .card')].map(card => card.dataset.cardUid)`;
  const cleanHand = `!document.querySelector('#hand.is-reordering, .hand-drag-ghost, .hand-insertion-placeholder')`;
  const revision = `document.querySelector('#app').dataset.revision`;
  await page.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await page.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  try {
    await waitForPage(cdp, page, `innerWidth === 390 && document.querySelector('#hand > .card:nth-child(6)') && document.querySelector('#phaseStage').hidden`, 'six cards in portrait', timeoutMs);
    const handOrder = await evaluate(cdp, page, idsExpression);
    await evaluate(cdp, page, `document.querySelector('#hand').focus({ preventScroll: true })`);
    await pressPageKey(page, 'Home', 'Home', 36);
    await waitForPage(cdp, page, `document.querySelector('#hand').scrollLeft <= 1`, 'portrait hand starts at the first card', timeoutMs);
    const startingRevision = await evaluate(cdp, page, revision);
    await tapTouch(cdp, page, '#hand > .card:first-child .card-head');
    const selected = await waitForPage(cdp, page, `document.querySelector('#hand > .card.selected')?.dataset.cardUid`, 'tapping a card selects it', timeoutMs);
    assert.equal(selected, handOrder[0]);
    await tapTouch(cdp, page, '#choiceCancelBtn');
    await waitForPage(cdp, page, `document.body.dataset.duelSelection === 'none'`, 'touch can cancel the selected card', timeoutMs);
    assert.equal(await evaluate(cdp, page, revision), startingRevision, 'Selecting or canceling a card sent a server action');

    const grip = await touchPoint(cdp, page, '#hand > .card:nth-child(2) .hand-reorder-grip');
    const target = await touchPoint(cdp, page, '#hand > .card:first-child .hand-reorder-grip');
    await moveTouch(page, grip, target);
    await waitForPage(cdp, page, visibleExpression('.hand-drag-ghost'), 'moving the grip previews the new position', timeoutMs);
    await endTouch(page);
    const reordered = [handOrder[1], handOrder[0], ...handOrder.slice(2)];
    await waitForPage(cdp, page, `JSON.stringify(${idsExpression}) === ${JSON.stringify(JSON.stringify(reordered))} && ${cleanHand}`, 'only the grip reorders the portrait hand', timeoutMs);
    const swipe = await touchPoint(cdp, page, '#hand > .card:nth-child(2) .card-head');
    await moveTouch(page, swipe, { x: swipe.x - 154, y: swipe.y });
    await endTouch(page);
    await waitForPage(cdp, page, `document.querySelector('#hand').scrollLeft > 2`, 'swiping on the portrait card face moves the hand', timeoutMs);
    assert.deepEqual(await evaluate(cdp, page, idsExpression), reordered, 'Swipe changed the portrait hand order');
    assert.equal(await evaluate(cdp, page, `${cleanHand} && document.body.dataset.duelSelection === 'none'`), true, 'Swipe opened a card action or left a drag preview');
    return { touchScrolled: true, touchSelected: true, selectedThenCanceled: true, touchReordered: true };
  } finally {
    await page.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.cdp.send('Emulation.clearDeviceMetricsOverride');
  }
}

async function exerciseLandscapeHandNavigation(cdp, page, timeoutMs) {
  const idsExpression = `[...document.querySelectorAll('#hand > .card')].map(card => card.dataset.cardUid)`;
  const atEnd = `(() => { const hand = document.querySelector('#hand'); return hand.scrollLeft > 2 && hand.scrollWidth - hand.clientWidth - hand.scrollLeft <= 2; })()`;
  await page.cdp.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
  try {
    await waitForPage(cdp, page, `innerWidth === 568 && document.querySelector('#hand > .card:nth-child(6)') && document.querySelector('#phaseStage').hidden`, 'six cards in short landscape', timeoutMs);
    const ids = await evaluate(cdp, page, idsExpression);
    // At the same size a mouse uses the side column, a phone uses the bottom row.
    await evaluate(cdp, page, `document.querySelector('#hand').focus({ preventScroll: true })`);
    await pressPageKey(page, 'End', 'End', 35);
    await waitForPage(cdp, page, `(() => { const hand = document.querySelector('#hand'); return hand.scrollTop > 2 && hand.scrollHeight - hand.clientHeight - hand.scrollTop <= 2; })()`, 'End reaches the bottom of the desktop column', timeoutMs);
    await pressPageKey(page, 'Home', 'Home', 36);
    await waitForPage(cdp, page, `document.querySelector('#hand').scrollTop <= 1`, 'Home returns to the top of the desktop column', timeoutMs);
    await page.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    const overflow = await waitForPage(cdp, page, `(() => {
      const hand = document.querySelector('#hand');
      return matchMedia('(pointer: coarse)').matches && getComputedStyle(hand).flexDirection === 'row'
        && hand.scrollHeight <= hand.clientHeight + 1 && hand.scrollWidth - hand.clientWidth > 2
        && hand.scrollWidth - hand.clientWidth;
    })()`, 'touch hand fits one scrollable row', timeoutMs);
    await pressPageKey(page, 'End', 'End', 35);
    await waitForPage(cdp, page, atEnd, 'End reaches the last card in the touch row', timeoutMs);
    await pressPageKey(page, 'Home', 'Home', 36);
    await waitForPage(cdp, page, `document.querySelector('#hand').scrollLeft <= 1`, 'Home returns to the first card in the touch row', timeoutMs);
    const swipe = await touchPoint(cdp, page, '#hand > .card:nth-child(4) .card-head');
    await moveTouch(page, swipe, { x: Math.max(5, swipe.x - overflow - 50), y: swipe.y });
    await endTouch(page);
    await waitForPage(cdp, page, atEnd, 'swiping from a card scrolls the hand', timeoutMs);
    assert.deepEqual(await evaluate(cdp, page, idsExpression), ids, 'Browsing changed the hand order');
    assert.equal(await evaluate(cdp, page, `document.body.dataset.duelSelection === 'none' && !document.querySelector('.hand-drag-ghost')`), true, 'Browsing selected a card or started a reorder');
    await click(cdp, page, '#hand > .card:last-child .card-detail-entry');
    await waitForPage(cdp, page, visibleExpression('#cardInspector[open]'), 'details open on the last card', timeoutMs);
    await click(cdp, page, '#inspectorClose');
    await waitForPage(cdp, page, `${atEnd} && document.activeElement.closest('#hand > .card')?.dataset.cardUid === ${JSON.stringify(ids.at(-1))}`, 'details return to the same card and horizontal position', timeoutMs);
    for (const [width, height] of [[390, 844], [568, 320]]) {
      await click(cdp, page, '#hand > .card:last-child .card-detail-entry');
      await waitForPage(cdp, page, visibleExpression('#cardInspector[open]'), 'hand details before rotation', timeoutMs);
      await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      await click(cdp, page, '#inspectorClose');
      await waitForPage(cdp, page, `(() => {
        const focus = document.activeElement;
        const card = focus.closest('#hand > .card');
        if (!focus.matches('.card-detail-entry') || card?.dataset.cardUid !== ${JSON.stringify(ids.at(-1))}) return false;
        const frame = document.querySelector('#hand').getBoundingClientRect(), box = card.getBoundingClientRect();
        return box.left >= frame.left - 1 && box.right <= frame.right + 1 && box.top >= frame.top - 1 && box.bottom <= frame.bottom + 1;
      })()`, 'returning after rotation reveals the same hand card', timeoutMs);
    }
    const grip = await touchPoint(cdp, page, '#hand > .card:last-child .hand-reorder-grip');
    const target = await touchPoint(cdp, page, '#hand > .card:nth-last-child(2) .hand-reorder-grip');
    await moveTouch(page, grip, target);
    await endTouch(page);
    const reordered = [...ids.slice(0, -2), ids.at(-1), ids.at(-2)];
    await waitForPage(cdp, page, `JSON.stringify(${idsExpression}) === ${JSON.stringify(JSON.stringify(reordered))}`, 'dragging the grip reorders two cards', timeoutMs);
    assert.equal(await evaluate(cdp, page, `${atEnd} && document.querySelector('#choiceActions').hidden`), true, 'Reordering moved the list or opened a card action');
    const board = `(() => ({
      turn: document.body.dataset.duelTurn, phase: document.body.dataset.duelPhase,
      lp: [...document.querySelectorAll('#playerPanel .life-value, #aiPanel .life-value')].map(value => value.textContent),
      occupied: [...document.querySelectorAll('#playerField .slot:not(.empty), #playerTraps .trap-slot:not(.empty)')].map(slot => slot.dataset.index)
    }))()`;
    const boardBeforeFreeze = await evaluate(cdp, page, board);
    await moveTouch(page, grip, target);
    await waitForPage(cdp, page, visibleExpression('.hand-drag-ghost'), 'the second drag is held before the page freezes', timeoutMs);
    const cleanHand = `!document.querySelector('#hand.is-reordering, .hand-drag-ghost, .hand-insertion-placeholder')`;
    assert.equal(await evaluate(cdp, page, `(() => { document.dispatchEvent(new Event('freeze')); return ${cleanHand}; })()`), true,
      'Freeze left a drag preview behind');
    await page.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
    await evaluate(cdp, page, `document.dispatchEvent(new Event('resume'))`);
    await waitForPage(cdp, page, `${cleanHand}
      && document.body.dataset.onlineConnection === 'connected' && !document.querySelector('#recoveryBrief').hidden`, 'resume cancels the held drag and recovers the board', timeoutMs);
    assert.deepEqual(await evaluate(cdp, page, idsExpression), reordered, 'Returning from background committed an abandoned drag');
    assert.deepEqual(await evaluate(cdp, page, board), boardBeforeFreeze, 'Returning from background changed the turn, LP, or field');
    await click(cdp, page, '#recoveryContinue');
    return { cardCount: ids.length, keyboardReachedEnds: true, desktopColumn: true, touchRowOverflow: overflow, touchScrolled: true, detailsPreservedScroll: true, rotationRestoredCard: true, touchReorderedAtEnd: true, frozenDragCanceled: true };
  } finally {
    await page.cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await page.cdp.send('Emulation.clearDeviceMetricsOverride');
  }
}

async function installStageObserver(cdp, page) {
  await evaluate(cdp, page, `(() => {
    window.__onlineStageHistory = [];
    window.__onlineRhythmHistory = [];
    const roots = [
      ["action", document.querySelector("#actionStage")],
      ["chain", document.querySelector("#chainResolutionStage")]
    ];
    const capture = () => {
      const action = document.querySelector('#actionStage');
      const beat = {
        phase: !document.querySelector('#phaseStage').hidden,
        action: !action.hidden,
        chain: !document.querySelector('#chainResolutionStage').hidden,
        response: document.querySelector('#onlineResponse').open,
        waiting: Boolean(document.querySelector('body[data-online-response="waiting"]')),
        result: document.querySelector('#onlineResult').open,
        title: action.querySelector('h2')?.textContent || '',
        hint: document.querySelector('#duelHint').textContent,
        hintKind: document.querySelector('#duelHint').dataset.kind,
        hintTone: document.querySelector('#duelHint').dataset.tone,
        epic: document.querySelectorAll('.epic-action').length,
        damage: document.querySelector('.life-delta')?.textContent || ''
      };
      const beatKey = JSON.stringify(beat);
      if (window.__onlineRhythmHistory.at(-1)?.key !== beatKey) {
        window.__onlineRhythmHistory.push({ ...beat, key: beatKey, at: Math.round(performance.now()) });
      }
      for (const [kind, element] of roots) {
        if (!element || element.hidden || !element.getClientRects().length) continue;
        const entry = {
          at: Math.round(performance.now()),
          kind,
          tone: element.dataset.kind || "chain",
          actor: element.dataset.actor || "system",
          depth: Number(element.dataset.queueDepth || 0),
          text: (element.innerText || "").replace(/\\s+/g, " ").trim()
        };
        const last = window.__onlineStageHistory.at(-1);
        const key = JSON.stringify([entry.kind, entry.tone, entry.actor, entry.depth, entry.text]);
        if (last?.key !== key) window.__onlineStageHistory.push({ ...entry, key });
      }
    };
    for (const element of [...roots.map(([, element]) => element), document.querySelector('#phaseStage'), document.querySelector('#effectLayer'), document.querySelector('#onlineResponse'), document.querySelector('#onlineResult'), document.querySelector('#duelHint')]) {
      if (element) new MutationObserver(capture).observe(element, { attributes: true, childList: true, subtree: true });
    }
    new MutationObserver(capture).observe(document.body, { attributes: true, attributeFilter: ['data-online-response'] });
    capture();
    return true;
  })()`);
}

async function stageHistory(cdp, page) {
  return evaluate(cdp, page, `(window.__onlineStageHistory || []).map(({ key, ...entry }) => entry)`);
}

async function pressPageKey(page, key, code, windowsVirtualKeyCode, extra = {}) {
  const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : '';
  await page.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode, ...(text ? { text } : {}), ...extra });
  await page.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode, modifiers: extra.modifiers || 0 });
}

async function pressEnterOn(page, selector, timeoutMs) {
  await waitForPage(cdp, page, `(() => {
    const target = document.querySelector(${JSON.stringify(selector)});
    if (!target?.getClientRects().length || target.matches(':disabled')) return false;
    target.focus({ preventScroll: true });
    return document.activeElement === target;
  })()`, `focus ${selector} for keyboard activation`, timeoutMs);
  await pressPageKey(page, 'Enter', 'Enter', 13);
}

async function checkLandscapeVitals(page, width, height, expectedLp, timeoutMs) {
  const panels = await waitForPage(cdp, page, `(() => {
    if (innerWidth !== ${width} || innerHeight !== ${height}) return null;
    const panels = ['#aiPanel', '#playerPanel'].map(selector => {
      const panel = document.querySelector(selector);
      const name = panel.querySelector('.online-player-nickname');
      const badge = panel.querySelector('.online-role-badge').getBoundingClientRect();
      const title = panel.querySelector('.player-title').getBoundingClientRect();
      const life = panel.querySelector('.life-bar').getBoundingClientRect();
      const value = panel.querySelector('.life-value');
      const text = document.createRange();
      text.selectNodeContents(value);
      const digits = text.getBoundingClientRect();
      const bounds = panel.getBoundingClientRect();
      const nameBox = name.getBoundingClientRect();
      return { name: name.textContent, label: name.title, accessibleName: panel.getAttribute('aria-label'), lp: value.textContent,
        elided: name.scrollWidth > name.clientWidth, offset: Math.round(life.top - bounds.top),
        fits: nameBox.width > 0 && nameBox.left >= badge.right - 1 && nameBox.right <= title.right + 1
          && title.bottom <= life.top + 1 && life.bottom <= bounds.bottom && digits.width > 0
          && digits.left >= life.left && digits.right <= life.right && digits.top >= life.top - 1 && digits.bottom <= life.bottom + 1 };
    });
    return panels.every(panel => panel.fits) ? panels : null;
  })()`, `player names and LP fit at ${width}x${height}`, timeoutMs);
  for (const [index, expectedName] of [SECOND_PLAYER.name, FIRST_PLAYER.name].entries()) {
    assert.equal(panels[index].name, expectedName);
    assert.equal(panels[index].label, expectedName);
    assert.ok(panels[index].accessibleName.includes(expectedName));
    assert.equal(panels[index].lp, expectedLp[index]);
  }
  if (width <= 568) assert.ok(panels.every(panel => panel.elided), 'The narrow layouts did not exercise long-name truncation');
  assert.equal(panels[0].offset, panels[1].offset, 'Player LP rows do not align');
  return panels;
}

async function exerciseLandscapeHeader(page, options, roomCode) {
  const layouts = [];
  for (const [width, height] of [[480, 320], [512, 320], [844, 390], [568, 320]]) {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const layout = await waitForPage(cdp, page, `(() => {
      if (innerWidth !== ${width} || innerHeight !== ${height}) return null;
      const header = document.querySelector('.topbar');
      const columns = ['.brand', '.phase', '.online-session-hud', '.actions', '.online-tools']
        .map(selector => header.querySelector(selector).getBoundingClientRect());
      const roomButton = document.querySelector('#copyRoomCode');
      const room = roomButton.getBoundingClientRect();
      const watchers = document.querySelector('#onlineSpectatorCount');
      const count = watchers.getBoundingClientRect();
      const height = header.getBoundingClientRect().height;
      const widthOkay = columns.at(-1).right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
      const separate = columns.every((column, index) => index === 0 || columns[index - 1].right <= column.left + 1);
      const brandFits = room.left >= columns[0].left && room.right <= count.left + 1 && count.width > 0 && count.right <= columns[0].right + 1;
      const roomReachable = roomButton.contains(document.elementFromPoint(room.x + room.width / 2, room.y + room.height / 2));
      return widthOkay && separate && brandFits && height <= 60 && roomReachable && room.height >= 22
        ? { width: innerWidth, height: innerHeight, headerHeight: height, roomCode: roomButton.textContent, count: watchers.textContent } : null;
    })()`, `landscape header columns and room controls fit at ${width}x${height}`, options.timeoutMs);
    assert.equal(layout.roomCode, roomCode);
    assert.equal(layout.count, '观众 1');
    layout.vitals = await checkLandscapeVitals(page, width, height, ['4000 / 4000', '4000 / 4000'], options.timeoutMs);
    layouts.push(layout);
  }

  const screenshotPath = path.join(options.artifactDir, `online-landscape-topbar-${roomCode}.png`);
  await writeFile(screenshotPath, Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, page, '#copyRoomCode');
  const copyFeedback = await waitForPage(cdp, page, `(() => {
    const title = document.querySelector('#copyRoomCode').title;
    return /已复制|可手动复制/.test(title) && title;
  })()`, 'room invitation copy feedback', options.timeoutMs);
  await click(cdp, page, '#onlineToolsToggle');
  await waitForPage(cdp, page, visibleExpression('#onlineTools[open] #soundBtn'), 'landscape More menu opens', options.timeoutMs);
  await pressPageKey(page, 'Escape', 'Escape', 27);
  assert.equal(await evaluate(cdp, page, `!document.querySelector('#onlineTools').open && document.activeElement.id === 'onlineToolsToggle'`), true);
  return { layouts, screenshotPath, copyFeedback, moreMenuOpened: true };
}

async function exerciseHandKeyboard(cdp, page, options, roomCode) {
  const before = await evaluate(cdp, page, `[...document.querySelectorAll('#hand .card')].map(card => card.dataset.cardUid)`);
  await page.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await click(cdp, page, '#hand .card[data-card-id="solar-knight"] .card-detail-entry');
  await pressPageKey(page, 'Escape', 'Escape', 27);
  await pressPageKey(page, 'Tab', 'Tab', 9, { modifiers: 8 });
  assert.equal(await evaluate(cdp, page, `document.activeElement.dataset.cardId`), 'solar-knight');
  const states = [];
  for (const [key, code, keyCode] of [['Enter', 'Enter', 13], [' ', 'Space', 32]]) {
    await pressPageKey(page, key, code, keyCode);
    await pressPageKey(page, key, code, keyCode, { autoRepeat: true });
    const selected = await evaluate(cdp, page, `({ focused: document.activeElement.dataset.cardId, tag: document.activeElement.tagName, id: document.activeElement.id, visibility: document.visibilityState,
      selected: document.activeElement.classList.contains('selected'),
      outline: parseFloat(getComputedStyle(document.activeElement).outlineWidth),
      busy: document.querySelector('#handCommand').getAttribute('aria-busy'),
      monsters: document.querySelectorAll('#playerField .slot[data-card-uid]').length })`);
    assert.equal(selected.focused, 'solar-knight', `Selecting a hand card lost its keyboard cursor (${code}): ${JSON.stringify(selected)}`);
    assert.ok(selected.selected && selected.outline >= 2, 'Keyboard selection lost its visible focus');
    assert.equal(selected.busy, 'false', 'Holding a key confirmed a command');
    assert.equal(selected.monsters, 0, 'Holding a key summoned a monster');
    if (key === 'Enter') await writeFile(path.join(options.artifactDir, `online-hand-keyboard-mobile-${roomCode}.png`), Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    await pressPageKey(page, 'Escape', 'Escape', 27);
    assert.equal(await evaluate(cdp, page, `document.activeElement.dataset.cardId === 'solar-knight' && !document.activeElement.classList.contains('selected')`), true, 'Canceling lost its hand cursor');
    states.push({ key: code, ...selected, cancelPreservedFocus: true });
  }
  assert.deepEqual(await evaluate(cdp, page, `[...document.querySelectorAll('#hand .card')].map(card => card.dataset.cardUid)`), before, 'Keyboard selection or cancellation consumed a card');
  await page.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, page, 'innerWidth > 1040', 'keyboard hand desktop restored', options.timeoutMs);
  return { states, heldKeysIgnored: true, canceledWithoutPlaying: true };
}

async function exerciseFieldKeyboard(cdp, page, options, roomCode) {
  await page.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await click(cdp, page, '#playerField .slot[data-index="0"]');
  await pressPageKey(page, 'Escape', 'Escape', 27);
  const revision = await evaluate(cdp, page, `document.querySelector('#app').dataset.revision`);
  const states = [];
  for (const [key, code, keyCode] of [['Enter', 'Enter', 13], [' ', 'Space', 32]]) {
    await pressPageKey(page, key, code, keyCode);
    await pressPageKey(page, key, code, keyCode, { autoRepeat: true });
    const selected = await evaluate(cdp, page, `({ zone: document.activeElement.parentElement.id, index: document.activeElement.dataset.index,
      outline: parseFloat(getComputedStyle(document.activeElement).outlineWidth),
      menuVisible: !document.querySelector('#fieldActionBar').hidden, previewHidden: document.querySelector('#choiceActions').hidden })`);
    assert.equal(selected.zone, 'playerField', 'Field selection lost its keyboard cursor');
    assert.equal(selected.index, '0');
    assert.ok(selected.menuVisible && selected.previewHidden && selected.outline >= 2, 'Holding a field key changed selection or opened an attack');
    await pressPageKey(page, key, code, keyCode);
    assert.equal(await evaluate(cdp, page, `document.querySelector('#fieldActionBar').hidden && document.querySelector('#choiceActions').hidden`), true, 'Independent keyboard presses were treated as a double-click attack');
    states.push({ key: code, ...selected, secondPressCanceled: true });
  }
  assert.equal(await evaluate(cdp, page, `document.querySelector('#app').dataset.revision`), revision, 'Field keyboard selection sent a server action');
  await writeFile(path.join(options.artifactDir, `online-field-keyboard-mobile-${roomCode}.png`), Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await pressPageKey(page, 'Tab', 'Tab', 9);
  assert.equal(await evaluate(cdp, page, `document.activeElement.parentElement.id === 'playerField' && document.activeElement.dataset.index === '1'`), true, 'Tab restarted instead of moving to the next slot');
  await page.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, page, 'innerWidth > 1040', 'field keyboard desktop restored', options.timeoutMs);
  return { states, revisionUnchanged: true, tabContinued: true };
}

async function checkInspectorLayouts(cdp, page, options, roomCode, label) {
  const original = await evaluate(cdp, page, `({ width: innerWidth, height: innerHeight })`);
  const layouts = [];
  for (const [width, height] of [[1440, 900], [3840, 2160], [390, 844], [320, 568], [844, 390], [568, 320]]) {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await waitForPage(cdp, page, `innerWidth === ${width} && innerHeight === ${height}`, 'inspector viewport', options.timeoutMs);
    await click(cdp, page, '.online-inspector-meta > div:last-child');
    layouts.push(await waitForPage(cdp, page, `(() => {
      const panel = document.querySelector('#cardInspector .online-inspector-panel');
      const header = panel.querySelector('header').getBoundingClientRect();
      const body = document.querySelector('#inspectorContent');
      const content = body.getBoundingClientRect();
      const close = document.querySelector('#inspectorClose').getBoundingClientRect();
      const back = document.querySelector('#inspectorBack');
      const context = document.querySelector('#inspectorContext');
      const contextRect = context.getBoundingClientRect();
      const last = body.querySelector('.online-inspector-meta > div:last-child').getBoundingClientRect();
      const bounds = panel.getBoundingClientRect();
      const controls = [document.querySelector('#inspectorClose'), ...(!back.hidden ? [back] : [])];
      return bounds.top >= 0 && bounds.bottom <= innerHeight && panel.scrollTop === 0
        && content.top >= header.bottom && content.bottom <= bounds.bottom
        && last.top >= content.top - 1 && last.bottom <= content.bottom + 1
        && body.scrollWidth <= body.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth
        && (context.hidden || contextRect.top >= header.top - 1 && contextRect.bottom <= header.bottom + 1 && context.scrollWidth <= context.clientWidth + 1)
        && controls.every(button => { const rect = button.getBoundingClientRect(); return rect.height >= 44 && rect.top >= bounds.top && rect.bottom <= content.top; })
        ? { width: innerWidth, height: innerHeight, closeTop: close.top, bodyScrolled: body.scrollTop, fixedControlsVisible: true, allMetadataReachable: true, contextText: context.hidden ? '' : context.textContent } : null;
    })()`, 'inspector controls stay visible at the end of its body', options.timeoutMs));
    if (width === 844 || height === 568 || height === 320) {
      const screenshot = await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      await writeFile(path.join(options.artifactDir, `online-inspector-${label}-${width}x${height}-${roomCode}.png`), Buffer.from(screenshot.data, 'base64'));
    }
  }
  await page.cdp.send('Emulation.setDeviceMetricsOverride', { ...original, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, page, `innerWidth === ${original.width} && innerHeight === ${original.height}`, 'inspector viewport restored', options.timeoutMs);
  return layouts;
}

async function checkChoiceControls(cdp, page, timeoutMs) {
  return waitForPage(cdp, page, `(() => {
    const panel = document.querySelector('#choiceActions').getBoundingClientRect();
    const confirm = document.querySelector('#choiceConfirmBtn');
    const cancel = document.querySelector('#choiceCancelBtn');
    const a = confirm.getBoundingClientRect(), b = cancel.getBoundingClientRect();
    const primary = getComputedStyle(confirm), secondary = getComputedStyle(cancel);
    const gap = b.left - a.right;
    return !document.querySelector('#choiceActions').hidden && a.height >= 44 && b.height >= 44
      && Math.abs(a.top - b.top) <= 1 && Math.abs(gap - 8) <= 1
      && a.top >= panel.top && a.bottom <= panel.bottom + 1 && b.bottom <= innerHeight
      && primary.borderRadius === '8px' && secondary.borderRadius === '8px'
      && getComputedStyle(document.querySelector('#choiceActions')).borderRadius === '16px'
      && primary.backgroundImage.includes('linear-gradient') && secondary.backgroundImage === 'none'
      ? { confirmHeight: a.height, cancelHeight: b.height, gap, buttonRadius: primary.borderRadius, panelRadius: '16px', primaryAndSecondaryDistinct: true } : null;
  })()`, 'consistent reachable confirmation and cancellation controls', timeoutMs);
}

async function checkCompactResultSummary(cdp, page) {
  const summary = await evaluate(cdp, page, `(() => {
    const content = document.querySelector('.online-result-content');
    const title = document.querySelector('#resultTitle');
    const score = document.querySelector('.online-result-score');
    const description = document.querySelector('#resultSummary');
    const rematch = document.querySelector('#resultRematch');
    const status = document.querySelector('#resultRematchStatus');
    const names = [...score.querySelectorAll('strong')];
    const totals = [...score.querySelectorAll('b')];
    const clip = content.getBoundingClientRect();
    const action = rematch.getBoundingClientRect();
    const fits = (box, bounds) => box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1
      && box.left >= bounds.left - 1 && box.right <= bounds.right + 1;
    return {
      width: innerWidth, height: innerHeight, scrollTop: content.scrollTop,
      scrollRange: content.scrollHeight - content.clientHeight,
      title: title.textContent, finalLp: totals.map(total => total.textContent),
      names: names.map(name => ({ text: name.textContent,
        ellipsis: getComputedStyle(name).textOverflow === 'ellipsis' && name.scrollWidth > name.clientWidth })),
      rematch: { label: rematch.textContent, disabled: rematch.disabled, status: status.textContent },
      titleAndScoreVisible: fits(title.getBoundingClientRect(), clip) && fits(score.getBoundingClientRect(), clip),
      scoreBeforeDescription: score.getBoundingClientRect().bottom <= description.getBoundingClientRect().top,
      rematchStatusVisible: fits(status.getBoundingClientRect(), clip) && status.scrollWidth <= status.clientWidth,
      finalLpFits: totals.every(total => {
        const box = total.getBoundingClientRect();
        const name = total.parentElement.querySelector('strong').getBoundingClientRect();
        return box.width > 0 && name.right <= box.left && total.scrollWidth <= total.clientWidth + 1
          && fits(box, total.parentElement.getBoundingClientRect());
      }),
      rematchVisible: action.height >= 44 && action.top >= clip.bottom - 1 && action.bottom <= innerHeight
        && rematch.contains(document.elementFromPoint(action.x + action.width / 2, action.y + action.height / 2))
    };
  })()`);
  assert.ok(summary.scrollTop === 0 && summary.scrollRange === 0 && summary.titleAndScoreVisible && summary.scoreBeforeDescription
    && summary.finalLpFits && summary.rematchVisible && summary.rematchStatusVisible,
  `Result summary requires scrolling or clips at ${summary.width}x${summary.height}: ${JSON.stringify(summary)}`);
  return summary;
}

function dialogActionLayoutExpression(confirmSelector, cancelSelector) {
  return `(() => {
    const confirm = document.querySelector(${JSON.stringify(confirmSelector)});
    const cancel = document.querySelector(${JSON.stringify(cancelSelector)});
    const footer = confirm.closest('footer').getBoundingClientRect();
    const a = confirm.getBoundingClientRect(), b = cancel.getBoundingClientRect();
    const primary = getComputedStyle(confirm), secondary = getComputedStyle(cancel);
    const gap = b.left - a.right;
    const reachable = (button, box) => box.width >= 44 && box.height >= 44 && box.top >= footer.top
      && box.bottom <= footer.bottom && box.bottom <= innerHeight && box.left >= 0 && box.right <= innerWidth
      && button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    return Math.abs(a.top - b.top) <= 1 && Math.abs(a.width - b.width) <= 1 && Math.abs(gap - 8) <= 1
      && primary.borderRadius === '8px' && secondary.borderRadius === '8px'
      && primary.backgroundImage.includes('linear-gradient') && secondary.backgroundImage === 'none'
      && secondary.backgroundColor === 'rgb(23, 37, 51)' && reachable(confirm, a) && reachable(cancel, b)
      ? { confirmHeight: a.height, cancelHeight: b.height, gap, buttonRadius: primary.borderRadius } : null;
  })()`;
}

async function checkDialogLayouts(cdp, page, selector, options, roomCode) {
  const layouts = [];
  const sizes = selector === '#onlineResult'
    ? [[1440, 900], [3840, 2160], [390, 844], [320, 568], [844, 390], [568, 320], [480, 320]]
    : [[1440, 900], [390, 844], [320, 720], [844, 390], [480, 320]];
  for (const [width, height] of sizes) {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    if (selector === '#onlineResponse') {
      await evaluate(cdp, page, `(() => { const scroll = document.querySelector('.online-response-scroll'); scroll.scrollTop = scroll.scrollHeight; })()`);
    }
    layouts.push(await waitForPage(cdp, page, `(() => {
      const dialog = document.querySelector(${JSON.stringify(selector)});
      const footer = dialog.querySelector('footer').getBoundingClientRect();
      const buttons = [...dialog.querySelectorAll('footer .btn')].filter(button => button.getClientRects().length);
      const content = dialog.querySelector('.online-response-scroll, .online-result-content').getBoundingClientRect();
      return innerWidth === ${width} && dialog.open && buttons.length >= 2 && content.bottom <= footer.top + 1
        && buttons.every(button => { const rect = button.getBoundingClientRect(); return rect.height >= 44 && rect.top >= footer.top && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth; })
        && document.documentElement.scrollWidth <= innerWidth
        ? { width: innerWidth, height: innerHeight, buttonHeight: buttons[0].getBoundingClientRect().height, footerVisible: true } : null;
    })()`, `${selector} fixed footer and touch targets at ${width}`, options.timeoutMs));
    if (selector === '#onlineResponse') layouts.at(-1).decision = await checkResponseDecisionLayout(cdp, page);
    if (selector === '#onlineResult') {
      const compactPortrait = width <= 480 && height > width;
      const actions = await evaluate(cdp, page, `(() => {
        const buttons = [...document.querySelectorAll('#onlineResult footer .btn')];
        const rects = buttons.map(button => button.getBoundingClientRect());
        const [rematch, review, report, lobby] = rects;
        const primary = getComputedStyle(buttons[0]);
        const compactPortrait = ${compactPortrait};
        return { order: buttons.map(button => button.id || 'report'),
          primaryFirst: primary.backgroundImage.includes('linear-gradient'),
          sameRows: Math.abs(report.top - lobby.top) <= 1 && Math.abs(review.top - (compactPortrait ? report.top : rematch.top)) <= 1,
          separated: rematch.bottom <= (compactPortrait ? review.top : report.top),
          primaryWidth: compactPortrait
            ? Math.abs(rematch.left - review.left) <= 1 && Math.abs(rematch.right - lobby.right) <= 1
            : Math.abs(rematch.width - review.width) <= 1,
          gaps: [compactPortrait ? report.left - review.right : review.left - rematch.right, lobby.left - report.right],
          fit: buttons.every(button => button.scrollWidth <= button.clientWidth + 1 && button.scrollHeight <= button.clientHeight + 1),
          quietSecondary: buttons.slice(2).every(button => { const style = getComputedStyle(button); return style.backgroundColor === 'rgba(0, 0, 0, 0)' && style.borderTopColor === 'rgba(0, 0, 0, 0)'; }) };
      })()`);
      assert.deepEqual(actions.order, ['resultRematch', 'resultReview', 'report', 'resultLobby']);
      assert.ok(actions.primaryFirst && actions.sameRows && actions.separated && actions.primaryWidth && actions.fit && actions.quietSecondary
        && actions.gaps.every(gap => Math.abs(gap - 8) <= 1), `Result actions lost their hierarchy at ${width}x${height}: ${JSON.stringify(actions)}`);
      layouts.at(-1).actions = actions;
      if (width > height && height <= 400) layouts.at(-1).summary = await checkCompactResultSummary(cdp, page);
    }
    if (width === 844 || height === 320 || selector === '#onlineResult' && width === 390) {
      const image = await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      const name = selector === '#onlineResult' ? `online-result-actions-${width}x${height}`
        : width === 844 ? 'onlineResponse-landscape' : `online-response-actions-${width}x${height}`;
      await writeFile(path.join(options.artifactDir, `${name}-${roomCode}.png`), Buffer.from(image.data, 'base64'));
    }
  }
  await page.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, page, 'innerWidth > 1040', 'dialog desktop viewport restored', options.timeoutMs);
  return layouts;
}

async function checkResponseDecisionLayout(cdp, page) {
  const layout = await evaluate(cdp, page, `(() => {
    const dialog = document.querySelector('#onlineResponse');
    const footer = dialog.querySelector('footer'), bounds = footer.getBoundingClientRect();
    const timer = document.querySelector('#responseCountdown'), rect = timer.getBoundingClientRect();
    const activate = document.querySelector('#responseActivate').getBoundingClientRect();
    const status = document.querySelector('#responseStatus');
    return { width: innerWidth, height: innerHeight, footerTop: bounds.top,
      countdownVisible: footer.contains(timer) && rect.height > 0 && rect.top >= bounds.top && rect.bottom <= activate.top && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth,
      countdownText: timer.textContent,
      actions: ${dialogActionLayoutExpression('#responseActivate', '#responsePass')},
      noRepeatedInstructions: status.textContent === '' && !dialog.querySelector('.online-response-rule'),
      candidateEffectsVisible: [...dialog.querySelectorAll('.trap-choice-effect')].every(effect => effect.textContent.trim().length > 0),
      scrolledBody: document.querySelector('.online-response-scroll').scrollTop };
  })()`);
  assert.ok(layout.countdownVisible && /秒/.test(layout.countdownText) && layout.actions,
    `Response countdown or actions left the fixed footer: ${JSON.stringify(layout)}`);
  assert.ok(layout.noRepeatedInstructions && layout.candidateEffectsVisible, 'Response repeats instructions or lost candidate effects');
  return layout;
}

async function rotateSelectedResponse(cdp, page, width, height, timeoutMs) {
  const snapshot = `(() => {
    const dialog = document.querySelector('#onlineResponse');
    const selected = dialog.querySelector('#responseChoices [aria-pressed="true"]');
    if (!dialog.open || !selected) return null;
    const body = dialog.querySelector('.online-response-scroll').getBoundingClientRect();
    const choice = selected.getBoundingClientRect();
    const actionsReachable = ['responseActivate', 'responsePass'].every(id => {
      const button = document.getElementById(id), box = button.getBoundingClientRect();
      return !button.disabled && box.bottom <= innerHeight && button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    });
    return { width: innerWidth, height: innerHeight, title: document.querySelector('#responseTitle').textContent,
      selectedIndex: selected.dataset.trapChoiceIndex, revision: document.querySelector('#app').dataset.revision,
      seconds: Number(document.querySelector('#responseCountdown').textContent.match(/\\d+/)?.[0] || 0),
      selectedVisible: choice.top >= body.top - 1 && choice.bottom <= body.bottom + 1, actionsReachable };
  })()`;
  const before = await waitForPage(cdp, page, `(() => { const state = ${snapshot}; return state?.seconds > 0 && state.seconds < 15 ? state : null; })()`, 'selected response clock has counted down', timeoutMs);
  await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  const after = await waitForPage(cdp, page, `(() => {
    const state = ${snapshot};
    return state?.width === ${width} && state.height === ${height} && state.selectedVisible && state.actionsReachable ? state : null;
  })()`, 'rotation reveals the chosen trap with reachable confirmation', timeoutMs);
  assert.equal(after.selectedIndex, before.selectedIndex, 'Rotation selected another trap');
  assert.equal(after.title, before.title, 'Rotation changed the response window');
  assert.equal(after.revision, before.revision, 'Rotation submitted a response');
  assert.ok(after.seconds > 0 && after.seconds <= before.seconds, 'Rotation restarted the response countdown');
  return { before, after };
}

async function reconnectDuringResponse(responder, rival, options, roomCode) {
  const snapshot = `(() => {
    const dialog = document.querySelector('#onlineResponse'), timer = document.querySelector('#responseCountdown');
    const picks = [...document.querySelectorAll('#responseChoices button')];
    const action = document.querySelector('#responseActivate');
    return { open: dialog.open, priority: document.body.dataset.onlineResponse, paused: timer.dataset.paused === 'true',
      clock: Number(timer.textContent.match(/剩余 (\\d+) 秒/)?.[1]), choice: picks.find(b => b.getAttribute('aria-pressed') === 'true')?.dataset.trapChoiceIndex,
      title: document.querySelector('#responseTitle').textContent,
      locked: action.disabled && document.querySelector('#responsePass').disabled && picks.every(button => button.disabled),
      ready: !action.disabled && picks.some(button => !button.disabled),
      protection: Number(document.querySelector('#connectionDetail').textContent.match(/剩余 (\\d+) 秒/)?.[1] || 0) };
  })()`;
  const rivalUrl = await evaluate(cdp, rival, 'location.href');
  const before = await evaluate(cdp, responder, snapshot);
  await rival.cdp.send('Page.navigate', { url: 'about:blank' });
  let frozen;
  try {
    frozen = await waitForPage(cdp, responder, `(() => { const state = ${snapshot}; return state.paused && state.protection > 0 ? state : null; })()`, 'opponent disconnect freezes the response clock', options.timeoutMs);
    assert.ok(frozen.open && frozen.locked && frozen.clock > 0 && frozen.clock <= before.clock, 'Paused response still accepts a decision or lost its clock');
    assert.equal(frozen.choice, before.choice, 'Disconnect changed the selected trap');
    await waitForPage(cdp, responder, `(() => { const state = ${snapshot}; return state.paused && state.protection <= ${frozen.protection - 2}; })()`, 'reconnection grace advances while the response clock stays frozen', options.timeoutMs);
    assert.equal((await evaluate(cdp, responder, snapshot)).clock, frozen.clock, 'Response time drained during disconnect');
    await writeFile(path.join(options.artifactDir, `online-response-reconnect-${roomCode}.png`), Buffer.from((await responder.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  } finally {
    await rival.cdp.send('Page.navigate', { url: rivalUrl });
  }
  const resumed = await waitForPage(cdp, responder, `(() => { const state = ${snapshot}; return state.open && !state.paused && state.ready ? state : null; })()`, 'original responder can continue after reconnect', options.timeoutMs);
  assert.equal(resumed.choice, before.choice, 'Reconnect changed the selected trap');
  assert.equal(resumed.title, before.title, 'Reconnect changed the response window');
  assert.equal(resumed.priority, 'acting');
  assert.ok(resumed.clock <= frozen.clock && resumed.clock >= frozen.clock - 1, 'Reconnect restarted or consumed the response clock');
  await waitForPage(cdp, rival, `Boolean(document.querySelector('#onlineResponse') && !document.querySelector('#onlineResponse').open && document.body.dataset.onlineResponse === 'waiting')`, 'reconnecting opponent remains on the waiting side of the response', options.timeoutMs);
  await installStageObserver(cdp, rival);
  if (await evaluate(cdp, rival, visibleExpression('#recoveryContinue'))) await click(cdp, rival, '#recoveryContinue');
  return { frozen, resumed };
}

async function checkBackgroundResponse(cdp, responder, rival, timeoutMs) {
  const clock = `Number(document.querySelector('#responseCountdown').textContent.match(/([0-9]+) 秒/)?.[1] || 0)`;
  const snapshot = `(() => ({
    seconds: ${clock},
    paused: document.querySelector('#responseCountdown').dataset.paused === 'true',
    choice: document.querySelector('#responseChoices button[aria-pressed="true"]')?.dataset.trapChoiceIndex,
    title: document.querySelector('#responseTitle').textContent,
    lp: ['#playerPanel', '#aiPanel'].map(selector => document.querySelector(selector + ' .life-value').textContent)
  }))()`;
  await responder.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  const before = await waitForPage(cdp, responder, `(() => {
    const state = ${snapshot};
    return state.seconds > 3 && !state.paused && state;
  })()`, 'active countdown is visible before backgrounding the responder', timeoutMs);
  assert.equal(before.choice, '0', 'The single response trap was not selected');
  await evaluate(cdp, responder, `document.dispatchEvent(new Event('freeze'))`);
  let rivalSeconds;
  try {
    rivalSeconds = await waitForPage(cdp, rival, `(() => {
      const seconds = ${clock};
      return document.querySelector('#responseCountdown').dataset.paused === 'false' && seconds > 0 && seconds < ${before.seconds} && seconds;
    })()`, 'the healthy connection keeps the response clock moving in background', Math.min(timeoutMs, 5000));
  } finally {
    await evaluate(cdp, responder, `document.dispatchEvent(new Event('resume'))`);
  }
  const after = await waitForPage(cdp, responder, `(() => {
    const state = ${snapshot};
    return document.querySelector('#onlineResponse').open && !document.querySelector('#responseActivate').disabled
      && document.body.dataset.onlineConnection === 'connected' && state.seconds > 0 && state.seconds < ${before.seconds} && state;
  })()`, 'returning to the response reconciles its clock and controls', timeoutMs);
  assert.ok(after.seconds < before.seconds && !after.paused, 'Returning restarted or paused the response clock');
  assert.deepEqual({ ...after, seconds: before.seconds }, before, 'Backgrounding changed the trap, response window, or LP');
  await responder.cdp.send('Emulation.clearDeviceMetricsOverride');
  return { before, rivalSeconds, after };
}

async function recoverLostResponseRequest(attacker, defender, selectedTrapIndex, timeoutMs) {
  const clock = `Number(document.querySelector('#responseCountdown').textContent.match(/剩余 (\\d+) 秒/)?.[1])`;
  const paused = `document.querySelector('#responseCountdown').dataset.paused === 'true'`;
  const before = await waitForPage(cdp, defender, `(${clock} <= 11 && ${clock} > 0) && ${clock}`, 'response has used some of its time before disconnect', timeoutMs);
  const [frozen] = await Promise.all([
    waitForPage(cdp, attacker, `(${paused} && ${clock} > 0) && ${clock}`, 'waiting player sees the response clock pause', timeoutMs),
    click(cdp, defender, '#responseActivate')
  ]);
  assert.ok(frozen <= before && frozen >= before - 1, 'Disconnect reset or drained the response clock');
  const resumed = await waitForPage(cdp, defender, `document.body.dataset.onlineConnection === 'connected'
    && document.querySelector('#onlineResponse').open && document.body.dataset.onlineResponse === 'acting'
    && !(${paused}) && ${clock}`, 'reconnected defender has the attack response again', timeoutMs);
  assert.ok(resumed <= frozen && resumed >= frozen - 1, 'Reconnect did not restore the frozen time');
  assert.equal(await evaluate(cdp, defender, `document.querySelector('#recoveryBrief').hidden`), true, 'An active response left a recovery summary underneath it');
  const selection = await evaluate(cdp, defender, `(() => {
    const choices = [...document.querySelectorAll('#responseChoices button')];
    const activate = document.querySelector('#responseActivate');
    return { candidates: choices.length, selected: choices.filter(button => button.getAttribute('aria-pressed') === 'true').map(button => Number(button.dataset.trapChoiceIndex)), confirmText: activate.textContent.trim(), confirmDisabled: activate.disabled };
  })()`);
  assert.equal(selection.candidates, 2, 'Reconnect changed the number of available traps');
  assert.deepEqual(selection.selected, [selectedTrapIndex], 'Reconnect changed the selected trap');
  assert.match(selection.confirmText, /弱化力场/);
  assert.equal(selection.confirmDisabled, false, 'Reconnect did not re-enable the selected response');
  assert.equal(await evaluate(cdp, defender, `document.querySelector('#playerPanel .life-value').textContent`), '4000 / 4000');
  assert.equal(await evaluate(cdp, attacker, `document.querySelector('#aiPanel .life-value').textContent`), '4000 / 4000');
  assert.equal(await evaluate(cdp, defender, `document.querySelectorAll('#playerTraps .trap-slot:not(.empty)').length`), 2);
  await waitForPage(cdp, defender, `document.querySelector('#onlineResponse').open && ${clock} > 0 && ${clock} < ${resumed}`, 'restored countdown continues while waiting for the manual retry', timeoutMs);
  return { before, frozen, resumed, selection };
}

async function exerciseRecoveryActions(page, timeoutMs, artifactBase) {
  const layouts = [];
  for (const [width, height] of [[320, 568], [390, 844], [568, 320], [844, 390]]) {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const layout = await waitForPage(cdp, page, `(() => {
      const brief = document.querySelector('#recoveryBrief');
      const content = document.querySelector('#recoveryContent');
      const footer = brief.querySelector('footer').getBoundingClientRect();
      const buttons = [...brief.querySelectorAll('footer button:not([hidden])')];
      if (innerWidth !== ${width} || innerHeight !== ${height} || brief.hidden || buttons.length !== 3) return null;
      const [primary, log, replay] = buttons.map(button => button.getBoundingClientRect());
      content.scrollTop = content.scrollHeight;
      const reachable = buttons.every(button => {
        const box = button.getBoundingClientRect();
        return box.height >= 44 && box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight
          && button.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      });
      const arranged = ${width <= 480}
        ? primary.bottom <= log.top && Math.abs(log.top - replay.top) <= 1 && Math.abs(primary.right - replay.right) <= 1
        : Math.abs(primary.top - log.top) <= 1 && Math.abs(primary.top - replay.top) <= 1 && primary.right <= log.left && log.right <= replay.left;
      return reachable && arranged && content.getBoundingClientRect().bottom <= footer.top + 1
        ? { width: innerWidth, height: innerHeight, scrolled: content.scrollTop > 0, order: buttons.map(button => button.id) } : null;
    })()`, `recovery actions stay reachable at ${width}x${height}`, timeoutMs);
    assert.deepEqual(layout.order, ['recoveryContinue', 'recoveryLog', 'recoveryReplay']);
    layouts.push(layout);
  }
  await page.cdp.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
  const landscapePath = `${artifactBase}-landscape.png`;
  assert.equal(layouts.find(layout => layout.height === 320).scrolled, true, 'Short landscape did not exercise scrolling');
  await evaluate(cdp, page, `document.querySelector('#recoveryContent').scrollTop = 0`);
  await writeFile(landscapePath, Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, page, '#recoveryLog');
  await waitForPage(cdp, page, textMatchExpression('#eventLog', '1200 伤害'), 'recovery opens the battle log', timeoutMs);
  await click(cdp, page, '#eventLogClose');
  await reloadPage(cdp, page, timeoutMs);
  await pressEnterOn(page, '#recoveryReplay', timeoutMs);
  await waitForPage(cdp, page, textMatchExpression('#chainResolutionStage', '弱化力场'), 'recovery replays the completed chain', timeoutMs);
  await waitForPage(cdp, page, `document.querySelector('#chainResolutionStage').hidden && document.querySelector('#recoveryBrief').hidden
    && document.activeElement.matches('#hand:focus-visible')`, 'replay from summary restores keyboard focus to the hand', timeoutMs);
  await reloadPage(cdp, page, timeoutMs);
  await pressEnterOn(page, '#recoveryReplay', timeoutMs);
  await waitForPage(cdp, page, visibleExpression('#chainResolutionStage'), 'second manual replay begins', timeoutMs);
  const movedFocus = await waitFor(async () => {
    await pressPageKey(page, 'Tab', 'Tab', 9);
    return evaluate(cdp, page, `document.activeElement !== document.body && document.activeElement.id`);
  }, 'Tab moves focus during replay', timeoutMs);
  await waitForPage(cdp, page, `document.querySelector('#chainResolutionStage').hidden`, 'second replay ended', timeoutMs);
  assert.equal(await evaluate(cdp, page, `document.activeElement.id`), movedFocus, 'Replay unexpectedly moved focus away from the newly focused control');
  await reloadPage(cdp, page, timeoutMs);
  await pressEnterOn(page, '#recoveryContinue', timeoutMs);
  assert.equal(await evaluate(cdp, page, `document.activeElement.id`), 'hand');
  return { layouts, landscapePath, openedLog: true, replayedChain: true, replayFocus: 'hand', movedFocusPreserved: true, continueFocus: 'hand' };
}

async function exercisePendingRecovery(attacker, defender, options, roomCode) {
  const { timeoutMs, artifactDir } = options;
  await defender.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await doubleClickText(cdp, defender, '#hand .card.action-ready', '镜光反制');
  await waitForPage(cdp, defender, visibleExpression('#playerTraps .trap-slot:not(.empty)'), 'set the next response trap', timeoutMs);
  await endTurn(cdp, defender, timeoutMs);
  await waitForPage(cdp, attacker, visibleExpression('#playerField .slot[data-attack-state="ready"]'), 'second attack available', timeoutMs);
  await attacker.cdp.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
  await doubleClick(cdp, attacker, '#playerField .slot[data-attack-state="ready"]');
  await waitForPage(cdp, defender, visibleExpression('#onlineResponse[open]'), 'new response after a completed chain', timeoutMs);

  await reloadPage(cdp, attacker, timeoutMs);
  await waitForPage(cdp, attacker, textMatchExpression('#recoveryContinue', '返回牌桌'), 'waiting player can return to the board', timeoutMs);
  assert.match(await evaluate(cdp, attacker, `document.querySelector('#recoveryStatus').textContent`), /等待.*响应/);
  assert.equal(await evaluate(cdp, attacker, `(() => {
    const replay = document.querySelector('#recoveryReplay'), menu = document.querySelector('#lastChainButton');
    return !replay.hidden && replay.disabled && !menu.hidden && menu.disabled
      && replay.textContent === '响应结束后可回放' && menu.textContent === replay.textContent;
  })()`), true, 'Waiting player was offered a replay before the response ended');
  await waitForPage(cdp, attacker, `document.querySelector('#recoveryBrief').getAnimations().every(animation => animation.playState === 'finished')`, 'waiting summary finished appearing', timeoutMs);
  const screenshotPath = path.join(artifactDir, `online-recovery-waiting-${roomCode}.png`);
  await writeFile(screenshotPath, Buffer.from((await attacker.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await pressEnterOn(attacker, '#recoveryContinue', timeoutMs);
  await waitForPage(cdp, attacker, `document.querySelector('#recoveryBrief').hidden
    && document.body.dataset.onlineResponse === 'waiting' && ${textMatchExpression('#duelHint', '等待对手响应')}`, 'board still waits for the same response', timeoutMs);
  assert.equal(await evaluate(cdp, attacker, `document.activeElement.matches('#hand:focus-visible')`), true, 'Returning while waiting lost focus');
  await pressPageKey(attacker, 'End', 'End', 35);
  await waitForPage(cdp, attacker, `document.querySelector('#hand').scrollTop > 0`, 'keyboard can browse the hand after returning', timeoutMs);
  const focusPath = path.join(artifactDir, `online-recovery-focus-${roomCode}.png`);
  await writeFile(focusPath, Buffer.from((await attacker.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));

  await reloadPage(cdp, defender, timeoutMs);
  await waitForPage(cdp, defender, `document.body.dataset.onlineConnection === 'connected'
    && document.querySelector('#onlineResponse').open && !document.querySelector('#responsePass').disabled`, 'responder can decide immediately after reconnect', timeoutMs);
  assert.equal(await evaluate(cdp, defender, `document.querySelector('#recoveryBrief').hidden`), true, 'Responder was shown a redundant recovery summary');
  assert.match(await evaluate(cdp, defender, `document.querySelector('#responseActivate').textContent`), /镜光反制/);
  assert.match(await evaluate(cdp, defender, `document.querySelector('#responseBattleSummary').textContent`), /1200 点生命值伤害/);
  await click(cdp, defender, '#responsePass');
  await waitForPage(cdp, defender, textMatchExpression('#playerPanel', '1600 / 4000'), 'passing settles the weakened attacker’s hit once', timeoutMs);
  assert.equal(await evaluate(cdp, defender, `document.querySelectorAll('#playerTraps .trap-slot:not(.empty)').length`), 1);
  await waitForPage(cdp, attacker, textMatchExpression('#aiPanel', '1600 / 4000'), 'attacker sees the resolved response', timeoutMs);
  const damageEntries = `[...document.querySelectorAll('#eventLogList strong')].map(event => event.textContent).filter(text => text.includes('1200 伤害'))`;
  const beforeReplay = await evaluate(cdp, attacker, damageEntries);
  assert.ok(beforeReplay.length > 0, 'Missing damage in the battle log');
  await click(cdp, attacker, '#onlineToolsToggle');
  await pressEnterOn(attacker, '#lastChainButton', timeoutMs);
  await waitForPage(cdp, attacker, textMatchExpression('#chainResolutionStage', '弱化力场'), 'previous chain is replayable after the response ends', timeoutMs);
  await waitForPage(cdp, attacker, `document.querySelector('#chainResolutionStage').hidden && !document.querySelector('#onlineTools').open
    && document.activeElement.id === 'onlineToolsToggle'`, 'replay from the menu restores focus to its toggle', timeoutMs);
  assert.equal(await evaluate(cdp, attacker, `document.querySelector('#aiPanel .life-value').textContent`), '1600 / 4000');
  assert.deepEqual(await evaluate(cdp, attacker, damageEntries), beforeReplay, 'Replaying a chain modified the battle log');
  const report = { roomCode, responsePrioritized: true, replayLockedUntilResolution: true, defenderLp: 1600,
    returnFocus: 'hand', replayFocus: 'onlineToolsToggle', screenshotPath, focusPath };
  await writeFile(path.join(artifactDir, `online-recovery-waiting-${roomCode}.json`), `${JSON.stringify(report, null, 2)}\n`);
}

async function exerciseResponseLoss(attacker, defender, spectator, options, roomCode) {
  const { timeoutMs, artifactDir, responseLoss } = options;
  const lostRequest = responseLoss !== 'ack';
  const waitForExpiry = responseLoss === 'timeout';
  const expectedDamage = waitForExpiry ? 1700 : 1200;
  const defenderLp = 4000 - expectedDamage;
  const artifactName = waitForExpiry ? 'request-timeout' : `${responseLoss}-loss`;
  const artifactBase = path.join(artifactDir, `online-response-${artifactName}-${roomCode}`);
  const retryHint = '上次发动尚未结算，可重新确认。';
  await doubleClickText(cdp, attacker, '#hand .card.action-ready', '日冕骑士');
  await waitForPage(cdp, attacker, textMatchExpression('#playerField', '日冕骑士'), 'attacker summoned for response recovery', timeoutMs);
  await endTurn(cdp, attacker, timeoutMs);
  await waitForPage(cdp, defender, textMatchExpression('#turnLabel', '你的回合'), 'defender can set the trap', timeoutMs);
  if (lostRequest) {
    await doubleClickText(cdp, defender, '#hand .card.action-ready', '镜光反制');
    await waitForPage(cdp, defender, visibleExpression('#playerTraps .trap-slot:not(.empty)'), 'mirror trap set first', timeoutMs);
  }
  await doubleClickText(cdp, defender, '#hand .card.action-ready', '弱化力场');
  const setTrapCount = lostRequest ? 2 : 1;
  await waitForPage(cdp, defender, `document.querySelectorAll('#playerTraps .trap-slot:not(.empty)').length === ${setTrapCount}`, 'weakening trap set', timeoutMs);
  await endTurn(cdp, defender, timeoutMs);
  await waitForPage(cdp, attacker, visibleExpression('#playerField .slot[data-attack-state="ready"]'), 'attack available', timeoutMs);
  await defender.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await doubleClick(cdp, attacker, '#playerField .slot[data-attack-state="ready"]');
  await waitForPage(cdp, defender, visibleExpression('#onlineResponse[open] #responseActivate'), 'trap response before disconnect', timeoutMs);
  assert.equal(await evaluate(cdp, defender, `document.querySelector('#responseStatus').textContent`), '', 'Normal response showed a retry hint');
  const selectedTrapIndex = setTrapCount - 1;
  if (lostRequest) {
    assert.equal(await evaluate(cdp, defender, `document.querySelector('#responseActivate').disabled`), true, 'Multiple traps should require a choice');
    await click(cdp, defender, '#responseChoices [data-trap-choice-index="1"]');
    assert.match(await evaluate(cdp, defender, `document.querySelector('#responseActivate').textContent`), /弱化力场/);
  }

  const activations = [];
  const acknowledgements = new Set();
  const timeoutEvents = new Set();
  let passRequests = 0;
  const observeResponseFrames = raw => {
    const event = JSON.parse(raw.toString());
    const sent = event.method === 'Network.webSocketFrameSent';
    if (!sent && event.method !== 'Network.webSocketFrameReceived') return;
    if (event.params.response.opcode !== 1) return;
    const message = JSON.parse(event.params.response.payloadData);
    if (sent && message.type === DuelClientMessage.command) {
      const action = message.payload.action;
      if (action.type === OnlineCommandType.respondTrap) activations.push({ requestId: message.requestId, cardId: action.cardId });
      if (action.type === OnlineCommandType.passAttackResponse) passRequests += 1;
    }
    if (!sent && message.type === DuelServerMessage.ack && activations.some(activation => activation.requestId === message.requestId)) acknowledgements.add(message.requestId);
    if (!sent && message.type === DuelServerMessage.roomState) {
      for (const event of message.data.recentEvents || []) {
        if (event.type === 'RESPONSE_WINDOW_CLOSED' && event.reason === 'online-response-timeout') timeoutEvents.add(event.id);
      }
    }
  };
  await defender.cdp.send('Network.enable');
  defender.cdp.socket.on('message', observeResponseFrames);
  try {
    let recoveredResponse = null;
    if (lostRequest) {
      recoveredResponse = await recoverLostResponseRequest(attacker, defender, selectedTrapIndex, timeoutMs);
      assert.equal(await evaluate(cdp, defender, textMatchExpression('#onlineResponse[open] footer #responseStatus', retryHint)), true, 'The recovered response did not explain the retry');
      assert.equal(await evaluate(cdp, attacker, `document.querySelector('#responseStatus').textContent`), '', 'Waiting player saw the retry message');
      assert.equal(activations.length, 1, 'The reconnect automatically retried the response');
      assert.equal(acknowledgements.size, 0, 'The dropped request was acknowledged');
    } else {
      await click(cdp, defender, '#responseActivate');
      await waitForPage(cdp, defender, visibleExpression('#recoveryContinue'), 'recovered board after the committed response lost its acknowledgement', timeoutMs);
      assert.match(await evaluate(cdp, defender, `document.querySelector('#recoverySelfLp').textContent`), /2800 LP/);
      const recentEvents = await evaluate(cdp, defender, `document.querySelector('#recoveryEvents').textContent`);
      assert.match(recentEvents, /发动《弱化力场》/);
      assert.match(recentEvents, /1200 伤害/);
      assert.equal(await evaluate(cdp, defender, `!document.querySelector('#onlineResponse').open && document.querySelector('#actionStage').hidden && document.querySelector('#chainResolutionStage').hidden`), true, 'Recovery reopened an old decision or replayed its outcome');
      assert.equal(await evaluate(cdp, defender, `document.querySelector('#responseStatus').textContent`), '', 'A committed response showed a retry hint');
      await waitForPage(cdp, defender, `document.querySelector('#recoveryBrief').getAnimations().every(animation => animation.playState === 'finished')`, 'recovery brief finished appearing', timeoutMs);
    }
    const screenshotPath = `${artifactBase}.png`;
    await writeFile(screenshotPath, Buffer.from((await defender.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    let recoveryActions;
    if (responseLoss === 'request') {
      await defender.cdp.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
      await waitForPage(cdp, defender, `(() => {
        const hint = document.querySelector('#responseStatus'), button = document.querySelector('#responseActivate');
        const timer = document.querySelector('#responseCountdown');
        const bounds = hint.getBoundingClientRect(), confirm = button.getBoundingClientRect();
        return innerWidth === 568 && innerHeight === 320 && hint.textContent === ${JSON.stringify(retryHint)}
          && bounds.top >= timer.getBoundingClientRect().bottom - 1 && bounds.bottom <= confirm.top + 1
          && bounds.left >= 0 && bounds.right <= innerWidth && confirm.bottom <= innerHeight && !button.disabled;
      })()`, 'retry hint and confirmation fit in the short landscape footer', timeoutMs);
      await click(cdp, defender, '#responseActivate');
    } else if (!lostRequest) {
      recoveryActions = await exerciseRecoveryActions(defender, timeoutMs, artifactBase);
    }
    await waitForPage(cdp, defender, `!document.querySelector('#onlineResponse').open && ${textMatchExpression('#playerPanel', `${defenderLp} / 4000`)}`, 'attack settled and closed the response', timeoutMs);
    assert.equal(await evaluate(cdp, defender, `document.querySelector('#responseStatus').textContent + document.querySelector('#responseCountdown').textContent`), '', 'Closed response retained its retry hint or countdown');

    const resolution = await evaluate(cdp, defender, `(() => {
      const log = [...document.querySelectorAll('#eventLogList strong')].map(entry => entry.textContent);
      const remaining = [...document.querySelectorAll('#playerTraps .trap-slot:not(.empty)')].map(slot => Number(slot.dataset.index));
      return { trapActivations: log.filter(text => text.includes('发动《弱化力场》')).length,
        damageEvents: log.filter(text => text.includes('${expectedDamage} 伤害')).length,
        remaining };
    })()`);
    const remainingTraps = waitForExpiry ? [0, 1] : lostRequest ? [0] : [];
    assert.deepEqual(resolution, { trapActivations: waitForExpiry ? 0 : 1, damageEvents: 1, remaining: remainingTraps });
    await waitForPage(cdp, attacker, textMatchExpression('#aiPanel', `${defenderLp} / 4000`), 'attacker sees the same damage', timeoutMs);
    await waitForPage(cdp, spectator, textMatchExpression('#watchPlayers', `${defenderLp} LP`), 'spectator sees the same damage', timeoutMs);
    let expiryScreenshotPath;
    if (waitForExpiry) {
      await waitForPage(cdp, defender, `document.querySelector('#duelHint').dataset.kind === 'battle-result' && ${textMatchExpression('#duelHint', String(expectedDamage))}`, 'original attack damage is shown after the timeout', timeoutMs);
      expiryScreenshotPath = `${artifactBase}-settled.png`;
      await writeFile(expiryScreenshotPath, Buffer.from((await defender.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    }
    await waitForPage(cdp, attacker, `!document.querySelector('#endTurnButton').disabled`, 'attack has settled and the turn can end', timeoutMs);
    await endTurn(cdp, attacker, timeoutMs);
    await waitForPage(cdp, defender, textMatchExpression('#turnLabel', '你的回合'), 'reconnected defender can take the next turn', timeoutMs);
    const expectedRequests = responseLoss === 'request' ? 2 : 1;
    assert.equal(activations.length, expectedRequests, 'Unexpected number of response requests');
    assert.equal(passRequests, 0, 'The client submitted a pass on its own');
    assert.equal(timeoutEvents.size, waitForExpiry ? 1 : 0, 'Unexpected number of server timeout events');
    const [initial, retry] = activations;
    const acknowledgementReceived = acknowledgements.has(initial.requestId);
    assert.equal(acknowledgementReceived, false, 'Acknowledgement of the first response reached the browser');
    if (responseLoss === 'request') {
      assert.notEqual(retry.requestId, initial.requestId, 'The new response reused the lost request ID');
      assert.equal(retry.cardId, initial.cardId, 'The retry submitted a different trap');
      assert.ok(acknowledgements.has(retry.requestId), 'Manual retry never received its acknowledgement');
    }
    const report = { roomCode, recoveredResponse, recoveryActions, responseRequests: activations.length, acknowledgementReceived, timeoutEvents: timeoutEvents.size, defenderLp, resolution, continued: true, screenshotPath, expiryScreenshotPath };
    await writeFile(`${artifactBase}.json`, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`online-response-${artifactName}-smoke passed (${roomCode}, ${defenderLp} LP, continued turn)`);
  } finally {
    defender.cdp.socket.off('message', observeResponseFrames);
  }
}

async function failurePageState(cdp, page) {
  if (!page?.cdp) return null;
  try {
    return await evaluate(cdp, page, `(() => {
      const text = (selector) => (document.querySelector(selector)?.innerText || document.querySelector(selector)?.textContent || "").replace(/\\s+/g, " ").trim();
      const visible = (element) => Boolean(element && !element.hidden && element.getClientRects().length);
      return {
        url: location.href,
        title: document.title,
        bodyState: { ...document.body.dataset },
        turn: text("#turnLabel"),
        phase: text("#phaseLabel"),
        player: text("#playerPanel"),
        rival: text("#aiPanel"),
        connection: text("#connectionText"),
        command: text("#handCommand"),
        focus: document.activeElement?.id || document.activeElement?.getAttribute("data-testid") || document.activeElement?.tagName,
        damageIndicators: document.querySelectorAll('.life-delta').length,
        actionStage: text("#actionStage"),
        chainStage: text("#chainResolutionStage"),
        response: text("#onlineResponse"),
        recovery: text("#recoveryBrief"),
        result: text("#onlineResult"),
        spectator: { connection: text("#watchConnection"), phase: text("#watchPhase"), series: text("#watchSeries"), players: text("#watchPlayers") },
        visibleDialogs: [...document.querySelectorAll("dialog[open]")].filter(visible).map((dialog) => ({ id: dialog.id, text: (dialog.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 1200) })),
        alerts: [...document.querySelectorAll('[role="alert"]')].filter(visible).map((alert) => (alert.innerText || alert.textContent || "").replace(/\\s+/g, " ").trim()).filter(Boolean),
        hand: [...document.querySelectorAll("#hand .card")].map((card) => (card.getAttribute("aria-label") || card.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 240)),
        stages: (window.__onlineStageHistory || []).map(({ key, ...entry }) => entry)
      };
    })()`);
  } catch (error) {
    return { captureError: error.message };
  }
}

async function saveFailureArtifacts({ artifactDir, error, roomCode, pages, cdp }) {
  await mkdir(artifactDir, { recursive: true });
  const report = {
    failedAt: new Date().toISOString(),
    roomCode: roomCode || null,
    error: { name: error?.name || "Error", message: error?.message || String(error), stack: error?.stack || "" },
    pages: {}
  };
  for (const [label, page] of pages) {
    report.pages[label] = await failurePageState(cdp, page);
    if (!page?.cdp) continue;
    try {
      const screenshot = await page.cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
      const screenshotPath = path.join(artifactDir, `online-browser-failure-${label}.png`);
      await writeFile(screenshotPath, Buffer.from(screenshot.data, "base64"));
      report.pages[label] = { ...report.pages[label], screenshotPath };
    } catch (captureError) {
      report.pages[label] = { ...report.pages[label], screenshotError: captureError.message };
    }
  }
  const reportPath = path.join(artifactDir, "online-browser-failure.json");
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  return reportPath;
}

async function startBrowser(browserBin, profileDir, timeoutMs) {
  const child = spawn(browserBin, [
    "--headless=new",
    "--disable-gpu",
    "--disable-gpu-sandbox",
    "--mute-audio",
    "--no-first-run",
    "--no-default-browser-check",
    "--run-all-compositor-stages-before-draw",
    "--remote-debugging-address=127.0.0.1",
    "--remote-debugging-port=0",
    "--window-size=1440,900",
    `--user-data-dir=${profileDir}`,
    "data:text/html,<title>card-duel-qa</title>"
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  child.once("exit", (code, signal) => {
    if (code != null && code !== 0) console.error(`Chromium exited (${code ?? signal}): ${stderr.slice(-1600)}`);
  });
  const activePortFile = path.join(profileDir, "DevToolsActivePort");
  const activePort = await waitFor(async () => {
    try {
      const [port, browserPath] = (await readFile(activePortFile, "utf8")).trim().split(/\r?\n/);
      return port && browserPath ? { port, browserPath } : null;
    } catch {
      if (child.exitCode != null) throw new Error(`Chromium exited with ${child.exitCode}: ${stderr.slice(-1200)}`);
      return null;
    }
  }, "Chromium DevTools endpoint", timeoutMs, 50);
  return {
    child,
    devtoolsUrl: `ws://127.0.0.1:${activePort.port}${activePort.browserPath}`,
    devtoolsHttpOrigin: `http://127.0.0.1:${activePort.port}`
  };
}

async function checkChainPlaybackControls(cdp, page, busy) {
  const controls = await evaluate(cdp, page, `({
    busy: document.body.dataset.onlineChainPlayback === 'true',
    phaseDisabled: document.querySelector('#battleButton').disabled,
    endDisabled: document.querySelector('#endTurnButton').disabled,
    label: document.querySelector('#endTurnButton').textContent,
    confirming: document.querySelector('#endTurnButton').dataset.confirming === 'true'
  })`);
  assert.equal(controls.busy, busy);
  assert.equal(controls.endDisabled, busy, busy ? 'End turn is clickable during chain playback' : 'End turn stayed disabled after chain playback');
  if (busy) {
    assert.equal(controls.phaseDisabled, true, 'Phase controls remained active during chain playback');
    assert.equal(controls.label, '连锁演出中');
    assert.equal(controls.confirming, false, 'An old end-turn confirmation survived chain playback');
  }
  return controls;
}

async function checkLongChainOrder(cdp, page, width, height, timeoutMs) {
  await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, page, `innerWidth === ${width} && innerHeight === ${height}`, 'long chain viewport', timeoutMs);
  const footer = await checkResponseDecisionLayout(cdp, page);
  const layout = await evaluate(cdp, page, `(() => {
    const order = document.querySelector('#responseChain .chain-resolution-order');
    const pane = order.closest('.online-response-scroll');
    order.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const items = [...order.querySelectorAll('.chain-resolution-step, .chain-resolution-arrow')];
    const bounds = pane.getBoundingClientRect();
    const boxes = items.map(item => item.getBoundingClientRect());
    const middle = box => (box.top + box.bottom) / 2;
    return {
      width: innerWidth, height: innerHeight,
      order: items.map(item => item.textContent.trim()).join(' '),
      pending: order.querySelector('.chain-resolution-step.pending')?.textContent,
      rows: new Set(boxes.filter((_, index) => index % 2 === 0).map(box => Math.round(middle(box)))).size,
      arrowsWithNextLink: boxes.every((box, index) => index % 2 === 0 ||
        Math.abs(middle(box) - middle(boxes[index + 1])) <= 1 && box.right <= boxes[index + 1].left),
      allVisible: [order.getBoundingClientRect(), ...boxes].every(box => box.width > 0 && box.height > 0
        && box.left >= bounds.left - 1 && box.right <= bounds.left + pane.clientWidth + 1
        && box.top >= bounds.top - 1 && box.bottom <= bounds.bottom + 1),
      horizontalOverflow: pane.scrollWidth - pane.clientWidth
    };
  })()`);
  assert.equal(layout.order, 'CL7 → CL6 → CL5 → CL4 → CL3 → CL2 → CL1');
  assert.equal(layout.pending, 'CL7');
  assert.ok(layout.allVisible && layout.arrowsWithNextLink && layout.horizontalOverflow <= 1
    && (width === 320 ? layout.rows > 1 : layout.rows === 1), `Long response order does not fit ${width}x${height}: ${JSON.stringify(layout)}`);
  const scrolled = await checkResponseDecisionLayout(cdp, page);
  assert.equal(scrolled.footerTop, footer.footerTop, 'Scrolling to the long order moved the response footer');
  return { ...layout, footer: scrolled };
}

async function checkLongChainResolutionLayout(cdp, page, { width, height, columns, replay = false }, options, roomCode) {
  await waitForPage(cdp, page, textMatchExpression('#chainResolutionStage h2', '7 段'), 'seven-link playback', options.timeoutMs);
  const layout = await evaluate(cdp, page, `(() => {
    const stage = document.querySelector('#chainResolutionStage');
    const frame = stage.querySelector('.online-chain-resolution-frame');
    const track = stage.querySelector('.online-chain-resolution-track');
    const order = stage.querySelector('header p');
    const bounds = frame.getBoundingClientRect();
    const clip = { left: bounds.left + frame.clientLeft, top: bounds.top + frame.clientTop,
      right: bounds.left + frame.clientLeft + frame.clientWidth, bottom: bounds.top + frame.clientTop + frame.clientHeight };
    const fits = (rect, box) => rect.width > 0 && rect.height > 0 && rect.left >= box.left - 1 && rect.right <= box.right + 1
      && rect.top >= box.top - 1 && rect.bottom <= box.bottom + 1;
    const range = document.createRange();
    const textRects = element => {
      range.selectNodeContents(element);
      return [...range.getClientRects()];
    };
    const orderRects = textRects(order);
    const labels = [...track.querySelectorAll('.online-chain-resolution-link > div:last-child > :is(strong, em)')];
    const readable = label => {
      const rects = textRects(label);
      const box = label.getBoundingClientRect();
      return label.clientWidth > 0 && label.scrollWidth <= label.clientWidth + 1 && label.scrollHeight <= label.clientHeight + 1
        && !!rects.length && rects.every(rect => fits(rect, box) && rect.left >= clip.left - 1 && rect.right <= clip.right + 1);
    };
    const trackBox = track.getBoundingClientRect();
    const topLink = track.querySelector('.online-chain-resolution-link');
    return {
      width: innerWidth, height: innerHeight,
      order: order.textContent,
      orderLines: new Set(orderRects.map(box => Math.round(box.top))).size,
      orderVisible: orderRects.length > 0 && orderRects.every(box => fits(box, clip)),
      firstLinkVisible: [...topLink.querySelectorAll('div:last-child > :is(strong, em)')]
        .every(label => textRects(label).every(rect => fits(rect, clip))),
      frameInset: Math.min(bounds.left, bounds.top, innerWidth - bounds.right, innerHeight - bounds.bottom),
      trackInsideFrame: trackBox.left >= clip.left - 1 && trackBox.right <= clip.right + 1,
      trackColumns: getComputedStyle(track).gridTemplateColumns.split(' ').length,
      readableLabels: labels.length === 14 && labels.every(readable),
      labels: labels.map(label => label.textContent),
      horizontalOverflow: frame.scrollWidth - frame.clientWidth,
      verticalOverflow: frame.scrollHeight - frame.clientHeight,
      links: [...track.querySelectorAll('.online-chain-resolution-link')].map(link => [Number(link.dataset.chainIndex), link.dataset.status]),
      summary: stage.querySelector('footer strong').textContent
    };
  })()`);
  assert.deepEqual([layout.width, layout.height], [width, height]);
  assert.equal(layout.order, '结算顺序：CL7 → CL6 → CL5 → CL4 → CL3 → CL2 → CL1');
  assert.deepEqual(layout.links, [7, 6, 5, 4, 3, 2, 1].map(link => [link, link % 2 ? 'resolved' : 'negated']));
  assert.deepEqual(layout.labels, [7, 6, 5, 4, 3, 2, 1].flatMap(link => [
    link === 1 ? '镜光反制' : '断链裁决', link % 2 ? '已生效' : `被 CL${link + 1} 无效`
  ]));
  assert.equal(layout.summary, 'CL7、CL5、CL3、CL1 生效 · CL6、CL4、CL2 被无效');
  assert.ok(layout.orderVisible && layout.firstLinkVisible && layout.frameInset >= 8 && layout.trackInsideFrame
    && layout.readableLabels && layout.horizontalOverflow <= 1 && columns.includes(layout.trackColumns),
  `Playback cards or labels do not fit ${width}x${height}: ${JSON.stringify(layout)}`);
  if (width === 1440) assert.ok(layout.verticalOverflow <= 1, 'The full desktop chain should fit without scrolling');
  const image = await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  await writeFile(path.join(options.artifactDir, `online-long-chain-resolution-${width}x${height}-${roomCode}.png`), Buffer.from(image.data, 'base64'));

  const playbackScroll = layout.verticalOverflow > 1
    ? await wheelToScrollEdge(cdp, page, '.online-chain-resolution-frame', 'end', options.timeoutMs) : null;
  const visibleFooter = await waitForPage(cdp, page, `(() => {
    const frame = document.querySelector('.online-chain-resolution-frame');
    const footer = frame?.querySelector('footer');
    if (!footer || Number(getComputedStyle(footer).opacity) < .9) return null;
    const frameBox = frame.getBoundingClientRect();
    const visible = [...footer.querySelectorAll('strong, p')].every(line => {
      const box = line.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && line.scrollWidth <= line.clientWidth + 1
        && box.top >= frameBox.top && box.bottom <= frameBox.bottom
        && box.left >= frameBox.left && box.right <= frameBox.left + frame.clientWidth + 1;
    });
    return visible ? { outcome: footer.querySelector('p')?.textContent || null } : null;
  })()`, `readable playback summary at ${width}x${height}`, options.timeoutMs);
  if (replay) assert.equal(visibleFooter.outcome, '《日冕骑士》的攻击被陷阱阻断');
  const summaryImage = await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  await writeFile(path.join(options.artifactDir, `online-long-chain-summary-${width}x${height}-${roomCode}.png`), Buffer.from(summaryImage.data, 'base64'));
  return { ...layout, playbackScroll, summaryVisible: true, outcome: visibleFooter.outcome };
}

async function readSpectatorChain(page, count, state, timeoutMs) {
  const view = await waitForPage(cdp, page, `(() => {
    const panel = document.querySelector('#watchChainPanel');
    const rows = [...panel.querySelectorAll('.watch-chain-link')];
    if (panel.hidden || rows.length !== ${count}) return null;
    return {
      order: document.querySelector('#watchChainOrder').textContent,
      rows: rows.map(row => ({ index: Number(row.dataset.chainIndex), state: row.dataset.state,
        card: row.querySelector('strong').textContent, status: row.querySelector('.watch-chain-state').textContent })),
      covered: document.querySelectorAll('.watch-covered').length,
      reply: document.querySelector('#watchPhase').textContent,
      readOnly: !document.querySelector('#hand, #readyButton, #responseActivate, #endTurnButton'),
      fits: document.documentElement.scrollWidth <= innerWidth,
      outcome: document.querySelector('#watchChainOutcome').textContent
    };
  })()`, `spectator sees ${count} public chain links`, timeoutMs);
  const links = Array.from({ length: count }, (_, index) => count - index);
  assert.equal(view.order, `${state === 'pending' ? '如不再连锁' : '结算顺序'}：${links.map(index => `CL${index}`).join(' → ')}`);
  assert.deepEqual(view.rows.map(({ index, state: rowState, card }) => [index, rowState, card]), links.map(index => [
    index, state === 'pending' ? state : index % 2 ? 'resolved' : 'negated', index === 1 ? '镜光反制' : '断链裁决'
  ]));
  assert.ok(view.readOnly && view.fits);
  return view;
}

async function checkSpectatorReading(firstPage, secondPage, spectatorPage, options, roomCode) {
  const { timeoutMs } = options;
  const pileSelector = '.watch-player details';
  for (const seat of ['p2', 'p1']) await click(cdp, spectatorPage, `.watch-player[data-seat="${seat}"] details summary`);
  const grave = `[data-seat="p1"] .watch-public-pile button:last-child`;
  await evaluate(cdp, spectatorPage, `document.querySelector(${JSON.stringify(grave)}).focus()`);
  const pilePosition = `(() => {
    const active = document.activeElement;
    return { open: [...document.querySelectorAll('${pileSelector}')].map(pile => pile.open),
      card: active.dataset.cardId, top: active.getBoundingClientRect().top };
  })()`;
  const initialGraves = await evaluate(cdp, spectatorPage, pilePosition);
  assert.ok(initialGraves.card && initialGraves.open.every(Boolean));
  const setOffline = offline => spectatorPage.cdp.send('Network.emulateNetworkConditions', {
    offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1
  });
  let offlineGraves;
  const pageGrowth = await checkGrowingReport(secondPage, timeoutMs, async () => {
    await setOffline(true);
    try {
      await waitForPage(cdp, spectatorPage, visibleExpression('#watchStale'), 'spectator keeps the last public snapshot while offline', timeoutMs);
      offlineGraves = await evaluate(cdp, spectatorPage, pilePosition);
      assert.deepEqual(offlineGraves.open, initialGraves.open);
      assert.equal(offlineGraves.card, initialGraves.card);
      assert.ok(Math.abs(offlineGraves.top - initialGraves.top) <= 1, 'The offline notice moved the open grave');
      await endTurn(cdp, firstPage, timeoutMs);
    } finally {
      await setOffline(false);
    }
  });
  await waitForPage(cdp, spectatorPage, textMatchExpression('#watchPhase', `${SECOND_PLAYER.name}的回合`), 'spectator catches up with the turn that ended while offline', timeoutMs);
  const updatedGraves = await evaluate(cdp, spectatorPage, pilePosition);
  assert.deepEqual(updatedGraves.open, initialGraves.open);
  assert.equal(updatedGraves.card, initialGraves.card);
  assert.ok(Math.abs(updatedGraves.top - initialGraves.top) <= 1, 'Grave reading position moved when the duel updated');

  await click(cdp, spectatorPage, '[data-public-report]');
  await waitForPage(cdp, spectatorPage, `document.querySelector('.public-report [data-turn] option[value="3"]')`, 'report turn filters', timeoutMs);
  const chooseReport = (selector, value) => evaluate(cdp, spectatorPage, `(() => {
    const field = document.querySelector(${JSON.stringify(selector)});
    field.value = ${JSON.stringify(value)};
    field.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await chooseReport('.public-report [data-turn]', '3');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-entries] li', '第 3 回合'), 'filtered public report', timeoutMs);
  await wheelToScrollEdge(cdp, spectatorPage, '.public-report [data-entries]', 'end', timeoutMs);
  const reportPosition = `(() => {
    const dialog = document.querySelector('.public-report');
    const list = dialog.querySelector('[data-entries]');
    const top = list.getBoundingClientRect().top;
    const firstVisible = [...list.children].find(row => row.getBoundingClientRect().bottom > top);
    return { open: dialog.open, duel: dialog.querySelector('[data-game]').value, turn: dialog.querySelector('[data-turn]').value,
      scroll: list.scrollTop, entry: firstVisible?.value, page: dialog.querySelector('[data-page]').textContent,
      options: [...dialog.querySelector('[data-game]').options].map(option => option.value) };
  })()`;
  const initialReport = await evaluate(cdp, spectatorPage, reportPosition);
  assert.ok(initialReport.scroll > 0 && initialReport.entry);
  assert.equal(initialReport.page, '1 / 1 页 · 本回合 37 条');
  const lastPageDisabled = `document.querySelector('.public-report [data-last]').disabled`;
  assert.equal(await evaluate(cdp, spectatorPage, lastPageDisabled), true, 'A completed filtered turn already fits on its last page');

  // Close the spectator's real socket before sending the next report query.
  await evaluate(cdp, spectatorPage, `(() => {
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (payload) {
      if (JSON.parse(payload).type !== ${JSON.stringify(DuelClientMessage.publicHistory)}) return send.call(this, payload);
      WebSocket.prototype.send = send;
      this.close();
    };
  })()`);
  await chooseReport('.public-report [data-turn]', '2');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-status]', '连接已恢复'), 'report reconnects after an interrupted filter change', timeoutMs);
  const reconnectedReport = await evaluate(cdp, spectatorPage, reportPosition);
  assert.deepEqual(reconnectedReport, initialReport, 'The attempted filter change replaced the report selection or reading position during reconnect');
  await click(cdp, spectatorPage, '.public-report [data-refresh]');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-status]', '进行中'), 'report refreshes the recovered filter', timeoutMs);
  assert.deepEqual(await evaluate(cdp, spectatorPage, reportPosition), initialReport);

  await Promise.all([firstPage, secondPage].map(page => page.cdp.send('Emulation.clearDeviceMetricsOverride')));
  await doubleClickText(cdp, secondPage, '#hand .card.action-ready', '铁壁守卫');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.watch-player[data-seat="p2"] .watch-zone', '铁壁守卫'), 'spectator sees a live summon while reading', timeoutMs);
  assert.deepEqual(await evaluate(cdp, spectatorPage, reportPosition), initialReport, 'A live summon moved the open report');
  await click(cdp, spectatorPage, '.public-report [data-refresh]');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-status]', '本局共 55 条'), 'refresh counts the summon from the other turn in the duel total', timeoutMs);
  const filteredRefresh = await evaluate(cdp, spectatorPage, reportPosition);
  assert.deepEqual(filteredRefresh, initialReport, 'A summon in another turn changed the filtered page or reading position');
  assert.equal(await evaluate(cdp, spectatorPage, lastPageDisabled), true);
  const filteredExport = await checkFilteredReportExport(spectatorPage, options, roomCode);
  assert.deepEqual(await evaluate(cdp, spectatorPage, reportPosition), filteredRefresh);
  await click(cdp, firstPage, '#onlineToolsToggle');
  await click(cdp, firstPage, '#forfeitButton');
  await click(cdp, firstPage, '#forfeitConfirm');
  await Promise.all([firstPage, secondPage].map(page =>
    waitForPage(cdp, page, visibleExpression('#onlineResult[open]'), 'players can request the next duel', timeoutMs)));
  await click(cdp, firstPage, '#resultRematch');
  await waitForPage(cdp, secondPage, textMatchExpression('#resultRematch', '接受再战'), 'second player can accept rematch', timeoutMs);
  await click(cdp, secondPage, '#resultRematch');
  await waitForPage(cdp, spectatorPage, textMatchExpression('#watchSeries', '第 2 局'), 'spectator sees the rematch', timeoutMs);
  const afterRematch = await evaluate(cdp, spectatorPage, reportPosition);
  assert.deepEqual(afterRematch, { ...initialReport, options: ['1', '2'] }, 'Rematch moved the open report or failed to offer the new duel');
  await click(cdp, spectatorPage, '.public-report [data-refresh]');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-status]', '已结束'), 'previous report refreshes on the current page', timeoutMs);
  assert.deepEqual(await evaluate(cdp, spectatorPage, reportPosition), afterRematch, 'Refreshing moved a filtered historical report');
  const image = await spectatorPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  await writeFile(path.join(options.artifactDir, `online-spectator-rematch-reading-${roomCode}.png`), Buffer.from(image.data, 'base64'));
  await chooseReport('.public-report [data-game]', '2');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-status]', '第 2 局'), 'new report is available without reopening', timeoutMs);
  const nextReport = await evaluate(cdp, spectatorPage, reportPosition);
  assert.deepEqual([nextReport.duel, nextReport.turn, nextReport.scroll], ['2', '0', 0]);
  await click(cdp, spectatorPage, '.public-report [data-close]');
  const reportEntryVisible = await waitForPage(cdp, spectatorPage, `(() => {
    const entry = document.querySelector('#watchBoard [data-public-report]');
    const { top, bottom } = entry.getBoundingClientRect();
    return document.activeElement === entry && top >= -1 && bottom <= innerHeight + 1;
  })()`, 'closing report returns focus to the visible spectator entry', timeoutMs);
  const nextGraves = await evaluate(cdp, spectatorPage, `[...document.querySelectorAll('${pileSelector}')].map(pile => ({ open: pile.open, cards: pile.querySelectorAll('button').length }))`);
  assert.deepEqual(nextGraves, [{ open: true, cards: 0 }, { open: true, cards: 0 }], 'Rematch closed the graves or displayed cards from the previous duel');

  await setOffline(true);
  try {
    await waitForPage(cdp, spectatorPage, visibleExpression('#watchStale'), 'spectator loses the connection before opening the report', timeoutMs);
    await click(cdp, spectatorPage, '#watchBoard [data-public-report]');
    await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-status]', '连接中断'), 'report opened offline waits for the connection', timeoutMs);
    assert.equal(await evaluate(cdp, spectatorPage, `document.querySelector('.public-report [data-refresh]').disabled`), true);
  } finally {
    await setOffline(false);
  }
  await click(cdp, spectatorPage, '.public-report [data-refresh]');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-status]', '第 2 局'), 'report opened offline loads without reopening', timeoutMs);
  const openedOfflineReport = await evaluate(cdp, spectatorPage, reportPosition);
  assert.deepEqual(openedOfflineReport, nextReport);
  await chooseReport('.public-report [data-game]', '1');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-page]', '1 / 2 页'), 'previous duel has two pages to read', timeoutMs);
  const compactReport = await checkCompactReport(spectatorPage, options, roomCode);
  return { initialGraves, offlineGraves, updatedGraves, initialReport, reconnectedReport, filteredRefresh, filteredExport, afterRematch, nextReport, nextGraves, reportEntryVisible, openedOfflineReport, compactReport, pageGrowth };
}

async function checkGrowingReport(page, timeoutMs, advanceDuel) {
  await page.cdp.send('Emulation.clearDeviceMetricsOverride');
  await click(cdp, page, '#logToggle');
  await click(cdp, page, '#eventLog [data-public-report]');
  const report = '.public-report';
  const list = `${report} [data-entries]`;
  const reportPage = `${report} [data-page]`;
  const refresh = `${report} [data-refresh]`;
  const readingPosition = `(() => {
    const list = document.querySelector('${list}');
    const top = list.getBoundingClientRect().top;
    const row = [...list.children].find(entry => entry.getBoundingClientRect().bottom > top);
    return { entry: row.value, offset: row.getBoundingClientRect().top - top, scroll: list.scrollTop };
  })()`;
  await waitForPage(cdp, page, textMatchExpression(reportPage, '1 / 1 页 · 50 条'), 'live report is one full page', timeoutMs);
  await wheelToScrollEdge(cdp, page, list, 'end', timeoutMs);
  const samePagePosition = await evaluate(cdp, page, readingPosition);
  await click(cdp, page, `${report} [data-last]`);
  await waitForPage(cdp, page, `document.activeElement.matches('${list}')`, 'latest request returns to the reading pane', timeoutMs);
  assert.deepEqual(await evaluate(cdp, page, readingPosition), samePagePosition, 'Latest moved the reader when it returned the same page');
  await advanceDuel();
  await waitForPage(cdp, page, textMatchExpression('#turnLabel', '你的回合'), 'new live turn is recorded', timeoutMs);
  assert.equal(await evaluate(cdp, page, textMatchExpression(reportPage, '1 / 1 页 · 50 条')), true, 'Live update changed the open report before the reader requested it');
  await click(cdp, page, `${report} [data-last]`);
  await waitForPage(cdp, page, textMatchExpression(reportPage, '2 / 2 页'), 'latest page opens directly from the previously known last page', timeoutMs);
  const latestEntry = await evaluate(cdp, page, `document.querySelector('${list} li').value`);
  assert.equal(latestEntry, 51);
  await click(cdp, page, `${report} [data-first]`);
  await waitForPage(cdp, page, textMatchExpression(reportPage, '1 / 2 页'), 'back to read the first page', timeoutMs);

  await evaluate(cdp, page, `(() => {
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (payload) {
      if (JSON.parse(payload).type !== ${JSON.stringify(DuelClientMessage.publicHistory)}) return send.call(this, payload);
      WebSocket.prototype.send = send;
      window.releaseReportRefresh = () => { delete window.releaseReportRefresh; send.call(this, payload); };
    };
  })()`);
  await click(cdp, page, refresh);
  await waitForPage(cdp, page, `typeof window.releaseReportRefresh === 'function'`, 'refresh request is held while the reader scrolls', timeoutMs);
  await wheelToScrollEdge(cdp, page, list, 'end', timeoutMs);
  const whilePending = await evaluate(cdp, page, readingPosition);
  await evaluate(cdp, page, `window.releaseReportRefresh()`);
  await waitForPage(cdp, page, `!document.querySelector('${refresh}').disabled`, 'refresh after scrolling has completed', timeoutMs);
  const afterRefresh = await evaluate(cdp, page, readingPosition);
  assert.equal(afterRefresh.entry, whilePending.entry, 'Refresh returned the reader to an earlier record');
  assert.ok(Math.abs(afterRefresh.offset - whilePending.offset) <= 1, 'Refresh moved the record within the reading pane');
  await click(cdp, page, `${report} [data-close]`);
  await click(cdp, page, '#eventLogClose');
  return { latestEntry, samePagePosition, whilePending, afterRefresh };
}

async function downloadPublicReport(page, { timeoutMs, artifactDir }, roomCode, total) {
  await mkdir(artifactDir, { recursive: true });
  await page.cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: artifactDir });
  await click(cdp, page, '.public-report [data-export]');
  await waitForPage(cdp, page, textMatchExpression('.public-report [data-export-status]', `全部 ${total} 条公开记录`), 'complete public report download status', timeoutMs);
  const downloadPath = path.join(artifactDir, `star-duel-${roomCode}-game-1-public.txt`);
  const report = await waitFor(() => readFile(downloadPath, 'utf8'), 'downloaded public report text', timeoutMs);
  assert.ok(report.startsWith('\uFEFF星魂决斗 · 公开战报'));
  const records = [...report.matchAll(/^#(\d+) · 第 (\d+) 回合/gm)];
  assert.deepEqual(records.map(match => Number(match[1])), Array.from({ length: total }, (_, index) => index + 1));
  return { downloadPath, turns: [...new Set(records.map(match => Number(match[2])))] };
}

async function checkFilteredReportExport(page, options, roomCode) {
  const { timeoutMs } = options;
  const listSelector = '.public-report [data-entries]';
  const resize = async (width, height) => {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await waitForPage(cdp, page, `innerWidth === ${width} && innerHeight === ${height}`, 'filtered report viewport is ready', timeoutMs);
    await wheelToScrollEdge(cdp, page, listSelector, 'end', timeoutMs);
  };
  await resize(451, 320);
  const position = `(() => {
    const dialog = document.querySelector('.public-report');
    const list = dialog.querySelector('[data-entries]');
    const top = list.getBoundingClientRect().top;
    const first = [...list.children].find(row => row.getBoundingClientRect().bottom > top);
    return { turn: dialog.querySelector('[data-turn]').value, page: dialog.querySelector('[data-page]').textContent,
      listHeight: list.clientHeight, scroll: list.scrollTop, record: first.value, offset: first.getBoundingClientRect().top - top };
  })()`;
  const before = await evaluate(cdp, page, position);
  assert.equal(await evaluate(cdp, page, `document.querySelector('.public-report [data-export]').textContent`), '导出整局文本');
  const artifactDir = path.join(options.artifactDir, 'filtered-export');
  await mkdir(artifactDir, { recursive: true });
  await page.cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: artifactDir });
  await evaluate(cdp, page, `(() => {
    const send = WebSocket.prototype.send;
    const click = HTMLAnchorElement.prototype.click;
    const trace = window.reportExportTrace = { pages: [], downloadStarts: 0 };
    WebSocket.prototype.send = function (payload) {
      const message = JSON.parse(payload);
      if (message.type === ${JSON.stringify(DuelClientMessage.publicHistory)}) {
        const { page, through } = message.payload;
        trace.pages.push({ page, through: through ?? null });
        if (page === 1 && trace.pages.length === 2) { this.close(); return; }
      }
      return send.call(this, payload);
    };
    HTMLAnchorElement.prototype.click = function () {
      if (this.download.startsWith('star-duel-')) trace.downloadStarts++;
      return click.call(this);
    };
    window.stopReportExportTrace = () => {
      WebSocket.prototype.send = send;
      HTMLAnchorElement.prototype.click = click;
      delete window.reportExportTrace;
      delete window.stopReportExportTrace;
      return trace;
    };
  })()`);
  const reportFiles = async () => (await readdir(artifactDir)).filter(name => name.startsWith(`star-duel-${roomCode}-game-1-public`));
  await click(cdp, page, '.public-report [data-export]');
  await waitForPage(cdp, page, textMatchExpression('.public-report [data-export-status]', '连接已恢复，可重新导出整局文本。'), 'export can be retried after the second page is interrupted', timeoutMs);
  const recovered = await evaluate(cdp, page, position);
  assert.deepEqual(recovered, before, 'An interrupted export moved the report off its reading position');
  assert.equal(await evaluate(cdp, page, `document.activeElement.matches('.public-report [data-export]')`), true, 'Reconnecting did not return focus to the retry button');
  const singleAttempt = [{ page: 0, through: null }, { page: 1, through: 55 }];
  assert.deepEqual(await evaluate(cdp, page, `window.reportExportTrace`), { pages: singleAttempt, downloadStarts: 0 });
  assert.deepEqual(await reportFiles(), [], 'The interrupted attempt downloaded a partial file');

  const { downloadPath, turns } = await downloadPublicReport(page, { ...options, artifactDir }, roomCode, 55);
  assert.deepEqual(turns, [1, 2, 3, 4], 'Export must include public records from turns outside the third-turn filter');
  const after = await evaluate(cdp, page, position);
  assert.deepEqual(after, before, 'Export changed the filtered report layout or reading position');
  assert.equal(await evaluate(cdp, page, `document.activeElement.matches('.public-report [data-export]')`), true);
  const exportTrace = await evaluate(cdp, page, `window.stopReportExportTrace()`);
  assert.deepEqual(exportTrace, { pages: [...singleAttempt, ...singleAttempt], downloadStarts: 1 });
  assert.deepEqual(await reportFiles(), [path.basename(downloadPath)]);
  await resize(320, 568);
  return { before, recovered, after, exportTrace, downloadedEntries: 55, turns, downloadPath };
}

async function checkCompactReport(page, { timeoutMs, artifactDir }, roomCode) {
  const layouts = [];
  for (const width of [568, 480]) {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 320, deviceScaleFactor: 1, mobile: false });
    const layout = await waitForPage(cdp, page, `(() => {
      if (innerWidth !== ${width} || innerHeight !== 320) return null;
      const dialog = document.querySelector('.public-report');
      const bounds = dialog.getBoundingClientRect();
      const issues = [];
      const fits = [...dialog.querySelectorAll('button, select')].every(control => {
        const rect = control.getBoundingClientRect();
        const valid = rect.width >= 44 && rect.height >= 44 && rect.left >= bounds.left && rect.right <= bounds.right
          && rect.top >= bounds.top && rect.bottom <= bounds.bottom && rect.bottom <= innerHeight;
        if (!valid) issues.push({ control: Object.keys(control.dataset)[0], rect: rect.toJSON() });
        return valid;
      });
      return { width: innerWidth, height: innerHeight, listHeight: dialog.querySelector('[data-entries]').clientHeight, fits, issues };
    })()`, 'short landscape public report', timeoutMs);
    assert.ok(layout.fits && layout.listHeight >= 110, `Short landscape report leaves too little room or clips controls: ${JSON.stringify(layout)}`);
    layouts.push(layout);
  }

  const listSelector = '.public-report [data-entries]';
  const listState = `(() => {
    const list = document.querySelector('${listSelector}');
    return { first: list.firstElementChild?.value, last: list.lastElementChild?.value, scroll: list.scrollTop,
      focused: document.activeElement === list };
  })()`;
  await pressEnterOn(page, '.public-report [data-next]', timeoutMs);
  const nextPage = await waitForPage(cdp, page, `(() => {
    const state = ${listState};
    return state.first === 51 && state.focused && state.scroll === 0 && state;
  })()`, 'page two starts at record 51 and focuses its list', timeoutMs);
  await wheelToScrollEdge(cdp, page, listSelector, 'end', timeoutMs);
  const beforeExport = await evaluate(cdp, page, listState);

  const { downloadPath } = await downloadPublicReport(page, { timeoutMs, artifactDir }, roomCode, nextPage.last);
  assert.deepEqual(await evaluate(cdp, page, listState), { ...beforeExport, focused: false }, 'Export moved the report off the current page or reading position');
  const exportFocused = await evaluate(cdp, page, `document.activeElement.matches('.public-report [data-export]')`);
  assert.equal(exportFocused, true, 'Export did not return focus to its button');
  await click(cdp, page, '.public-report [data-prev]');
  const previousPage = await waitForPage(cdp, page, `(() => {
    const state = ${listState};
    return state.first === 1 && state.focused && state.scroll === 0 && state;
  })()`, 'back to the first page with reading focus', timeoutMs);
  const screenshotPath = path.join(artifactDir, `online-spectator-report-480x320-${roomCode}.png`);
  await writeFile(screenshotPath, Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, page, '.public-report [data-close]');
  const returnFocus = await waitForPage(cdp, page, `document.activeElement.matches('#watchBoard [data-public-report]')`, 'short report returns focus to the opener', timeoutMs);
  return { layouts, nextPage, previousPage, exportFocused, downloadedEntries: nextPage.last, returnFocus, screenshotPath, downloadPath };
}

async function exerciseLongChain(firstPage, secondPage, spectatorPage, options, roomCode) {
  const play = async (page, id) => {
    const card = `#hand .card[data-card-id="${id}"]`;
    const count = await waitForPage(cdp, page, `document.querySelectorAll(${JSON.stringify(card)}).length`, `hand contains ${id}`, options.timeoutMs);
    await doubleClick(cdp, page, `${card}.action-ready`);
    await waitForPage(cdp, page, `document.querySelectorAll(${JSON.stringify(card)}).length === ${count - 1}`, `played ${id}`, options.timeoutMs);
  };
  for (const id of ['chain-nullifier', 'chain-nullifier', 'chain-nullifier', 'solar-knight']) await play(firstPage, id);
  await endTurn(cdp, firstPage, options.timeoutMs);
  await waitForPage(cdp, secondPage, textMatchExpression('#turnLabel', '你的回合'), 'defender sets the four traps', options.timeoutMs);
  for (const id of ['mirror-snare', 'chain-nullifier', 'chain-nullifier', 'chain-nullifier']) await play(secondPage, id);
  await endTurn(cdp, secondPage, options.timeoutMs);
  await waitForPage(cdp, firstPage, visibleExpression('#playerField .slot[data-attack-state="ready"]'), 'knight can attack', options.timeoutMs);
  await doubleClick(cdp, firstPage, '#playerField .slot[data-attack-state="ready"]');

  const responseLayouts = [];
  const spectatorLifecycle = {};
  let spectatorResumeUrl;
  for (let link = 1; link <= 7; link += 1) {
    const page = link % 2 ? secondPage : firstPage;
    await waitForPage(cdp, page, link === 1 ? visibleExpression('#onlineResponse[open]')
      : textMatchExpression('#onlineResponse[open] #responseTitle', `CL${link}`), `CL${link} opens on the expected seat`, options.timeoutMs);
    if (link === 4) {
      await spectatorPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: false });
      await fill(cdp, spectatorPage, '#watchCode', roomCode);
      await click(cdp, spectatorPage, '#watchJoinSubmit');
      spectatorLifecycle.joined = await readSpectatorChain(spectatorPage, 3, 'pending', options.timeoutMs);
      assert.equal(spectatorLifecycle.joined.covered, 4);
      assert.match(spectatorLifecycle.joined.reply, /响应中/);
      await waitForPage(cdp, firstPage, textMatchExpression('#onlineSpectatorCount', '观众 1'), 'mid-chain viewer count', options.timeoutMs);
      spectatorResumeUrl = await waitForPage(cdp, spectatorPage,
        `new URL(location.href).searchParams.get('room') === ${JSON.stringify(roomCode)} && location.href`,
        'spectator room link records the joined room', options.timeoutMs);
      await spectatorPage.cdp.send('Page.navigate', { url: 'about:blank' });
      await waitForPage(cdp, firstPage, textMatchExpression('#onlineSpectatorCount', '观众 0'), 'only spectator leaves the connection', options.timeoutMs);
      const timer = await evaluate(cdp, page, `document.querySelector('#responseCountdown').dataset.paused`);
      assert.equal(timer, 'false', 'Observer disconnect must not pause the player response');
    }
    if (link === 6) {
      await spectatorPage.cdp.send('Page.navigate', { url: spectatorResumeUrl });
      await waitForPage(cdp, spectatorPage, visibleExpression('#watchBoard'), 'spectator automatically rejoins from the room link', options.timeoutMs);
      await spectatorPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: false });
      spectatorLifecycle.reconnected = await readSpectatorChain(spectatorPage, 5, 'pending', options.timeoutMs);
      assert.equal(spectatorLifecycle.reconnected.covered, 2);
      assert.match(spectatorLifecycle.reconnected.reply, /响应中/);
      assert.equal(await evaluate(cdp, spectatorPage, visibleExpression('#watchStale')), false);
      await waitForPage(cdp, firstPage, textMatchExpression('#onlineSpectatorCount', '观众 1'), 'reconnected viewer count', options.timeoutMs);
      await evaluate(cdp, spectatorPage, `document.querySelector('#watchChainPanel').scrollIntoView({ block: 'start' })`);
      const image = await spectatorPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      await writeFile(path.join(options.artifactDir, `online-long-chain-spectator-reconnected-${roomCode}.png`), Buffer.from(image.data, 'base64'));
    }
    if (await evaluate(cdp, page, `document.querySelector('#responseActivate').disabled`)) {
      await click(cdp, page, '#responseChoices button:not(:disabled)');
    }
    if (link === 7) {
      for (const [width, height] of [[844, 390], [320, 568]]) {
        responseLayouts.push(await checkLongChainOrder(cdp, page, width, height, options.timeoutMs));
        const image = await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
        await writeFile(path.join(options.artifactDir, `online-long-chain-response-${width}x${height}-${roomCode}.png`), Buffer.from(image.data, 'base64'));
      }
    }
    await click(cdp, page, '#responseActivate');
  }

  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  const resolution = await Promise.all([
    checkLongChainResolutionLayout(cdp, firstPage, { width: 1440, height: 900, columns: [3] }, options, roomCode),
    checkLongChainResolutionLayout(cdp, secondPage, { width: 320, height: 568, columns: [1] }, options, roomCode)
  ]);
  await Promise.all([firstPage, secondPage].map(page =>
    waitForPage(cdp, page, `document.querySelector('#chainResolutionStage').hidden && document.querySelector('#actionStage').hidden`,
      'live playback has cleared before replay', options.timeoutMs)));
  const landscapeReplay = await Promise.all([
    { page: firstPage, width: 480, columns: [2] }, { page: secondPage, width: 568, columns: [2, 3] }
  ].map(async ({ page, width, columns }) => {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 320, deviceScaleFactor: 1, mobile: false });
    await waitForPage(cdp, page, `innerWidth === ${width} && innerHeight === 320`, 'short landscape playback viewport', options.timeoutMs);
    await click(cdp, page, '#onlineToolsToggle');
    await click(cdp, page, '#lastChainButton');
    return checkLongChainResolutionLayout(cdp, page, { width, height: 320, columns, replay: true }, options, roomCode);
  }));

  await Promise.all([[firstPage, '#playerField'], [secondPage, '#aiField']].map(([page, field]) =>
    waitForPage(cdp, page, `(() => {
      return document.querySelector('#chainResolutionStage').hidden && !document.querySelector('#onlineResponse').open
        && !document.querySelector('${field} .slot[data-card-uid]')
        && ['#playerGraveCount', '#rivalGraveCount'].every(selector => document.querySelector(selector).textContent === '4')
        && ['#playerPanel', '#aiPanel'].every(selector => document.querySelector(selector).textContent.includes('4000 / 4000'));
    })()`, 'mirror trap destroys the knight and both players keep their LP', options.timeoutMs)));
  const spectator = await waitForPage(cdp, spectatorPage, `(() => {
    const players = [...document.querySelectorAll('.watch-player')];
    const publicGraves = players.map(player => player.querySelector('details summary').textContent);
    const lp = players.map(player => player.querySelector('.watch-lp').textContent);
    return players.length === 2 && publicGraves.every(count => count.includes('公开墓地 4 张'))
      && lp.every(value => value === '4000 LP')
      ? { publicGraves, lp } : null;
  })()`, 'spectator sees the same graves and LP after seven links', options.timeoutMs);
  spectatorLifecycle.settled = await readSpectatorChain(spectatorPage, 7, 'resolved', options.timeoutMs);
  assert.equal(spectatorLifecycle.settled.outcome, '《日冕骑士》的攻击被陷阱阻断');
  assert.ok(spectatorLifecycle.settled.rows.every(row => row.status.endsWith(row.index % 2 ? '已生效' : `被 CL${row.index + 1} 无效`)));
  for (const [seat, cardName] of [['p1', '日冕骑士'], ['p2', '镜光反制']]) {
    const player = `.watch-player[data-seat="${seat}"]`;
    await click(cdp, spectatorPage, `${player} details summary`);
    const cards = await evaluate(cdp, spectatorPage, `[...document.querySelectorAll('${player} .watch-public-pile button')].map(button => button.textContent)`);
    assert.deepEqual(cards.toSorted(), ['断链裁决', '断链裁决', '断链裁决', cardName].sort());
    await click(cdp, spectatorPage, `${player} .watch-public-pile button:nth-child(${cards.indexOf(cardName) + 1})`);
    await waitForPage(cdp, spectatorPage, textMatchExpression('#watchDetail[open] #watchDetailName', cardName), 'public grave detail opens', options.timeoutMs);
    await click(cdp, spectatorPage, '#watchDetailClose');
  }
  await click(cdp, spectatorPage, '[data-public-report]');
  const publicResult = await waitForPage(cdp, spectatorPage, `(() => {
    const entries = [...document.querySelectorAll('.public-report [data-entries] li')].map(entry => entry.textContent);
    return entries.some(entry => entry.includes('连锁结算完成')) ? entries.filter(entry => /CL[1-7] · 《.*》(未生效|结算)$/.test(entry)) : null;
  })()`, 'ordered settlement in public report', options.timeoutMs);
  assert.deepEqual(publicResult.map(entry => Number(entry.match(/CL(\d+)/)[1])), [7, 6, 5, 4, 3, 2, 1]);
  await click(cdp, spectatorPage, '.public-report [data-close]');
  await reloadPage(cdp, spectatorPage, options.timeoutMs);
  spectatorLifecycle.afterReload = await readSpectatorChain(spectatorPage, 7, 'resolved', options.timeoutMs);
  assert.deepEqual(spectatorLifecycle.afterReload.rows, spectatorLifecycle.settled.rows);
  await evaluate(cdp, spectatorPage, `document.querySelector('#watchChainPanel').scrollIntoView({ block: 'start' })`);
  const settledImage = await spectatorPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  await writeFile(path.join(options.artifactDir, `online-long-chain-spectator-settled-${roomCode}.png`), Buffer.from(settledImage.data, 'base64'));
  const reading = await checkSpectatorReading(firstPage, secondPage, spectatorPage, options, roomCode);
  const reportPath = path.join(options.artifactDir, `online-long-chain-${roomCode}.json`);
  await writeFile(reportPath, `${JSON.stringify({ roomCode, responseLayouts, resolution, landscapeReplay, spectator, spectatorLifecycle, publicResult, reading }, null, 2)}\n`);
  console.log(`online-long-chain-smoke passed (${roomCode}, seven links, responsive order, canceled attack, spectator)`);
}

async function exerciseChainRhythm(firstPage, secondPage, spectatorPage, options, roomCode) {
  const settle = page => waitForPage(cdp, page, `document.querySelector('#actionStage').hidden && document.querySelector('#chainResolutionStage').hidden && document.querySelector('#phaseStage').hidden`, 'chain rhythm presentations completed', options.timeoutMs);
  const play = async (page, id) => {
    const selector = `#hand .card.action-ready[data-card-id="${id}"]`;
    const before = await evaluate(cdp, page, `document.querySelectorAll(${JSON.stringify(selector)}).length`);
    await click(cdp, page, selector);
    await click(cdp, page, '#choiceConfirmBtn');
    await waitForPage(cdp, page, `document.querySelectorAll(${JSON.stringify(selector)}).length < ${before}`, `confirmed ${id}`, options.timeoutMs);
  };
  const nextRound = async () => {
    await Promise.all([settle(firstPage), settle(secondPage)]);
    await endTurn(cdp, firstPage, options.timeoutMs);
    await waitForPage(cdp, secondPage, textMatchExpression('#turnLabel', '你的回合'), 'defender turn', options.timeoutMs);
    await endTurn(cdp, secondPage, options.timeoutMs);
    await waitForPage(cdp, firstPage, visibleExpression('#playerField .slot[data-attack-state="ready"]'), 'next attack available', options.timeoutMs);
  };
  await play(firstPage, 'chain-nullifier');
  await doubleClickText(cdp, firstPage, '#hand .card.action-ready', '断链裁决');
  await waitForPage(cdp, firstPage, `document.querySelectorAll('#hand .card[data-card-id="chain-nullifier"]').length === 0`, 'a fresh double-click immediately after confirmation plays the next card', options.timeoutMs);
  await play(firstPage, 'solar-knight');
  await waitForPage(cdp, firstPage, textMatchExpression('#playerField', '日冕骑士'), 'chain attacker summoned', options.timeoutMs);
  await endTurn(cdp, firstPage, options.timeoutMs);
  await waitForPage(cdp, secondPage, textMatchExpression('#turnLabel', '你的回合'), 'defender setup turn', options.timeoutMs);
  await play(secondPage, 'mirror-snare');
  await play(secondPage, 'chain-nullifier');
  await endTurn(cdp, secondPage, options.timeoutMs);
  await waitForPage(cdp, firstPage, visibleExpression('#playerField .slot[data-attack-state="ready"]'), 'chain attack available', options.timeoutMs);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await secondPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: false });
  await doubleClick(cdp, firstPage, '#playerField .slot[data-attack-state="ready"]');
  await waitForPage(cdp, secondPage, visibleExpression('#onlineResponse[open]'), 'attack response', options.timeoutMs);
  assert.match(await evaluate(cdp, secondPage, `document.querySelector('#responseBattleSummary').textContent`), /^若不发动陷阱：/);
  const cl1Rotated = await rotateSelectedResponse(cdp, secondPage, 568, 320, options.timeoutMs);
  await click(cdp, secondPage, '#responseActivate');
  await secondPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, visibleExpression('#onlineResponse[open]'), 'CL2 response', options.timeoutMs);
  await click(cdp, firstPage, '#responseChain .chain-stack-card');
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open]'), 'inspect a public chain card during response', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#inspectorTitle').textContent`), '镜光反制');
  await click(cdp, firstPage, '#inspectorClose');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#onlineResponse').open && document.querySelector('#onlineResponse').contains(document.activeElement)`), true, 'Closing chain details lost the active response');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#responseLead').textContent`), '可反制 CL1《镜光反制》；不再连锁则按 CL1 结算。');
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#responseBattleSummary').textContent`), /^原始攻击预估（未计入连锁）：/);
  const responseDecisions = { cl1Rotated, cl2BeforeSelection: await checkResponseDecisionLayout(cdp, firstPage) };
  await writeFile(path.join(options.artifactDir, `online-response-decision-CL2-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, firstPage, '#responseChoices button:last-child');
  responseDecisions.cl2Selected = await checkResponseDecisionLayout(cdp, firstPage);
  const cl2Selection = await evaluate(cdp, firstPage, `document.querySelector('#responseChoices [aria-pressed="true"]').dataset.trapChoiceIndex`);
  await click(cdp, firstPage, '#responseChain .chain-stack-card');
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open]'), 'chain details before rotation', options.timeoutMs);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, `innerWidth === 568 && document.querySelector('#cardInspector').open`, 'chain details remain open after rotation', options.timeoutMs);
  await click(cdp, firstPage, '#inspectorClose');
  responseDecisions.cl2DetailRotated = await waitForPage(cdp, firstPage, `(() => {
    const response = document.querySelector('#onlineResponse');
    const origin = response.querySelector('#responseChain .chain-stack-card');
    if (!response.open || document.activeElement !== origin) return null;
    const frame = response.querySelector('.online-response-scroll').getBoundingClientRect(), card = origin.getBoundingClientRect();
    const selected = response.querySelector('#responseChoices [aria-pressed="true"]');
    const activate = response.querySelector('#responseActivate'), box = activate.getBoundingClientRect();
    return card.top >= frame.top - 1 && card.bottom <= frame.bottom + 1
      && selected?.dataset.trapChoiceIndex === ${JSON.stringify(cl2Selection)} && !activate.disabled
      && activate.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2))
      ? { card: origin.textContent, selectedIndex: selected.dataset.trapChoiceIndex, restored: true } : null;
  })()`, 'rotation returns focus and visibility to the original chain card', options.timeoutMs);
  await writeFile(path.join(options.artifactDir, `online-chain-detail-return-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  responseDecisions.cl2Rotated = await rotateSelectedResponse(cdp, firstPage, 320, 568, options.timeoutMs);
  responseDecisions.cl2Reconnect = await reconnectDuringResponse(firstPage, secondPage, options, roomCode);
  await wheelToScrollEdge(cdp, firstPage, '.online-response-scroll', 'start', options.timeoutMs);
  responseDecisions.cl2PortraitScroll = await wheelToScrollEdge(cdp, firstPage, '.online-response-scroll', 'end', options.timeoutMs);
  await click(cdp, firstPage, '#responseActivate');
  await waitForPage(cdp, secondPage, visibleExpression('#onlineResponse[open]'), 'CL3 response', options.timeoutMs);
  assert.equal(await evaluate(cdp, secondPage, `document.querySelector('#responseLead').textContent`), '可反制 CL2《断链裁决》；不再连锁则按 CL2 → CL1 结算。');
  responseDecisions.cl3 = await checkResponseDecisionLayout(cdp, secondPage);
  await click(cdp, secondPage, '#responseActivate');
  await waitForPage(cdp, firstPage, textMatchExpression('#responseTitle', 'CL4'), 'single candidate retains CL4 title', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#responseLead').textContent`), '可反制 CL3《断链裁决》；不再连锁则按 CL3 → CL2 → CL1 结算。');
  const portraitStart = await checkResponseDecisionLayout(cdp, firstPage);
  assert.deepEqual([portraitStart.width, portraitStart.height, portraitStart.scrolledBody], [320, 568, 0], 'A fresh chain decision starts at the top after the previous link was scrolled');
  const chainOrigin = '#responseChain .chain-stack-card';
  await click(cdp, firstPage, chainOrigin);
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open]'), 'CL4 card details are visible in narrow portrait', options.timeoutMs);
  await click(cdp, firstPage, '#inspectorClose');
  await waitForPage(cdp, firstPage, `document.querySelector('#onlineResponse').open && document.activeElement === document.querySelector(${JSON.stringify(chainOrigin)})`, 'portrait CL4 returns focus to the same chain card', options.timeoutMs);
  await wheelToScrollEdge(cdp, firstPage, '.online-response-scroll', 'end', options.timeoutMs);
  const portraitEnd = await checkResponseDecisionLayout(cdp, firstPage);
  assert.equal(portraitEnd.footerTop, portraitStart.footerTop, 'Scrolling CL4 moved the fixed countdown and actions');
  responseDecisions.cl4Portrait = { start: portraitStart, end: portraitEnd, detailFocusRestored: true };
  await writeFile(path.join(options.artifactDir, `online-response-decision-CL4-320x568-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, `innerWidth === 844 && document.querySelector('#responsePass').getBoundingClientRect().bottom <= innerHeight`, 'CL4 decision buttons fit landscape', options.timeoutMs);
  await evaluate(cdp, firstPage, `(() => { const scroll = document.querySelector('.online-response-scroll'); scroll.scrollTop = scroll.scrollHeight; })()`);
  responseDecisions.cl4Landscape = await checkResponseDecisionLayout(cdp, firstPage);
  await writeFile(path.join(options.artifactDir, `online-response-decision-CL4-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 480, height: 320, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, 'innerWidth === 480 && innerHeight === 320', 'CL4 short landscape viewport', options.timeoutMs);
  await evaluate(cdp, firstPage, `(() => { const scroll = document.querySelector('.online-response-scroll'); scroll.scrollTop = scroll.scrollHeight; })()`);
  responseDecisions.cl4ShortLandscape = await checkResponseDecisionLayout(cdp, firstPage);
  assert.ok(responseDecisions.cl4ShortLandscape.scrolledBody > 0, 'Long chain response needs a scrollable body at 480×320');
  await writeFile(path.join(options.artifactDir, `online-response-decision-CL4-480x320-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  responseDecisions.cl4Rotated = await rotateSelectedResponse(cdp, firstPage, 320, 568, options.timeoutMs);
  await click(cdp, firstPage, '#responseActivate');
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, visibleExpression('#chainResolutionStage'), 'four-link resolution', options.timeoutMs);
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#chainResolutionStage').textContent`), /CL4 → CL3 → CL2 → CL1/);
  const playbackControls = { live: await checkChainPlaybackControls(cdp, firstPage, true) };
  await writeFile(path.join(options.artifactDir, `online-chain-controls-mobile-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await waitForPage(cdp, firstPage, `(() => { const delta = document.querySelector('.life-delta'); return delta?.textContent === '-1700' && Number(getComputedStyle(delta).opacity) > .9; })()`, 'readable damage follows chain', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#chainResolutionStage').hidden && !document.querySelector('#onlineResult').open && !document.querySelector('.epic-action')`), true);
  assert.equal(await evaluate(cdp, firstPage, `Number(getComputedStyle(document.querySelector('#effectLayer')).zIndex) > Number(getComputedStyle(document.querySelector('#actionStage')).zIndex)`), true, 'Damage must be visible above the action card on mobile');
  assert.equal(await evaluate(cdp, firstPage, `(() => { const delta = document.querySelector('.life-delta').getBoundingClientRect(); return delta.top > document.querySelector('#actionStage').getBoundingClientRect().bottom && delta.bottom < innerHeight; })()`), true, 'Damage must not cover the mobile action card');
  await writeFile(path.join(options.artifactDir, `online-chain-impact-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await waitForPage(cdp, spectatorPage, textMatchExpression('#watchPlayers', '2300 LP'), 'spectator chain damage', options.timeoutMs);
  await settle(firstPage);
  playbackControls.liveResumed = await checkChainPlaybackControls(cdp, firstPage, false);
  await waitForPage(cdp, firstPage, `document.querySelector('#duelHint').dataset.kind === 'battle-result' && document.querySelector('#duelHint').textContent.includes('1700')`, 'battle receipt follows the complete hit', options.timeoutMs);
  await writeFile(path.join(options.artifactDir, `online-battle-receipt-mobile-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, 'innerWidth > 1040', 'chain desktop viewport restored', options.timeoutMs);
  const beforeReplay = await evaluate(cdp, firstPage, `window.__onlineRhythmHistory.length`);
  await click(cdp, firstPage, '#onlineToolsToggle');
  await click(cdp, firstPage, '#lastChainButton');
  await waitForPage(cdp, firstPage, `!document.querySelector('#chainResolutionStage').hidden && getComputedStyle(document.querySelector('.online-chain-resolution-result')).opacity > .9`, 'readable chain replay summary', options.timeoutMs);
  playbackControls.replay = await checkChainPlaybackControls(cdp, firstPage, true);
  await writeFile(path.join(options.artifactDir, `online-chain-resolution-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await settle(firstPage);
  playbackControls.replayResumed = await checkChainPlaybackControls(cdp, firstPage, false);
  assert.equal(await evaluate(cdp, firstPage, `window.__onlineRhythmHistory.slice(${beforeReplay}).some(beat => beat.damage || beat.action || beat.hintKind === 'battle-result')`), false, 'Manual replay must not repeat a hit, damage or old receipt');
  const compactViews = [
    { page: firstPage, width: 568, panel: '#aiPanel', title: '决斗胜利', resultLp: '#resultRivalLp', self: FIRST_PLAYER, rival: SECOND_PLAYER },
    { page: secondPage, width: 480, panel: '#playerPanel', title: '决斗败北', resultLp: '#resultSelfLp', self: SECOND_PLAYER, rival: FIRST_PLAYER }
  ];
  await Promise.all(compactViews.map(({ page, width }) => page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 320, deviceScaleFactor: 1, mobile: false })));
  await spectatorPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 480, height: 320, deviceScaleFactor: 1, mobile: false });
  const spectatorMatchState = `(() => ({
    viewport: [innerWidth, innerHeight], phase: document.querySelector('#watchPhase').textContent,
    series: document.querySelector('#watchSeries').textContent,
    lp: ['p1', 'p2'].map(seat => document.querySelector('.watch-player[data-seat="' + seat + '"] .watch-lp').textContent),
    oldChainVisible: !document.querySelector('#watchChainPanel').hidden
  }))()`;
  const compactHits = [];
  for (const lp of [600, 0]) {
    await nextRound();
    const damage = lp === 0 ? -600 : -1700;
    await doubleClick(cdp, firstPage, '#playerField .slot[data-attack-state="ready"]');
    compactHits.push(await Promise.all(compactViews.map(async ({ page, width, panel }) => {
      const layout = await waitForPage(cdp, page, `(() => {
        const delta = document.querySelector('.online-compact-life-delta');
        const stage = document.querySelector('#actionStage');
        const panel = document.querySelector(${JSON.stringify(panel)});
        if (!delta || delta.textContent !== '${damage}' || Number(getComputedStyle(delta).opacity) < .9 || stage.hidden) return null;
        const target = panel.getBoundingClientRect(), floating = delta.getBoundingClientRect();
        const life = panel.querySelector('.life-value');
        const bar = panel.querySelector('.life-bar');
        return innerWidth === ${width} && innerHeight === 320 && life.textContent === '${lp} / 4000' && bar.dataset.tone === 'critical'
          && bar.getBoundingClientRect().bottom <= target.bottom && floating.left >= 0 && floating.right <= innerWidth
          && floating.top >= target.bottom && floating.bottom <= stage.getBoundingClientRect().top
          && Math.abs((floating.left + floating.right) / 2 - (target.left + target.right) / 2) <= 1
          ? { width: innerWidth, life: life.textContent, damage: delta.textContent, tone: bar.dataset.tone,
              resultHidden: !document.querySelector('#onlineResult').open && document.querySelector('#resultReopenButton').hidden } : null;
      })()`, `${lp} LP and incoming damage are separately readable at ${width}x320`, options.timeoutMs);
      assert.equal(layout.resultHidden, true, 'The result or its entry point appeared over the hit');
      const name = lp === 0 ? 'online-compact-lethal' : 'online-compact-life';
      const screenshotPath = path.join(options.artifactDir, `${name}-${width}-${roomCode}.png`);
      await writeFile(screenshotPath, Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
      return { ...layout, screenshotPath };
    })));
    await waitForPage(cdp, spectatorPage, `document.querySelector('.watch-player[data-seat="p2"] .watch-lp')?.textContent === '${lp} LP'`, 'spectator sees the same LP', options.timeoutMs);
  }
  const [compactLifeImpact, compactLethalImpact] = compactHits;
  await waitForPage(cdp, spectatorPage, textMatchExpression('#watchPhase', `${FIRST_PLAYER.name}获胜`), 'spectator sees the same winner', options.timeoutMs);
  const spectatorResult = await evaluate(cdp, spectatorPage, spectatorMatchState);
  assert.deepEqual(spectatorResult.viewport, [480, 320]);
  assert.deepEqual(spectatorResult.lp, ['4000 LP', '0 LP']);
  assert.match(spectatorResult.series, /第 1 局 · .* 1 : 0 /);
  const compactFinalResults = await Promise.all(compactViews.map(async ({ page, width, title, resultLp, self, rival }) => {
    await waitForPage(cdp, page, visibleExpression('#onlineResult[open]'), 'lethal hit finishes before result', options.timeoutMs);
    const result = await evaluate(cdp, page, `({
      title: document.querySelector('#resultTitle').textContent,
      lp: document.querySelector(${JSON.stringify(resultLp)}).textContent,
      focus: document.activeElement.id
    })`);
    assert.deepEqual(result, { title, lp: '0 LP', focus: 'resultRematch' });
    const summary = await checkCompactResultSummary(cdp, page);
    assert.deepEqual(summary.finalLp, page === firstPage ? ['4000 LP', '0 LP'] : ['0 LP', '4000 LP']);
    assert.deepEqual(summary.names.map(name => name.text), [self.name, rival.name]);
    assert.ok(summary.names.some(name => name.ellipsis), `Long result names did not exercise truncation at ${width}x320`);
    const screenshotPath = path.join(options.artifactDir, `online-compact-result-${width}-${roomCode}.png`);
    await writeFile(screenshotPath, Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    return { width, ...result, summary, screenshotPath };
  }));
  const histories = await Promise.all([firstPage, secondPage].map(page => evaluate(cdp, page, `window.__onlineRhythmHistory.map(({ key, ...beat }) => beat)`)));
  for (const history of histories) {
    assert.ok(history.some(beat => beat.chain), 'No chain playback recorded');
    assert.ok(history.some(beat => beat.damage === '-1700'), 'No post-chain damage recorded');
    assert.ok(history.filter(beat => beat.response || beat.waiting).every(beat => !beat.phase && !beat.action && !beat.chain && !beat.epic && !beat.damage), 'Background presentations overlap a response');
    assert.ok(history.filter(beat => beat.chain).every(beat => !beat.phase && !beat.action && !beat.response && !beat.damage), 'Chain overlaps another presentation');
    assert.ok(history.some(beat => beat.hintKind === 'battle-result' && beat.hint.includes('1700')), 'Post-chain receipt never appeared');
    assert.ok(history.filter(beat => beat.hintKind === 'battle-result').every(beat => !beat.chain && !beat.action && !beat.damage), 'Battle receipt reveals the result before playback finishes');
    assert.ok(history.filter(beat => beat.hintTone === 'victory' || beat.hintTone === 'defeat').every(beat => !beat.chain && !beat.action && !beat.damage), 'Victory hint reveals the lethal result early');
    assert.ok(history.filter(beat => beat.result).every(beat => !beat.chain && !beat.action && !beat.epic && !beat.damage), 'Result covers the lethal hit');
  }
  await click(cdp, secondPage, '#resultRematch');
  await Promise.all([
    waitForPage(cdp, secondPage, `document.querySelector('#resultRematchStatus').dataset.state === 'waiting'`, 'compact rematch waiting state', options.timeoutMs),
    waitForPage(cdp, firstPage, textMatchExpression('#resultRematch', '接受再战'), 'compact rematch invitation', options.timeoutMs)
  ]);
  const compactRematch = await Promise.all(compactViews.map(async ({ page, width, rival }) => {
    const summary = await checkCompactResultSummary(cdp, page);
    const waiting = page === secondPage;
    assert.deepEqual(summary.rematch, {
      label: waiting ? '等待对手…' : '接受再战',
      disabled: waiting,
      status: waiting ? `你已接受再战，等待${rival.name}确认。` : `${rival.name}已发起再战，确认后立即开始第 2 局。`
    });
    const screenshotPath = path.join(options.artifactDir, `online-compact-rematch-${width}-${roomCode}.png`);
    await writeFile(screenshotPath, Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    return { width, summary, screenshotPath };
  }));
  assert.equal(await evaluate(cdp, secondPage, `document.activeElement.id`), 'resultReview', 'The waiting rematch left focus outside the result');
  assert.deepEqual(await evaluate(cdp, spectatorPage, spectatorMatchState), spectatorResult, 'One player agreeing to rematch changed the spectator result');
  await click(cdp, secondPage, '#resultReview');
  await click(cdp, secondPage, '#resultReopenButton');
  assert.equal(await evaluate(cdp, secondPage, `document.activeElement.id`), 'resultReview', 'Reopening a waiting result focused the disabled rematch button');
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 480, height: 320, deviceScaleFactor: 1, mobile: false });
  await click(cdp, firstPage, '#resultRematch');
  const rematchPlayers = await Promise.all([firstPage, secondPage].map(page => waitForPage(cdp, page, `(() => {
    if (innerWidth !== 480 || !document.querySelector('#viewerSeatLabel').textContent.includes('第 2 局')) return null;
    return { lp: ['#playerPanel', '#aiPanel'].map(selector => document.querySelector(selector + ' .life-value').textContent),
      oldResultCleared: !document.querySelector('#onlineResult').open && document.querySelector('#resultReopenButton').hidden,
      turn: document.querySelector('#turnLabel').textContent };
  })()`, 'second duel replaces both compact player results', options.timeoutMs)));
  assert.deepEqual(rematchPlayers, ['对手回合', '你的回合'].map(turn => ({ lp: ['4000 / 4000', '4000 / 4000'], oldResultCleared: true, turn })));
  await waitForPage(cdp, spectatorPage, textMatchExpression('#watchSeries', '第 2 局'), 'spectator sees the round change after the second acceptance', options.timeoutMs);
  const spectatorRematch = await evaluate(cdp, spectatorPage, spectatorMatchState);
  assert.match(spectatorRematch.series, /第 2 局 · .* 1 : 0 /);
  assert.match(spectatorRematch.phase, new RegExp(`^${SECOND_PLAYER.name}的回合`));
  assert.deepEqual(spectatorRematch.lp, ['4000 LP', '4000 LP']);
  assert.equal(spectatorRematch.oldChainVisible, false);
  await Promise.all(compactViews.map(({ page }) => page.cdp.send('Emulation.clearDeviceMetricsOverride')));
  await waitForPage(cdp, secondPage, textMatchExpression('#turnLabel', '你的回合'), 'timeout rematch defender setup', options.timeoutMs);
  await play(secondPage, 'mirror-snare');
  await endTurn(cdp, secondPage, options.timeoutMs);
  await waitForPage(cdp, firstPage, textMatchExpression('#turnLabel', '你的回合'), 'timeout rematch attacker setup', options.timeoutMs);
  await play(firstPage, 'chain-nullifier');
  await play(firstPage, 'solar-knight');
  await nextRound();
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
  await doubleClick(cdp, firstPage, '#playerField .slot[data-attack-state="ready"]');
  await waitForPage(cdp, secondPage, visibleExpression('#onlineResponse[open]'), 'timeout rematch attack response', options.timeoutMs);
  await click(cdp, secondPage, '#responseActivate');
  await waitForPage(cdp, firstPage, visibleExpression('#onlineResponse[open]'), 'timeout rematch counter opportunity', options.timeoutMs);
  await click(cdp, firstPage, '#responseChain .chain-stack-card');
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open]'), 'response details remain open while the server clock runs', options.timeoutMs);
  await waitForPage(cdp, firstPage, `!document.querySelector('#chainResolutionStage').hidden`, 'actual response deadline starts chain playback', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `!document.querySelector('#cardInspector').open && !document.querySelector('#onlineResponse').open`), true, 'Expired response details cover chain playback');
  await writeFile(path.join(options.artifactDir, `online-chain-detail-timeout-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await Promise.all([settle(firstPage), settle(secondPage)]);
  const detailTimeout = await evaluate(cdp, firstPage, `({
    inspectorClosed: !document.querySelector('#cardInspector').open,
    responseClosed: !document.querySelector('#onlineResponse').open,
    attackerDestroyed: !document.querySelector('#playerField .slot[data-card-uid]'),
    counterStillSet: Boolean(document.querySelector('#playerTraps .trap-slot:not(.empty)')),
    unchangedLP: document.querySelector('#aiPanel').textContent.includes('4000 / 4000'),
    fieldResumed: !document.querySelector('#endTurnButton').disabled
  })`);
  assert.ok(Object.values(detailTimeout).every(Boolean), `Expired chain card inspector did not return to the settled duel: ${JSON.stringify(detailTimeout)}`);
  assert.match(await evaluate(cdp, secondPage, `document.querySelector('#playerPanel').textContent`), /4000 \/ 4000/);
  await writeFile(path.join(options.artifactDir, `online-chain-rhythm-${roomCode}.json`), `${JSON.stringify({ roomCode, histories, playbackControls, responseDecisions, compactLifeImpact, compactLethalImpact, compactFinalResults, compactRematch, spectatorResult, rematchPlayers, spectatorRematch, detailTimeout, responseDecisionLabels: true, rapidCommands: true, spectatorSynced: true, replayDidNotRepeatDamage: true, lethalResultWaited: true }, null, 2)}\n`);
  console.log(`online-chain-rhythm-smoke passed (${roomCode}, four links, response priority, detail timeout, damage, replay, lethal result, spectator)`);
}

async function checkTributeSelectionAppearance(cdp, page) {
  const appearance = await evaluate(cdp, page, `(() => ({
    width: innerWidth, height: innerHeight,
    choices: [...document.querySelectorAll('#fieldTargets [data-tribute-id]')].map(button => {
      const slot = [...document.querySelectorAll('#playerField .slot')].find(slot => slot.dataset.cardUid === button.dataset.tributeId);
      return { selected: button.getAttribute('aria-pressed') === 'true', border: getComputedStyle(button).borderColor,
        shadow: getComputedStyle(button).boxShadow, text: button.querySelector('strong').textContent,
        fieldSelected: slot.classList.contains('tribute-selected'), fieldPressed: slot.getAttribute('aria-pressed') === 'true',
        fieldBorder: getComputedStyle(slot).borderColor, fieldBadge: getComputedStyle(slot, '::after').content };
    })
  }))()`);
  assert.ok(appearance.choices.length >= 2, 'No tribute candidates were checked');
  for (const choice of appearance.choices) {
    assert.equal(choice.border, choice.fieldBorder, 'List and field disagree on tribute selection color');
    assert.equal(choice.selected, choice.fieldSelected, 'List and field disagree on selected tribute');
    assert.equal(choice.selected, choice.fieldPressed, 'Field pressed state disagrees with the tribute list');
    assert.equal(choice.fieldBadge.includes('✓'), choice.selected, 'Selected tribute must have a check mark');
    if (choice.selected) {
      assert.match(choice.text, /✓/);
      assert.match(choice.shadow, /115, 226, 213/, 'Selected tribute retained an old gold inset');
    }
  }
  const selected = appearance.choices.find(choice => choice.selected), candidate = appearance.choices.find(choice => !choice.selected);
  if (selected && candidate) assert.notEqual(selected.border, candidate.border, 'Selected and available tribute look identical');
  return appearance;
}

async function exerciseTributeChoices(firstPage, secondPage, spectatorPage, options, roomCode) {
  const settle = () => waitForPage(cdp, firstPage, `document.querySelector('#actionStage').hidden && document.querySelector('#phaseStage').hidden`, 'tribute setup presentations completed', options.timeoutMs);
  await doubleClickText(cdp, firstPage, '#hand .card.action-ready', '双重召唤');
  await waitForPage(cdp, firstPage, `!document.querySelector('#hand .card[data-card-id="twin-summon"]') && !document.querySelector('#endTurnButton').disabled`, 'extra summon command completed', options.timeoutMs);
  await doubleClickText(cdp, firstPage, '#hand .card.action-ready', '日冕骑士');
  await waitForPage(cdp, firstPage, textMatchExpression('#playerField', '日冕骑士'), 'first tribute summoned', options.timeoutMs);
  await waitForPage(cdp, firstPage, `!document.querySelector('#endTurnButton').disabled`, 'first tribute command completed', options.timeoutMs);
  await doubleClickText(cdp, firstPage, '#hand .card.action-ready', '铁壁守卫');
  await waitForPage(cdp, firstPage, textMatchExpression('#playerField', '铁壁守卫'), 'second tribute summoned', options.timeoutMs);
  await settle();
  await endTurn(cdp, firstPage, options.timeoutMs);
  await waitForPage(cdp, secondPage, textMatchExpression('#turnLabel', '你的回合'), 'rival setup turn', options.timeoutMs);
  await endTurn(cdp, secondPage, options.timeoutMs);
  const boss = '#hand .card.action-ready[data-card-id="starfall-colossus"]';
  await waitForPage(cdp, firstPage, visibleExpression(boss), 'tribute summon available', options.timeoutMs);
  await click(cdp, firstPage, boss);
  await waitForPage(cdp, firstPage, textMatchExpression('#choiceText', '已选 0/2'), 'empty tribute count', options.timeoutMs);
  const first = '#fieldTargets [data-tribute-id]:nth-child(1)';
  const second = '#fieldTargets [data-tribute-id]:nth-child(2)';
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#choiceConfirmBtn').disabled`), true);
  await click(cdp, firstPage, first);
  await waitForPage(cdp, firstPage, textMatchExpression('#choiceText', '已选 1/2'), 'partial tribute count', options.timeoutMs);
  await settle();
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  const selectionAppearance = { partial: await checkTributeSelectionAppearance(cdp, firstPage) };
  await writeFile(path.join(options.artifactDir, `online-tribute-selection-mobile-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await click(cdp, firstPage, '#playerField .slot[data-index="1"]');
  await waitForPage(cdp, firstPage, textMatchExpression('#choiceText', '已选 2/2'), 'field and list tribute selections agree', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#fieldTargets [aria-pressed="true"]').length`), 2);
  await doubleClick(cdp, firstPage, '#playerField .slot[data-index="1"]');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#hand .card[data-card-id="starfall-colossus"]').length`), 1, 'Double-clicking the last tribute must not summon');
  await click(cdp, firstPage, first);
  await waitForPage(cdp, firstPage, textMatchExpression('#choiceText', '已选 1/2'), 'list deselects tribute', options.timeoutMs);
  selectionAppearance.deselected = await checkTributeSelectionAppearance(cdp, firstPage);
  await click(cdp, firstPage, first);
  await click(cdp, firstPage, '#playerField .slot[data-index="4"]');
  await waitForPage(cdp, firstPage, textMatchExpression('#choiceText', '召唤至第 5 格'), 'chosen destination displayed', options.timeoutMs);
  const layouts = [];
  for (const [width, height] of [[1440, 900], [390, 844], [320, 720], [320, 568], [844, 390], [568, 320]]) {
    await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    layouts.push(await waitForPage(cdp, firstPage, `(() => {
      const panel = document.querySelector('#choiceActions').getBoundingClientRect();
      const list = document.querySelector('#fieldTargets').getBoundingClientRect();
      const confirm = document.querySelector('#choiceConfirmBtn').getBoundingClientRect();
      return innerWidth === ${width} && panel.top >= 0 && panel.bottom <= innerHeight && list.bottom <= confirm.top && confirm.bottom <= panel.bottom && document.documentElement.scrollWidth <= innerWidth
        ? { width: innerWidth, height: innerHeight, confirmationVisible: true } : null;
    })()`, 'tribute list and confirmation stay in viewport', options.timeoutMs));
    layouts.at(-1).controls = await checkChoiceControls(cdp, firstPage, options.timeoutMs);
    layouts.at(-1).selection = await checkTributeSelectionAppearance(cdp, firstPage);
    await writeFile(path.join(options.artifactDir, `online-tribute-${width}-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  }
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, 'innerWidth > 1040', 'tribute desktop viewport restored', options.timeoutMs);
  await click(cdp, firstPage, '#choiceCancelBtn');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#playerField .tribute-selected, #playerField [aria-pressed="true"]').length`), 0, 'Cancelled tribute selection left a selected field marker');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#playerField .slot[data-card-uid]').length`), 2);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#hand .card[data-card-id="starfall-colossus"]').length`), 1);
  await click(cdp, firstPage, boss);
  await click(cdp, firstPage, first);
  await click(cdp, firstPage, second);
  await click(cdp, firstPage, '#playerField .slot[data-index="1"]');
  await click(cdp, firstPage, '#choiceConfirmBtn');
  await Promise.all([
    waitForPage(cdp, firstPage, textMatchExpression('#playerField .slot[data-index="1"]', '坠星巨卫'), 'boss occupies a released tribute slot', options.timeoutMs),
    waitForPage(cdp, secondPage, textMatchExpression('#aiField', '坠星巨卫'), 'rival sees tribute summon', options.timeoutMs),
    ...[firstPage, secondPage].map(page => waitForPage(cdp, page,
      `document.querySelector('.live-battle-vfx[data-clip="divine-arrival"][data-card-id="starfall-colossus"]:not([hidden]) canvas')?.getBoundingClientRect().width > 0`,
      'both players see the ace arrival', options.timeoutMs)),
    waitForPage(cdp, spectatorPage, textMatchExpression('#watchPlayers', '坠星巨卫'), 'spectator sees tribute summon', options.timeoutMs)
  ]);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#hand .card[data-card-id="starfall-colossus"]').length`), 0);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#playerGraveCount').textContent`), '3');
  await writeFile(path.join(options.artifactDir, `online-tribute-${roomCode}.json`), `${JSON.stringify({ roomCode, layouts, selectionAppearance, cancelledWithoutConsuming: true, doubleClickDidNotCommit: true, releasedSlotUsed: true, rivalAndSpectatorSynced: true }, null, 2)}\n`, 'utf8');
  console.log(`online-tribute-choice-smoke passed (${roomCode}, select, deselect, cancel, explicit confirm, released slot, spectator)`);
}

async function exerciseSelectionExpiry(firstPage, secondPage, spectatorPage, options, roomCode) {
  const resets = [];
  for (const [page, nextPage, cardId, width, height] of [
    [firstPage, secondPage, 'solar-knight', 390, 844],
    [secondPage, firstPage, 'mirror-snare', 844, 390]
  ]) {
    await page.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    const hand = await evaluate(cdp, page, `[...document.querySelectorAll('#hand .card')].map(card => card.dataset.cardUid)`);
    await click(cdp, page, `#hand .card[data-card-id="${cardId}"] .card-name`);
    await waitForPage(cdp, page, visibleExpression('#choiceConfirmBtn'), 'unconfirmed placement before timeout', options.timeoutMs);
    await click(cdp, page, cardId === 'mirror-snare' ? '#playerTraps .trap-slot[data-index="4"]' : '#playerField .slot[data-index="4"]');
    await waitForPage(cdp, page, `document.querySelector('#turnLabel').textContent === '对手回合' && document.querySelector('#duelHint').dataset.kind === 'selection-reset'`, 'authoritative timeout cancels selection', options.timeoutMs);
    const reset = await evaluate(cdp, page, `(() => {
      const hint = document.querySelector('#duelHint'), rect = hint.getBoundingClientRect();
      return { width: innerWidth, height: innerHeight, text: hint.textContent, visible: rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight,
        hand: [...document.querySelectorAll('#hand .card')].map(card => card.dataset.cardUid), selection: document.body.dataset.duelSelection,
        confirmHidden: document.querySelector('#choiceActions').hidden, phaseHidden: document.querySelector('#phaseStage').hidden,
        fieldCount: document.querySelectorAll('#playerField .slot[data-card-uid], #playerTraps .trap-slot:not(.empty)').length };
    })()`);
    assert.match(reset.text, /回合时间已到，原选择已取消/);
    assert.equal(reset.visible, true, 'Selection reset feedback is outside the viewport');
    assert.deepEqual(reset.hand, hand, 'An expired choice consumed a card');
    assert.equal(reset.selection, 'none');
    assert.equal(reset.confirmHidden, true, 'Stale placement can still be confirmed');
    assert.equal(reset.phaseHidden, true, 'Phase presentation covers the cancellation reason');
    assert.equal(reset.fieldCount, 0, 'Expired choice placed a card');
    reset.guidance = await checkGuidanceLayout(cdp, page);
    await waitForPage(cdp, nextPage, textMatchExpression('#turnLabel', '你的回合'), 'next player received timeout turn', options.timeoutMs);
    await writeFile(path.join(options.artifactDir, `online-selection-expiry-${width}-${roomCode}.png`), Buffer.from((await page.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    resets.push(reset);
    await page.cdp.send('Emulation.clearDeviceMetricsOverride');
  }
  await click(cdp, firstPage, '#hand .card[data-card-id="solar-knight"] .card-name');
  await waitForPage(cdp, firstPage, visibleExpression('#choiceConfirmBtn'), 'fresh placement next turn', options.timeoutMs);
  await click(cdp, firstPage, '#choiceConfirmBtn');
  await Promise.all([
    waitForPage(cdp, firstPage, textMatchExpression('#playerField', '日冕骑士'), 'fresh summon succeeds', options.timeoutMs),
    waitForPage(cdp, secondPage, textMatchExpression('#aiField', '日冕骑士'), 'rival sees fresh summon', options.timeoutMs),
    waitForPage(cdp, spectatorPage, textMatchExpression('#watchPlayers', '日冕骑士'), 'spectator sees fresh summon', options.timeoutMs)
  ]);
  assert.notEqual(await evaluate(cdp, firstPage, `document.querySelector('#duelHint').dataset.kind`), 'selection-reset', 'A successful command looked like an invalidated choice');
  await writeFile(path.join(options.artifactDir, `online-selection-expiry-${roomCode}.json`), `${JSON.stringify({ roomCode, resets, freshSummonSynced: true }, null, 2)}\n`, 'utf8');
  console.log(`online-selection-expiry-smoke passed (${roomCode}, both seats, preserved hands, fresh summon, spectator)`);
}

async function exerciseEffectChoices(firstPage, secondPage, spectatorPage, options, roomCode) {
  const settle = page => waitForPage(cdp, page, `document.querySelector('#actionStage').hidden && document.querySelector('#phaseStage').hidden`, 'effect presentation completed', options.timeoutMs);
  await doubleClickText(cdp, firstPage, '#hand .card.action-ready', '日冕骑士');
  await settle(firstPage);
  await click(cdp, firstPage, '#hand .card.action-ready[data-card-id="blade-sigil"]');
  await waitForPage(cdp, firstPage, textMatchExpression('#choiceText', '锋刃刻印 → 日冕骑士'), 'unique spell target', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#fieldTargets').hidden`), true);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#choiceConfirmBtn').disabled`), false);
  await click(cdp, firstPage, '#choiceCancelBtn');
  const reviveSelector = '#hand .card.action-ready[data-card-id="trio-ember-recall"]';
  await click(cdp, firstPage, reviveSelector);
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open][data-grave-choice="true"]'), 'grave picker opened for multiple targets', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#inspectorContent [data-grave-select]:not(:disabled)').length`), 2);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#graveChoiceConfirm').disabled`), true);
  const guard = '#inspectorContent .online-grave-entry:has(.card[data-card-id="iron-guardian"]) [data-grave-select]';
  const mage = '#inspectorContent .online-grave-entry:has(.card[data-card-id="gale-mage"]) [data-grave-select]';
  const spell = '#inspectorContent .online-grave-entry:has(.card[data-card-id="war-chant"])';
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector(${JSON.stringify(spell + ' [data-grave-select]')}).disabled`), true);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, 'innerWidth === 390', 'mobile inspector navigation', options.timeoutMs);
  await click(cdp, firstPage, `${spell} .online-grave-detail`);
  assert.equal(await evaluate(cdp, firstPage, `document.activeElement.id`), 'inspectorBack', 'Opening nested details lost keyboard focus');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#inspectorContext').textContent`), '余烁归轨 · 尚未选择目标');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#inspectorContext').hidden`), false);
  for (const type of ['keyDown', 'keyUp']) await firstPage.cdp.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) });
  await waitForPage(cdp, firstPage, `document.querySelector('#cardInspector').dataset.collection === 'true'`, 'Enter returns to the grave list', options.timeoutMs);
  const inspectorNavigation = await evaluate(cdp, firstPage, `(() => ({
    returnedToSameCard: document.activeElement.dataset.cardId === document.querySelector(${JSON.stringify(spell + ' .online-grave-detail')}).dataset.cardId,
    returnedToDetailsButton: document.activeElement.matches('.online-grave-detail'),
    scrollTop: document.querySelector('#inspectorContent').scrollTop
  }))()`);
  assert.ok(inspectorNavigation.returnedToSameCard && inspectorNavigation.returnedToDetailsButton && inspectorNavigation.scrollTop > 0, `Returning from details lost its place: ${JSON.stringify(inspectorNavigation)}`);
  await writeFile(path.join(options.artifactDir, `online-inspector-return-mobile-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#inspectorContext').textContent`), '', 'Target context leaked into the target list');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#graveChoiceConfirm').disabled`), true, 'Reading details selected a target');
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, 'innerWidth === 568', 'short landscape grave options', options.timeoutMs);
  await click(cdp, firstPage, guard);
  await click(cdp, firstPage, `${spell} .online-grave-detail`);
  await waitForPage(cdp, firstPage, textMatchExpression('#inspectorTitle', '战意高扬'), 'unavailable grave card details remain readable', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#inspectorContext').textContent`), '余烁归轨 · 已选目标：铁壁守卫');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#graveChoiceActions').hidden`), true, 'Details exposed an activation button for the card being inspected');
  const graveDetailLayouts = await checkInspectorLayouts(cdp, firstPage, options, roomCode, 'grave-detail');
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: false });
  await click(cdp, firstPage, '#inspectorBack');
  assert.equal(await evaluate(cdp, firstPage, `document.activeElement.matches('.online-grave-detail') && document.activeElement.dataset.cardId === document.querySelector(${JSON.stringify(spell + ' .online-grave-detail')}).dataset.cardId`), true, 'Pointer return focused a different grave card');
  inspectorNavigation.rotatedReturn = await waitForPage(cdp, firstPage, `(() => {
    const frame = document.querySelector('#inspectorContent').getBoundingClientRect();
    const origin = document.activeElement.getBoundingClientRect();
    return origin.top >= frame.top - 1 && origin.bottom <= frame.bottom + 1 && !document.querySelector('#graveChoiceConfirm').disabled;
  })()`, 'rotation reveals the original grave entry and leaves the target confirmable', options.timeoutMs);
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#graveChoiceStatus').textContent`), /铁壁守卫/);
  const graveActions = `(() => {
    const content = document.querySelector('#inspectorContent');
    const footer = document.querySelector('#graveChoiceActions');
    return { top: footer.getBoundingClientRect().top, actions: ${dialogActionLayoutExpression('#graveChoiceConfirm', '#graveChoiceCancel')},
      selected: content.querySelector('[data-grave-select][aria-pressed="true"]')?.dataset.cardId,
      fitsAcross: content.scrollWidth <= content.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth,
      confirmEnabled: !document.querySelector('#graveChoiceConfirm').disabled,
      cancelEnabled: !document.querySelector('#graveChoiceCancel').disabled };
  })()`;
  await wheelToScrollEdge(cdp, firstPage, '#inspectorContent', 'start', options.timeoutMs);
  const graveStart = await evaluate(cdp, firstPage, graveActions);
  assert.ok(graveStart.fitsAcross && graveStart.actions && graveStart.confirmEnabled && graveStart.cancelEnabled && graveStart.selected,
    `The portrait grave list overflows or loses its fixed actions or chosen target: ${JSON.stringify(graveStart)}`);
  const graveBottom = await wheelToScrollEdge(cdp, firstPage, '#inspectorContent', 'end', options.timeoutMs);
  assert.deepEqual(await evaluate(cdp, firstPage, graveActions), graveStart, 'Scrolling the portrait grave list changed the target or moved the footer');
  const lastGraveDetail = '#inspectorContent .online-grave-entry:last-child .online-grave-detail';
  const detailCard = await evaluate(cdp, firstPage, `document.querySelector(${JSON.stringify(lastGraveDetail)}).dataset.cardId`);
  await click(cdp, firstPage, lastGraveDetail);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#inspectorContent').scrollTop`), 0, 'Grave details inherited the scrolling position of the target list');
  await click(cdp, firstPage, '#inspectorBack');
  const graveReturn = await evaluate(cdp, firstPage, `(() => {
    const content = document.querySelector('#inspectorContent');
    const origin = document.querySelector(${JSON.stringify(lastGraveDetail)});
    const bounds = origin.getBoundingClientRect();
    return { scrollTop: content.scrollTop, cardId: origin.dataset.cardId, focusRestored: document.activeElement === origin,
      visible: origin.contains(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)) };
  })()`);
  assert.ok(graveReturn.focusRestored && graveReturn.visible && graveReturn.cardId === detailCard
    && Math.abs(graveReturn.scrollTop - graveBottom.scrollTop) <= 1, `Portrait grave details did not return to the original list position and card: ${JSON.stringify(graveReturn)}`);
  assert.deepEqual(await evaluate(cdp, firstPage, graveActions), graveStart, 'Returning from grave details changed the target or moved the footer');
  inspectorNavigation.portraitScrollReturn = { ...graveReturn, range: graveBottom.range, footer: graveStart };
  await writeFile(path.join(options.artifactDir, `online-grave-scroll-return-320x568-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, firstPage, '#graveChoiceCancel');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#cardInspector').open`), false);
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, 'innerWidth > 1040', 'inspector navigation desktop restored', options.timeoutMs);
  await click(cdp, firstPage, reviveSelector);
  await click(cdp, firstPage, guard);
  await click(cdp, firstPage, '#inspectorClose');
  await click(cdp, firstPage, '#fieldTargets .online-open-grave');
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#graveChoiceStatus').textContent`), /铁壁守卫/);
  await click(cdp, firstPage, '#graveChoiceCancel');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#hand .card[data-card-id="trio-ember-recall"]').length`), 2);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#playerField .slot[data-card-uid]').length`), 1);
  await doubleClick(cdp, firstPage, reviveSelector);
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open][data-grave-choice="true"]'), 'hand double-click keeps multi-target grave picker open', options.timeoutMs);
  const graveLayouts = {};
  let graveMobilePath;
  for (const [width, height] of [[1440, 900], [512, 909], [390, 844], [320, 720], [844, 390], [568, 320], [480, 320]]) {
    const showFirstTargets = width >= 1040 || width > height && height <= 400;
    await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    graveLayouts[width] = await waitForPage(cdp, firstPage, `(() => {
      const panel = document.querySelector('#cardInspector .online-inspector-panel').getBoundingClientRect();
      const content = document.querySelector('#inspectorContent');
      const contentRect = content.getBoundingClientRect();
      const footer = document.querySelector('#graveChoiceActions').getBoundingClientRect();
      const actions = ${dialogActionLayoutExpression('#graveChoiceConfirm', '#graveChoiceCancel')};
      const firstTargetsVisible = [...content.querySelectorAll('.online-grave-entry[data-eligible="true"]')].every(entry => {
        const bounds = entry.getBoundingClientRect();
        const details = entry.querySelector('.online-grave-detail');
        const detailBounds = details.getBoundingClientRect();
        const detailStyle = getComputedStyle(details);
        return bounds.top >= contentRect.top && bounds.bottom <= contentRect.bottom && detailBounds.height >= 44
          && detailStyle.borderRadius === '8px' && detailStyle.backgroundColor === 'rgb(23, 37, 51)'
          && details.contains(document.elementFromPoint(detailBounds.x + detailBounds.width / 2, detailBounds.y + detailBounds.height / 2));
      });
      return innerWidth === ${width} && innerHeight === ${height} && panel.top >= 0 && panel.bottom <= innerHeight
        && contentRect.bottom <= footer.top && footer.bottom <= panel.bottom && actions && content.scrollWidth <= content.clientWidth + 2
        && (!${showFirstTargets} || firstTargetsVisible)
        ? { width: innerWidth, height: innerHeight, panelHeight: panel.height, confirmVisible: true, firstTargetsVisible, actions } : null;
    })()`, 'grave choice scrolls above fixed confirmation', options.timeoutMs);
    if (width === 320) {
      graveMobilePath = path.join(options.artifactDir, `online-grave-choice-mobile-${roomCode}.png`);
      await writeFile(graveMobilePath, Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    }
    if (width === 480) {
      const graveLandscapePath = path.join(options.artifactDir, `online-grave-choice-480x320-${roomCode}.png`);
      await writeFile(graveLandscapePath, Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    }
  }
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, `innerWidth > 1040`, 'grave desktop viewport restored', options.timeoutMs);
  const gravePath = path.join(options.artifactDir, `online-grave-choice-${roomCode}.png`);
  await writeFile(gravePath, Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, 'innerWidth === 320 && innerHeight === 568', 'grave confirmation in narrow portrait', options.timeoutMs);
  await click(cdp, firstPage, mage);
  await click(cdp, firstPage, '#graveChoiceConfirm');
  await waitForPage(cdp, firstPage, textMatchExpression('#playerField .slot[data-index="1"]', '疾风术士'), 'chosen grave monster revived', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#cardInspector').open`), false);
  await settle(firstPage);
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, 'innerWidth > 1040', 'view returns to the desktop after grave confirmation', options.timeoutMs);
  await click(cdp, firstPage, '#logToggle');
  await click(cdp, firstPage, '#logSelfGrave');
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('.online-zone-summary').textContent`), /最新入墓在前/);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('.online-zone-browser .online-zone-card .card').dataset.cardId`), 'trio-ember-recall', 'Grave order disagrees with its latest-first label');
  await click(cdp, firstPage, '#inspectorContent .online-zone-card');
  assert.equal(await evaluate(cdp, firstPage, `document.activeElement.id`), 'inspectorBack', 'Ordinary grave details lost their return control');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#inspectorContext').hidden && document.querySelector('#inspectorContext').textContent === ''`), true, 'Ordinary grave details retained an old target');
  for (const type of ['keyDown', 'keyUp']) await firstPage.cdp.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) });
  await waitForPage(cdp, firstPage, `document.querySelector('#cardInspector').dataset.collection === 'true'`, 'Enter returns to an ordinary grave list', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.activeElement.matches('.online-zone-card') && document.activeElement.dataset.cardId === document.querySelector('.online-zone-browser .online-zone-card').dataset.cardId`), true, 'Ordinary grave return lost the original card');
  inspectorNavigation.ordinaryReturn = true;
  await click(cdp, firstPage, '#inspectorClose');
  await click(cdp, firstPage, '#eventLogClose');
  await click(cdp, firstPage, reviveSelector);
  await waitForPage(cdp, firstPage, textMatchExpression('#choiceText', '余烁归轨 → 铁壁守卫'), 'unique grave target uses compact confirmation', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#cardInspector').open`), false);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#choiceConfirmBtn').disabled`), false);
  await click(cdp, firstPage, '#choiceCancelBtn');
  await settle(firstPage);
  await click(cdp, firstPage, '#hand .card.action-ready[data-card-id="blade-sigil"]');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#fieldTargets').children.length`), 2);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#choiceConfirmBtn').disabled`), true);
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#fieldTargets').textContent`), /第 1 格.*1700.*第 2 格.*1200/);
  const layouts = {};
  for (const [width, height] of [[1440, 900], [390, 844], [320, 720], [320, 568], [844, 390], [568, 320]]) {
    const layoutKey = height === 568 ? '320x568' : String(width);
    await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    layouts[layoutKey] = await waitForPage(cdp, firstPage, `(() => {
      const panel = document.querySelector('#choiceActions').getBoundingClientRect();
      const choices = document.querySelector('#fieldTargets').getBoundingClientRect();
      const button = document.querySelector('#choiceConfirmBtn').getBoundingClientRect();
      return innerWidth === ${width} && panel.top >= 0 && panel.bottom <= innerHeight && choices.bottom <= button.top && button.height >= 38 && document.documentElement.scrollWidth <= innerWidth
        ? { width: innerWidth, height: panel.height, confirmVisible: true } : null;
    })()`, 'spell target responsive panel', options.timeoutMs);
    layouts[layoutKey].controls = await checkChoiceControls(cdp, firstPage, options.timeoutMs);
    if (width === 568) await writeFile(path.join(options.artifactDir, `online-effect-controls-landscape-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  }
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, `innerWidth > 1040`, 'effect desktop viewport restored', options.timeoutMs);
  await settle(firstPage);
  const screenshotPath = path.join(options.artifactDir, `online-effect-choice-${roomCode}.png`);
  await writeFile(screenshotPath, Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, firstPage, '#fieldTargets .online-target:last-child');
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#choiceText').textContent`), /锋刃刻印 → 疾风术士/);
  const selectionPalette = await evaluate(cdp, firstPage, `(() => {
    const selected = document.querySelector('#fieldTargets [aria-pressed="true"]'), candidate = document.querySelector('#fieldTargets [aria-pressed="false"]');
    return { selected: getComputedStyle(selected).borderColor, candidate: getComputedStyle(candidate).borderColor,
      fieldSelected: getComputedStyle(document.querySelector('#playerField .target-selected')).borderColor,
      fieldCandidate: getComputedStyle(document.querySelector('#playerField .targetable:not(.target-selected)')).borderColor };
  })()`);
  assert.equal(selectionPalette.selected, selectionPalette.fieldSelected, 'Spell target list and field use different selected colors');
  assert.equal(selectionPalette.candidate, selectionPalette.fieldCandidate, 'Spell target list and field use different candidate colors');
  assert.notEqual(selectionPalette.selected, selectionPalette.candidate);
  await click(cdp, firstPage, '#playerField .slot[data-index="0"]');
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#choiceText').textContent`), /锋刃刻印 → 日冕骑士/);
  await doubleClickText(cdp, firstPage, '#fieldTargets .online-target', '疾风术士');
  await waitForPage(cdp, firstPage, textMatchExpression('#playerField .slot[data-index="1"] .stats', '1500'), 'equipment applied to chosen mage', options.timeoutMs);
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#playerField .slot[data-index="0"] .stats').textContent`), /1700/);
  await settle(firstPage);
  await endTurn(cdp, firstPage, options.timeoutMs);
  await waitForPage(cdp, secondPage, textMatchExpression('#turnLabel', '你的回合'), 'defender sets concealed targets', options.timeoutMs);
  await doubleClickText(cdp, secondPage, '#hand .card.action-ready', '弱化力场');
  await settle(secondPage);
  await click(cdp, secondPage, '#hand .card.action-ready[data-card-id="mirror-snare"]');
  await click(cdp, secondPage, '#playerTraps .trap-slot[data-index="3"]');
  await click(cdp, secondPage, '#choiceConfirmBtn');
  await settle(secondPage);
  await endTurn(cdp, secondPage, options.timeoutMs);
  await waitForPage(cdp, firstPage, textMatchExpression('#turnLabel', '你的回合'), 'dispel turn', options.timeoutMs);
  await click(cdp, firstPage, '#hand .card.action-ready[data-card-id="dispelling-ray"]');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#aiTraps .trap-slot.targetable').length`), 2);
  const hiddenTargets = await evaluate(cdp, firstPage, `document.querySelector('#fieldTargets').textContent`);
  assert.match(hiddenTargets, /盖放卡.*第 1 格.*盖放卡.*第 4 格/);
  assert.doesNotMatch(hiddenTargets, /镜光反制|弱化力场/);
  await click(cdp, firstPage, '#fieldTargets .online-target:last-child');
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#choiceText').textContent`), /解印射线 → 盖放卡.*第 4 格/);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#aiTraps .trap-slot.target-selected[data-index="3"]').length`), 1);
  await settle(firstPage);
  const coveredPath = path.join(options.artifactDir, `online-covered-target-${roomCode}.png`);
  await writeFile(coveredPath, Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, firstPage, '#choiceCancelBtn');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#aiTraps .trap-slot:not(.empty)').length`), 2);
  await click(cdp, firstPage, '#hand .card.action-ready[data-card-id="dispelling-ray"]');
  await doubleClickText(cdp, firstPage, '#fieldTargets .online-target', '第 4 格');
  await waitForPage(cdp, firstPage, `document.querySelectorAll('#aiTraps .trap-slot:not(.empty)').length === 1`, 'selected covered trap destroyed', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#aiTraps .trap-slot[data-index="3"]').classList.contains('empty')`), true);
  await waitForPage(cdp, spectatorPage, textMatchExpression('#watchPlayers', '镜光反制'), 'destroyed trap becomes public to spectator', options.timeoutMs);
  const reportPath = path.join(options.artifactDir, `online-effect-choice-${roomCode}.json`);
  await writeFile(reportPath, `${JSON.stringify({ roomCode, layouts, selectionPalette, graveLayouts, graveDetailLayouts, inspectorNavigation, gravePath, graveMobilePath, screenshotPath, coveredPath, uniqueTarget: true, targetSwitch: true, doubleClickTarget: true, concealedSlotTarget: true, canceledWithoutActivation: true, graveSelection: true, graveDetailsPreserved: true, graveDetailContext: true, ordinaryGraveClearedContext: true, latestGraveFirst: true, graveCancelPreserved: true, uniqueGraveCompact: true }, null, 2)}\n`, 'utf8');
  console.log(`online-effect-choice-smoke passed (${roomCode}, unique, multiple, equipment, concealed slot, spectator)`);
  console.log(`screenshot: ${screenshotPath}`);
}

const options = parseArgs(process.argv.slice(2));
const frontend = new URL(options.frontendUrl);
const duelServer = new URL(options.duelServerUrl);
const secondFrontend = new URL(frontend);
const secondDuelServer = new URL(duelServer);
const browserBin = resolveBrowserBin();
const firstProfileDir = await mkdtemp(path.join(tmpdir(), "card-duel-online-browser-p1-"));
const secondProfileDir = await mkdtemp(path.join(tmpdir(), "card-duel-online-browser-p2-"));
const spectatorProfileDir = await mkdtemp(path.join(tmpdir(), "card-duel-online-browser-spectator-"));
let firstBrowser = null;
let secondBrowser = null;
let spectatorBrowser = null;
let firstPage = null;
let secondPage = null;
let spectatorPage = null;
let roomCode = "";
const cdp = null; // Page helpers use each page's isolated DevTools connection.

try {
  await mkdir(options.artifactDir, { recursive: true });
  const [frontendHealth, duelHealth] = await Promise.all([
    fetch(new URL("/online.html", frontend)),
    fetch(new URL("/health", duelServer))
  ]);
  assert.equal(frontendHealth.status, 200, "Online page is not reachable");
  assert.equal(duelHealth.status, 200, "Duel server is not reachable");

  const [firstAccount, secondAccount, spectatorAccount] = await Promise.all([
    ensureAccount(duelServer.origin, FIRST_PLAYER.handle, FIRST_PLAYER.name),
    ensureAccount(secondDuelServer.origin, SECOND_PLAYER.handle, SECOND_PLAYER.name),
    ensureAccount(duelServer.origin, "browser_stage_watch", "公开观战测试")
  ]);
  firstBrowser = await startBrowser(browserBin, firstProfileDir, options.timeoutMs);
  secondBrowser = await startBrowser(browserBin, secondProfileDir, options.timeoutMs);
  spectatorBrowser = await startBrowser(browserBin, spectatorProfileDir, options.timeoutMs);
  const socketUrl = new URL(duelServer);
  socketUrl.protocol = socketUrl.protocol === "https:" ? "wss:" : "ws:";
  socketUrl.pathname = "/duel";
  const secondSocketUrl = new URL(secondDuelServer);
  secondSocketUrl.protocol = secondSocketUrl.protocol === "https:" ? "wss:" : "ws:";
  secondSocketUrl.pathname = "/duel";
  const firstUrl = new URL("/online.html", frontend);
  firstUrl.searchParams.set("duelServer", socketUrl.toString());
  firstUrl.searchParams.set("qa", "browser-action-stage-p1");
  const secondUrl = new URL("/online.html", secondFrontend);
  secondUrl.searchParams.set("duelServer", secondSocketUrl.toString());
  secondUrl.searchParams.set("qa", "browser-action-stage-p2");
  const spectatorUrl = new URL("/watch.html", frontend);
  spectatorUrl.searchParams.set("duelServer", socketUrl.toString());
  spectatorUrl.searchParams.set("qa", "browser-action-stage-spectator");
  firstPage = await createPage(firstBrowser, duelServer.origin, firstAccount.cookie, firstUrl.toString(), options.timeoutMs);
  secondPage = await createPage(secondBrowser, secondDuelServer.origin, secondAccount.cookie, secondUrl.toString(), options.timeoutMs);
  spectatorPage = await createPage(spectatorBrowser, duelServer.origin, spectatorAccount.cookie, spectatorUrl.toString(), options.timeoutMs);
  await Promise.all([
    waitForPage(cdp, firstPage, visibleExpression("#createRoom"), "1P lobby", options.timeoutMs),
    waitForPage(cdp, secondPage, visibleExpression("#joinRoom"), "2P lobby", options.timeoutMs),
    waitForPage(cdp, spectatorPage, visibleExpression("#watchJoinPanel"), "spectator lobby", options.timeoutMs)
  ]);
  await Promise.all([installStageObserver(cdp, firstPage), installStageObserver(cdp, secondPage)]);

  await click(cdp, firstPage, "#createRoom");
  roomCode = await waitForPage(cdp, firstPage, `(() => document.querySelector("#copyRoomCode")?.textContent?.trim() || "")()`, "room code", options.timeoutMs);
  await fill(cdp, secondPage, "#roomCodeInput", roomCode);
  await click(cdp, secondPage, "#joinRoom");
  await Promise.all([
    waitForPage(cdp, firstPage, visibleExpression("#readyButton"), "1P ready button", options.timeoutMs),
    waitForPage(cdp, secondPage, visibleExpression("#readyButton"), "2P ready button", options.timeoutMs)
  ]);
  await click(cdp, firstPage, "#spectatorConsent");
  await click(cdp, secondPage, "#spectatorConsent");
  await Promise.all([
    waitForPage(cdp, firstPage, textMatchExpression("#spectatorStatus", "双方均已同意"), "1P spectator consent", options.timeoutMs),
    waitForPage(cdp, secondPage, textMatchExpression("#spectatorStatus", "双方均已同意"), "2P spectator consent", options.timeoutMs)
  ]);
  if (!options.longChain) {
    await fill(cdp, spectatorPage, "#watchCode", roomCode);
    await click(cdp, spectatorPage, "#watchJoinSubmit");
    await Promise.all([
      waitForPage(cdp, spectatorPage, visibleExpression("#watchBoard"), "public spectator board", options.timeoutMs),
      waitForPage(cdp, firstPage, textMatchExpression("#onlineSpectatorCount", "观众 1"), "spectator count", options.timeoutMs)
    ]);
  }
  await click(cdp, firstPage, "#readyButton");
  await click(cdp, secondPage, "#readyButton");
  await Promise.all([
    waitForPage(cdp, firstPage, textMatchExpression("#hand .card", options.chainRhythm || options.longChain ? "断链裁决" : options.tributeChoices ? "坠星巨卫" : options.effectChoices ? "余烁归轨" : "双重召唤"), "1P fixed opening", options.timeoutMs),
    waitForPage(cdp, secondPage, textMatchExpression("#hand .card", options.chainRhythm || options.longChain ? "镜光反制" : "弱化力场"), "2P fixed opening", options.timeoutMs)
  ]);
  if (!options.longChain) {
    await waitForPage(cdp, spectatorPage, `(() => {
      const board = document.querySelector("#watchPlayers");
      return document.querySelectorAll("#watchPlayers .watch-player").length === 2
        && (board?.textContent || "").includes("手牌 5 张（隐藏）");
    })()`, "spectator hidden-hand board", options.timeoutMs);
  }

  if (options.selectionExpiry) {
    await exerciseSelectionExpiry(firstPage, secondPage, spectatorPage, options, roomCode);
  } else if (options.responseLoss) {
    await exerciseResponseLoss(firstPage, secondPage, spectatorPage, options, roomCode);
    if (options.responseLoss === 'ack') await exercisePendingRecovery(firstPage, secondPage, options, roomCode);
  } else if (options.chainRhythm) {
    await exerciseChainRhythm(firstPage, secondPage, spectatorPage, options, roomCode);
  } else if (options.longChain) {
    await exerciseLongChain(firstPage, secondPage, spectatorPage, options, roomCode);
  } else if (options.tributeChoices) {
    await exerciseTributeChoices(firstPage, secondPage, spectatorPage, options, roomCode);
  } else if (options.effectChoices) {
    await exerciseEffectChoices(firstPage, secondPage, spectatorPage, options, roomCode);
  } else {
  // Exercise the real responsive header and selection states before the duel sequence.
  await firstPage.cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  const mobileLayout = await waitForPage(cdp, firstPage, `(() => {
    const header = document.querySelector(".topbar").getBoundingClientRect();
    return header.height <= 120 && document.documentElement.scrollWidth <= innerWidth
      ? { width: innerWidth, headerHeight: header.height, fieldHeight: document.querySelector("#duelPanel").getBoundingClientRect().height } : null;
  })()`, "compact mobile header without overflow", options.timeoutMs);
  const handLayouts = { mobile: await checkHandLayout(cdp, firstPage) };
  const handNavigationChecks = { ownTurn: await exerciseHandNavigation(cdp, firstPage, options.timeoutMs, {
    selectLast: true, screenshotPath: path.join(options.artifactDir, `online-hand-navigation-${roomCode}.png`)
  }) };
  await secondPage.cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  handNavigationChecks.rivalTurn = await exerciseHandNavigation(cdp, secondPage, options.timeoutMs);
  await secondPage.cdp.send("Emulation.clearDeviceMetricsOverride");
  const openingHandIds = await evaluate(cdp, firstPage, `[...document.querySelectorAll('#hand .card')].map(card => card.dataset.cardUid)`);
  await click(cdp, firstPage, '#hand .card .card-detail-entry');
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open]'), "mobile hand details", options.timeoutMs);
  const inspectorLayouts = await checkInspectorLayouts(cdp, firstPage, options, roomCode, 'hand');
  await click(cdp, firstPage, '#inspectorClose');
  assert.deepEqual(await evaluate(cdp, firstPage, `[...document.querySelectorAll('#hand .card')].map(card => card.dataset.cardUid)`), openingHandIds, "Viewing details played a hand card");
  assert.equal(await evaluate(cdp, firstPage, visibleExpression("#viewerSeatLabel")), true, "Mobile layout hid the player's seat identity");
  await click(cdp, firstPage, "#onlineToolsToggle");
  await waitForPage(cdp, firstPage, visibleExpression("#soundBtn"), "mobile utility menu", options.timeoutMs);
  await click(cdp, firstPage, "#phaseLabel");
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector("#onlineTools").open`), false, "Utility menu did not dismiss on outside click");
  await click(cdp, firstPage, "#hand .card.action-ready");
  await waitForPage(cdp, firstPage, visibleExpression("#choiceConfirmBtn"), "mobile summon command", options.timeoutMs);
  handLayouts.mobileSelected = await checkHandLayout(cdp, firstPage);
  const ordinaryControls = await checkChoiceControls(cdp, firstPage, options.timeoutMs);
  await click(cdp, firstPage, '#hand .card.selected .card-detail-entry');
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open]'), "selected-card details without activation", options.timeoutMs);
  await click(cdp, firstPage, '#inspectorClose');
  assert.deepEqual(await evaluate(cdp, firstPage, `[...document.querySelectorAll('#hand .card')].map(card => card.dataset.cardUid)`), openingHandIds, "Selected-card detail click activated a card");
  assert.equal(await evaluate(cdp, firstPage, visibleExpression('#choiceConfirmBtn')), true, "Closing details lost the pending choice");
  await click(cdp, firstPage, '#hand .card.selected .card-name');
  await waitForPage(cdp, firstPage, `!document.querySelector('#endTurnButton').disabled`, 'hand input has settled after closing details', options.timeoutMs);
  assert.deepEqual(await evaluate(cdp, firstPage, `[...document.querySelectorAll('#hand .card')].map(card => card.dataset.cardUid)`), openingHandIds, 'A single click after viewing details must not play the selected card');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#choiceActions').hidden`), true, 'A single click after details should cancel the current selection');
  await click(cdp, firstPage, '#hand .card.action-ready');
  assert.equal(await evaluate(cdp, firstPage, visibleExpression('#choiceConfirmBtn')), true, 'Reselecting the same card after cancellation must not directly play it');
  const detailClickBoundary = true;
  await writeFile(path.join(options.artifactDir, `online-detail-click-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await firstPage.cdp.send("Emulation.setDeviceMetricsOverride", { width: 320, height: 720, deviceScaleFactor: 1, mobile: false });
  handLayouts.narrowSelected = await checkHandLayout(cdp, firstPage);
  await firstPage.cdp.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await click(cdp, firstPage, "#playerField .placement-candidate:nth-child(5)");
  await pressPageKey(firstPage, ' ', 'Space', 32);
  await pressPageKey(firstPage, ' ', 'Space', 32, { autoRepeat: true });
  assert.equal(await evaluate(cdp, firstPage, `document.activeElement.parentElement.id === 'playerField' && document.activeElement.dataset.index === '4'`), true, 'Selecting a summon destination lost its keyboard cursor');
  const selectionAppearance = await evaluate(cdp, firstPage, `(() => {
    const selected = document.querySelector("#playerField .online-placement-selected");
    const candidate = document.querySelector("#playerField .placement-candidate:not(.online-placement-selected)");
    return { selectedIndex: selected?.dataset.index, selectedColor: getComputedStyle(selected).borderColor,
      candidateColor: getComputedStyle(candidate).borderColor, label: getComputedStyle(selected, "::after").content };
  })()`);
  assert.equal(selectionAppearance.selectedIndex, "4", "Clicking the last mobile slot did not change the destination");
  assert.notEqual(selectionAppearance.selectedColor, selectionAppearance.candidateColor, "Selected slot is indistinguishable from other candidates");
  assert.match(selectionAppearance.label, /已选/);
  const mobileScreenshot = await firstPage.cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  await writeFile(path.join(options.artifactDir, `online-workspace-mobile-${roomCode}.png`), Buffer.from(mobileScreenshot.data, "base64"));
  await click(cdp, firstPage, "#choiceCancelBtn");
  await click(cdp, firstPage, "#logToggle");
  await waitForPage(cdp, firstPage, visibleExpression("#eventLog"), "mobile battle log", options.timeoutMs);
  await click(cdp, firstPage, "#eventLogClose");
  const landscapeHeader = await exerciseLandscapeHeader(firstPage, options, roomCode);
  await firstPage.cdp.send("Emulation.setDeviceMetricsOverride", { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, `document.querySelector(".topbar").getBoundingClientRect().height <= 60 && document.documentElement.scrollWidth <= innerWidth`, "compact landscape header without overflow", options.timeoutMs);
  handLayouts.landscape = await checkHandLayout(cdp, firstPage);
  await firstPage.cdp.send("Emulation.setDeviceMetricsOverride", { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, `innerWidth === 568 && innerHeight === 320`, "short landscape hand", options.timeoutMs);
  handLayouts.shortLandscape = await checkHandLayout(cdp, firstPage);
  const shortHandLayout = `(() => {
    const hand = document.querySelector('#hand');
    const frame = hand.getBoundingClientRect();
    const panel = document.querySelector('#handPanel').getBoundingClientRect();
    return { left: frame.left - panel.left, right: panel.right - frame.right, bottom: innerHeight - frame.bottom,
      overflowX: hand.scrollWidth - hand.clientWidth, overflowY: hand.scrollHeight - hand.clientHeight };
  })()`;
  const shortHandFits = await waitForPage(cdp, firstPage, `(() => {
    const layout = ${shortHandLayout};
    return layout.left >= -1 && layout.right >= -1 && layout.bottom >= -1 && layout.overflowX <= 1 && layout.overflowY <= 1
      ? layout : null;
  })()`, "the five opening hand rows fit inside the short landscape panel", options.timeoutMs).catch(async (error) => {
    throw new Error(`${error.message}: ${JSON.stringify(await evaluate(cdp, firstPage, shortHandLayout))}`, { cause: error });
  });
  handLayouts.shortLandscape.bounds = shortHandFits;
  await click(cdp, firstPage, '#handReadyJump');
  await waitForPage(cdp, firstPage, `document.activeElement.matches('#hand .action-ready') && document.querySelector('#choiceActions').hidden`, "short landscape jump focuses a playable card without selecting it", options.timeoutMs);
  await click(cdp, firstPage, '#hand > .card:last-child .card-detail-entry');
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open]'), "last short landscape hand row opens details", options.timeoutMs);
  await click(cdp, firstPage, '#inspectorClose');
  assert.deepEqual(await evaluate(cdp, firstPage, `[...document.querySelectorAll('#hand > .card')].map(card => card.dataset.cardUid)`), openingHandIds, "Short landscape navigation changed the opening hand");
  await click(cdp, firstPage, '#hand > .card.monster.action-ready');
  await waitForPage(cdp, firstPage, `(() => {
    const choice = document.querySelector('#choiceActions');
    return !choice.hidden && choice.getBoundingClientRect().right <= document.querySelector('#hand').getBoundingClientRect().left;
  })()`, "short landscape summon confirmation sits beside the hand", options.timeoutMs);
  await click(cdp, firstPage, '#playerField .placement-candidate:nth-child(5)');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#playerField .online-placement-selected')?.dataset.index`), "4");
  for (const [width, height] of [[320, 568], [568, 320]]) {
    await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await waitForPage(cdp, firstPage, `(() => {
      const slot = document.querySelector('#playerField .online-placement-selected');
      const confirm = document.querySelector('#choiceConfirmBtn');
      const box = confirm.getBoundingClientRect();
      return innerWidth === ${width} && innerHeight === ${height} && slot?.dataset.index === '4' && !confirm.disabled
        && box.bottom <= innerHeight && confirm.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
    })()`, 'rotation preserves the fifth summon destination and confirmation', options.timeoutMs);
  }
  handLayouts.shortLandscape.placementRestored = true;
  await click(cdp, firstPage, '#choiceCancelBtn');
  await firstPage.cdp.send("Emulation.clearDeviceMetricsOverride");
  await waitForPage(cdp, firstPage, `innerWidth > 1040 && document.querySelector(".topbar").getBoundingClientRect().height < 100`, "desktop layout restored", options.timeoutMs);
  handLayouts.desktop = await checkHandLayout(cdp, firstPage);
  await waitForPage(cdp, firstPage, `document.querySelector('#handNavigation').hidden`, "hand navigation hides when all cards fit", options.timeoutMs);
  await click(cdp, firstPage, "#hand .card.action-ready");
  await waitForPage(cdp, firstPage, visibleExpression("#choiceConfirmBtn"), "desktop summon command", options.timeoutMs);
  const workspaceScreenshot = await firstPage.cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  const workspaceScreenshotPath = path.join(options.artifactDir, `online-workspace-desktop-${roomCode}.png`);
  await writeFile(workspaceScreenshotPath, Buffer.from(workspaceScreenshot.data, "base64"));
  await click(cdp, firstPage, "#choiceCancelBtn");
  const keyboardHand = await exerciseHandKeyboard(cdp, firstPage, options, roomCode);

  await click(cdp, firstPage, '#hand .card[data-card-id="twin-summon"]');
  await click(cdp, firstPage, '#hand .card.selected .card-detail-entry');
  await waitForPage(cdp, firstPage, visibleExpression('#cardInspector[open]'), "selected spell details without activation", options.timeoutMs);
  await click(cdp, firstPage, '#inspectorClose');
  assert.deepEqual(await evaluate(cdp, firstPage, `[...document.querySelectorAll('#hand .card')].map(card => card.dataset.cardUid)`), openingHandIds, "Spell detail click activated the spell");
  await click(cdp, firstPage, '#choiceCancelBtn');
  await click(cdp, firstPage, '#hand .card[data-card-id="twin-summon"] .card-detail-entry');
  await pressPageKey(firstPage, 'Escape', 'Escape', 27);
  await pressPageKey(firstPage, 'Tab', 'Tab', 9, { modifiers: 8 });
  await pressPageKey(firstPage, 'Enter', 'Enter', 13);
  await pressPageKey(firstPage, 'Enter', 'Enter', 13);
  await waitForPage(cdp, firstPage, `!document.querySelector('#hand .card[data-card-id="twin-summon"]') && document.activeElement.matches('#hand > .card')`, 'keyboard confirmation plays once and advances the cursor', options.timeoutMs);
  keyboardHand.afterConfirmation = await evaluate(cdp, firstPage, `({ focusedCard: document.activeElement.dataset.cardId, handCount: document.querySelectorAll('#hand > .card').length })`);
  assert.equal(keyboardHand.afterConfirmation.handCount, openingHandIds.length - 1, 'Keyboard confirmation played more than one card');
  await waitForPage(cdp, firstPage, textMatchExpression("#actionStage", "双重召唤"), "spell action stage", options.timeoutMs);
  await waitForPage(cdp, firstPage, textMatchExpression("#hand .card.action-ready", "日冕骑士"), "solar knight action", options.timeoutMs);
  await doubleClickText(cdp, firstPage, "#hand .card.action-ready", "日冕骑士");
  await waitForPage(cdp, firstPage, `(window.__onlineStageHistory || []).some((entry) => entry.kind === "action" && entry.depth >= 1)`, "queued public action", options.timeoutMs);
  await waitForPage(cdp, firstPage, textMatchExpression("#actionStage", "怪兽召唤"), "queued summon stage", options.timeoutMs);
  await waitForPage(cdp, firstPage, visibleExpression("#playerField .slot[data-card-uid]"), "summoned attacker", options.timeoutMs);

  await doubleClickText(cdp, firstPage, "#hand .card.action-ready", "疾风术士");
  let pendingFeedback = null;
  if (options.pendingFeedback) {
    await waitForPage(cdp, firstPage, `document.querySelector('#handCommand').getAttribute('aria-busy') === 'true' && /正在提交召唤.*等待服务器确认/.test(document.querySelector('#duelHint').textContent)`, 'summon submission feedback', options.timeoutMs);
    assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#playerField .slot[data-card-uid]').length`), 1, 'Delayed summon changed the field before confirmation');
    await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await doubleClickText(cdp, firstPage, '#hand .card', '疾风术士');
    const mobile = await evaluate(cdp, firstPage, `(() => {
      const hint = document.querySelector('#duelHint'), rect = hint.getBoundingClientRect();
      return { text: hint.textContent, busy: document.querySelector('#handCommand').getAttribute('aria-busy'), visible: rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight, selected: document.querySelectorAll('#hand .card.selected').length };
    })()`);
    assert.match(mobile.text, /正在提交召唤.*等待服务器确认/);
    assert.equal(mobile.busy, 'true');
    assert.equal(mobile.visible, true, 'Mobile submission feedback is outside the viewport');
    assert.equal(mobile.selected, 0, 'Repeated pending clicks opened a new selection');
    mobile.guidance = await checkGuidanceLayout(cdp, firstPage);
    const screenshotPath = path.join(options.artifactDir, `online-pending-feedback-mobile-${roomCode}.png`);
    await writeFile(screenshotPath, Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
    await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
    pendingFeedback = { mobile, screenshotPath, repeatedClicksIgnored: true };
  }
  await waitForPage(cdp, firstPage, textMatchExpression('#hand .card[data-action-label="次数用完"]', "铁壁守卫"), "authoritative summon exhaustion reason", options.timeoutMs);
  if (options.pendingFeedback) {
    await waitForPage(cdp, firstPage, `document.querySelector('#handCommand').getAttribute('aria-busy') === 'false' && !/正在提交召唤/.test(document.querySelector('#duelHint').textContent)`, 'submission feedback cleared', options.timeoutMs);
    assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#playerField .slot[data-card-uid]').length`), 2, 'Repeated pending clicks submitted another summon');
    assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#hand .card[data-card-id="gale-mage"]').length`), 0);
    pendingFeedback.clearedAfterConfirmation = true;
  }
  await click(cdp, firstPage, '#hand .card[data-action-label="次数用完"]');
  await waitForPage(cdp, firstPage, textMatchExpression("#duelHint", "本回合召唤次数已用完"), "clicked unavailable-card explanation", options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector("#cardInspector").open`), false, "Unavailable-card click opened details instead of explaining the rule");
  await waitForPage(cdp, firstPage, `document.querySelector("#actionStage").hidden`, "clear unavailable-card explanation", options.timeoutMs);
  const feedbackScreenshot = await firstPage.cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  const handFeedbackPath = path.join(options.artifactDir, `online-hand-feedback-${roomCode}.png`);
  await writeFile(handFeedbackPath, Buffer.from(feedbackScreenshot.data, "base64"));

  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  const openingRevision = await evaluate(cdp, firstPage, `document.querySelector('#app').dataset.revision`);
  await doubleClick(cdp, firstPage, '#playerField .slot[data-index="0"]');
  const openingTurn = await evaluate(cdp, firstPage, `({
    phase: document.querySelector('#phaseLabel').textContent,
    label: document.querySelector('#battleButton').textContent,
    topDisabled: document.querySelector('#battleButton').disabled,
    monsterDisabled: document.querySelector('#fieldAttackBtn').disabled,
    previewClosed: document.querySelector('#choiceActions').hidden,
    hint: document.querySelector('#duelHint').textContent,
    revision: document.querySelector('#app').dataset.revision
  })`);
  assert.ok(openingTurn.topDisabled && openingTurn.monsterDisabled && openingTurn.previewClosed);
  assert.equal(openingTurn.phase, '主要阶段');
  assert.equal(openingTurn.label, '首回合禁攻');
  assert.match(openingTurn.hint, /先手首回合不能攻击/);
  assert.equal(openingTurn.revision, openingRevision, 'Opening double-click sent a phase or attack command');
  await writeFile(path.join(options.artifactDir, `online-opening-turn-mobile-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, firstPage, '#fieldCancelBtn');
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, 'innerWidth > 1040', 'opening-turn desktop restored', options.timeoutMs);

  // Verify real cards after summoning, including defense and narrow-screen stat legibility.
  const fieldCardLayout = {};
  const readFieldCards = () => evaluate(cdp, firstPage, `(() => ({
    width: innerWidth, scrollWidth: document.documentElement.scrollWidth,
    cards: [...document.querySelectorAll("#playerField .field-monster-card")].map(card => {
      const rect = card.getBoundingClientRect();
      const art = card.querySelector(".art").getBoundingClientRect();
      const head = card.querySelector('.card-head').getBoundingClientRect();
      return { name: card.querySelector(".card-name").textContent, defense: card.classList.contains("defense"),
        width: rect.width, height: rect.height, slotWidth: card.closest(".slot").getBoundingClientRect().width,
        artHeight: art.height, artWidth: art.width, artBelowName: art.top >= head.bottom - 1,
        nameSize: parseFloat(getComputedStyle(card.querySelector(".card-name")).fontSize),
        nameHeight: card.querySelector(".card-name").getBoundingClientRect().height,
        status: card.querySelector('.card-state-chip')?.textContent,
        statusHeight: card.querySelector('.card-state-chip')?.getBoundingClientRect().height || 0,
        faceTransform: getComputedStyle(card.querySelector(".field-card-face")).transform,
        statsTransform: getComputedStyle(card.querySelector(".stats")).transform,
        stats: [...card.querySelectorAll(".stat")].map(stat => {
          const box = stat.getBoundingClientRect();
          return { text: stat.textContent, width: stat.clientWidth, contentWidth: stat.scrollWidth,
            inside: box.left >= rect.left - 1 && box.right <= rect.right + 1 && box.top >= rect.top - 1 && box.bottom <= rect.bottom + 1 };
        }) };
    })
  }))()`);
  const assertFieldCards = (layout, { shortLandscape = false } = {}) => {
    assert.ok(layout.scrollWidth <= layout.width, `Field overflow at ${layout.width}px`);
    assert.equal(layout.cards.length, 2);
    for (const card of layout.cards) {
      assert.ok(card.artHeight >= 16, `${card.name} art collapsed at ${layout.width}px`);
      if (!shortLandscape) assert.ok(card.statusHeight >= 8, `${card.name} action state disappeared at ${layout.width}px`);
      assert.equal(card.faceTransform, "none", `${card.name} text rotated with defense art`);
      assert.equal(card.statsTransform, "none");
      assert.equal(card.stats.length, 2);
      for (const stat of card.stats) {
        assert.ok(stat.inside && stat.width > 0 && stat.contentWidth <= stat.width + 1, `${stat.text} clipped at ${layout.width}px`);
      }
      if (layout.width > 1040) {
        assert.ok(card.width >= Math.min(280, card.slotWidth * .8) - 1, `${card.name} shrank inside its desktop slot`);
        assert.ok(card.nameSize >= 11, `${card.name} desktop name is too small`);
        assert.ok(card.nameHeight >= 14, `${card.name} desktop name collapsed`);
        if (card.height >= 180 && card.width / card.height <= 1.7) {
          assert.ok(card.artWidth >= card.width * .85 && card.artBelowName, `${card.name} leaves a blank text column inside its tall card at ${layout.width}px`);
        }
      }
    }
  };
  await click(cdp, firstPage, '#playerField .slot[data-card-uid]');
  await click(cdp, firstPage, '#fieldModeBtn');
  await waitForPage(cdp, firstPage, visibleExpression('#playerField .field-monster-card.defense'), "upright defense card", options.timeoutMs);
  await waitForPage(cdp, firstPage, `document.querySelector("#actionStage").hidden`, "defense presentation completed", options.timeoutMs);
  await click(cdp, firstPage, '#playerField .slot[data-monster-state="defense"]');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#fieldAttackBtn').disabled`), true);
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#duelHint').textContent`), /守备表示不能攻击/);
  await click(cdp, firstPage, '#fieldCancelBtn');
  fieldCardLayout.desktop = await readFieldCards();
  assertFieldCards(fieldCardLayout.desktop);
  assert.equal(fieldCardLayout.desktop.cards[0].defense, true);
  const fieldScreenshotPath = path.join(options.artifactDir, `online-field-cards-${roomCode}.png`);
  await writeFile(fieldScreenshotPath, Buffer.from((await firstPage.cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true })).data, "base64"));
  for (const [width, height] of [[1920, 1080], [2560, 1440], [3840, 2160], [390, 844], [320, 720], [844, 390]]) {
    await firstPage.cdp.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await waitForPage(cdp, firstPage, `innerWidth === ${width}`, "field-card responsive viewport", options.timeoutMs);
    fieldCardLayout[width] = await readFieldCards();
    assertFieldCards(fieldCardLayout[width]);
    if (width <= 1040) handLayouts[width] = await checkHandLayout(cdp, firstPage);
    if (width === 390) {
      await writeFile(path.join(options.artifactDir, `online-field-cards-mobile-${roomCode}.png`), Buffer.from((await firstPage.cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true })).data, "base64"));
    }
  }
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, 'innerWidth === 568 && innerHeight === 320', 'short landscape field-card viewport', options.timeoutMs);
  await click(cdp, firstPage, '#playerField .slot[data-monster-state="defense"]');
  await waitForPage(cdp, firstPage, visibleExpression('#fieldActionBar'), 'selected defense card in short landscape', options.timeoutMs);
  fieldCardLayout.shortLandscape = await readFieldCards();
  assertFieldCards(fieldCardLayout.shortLandscape, { shortLandscape: true });
  assert.equal(fieldCardLayout.shortLandscape.cards[0].defense, true);
  await checkGuidanceLayout(cdp, firstPage);
  await writeFile(path.join(options.artifactDir, `online-field-cards-568x320-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, firstPage, '#fieldCancelBtn');
  await firstPage.cdp.send("Emulation.clearDeviceMetricsOverride");
  await waitForPage(cdp, firstPage, `innerWidth > 1040`, "field-card desktop viewport restored", options.timeoutMs);

  await endTurn(cdp, firstPage, options.timeoutMs);
  await waitForPage(cdp, secondPage, `document.querySelector("#turnLabel")?.textContent?.trim() === "你的回合"`, "2P turn", options.timeoutMs);
  handNavigationChecks.portraitTouch = await exercisePortraitHandTouch(cdp, secondPage, options.timeoutMs);
  handNavigationChecks.shortLandscape = await exerciseLandscapeHandNavigation(cdp, secondPage, options.timeoutMs);
  assert.equal(await evaluate(cdp, secondPage, `!document.querySelector('#battleButton').disabled`), true, 'The follower could not enter battle on their first turn');
  openingTurn.followerCanEnterBattle = true;
  const guidanceLayouts = await exerciseGuidanceLayouts(cdp, firstPage, options, roomCode);
  await waitForPage(cdp, firstPage, visibleExpression('#playerField .slot[data-monster-state="waiting"]'), "rival-turn monster waiting state", options.timeoutMs);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await click(cdp, firstPage, '#hand .card:last-child .card-detail-entry');
  const inspectorCloseOrigin = await evaluate(cdp, firstPage, `({ cardId: document.querySelector('#hand .card:last-child').dataset.cardUid, scrollLeft: document.querySelector('#hand').scrollLeft, revision: Number(document.querySelector('#app').dataset.revision) })`);
  await doubleClickText(cdp, secondPage, "#hand .card.action-ready", "弱化力场");
  await waitForPage(cdp, secondPage, visibleExpression("#playerTraps .trap-slot:not(.empty)"), "set weakening web", options.timeoutMs);
  await waitForPage(cdp, firstPage, `Number(document.querySelector('#app').dataset.revision) > ${inspectorCloseOrigin.revision}`, 'hand refreshed while details remain open', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#cardInspector').open`), true, 'Incoming action dismissed the card being read');
  for (const type of ['keyDown', 'keyUp']) await firstPage.cdp.send('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await waitForPage(cdp, firstPage, `!document.querySelector('#cardInspector').open && document.activeElement.matches('.card-detail-entry')`, 'Escape restores the refreshed hand entry', options.timeoutMs);
  const inspectorCloseFocus = { escape: await evaluate(cdp, firstPage, `({ cardId: document.activeElement.closest('.card').dataset.cardUid, scrollLeft: document.querySelector('#hand').scrollLeft })`) };
  assert.equal(inspectorCloseFocus.escape.cardId, inspectorCloseOrigin.cardId, 'Escape returned to another hand card');
  assert.ok(Math.abs(inspectorCloseFocus.escape.scrollLeft - inspectorCloseOrigin.scrollLeft) <= 1, 'Closing details moved the hand scroll position');
  await writeFile(path.join(options.artifactDir, `online-inspector-close-mobile-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, firstPage, '#hand .card:last-child .card-detail-entry');
  await endTurn(cdp, secondPage, options.timeoutMs);
  await waitForPage(cdp, firstPage, `document.querySelector("#turnLabel")?.textContent?.trim() === "你的回合"`, "1P attack turn", options.timeoutMs);
  await click(cdp, firstPage, '#inspectorClose');
  await waitForPage(cdp, firstPage, `document.activeElement.matches('.card-detail-entry')`, 'Close button restores the refreshed hand entry', options.timeoutMs);
  inspectorCloseFocus.button = await evaluate(cdp, firstPage, `({ cardId: document.activeElement.closest('.card').dataset.cardUid })`);
  assert.equal(inspectorCloseFocus.button.cardId, inspectorCloseOrigin.cardId, 'Turn change returned to another hand card');
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, 'innerWidth > 1040', 'inspector close desktop restored', options.timeoutMs);

  await click(cdp, firstPage, '#playerField .slot:has(.field-monster-card.defense)');
  await click(cdp, firstPage, '#fieldModeBtn');
  await waitForPage(cdp, firstPage, `!document.querySelector('#playerField .field-monster-card.defense')`, "defense card returned to attack", options.timeoutMs);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 2560, height: 1440, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, `innerWidth === 2560 && document.querySelector('#actionStage').hidden && document.querySelector('#phaseStage').hidden`, 'large portrait field card without transient stages', options.timeoutMs);
  const largeCardClip = await evaluate(cdp, firstPage, `(() => { const r = document.querySelector('#playerField .slot').getBoundingClientRect(); return { x: Math.max(0,r.x - 6), y: Math.max(0,r.y - 6), width: r.width + 12, height: r.height + 12, scale: 1 }; })()`);
  await writeFile(path.join(options.artifactDir, `online-field-card-large-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, clip: largeCardClip })).data, 'base64'));
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, 'innerWidth > 1040 && innerWidth < 1920', 'field-card desktop viewport restored after 4K check', options.timeoutMs);
  await waitForPage(cdp, firstPage, `(() => {
    const slot = document.querySelector('#playerField .slot[data-attack-state="ready"]');
    return slot && parseFloat(getComputedStyle(slot, "::before").height) < 32;
  })()`, "compact attack hint without covering card art", options.timeoutMs);
  const keyboardField = await exerciseFieldKeyboard(cdp, firstPage, options, roomCode);
  await click(cdp, firstPage, '#playerField .slot[data-attack-state="ready"]');
  await click(cdp, firstPage, '#fieldAttackBtn');
  await waitForPage(cdp, firstPage, visibleExpression('.online-attack-preview[data-preview-mode="direct"]'), "compact direct-attack decision", options.timeoutMs);
  assert.ok((await evaluate(cdp, firstPage, `document.querySelector('.online-attack-route').textContent`)).includes(SECOND_PLAYER.name));
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('.online-attack-outcome').textContent`), /预计造成 1700 伤害.*4000 → 2300/);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('.online-attack-details').open`), false);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#playerField .online-attack-source').length`), 1);
  const attackChoiceLayouts = {};
  for (const [width, height] of [[1440, 900], [390, 844], [320, 720], [320, 568], [844, 390], [568, 320]]) {
    const layoutKey = height === 568 ? '320x568' : String(width);
    const landscape = width > height && width <= 1040;
    await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    attackChoiceLayouts[layoutKey] = await waitForPage(cdp, firstPage, `(() => {
      if (innerWidth !== ${width} || innerHeight !== ${height}) return null;
      const panel = document.querySelector('#choiceActions').getBoundingClientRect();
      const confirm = document.querySelector('#choiceConfirmBtn').getBoundingClientRect();
      const preview = document.querySelector('#onlineBattlePreview').getBoundingClientRect();
      const hand = document.querySelector('#handPanel').getBoundingClientRect();
      const field = document.querySelector('#duelPanel').getBoundingClientRect();
      const besideField = panel.left >= field.right && panel.top >= hand.top && panel.right <= hand.right + 1 && panel.bottom <= hand.bottom + 1;
      return (${landscape} ? besideField : panel.height < 230) && panel.top >= 0 && panel.bottom <= innerHeight && confirm.bottom <= panel.bottom && confirm.top >= preview.bottom && document.documentElement.scrollWidth <= innerWidth
        ? { width: innerWidth, height: panel.height, confirmVisible: true, besideField } : null;
    })()`, 'compact attack decision and reachable confirmation', options.timeoutMs);
    attackChoiceLayouts[layoutKey].controls = await checkChoiceControls(cdp, firstPage, options.timeoutMs);
    if (width === 568) await writeFile(path.join(options.artifactDir, `online-attack-controls-landscape-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  }
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, `innerWidth > 1040`, 'attack decision desktop viewport restored', options.timeoutMs);
  await waitForPage(cdp, firstPage, `document.querySelector('#actionStage').hidden && document.querySelector('#phaseStage').hidden`, 'attack preview screenshot without transient presentations', options.timeoutMs);
  const attackChoicePath = path.join(options.artifactDir, `online-attack-choice-${roomCode}.png`);
  await writeFile(attackChoicePath, Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, firstPage, '.online-attack-details summary');
  await waitForPage(cdp, firstPage, `document.querySelector('.online-attack-details').open`, 'attack details expand after returning to desktop', options.timeoutMs);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, `(() => {
    const panel = document.querySelector('#choiceActions').getBoundingClientRect();
    const preview = document.querySelector('#onlineBattlePreview').getBoundingClientRect();
    const button = document.querySelector('#choiceConfirmBtn').getBoundingClientRect();
    return innerWidth === 844 && preview.top >= panel.top && preview.bottom <= button.top && button.bottom <= innerHeight;
  })()`, 'expanded attack detail scrolls inside landscape panel', options.timeoutMs);
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, `innerWidth > 1040`, 'expanded detail desktop viewport restored', options.timeoutMs);
  const attackReturnRevision = await evaluate(cdp, firstPage, `document.querySelector('#app').dataset.revision`);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#choiceCancelBtn').textContent`), '返回操作');
  await click(cdp, firstPage, '#choiceCancelBtn');
  const attackPreviewReturn = await evaluate(cdp, firstPage, `({ monster: document.querySelector('#fieldActionName').textContent,
    menuVisible: !document.querySelector('#fieldActionBar').hidden, previewHidden: document.querySelector('#choiceActions').hidden,
    focus: document.activeElement.id, ready: document.querySelector('#playerField .slot[data-index="0"]').dataset.attackState,
    revision: document.querySelector('#app').dataset.revision })`);
  assert.equal(attackPreviewReturn.monster, '日冕骑士');
  assert.ok(attackPreviewReturn.menuVisible && attackPreviewReturn.previewHidden);
  assert.equal(attackPreviewReturn.focus, 'fieldAttackBtn');
  assert.equal(attackPreviewReturn.ready, 'ready', 'Returning from preview consumed the attack');
  assert.equal(attackPreviewReturn.revision, attackReturnRevision, 'Returning from preview sent a server action');
  await writeFile(path.join(options.artifactDir, `online-attack-return-mobile-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#aiPanel').textContent`), /4000 \/ 4000/);
  assert.equal(await evaluate(cdp, firstPage, visibleExpression('.online-attack-source')), false, 'Cancel left an attack source highlighted');
  await click(cdp, firstPage, '#playerField .slot[data-index="1"]');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#fieldActionName').textContent`), '疾风术士', 'Switching attackers required another click');
  await click(cdp, firstPage, '#fieldAttackBtn');
  await pressPageKey(firstPage, 'Escape', 'Escape', 27);
  assert.equal(await evaluate(cdp, firstPage, `!document.querySelector('#fieldActionBar').hidden && document.querySelector('#fieldActionName').textContent === '疾风术士' && document.activeElement.id === 'fieldAttackBtn'`), true, 'Escape did not return to the attacker menu');
  await pressPageKey(firstPage, 'Escape', 'Escape', 27);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#fieldActionBar').hidden && document.querySelector('#choiceActions').hidden`), true, 'Second Escape did not clear the monster selection');
  attackPreviewReturn.switchedAttackerOnce = true;
  attackPreviewReturn.escapeReturnedThenCleared = true;
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, firstPage, 'innerWidth > 1040', 'attack return desktop restored', options.timeoutMs);
  await click(cdp, secondPage, '#logToggle');
  await click(cdp, secondPage, '#eventLog [data-public-report]');
  await waitForPage(cdp, secondPage, visibleExpression('.public-report[open]'), 'rival reading a report before response', options.timeoutMs);
  await click(cdp, firstPage, '#playerField .slot[data-index="0"]');
  await click(cdp, firstPage, '#fieldAttackBtn');
  await evaluate(cdp, firstPage, `document.querySelector('#choiceConfirmBtn').focus()`);
  assert.equal(await evaluate(cdp, firstPage, `document.activeElement.id`), 'choiceConfirmBtn');
  await pressPageKey(firstPage, 'Enter', 'Enter', 13);
  await waitForPage(cdp, firstPage, `(() => Boolean(document.querySelector(".online-response-attacker")) || (document.querySelector("#actionStage")?.innerText || "").includes("直接攻击"))()`, "declared attack presentation", options.timeoutMs);
  await waitForPage(cdp, secondPage, `(() => { const button = document.querySelector("#responseActivate"); return Boolean(button && !button.disabled && button.getClientRects().length); })()`, "trap activation", options.timeoutMs);
  assert.deepEqual(await evaluate(cdp, secondPage, `[...document.querySelectorAll('dialog[open]')].map(dialog => dialog.id || dialog.className)`), ['onlineResponse'], 'Response retained a stale report underneath');
  assert.equal(await evaluate(cdp, secondPage, `document.querySelector('#eventLog').hidden`), true, 'Response retained the old timeline');
  assert.equal(await evaluate(cdp, secondPage, `document.querySelector('#onlineResponse').contains(document.activeElement)`), true, 'Response focus remained in a closed browsing window');
  await secondPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  const responseScreenshotPath = path.join(options.artifactDir, `online-response-takeover-mobile-${roomCode}.png`);
  await writeFile(responseScreenshotPath, Buffer.from((await secondPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await secondPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  const responseTakeover = { closedReport: true, closedTimeline: true, focusEnteredResponse: true, responseScreenshotPath };
  const responseLayouts = await checkDialogLayouts(cdp, secondPage, '#onlineResponse', options, roomCode);
  const responseBackground = await checkBackgroundResponse(cdp, secondPage, firstPage, options.timeoutMs);

  // Refresh must preserve the authenticated seat and pending response, without replaying history or applying damage.
  await reloadPage(cdp, secondPage, options.timeoutMs);
  await waitForPage(cdp, secondPage, visibleExpression("#onlineResponse[open] #responseActivate"), "restored trap response after refresh", options.timeoutMs);
  assert.equal(await evaluate(cdp, secondPage, `document.querySelector("#accountName")?.textContent?.trim()`), `@${SECOND_PLAYER.handle}`);
  assert.equal(await evaluate(cdp, secondPage, `document.querySelector("#recoverySelfLp")?.textContent?.trim()`), "4000 LP");
  assert.equal(await evaluate(cdp, secondPage, visibleExpression("#actionStage")), false, "Refresh replayed an old public action");
  await installStageObserver(cdp, secondPage);
  await click(cdp, secondPage, "#responseActivate");

  try {
    await waitForPage(cdp, firstPage, `(window.__onlineStageHistory || []).some((entry) => entry.text.includes(${JSON.stringify(SECOND_PLAYER.name)}) && (entry.text.includes("直接攻击") || entry.text.includes("直接命中")))`, "direct-attack public target stage", options.timeoutMs);
  } catch (error) {
    const [history, currentStage, responseText] = await Promise.all([
      stageHistory(cdp, firstPage),
      evaluate(cdp, firstPage, `document.querySelector("#actionStage")?.innerText || ""`),
      evaluate(cdp, secondPage, `document.querySelector("#responsePanel")?.innerText || ""`)
    ]);
    console.error(`online-browser-smoke stage diagnostics: ${JSON.stringify({ history, currentStage, responseText })}`);
    throw error;
  }
  await waitForPage(cdp, firstPage, `(() => {
    const stages = [document.querySelector("#actionStage"), document.querySelector("#chainResolutionStage")];
    return stages.some((stage) => stage && !stage.hidden && stage.getClientRects().length && (stage.innerText || "").includes("1200"));
  })()`, "visible 1200-damage presentation", options.timeoutMs);
  await new Promise((resolve) => setTimeout(resolve, 1_100));
  const screenshot = await firstPage.cdp.send("Page.captureScreenshot", { format: "png", fromSurface: true });
  const screenshotPath = path.join(options.artifactDir, `online-action-stage-${roomCode}.png`);
  await writeFile(screenshotPath, Buffer.from(screenshot.data, "base64"));

  await Promise.all([
    waitForPage(cdp, firstPage, `document.querySelector("#aiPanel")?.textContent?.includes("2800 / 4000")`, "1P final rival LP", options.timeoutMs),
    waitForPage(cdp, secondPage, `document.querySelector("#playerPanel")?.textContent?.includes("2800 / 4000")`, "2P final LP", options.timeoutMs),
    waitForPage(cdp, firstPage, `document.querySelector("#eventLogList")?.textContent?.includes("1200 伤害")`, "exact battle receipt", options.timeoutMs),
    waitForPage(cdp, spectatorPage, `document.querySelector("#watchPlayers")?.textContent?.includes("2800 LP")`, "spectator final LP", options.timeoutMs)
  ]);
  await Promise.all([firstPage, secondPage].map(page => waitForPage(cdp, page, `document.querySelector('#duelHint').dataset.kind === 'battle-result' && document.querySelector('#duelHint').textContent.includes('1200')`, 'single-trap receipt follows playback', options.timeoutMs)));
  const battleHandoff = await waitForPage(cdp, firstPage, `(() => {
    const slot = document.activeElement;
    const next = slot.matches('#playerField .slot[data-attack-state="ready"]');
    return next && document.querySelector('#actionStage').hidden && document.querySelector('#chainResolutionStage').hidden
      && !document.querySelector('.life-delta') ? { next: slot.querySelector('.card-name').textContent, focusVisible: slot.matches(':focus-visible') } : null;
  })()`, 'keyboard focus moves to a ready attacker after playback', options.timeoutMs);
  assert.deepEqual(battleHandoff, { next: '疾风术士', focusVisible: true });
  await writeFile(path.join(options.artifactDir, `online-battle-handoff-${roomCode}.png`), Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await pressPageKey(firstPage, 'Enter', 'Enter', 13);
  assert.equal(await evaluate(cdp, firstPage, `!document.querySelector('#fieldActionBar').hidden && document.querySelector('#fieldActionName').textContent === '疾风术士' && document.querySelector('#choiceActions').hidden`), true, 'Selecting the focused monster started another attack');
  await pressPageKey(firstPage, 'Escape', 'Escape', 27);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 568, height: 320, deviceScaleFactor: 1, mobile: false });
  const vitalsAfterDamage = await checkLandscapeVitals(firstPage, 568, 320, ['2800 / 4000', '4000 / 4000'], options.timeoutMs);
  const openingVitals = landscapeHeader.layouts.find(layout => layout.width === 568).vitals;
  assert.deepEqual(vitalsAfterDamage.map(panel => panel.offset), openingVitals.map(panel => panel.offset), 'Damage moved the LP rows');
  const vitalsScreenshot = path.join(options.artifactDir, `online-landscape-vitals-${roomCode}.png`);
  await writeFile(vitalsScreenshot, Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  for (const page of [firstPage, secondPage]) {
    assert.equal(await evaluate(cdp, page, `window.__onlineRhythmHistory.some(beat => beat.hintKind === 'battle-result' && (beat.chain || beat.action || beat.damage))`), false, 'Single-trap receipt appeared during playback');
  }
  const [firstStages, secondStages, spectatorSummary] = await Promise.all([
    stageHistory(cdp, firstPage),
    stageHistory(cdp, secondPage),
    evaluate(cdp, spectatorPage, `(() => ({
      phase: document.querySelector("#watchPhase")?.textContent?.trim() || "",
      series: document.querySelector("#watchSeries")?.textContent?.trim() || "",
      players: document.querySelector("#watchPlayers")?.textContent?.replace(/\\s+/g, " ").trim() || ""
    }))()`)
  ]);
  assert.equal(await evaluate(cdp, secondPage, `document.querySelectorAll('dialog[open]').length === 0 && document.querySelector('#eventLog').hidden`), true, 'Resolving the response exposed an old browsing window');
  responseTakeover.resolutionReturnedToBoard = true;
  assert.ok(firstStages.some((entry) => entry.text.includes("双重召唤")), "Spell action stage was not recorded");
  assert.ok(firstStages.some((entry) => entry.text.includes("怪兽召唤")), "Queued summon stage was not recorded");
  assert.ok(firstStages.some((entry) => entry.depth >= 1), "Second action replaced the active public action instead of queuing");
  assert.ok([...firstStages, ...secondStages].some((entry) => entry.text.includes("1200")), "Delayed damage was not captured by a public presentation stage");

  await waitForPage(cdp, firstPage, `document.querySelector('#actionStage').hidden && document.querySelector('#chainResolutionStage').hidden`, "battle presentation finished", options.timeoutMs);
  await click(cdp, firstPage, '#playerField .slot[data-monster-state="spent"]');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#fieldAttackBtn').disabled`), true);
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#duelHint').textContent`), /本次攻击已使用/);
  await click(cdp, firstPage, '#fieldDetailBtn');
  await waitForPage(cdp, firstPage, textMatchExpression('#inspectorContent', '数值修正随怪兽离场重置'), "sourced monster effect lifetime", options.timeoutMs);
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#inspectorContent').textContent`), /弱化力场/);
  const monsterEffectsPath = path.join(options.artifactDir, `online-monster-effects-${roomCode}.png`);
  await writeFile(monsterEffectsPath, Buffer.from((await firstPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await click(cdp, firstPage, '#inspectorClose');
  await click(cdp, firstPage, '#fieldCancelBtn');

  // Spectator refresh rejoins the same public room, without occupying a player seat or duplicating its count.
  await reloadPage(cdp, spectatorPage, options.timeoutMs);
  await Promise.all([
    waitForPage(cdp, spectatorPage, textMatchExpression("#watchPlayers", "2800 LP"), "spectator refreshed public state", options.timeoutMs),
    waitForPage(cdp, firstPage, textMatchExpression("#onlineSpectatorCount", "观众 1"), "spectator count after refresh", options.timeoutMs)
  ]);
  assert.equal(await evaluate(cdp, spectatorPage, `new URL(location.href).searchParams.get("room")`), roomCode);
  assert.equal(await evaluate(cdp, spectatorPage, `document.querySelectorAll("#watchPlayers .watch-player").length`), 2);

  await click(cdp, firstPage, "#onlineToolsToggle");
  await click(cdp, firstPage, "#forfeitButton");
  await click(cdp, firstPage, "#forfeitCancel");
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector("#onlineForfeit").open`), false);
  assert.equal(await evaluate(cdp, firstPage, `document.body.dataset.onlineResult`), "none", "Canceling surrender ended the duel");
  await click(cdp, secondPage, '#logToggle');
  await waitForPage(cdp, secondPage, visibleExpression('#eventLog'), 'rival timeline before the duel ends', options.timeoutMs);
  await click(cdp, secondPage, '#hand .card .card-detail-entry');
  await waitForPage(cdp, secondPage, visibleExpression('#cardInspector[open]'), 'rival reads details before the duel ends', options.timeoutMs);
  await click(cdp, firstPage, "#onlineToolsToggle");
  await click(cdp, firstPage, "#forfeitButton");
  await click(cdp, firstPage, "#forfeitConfirm");
  await Promise.all([
    waitForPage(cdp, firstPage, visibleExpression("#onlineResult[open]"), "1P result", options.timeoutMs),
    waitForPage(cdp, secondPage, visibleExpression("#onlineResult[open]"), "2P result", options.timeoutMs),
    waitForPage(cdp, spectatorPage, textMatchExpression("#watchPhase", `${SECOND_PLAYER.name}获胜`), "spectator result", options.timeoutMs)
  ]);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector("#resultSeriesScore")?.textContent?.trim()`), "0 : 1");
  assert.equal(await evaluate(cdp, secondPage, `document.querySelector("#resultSeriesScore")?.textContent?.trim()`), "1 : 0");
  assert.deepEqual(await evaluate(cdp, secondPage, `[...document.querySelectorAll('dialog[open]')].map(dialog => dialog.id || dialog.className)`), ['onlineResult'], 'Automatic result left an old browsing dialog underneath');
  assert.equal(await evaluate(cdp, firstPage, `document.activeElement.id`), 'resultRematch', 'Result should focus its primary action');
  const resultKeyboardOrder = [];
  for (const expected of ['resultReview', 'report', 'resultLobby']) {
    await firstPage.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    await firstPage.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    const focused = await evaluate(cdp, firstPage, `document.activeElement.id || (document.activeElement.matches('[data-public-report]') ? 'report' : '')`);
    assert.equal(focused, expected, 'Result keyboard order differs from visual action order');
    resultKeyboardOrder.push(focused);
  }
  for (const expected of ['report', 'resultReview', 'resultRematch']) {
    await firstPage.cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
    await firstPage.cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
    assert.equal(await evaluate(cdp, firstPage, `document.activeElement.id || (document.activeElement.matches('[data-public-report]') ? 'report' : '')`), expected, 'Result reverse keyboard order differs from visual action order');
  }
  assert.equal(await evaluate(cdp, secondPage, `document.querySelector('#eventLog').hidden`), true, 'Automatic result retained the timeline over the final board');
  await click(cdp, secondPage, '#resultReview');
  assert.equal(await evaluate(cdp, secondPage, `document.querySelectorAll('dialog[open]').length`), 0, 'Reviewing the final board exposed stale details');
  assert.equal(await evaluate(cdp, secondPage, `document.activeElement.id`), 'resultReopenButton');
  await secondPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, secondPage, visibleExpression('#resultReopenButton'), 'mobile final board remains accessible', options.timeoutMs);
  const reviewScreenshotPath = path.join(options.artifactDir, `online-result-review-mobile-${roomCode}.png`);
  await writeFile(reviewScreenshotPath, Buffer.from((await secondPage.cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true })).data, 'base64'));
  await secondPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await click(cdp, secondPage, '#resultReopenButton');
  await click(cdp, secondPage, '#onlineResult [data-public-report]');
  await waitForPage(cdp, secondPage, visibleExpression('.public-report[open]'), 'intentional report from result', options.timeoutMs);
  await click(cdp, secondPage, '.public-report [data-close]');
  await waitForPage(cdp, secondPage, visibleExpression('#onlineResult[open]'), 'closing report returns to result', options.timeoutMs);
  assert.equal(await evaluate(cdp, secondPage, `document.activeElement.matches('#onlineResult [data-public-report]')`), true, 'Report close lost its result-page entry point');
  const resultTakeover = { closedStaleDetails: true, closedTimeline: true, reviewBoardUnobstructed: true, intentionalReportReturned: true, resultKeyboardOrder, reviewScreenshotPath };
  const resultLayouts = await checkDialogLayouts(cdp, firstPage, '#onlineResult', options, roomCode);
  await click(cdp, secondPage, "#resultRematch");
  await waitForPage(cdp, firstPage, textMatchExpression("#resultRematch", "接受再战"), "rival rematch invitation", options.timeoutMs);
  await reloadPage(cdp, secondPage, options.timeoutMs);
  await waitForPage(cdp, secondPage, visibleExpression("#onlineResult[open]"), "result restored after refresh", options.timeoutMs);
  assert.equal(await evaluate(cdp, secondPage, `document.querySelector("#resultRematch")?.disabled`), true, "Refresh lost an accepted rematch");
  assert.equal(await evaluate(cdp, secondPage, `document.activeElement.id`), 'resultReview', 'Restoring an accepted rematch should focus the available review action');
  assert.match(await evaluate(cdp, secondPage, `document.querySelector("#resultRematchStatus")?.textContent || ""`), /你已接受再战/);
  await click(cdp, firstPage, "#resultRematch");
  await Promise.all([
    waitForPage(cdp, secondPage, `document.querySelector("#turnLabel")?.textContent?.trim() === "你的回合" && document.querySelector("#viewerSeatLabel")?.textContent?.includes("第 2 局")`, "2P rematch first turn", options.timeoutMs),
    waitForPage(cdp, firstPage, `document.querySelector("#onlineResult")?.open === false && document.querySelector("#viewerSeatLabel")?.textContent?.includes("第 2 局")`, "1P rematch board", options.timeoutMs),
    waitForPage(cdp, spectatorPage, textMatchExpression("#watchSeries", "第 2 局"), "spectator rematch", options.timeoutMs)
  ]);
  await waitForPage(cdp, secondPage, textMatchExpression("#hand .card.action-ready", "铁壁守卫"), "2P rematch summon highlight", options.timeoutMs);
  await doubleClickText(cdp, secondPage, "#hand .card.action-ready", "铁壁守卫");
  await Promise.all([
    waitForPage(cdp, secondPage, textMatchExpression("#playerField", "铁壁守卫"), "2P double-click summon", options.timeoutMs),
    waitForPage(cdp, firstPage, textMatchExpression("#aiField", "铁壁守卫"), "1P sees 2P summon", options.timeoutMs),
    waitForPage(cdp, spectatorPage, textMatchExpression('#watchPlayers [data-seat="p2"]', "铁壁守卫"), "spectator sees 2P summon", options.timeoutMs)
  ]);
  await waitForPage(cdp, secondPage, `document.querySelector('#actionStage').hidden`, 'rematch summon presentation completed', options.timeoutMs);
  await endTurn(cdp, secondPage, options.timeoutMs);
  await waitForPage(cdp, firstPage, textMatchExpression('#hand .card.action-ready', '日冕骑士'), 'rematch 1P summon available', options.timeoutMs);
  await doubleClickText(cdp, firstPage, '#hand .card.action-ready', '日冕骑士');
  await waitForPage(cdp, firstPage, `document.querySelector('#actionStage').hidden`, 'rematch attacker presentation completed', options.timeoutMs);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
  await waitForPage(cdp, firstPage, `innerWidth === 844`, 'landscape slot shortcut viewport', options.timeoutMs);
  await click(cdp, firstPage, '#playerField .slot[data-attack-state="ready"]');
  await click(cdp, firstPage, '#fieldAttackBtn');
  await waitForPage(cdp, firstPage, textMatchExpression('.online-attack-route', '铁壁守卫'), 'unique monster target preselected', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#fieldTargets').hidden`), true, 'Unique target rendered a redundant candidate list');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#choiceConfirmBtn').disabled`), false);
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('.online-attack-outcome').textContent`), /预计造成 800 伤害.*4000 → 3200/);
  const attackTargetId = await evaluate(cdp, firstPage, `document.querySelector('#aiField .target-selected')?.dataset.cardUid`);
  assert.ok(attackTargetId, 'Unique attack has no selected field target');
  for (const [width, height] of [[320, 568], [568, 320]]) {
    await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await waitForPage(cdp, firstPage, `(() => {
      if (innerWidth !== ${width} || innerHeight !== ${height}) return false;
      const confirm = document.querySelector('#choiceConfirmBtn');
      const slot = document.querySelector('#aiField .target-selected');
      return slot?.dataset.cardUid === ${JSON.stringify(attackTargetId)} && !confirm.disabled && [slot, confirm].every(element => {
        const box = element.getBoundingClientRect();
        return element.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2));
      });
    })()`, 'rotation preserves the attack target and keeps it clickable', options.timeoutMs);
  }
  attackChoiceLayouts[568].targetRestored = true;
  await click(cdp, firstPage, '#aiField .slot.attack-target');
  await pressPageKey(firstPage, 'Enter', 'Enter', 13);
  await pressPageKey(firstPage, 'Enter', 'Enter', 13, { autoRepeat: true });
  assert.equal(await evaluate(cdp, firstPage, `document.activeElement.parentElement.id === 'aiField' && document.activeElement.getAttribute('aria-pressed') === 'true'`), true, 'Selecting an attack target lost its keyboard cursor');
  keyboardField.targetPreservedFocus = true;
  await click(cdp, firstPage, '#choiceCancelBtn');
  assert.equal(await evaluate(cdp, firstPage, `!document.querySelector('#fieldActionBar').hidden && document.querySelector('#fieldActionName').textContent === '日冕骑士'`), true, 'Unique-target preview lost its attacker on return');
  assert.match(await evaluate(cdp, firstPage, `document.querySelector('#aiPanel').textContent`), /4000 \/ 4000/);
  await firstPage.cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: false });
  // The explicit button opens a preview; double-click intentionally executes the sole legal attack.
  await doubleClick(cdp, firstPage, '#playerField .slot[data-attack-state="ready"]');
  await waitForPage(cdp, firstPage, textMatchExpression('#aiPanel', '3200 / 4000'), 'landscape unique-target quick attack deals damage once', options.timeoutMs);
  await waitForPage(cdp, firstPage, `(window.__onlineRhythmHistory || []).some((entry) => entry.damage === '-800')`, 'damage caption follows attack impact', options.timeoutMs);
  await waitForPage(cdp, firstPage, `document.querySelector('#duelHint').dataset.kind === 'battle-result' && document.querySelector('#duelHint').textContent.includes('800')`, 'direct battle receipt follows damage', options.timeoutMs);
  const rhythm = await evaluate(cdp, firstPage, `(window.__onlineRhythmHistory || []).map(({ key, ...entry }) => entry)`);
  assert.ok(rhythm.some((entry) => entry.phase), 'No phase presentation was observed');
  assert.ok(rhythm.some((entry) => entry.epic > 0), 'Key attack lost its impact caption');
  assert.ok(rhythm.every((entry) => !entry.phase || (!entry.action && !entry.epic && !entry.damage)), 'Phase and action effects overlapped');
  assert.ok(rhythm.every((entry) => !entry.damage || !entry.epic), 'Damage caption overlapped the attack caption');
  assert.ok(rhythm.filter(entry => entry.hintKind === 'battle-result').every(entry => !entry.chain && !entry.action && !entry.damage), 'Direct battle receipt appeared during playback');
  assert.ok(rhythm.every((entry) => !['魔法发动', '怪兽召唤', '后场盖放', '转为守备', '转为攻击'].includes(entry.title) || !entry.epic), 'Ordinary action repeated a central caption');
  assert.equal(await evaluate(cdp, firstPage, `document.querySelectorAll('#aiField .slot[data-card-uid]').length`), 0);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#playerField .slot[data-card-uid]').dataset.monsterState`), 'spent');
  await firstPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await click(cdp, spectatorPage, '[data-public-report]');
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-status]', '第 2 局'), 'current public history', options.timeoutMs);
  await evaluate(cdp, spectatorPage, `(() => { const select = document.querySelector('.public-report [data-game]'); select.value = '1'; select.dispatchEvent(new Event('change', {bubbles: true})); })()`);
  await waitForPage(cdp, spectatorPage, textMatchExpression('.public-report [data-status]', '已结束'), 'previous duel public history', options.timeoutMs);
  assert.match(await evaluate(cdp, spectatorPage, `document.querySelector('.public-report [data-entries] li').textContent`), /本局开始/);
  const publicReportLayouts = [];
  for (const [width, height] of [[1440, 900], [390, 844], [320, 720], [844, 390]]) {
    await spectatorPage.cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await waitForPage(cdp, spectatorPage, `innerWidth === ${width}`, 'public report viewport', options.timeoutMs);
    const layout = await evaluate(cdp, spectatorPage, `(() => { const dialog = document.querySelector('.public-report'); return { width: innerWidth, height: innerHeight,
      listHeight: dialog.querySelector('ol').clientHeight,
      fits: [...dialog.querySelectorAll('button,select')].every(element => { const r = element.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && r.height >= 44; }) }; })()`);
    assert.ok(layout.fits && layout.listHeight > 60, `Public report controls overflow: ${JSON.stringify(layout)}`);
    publicReportLayouts.push(layout);
  }
  await spectatorPage.cdp.send('Emulation.clearDeviceMetricsOverride');
  await waitForPage(cdp, spectatorPage, `innerWidth > 1040`, 'public report desktop viewport restored', options.timeoutMs);
  await click(cdp, spectatorPage, '.public-report [data-close]');
  await waitForPage(cdp, spectatorPage, `!document.querySelector('.public-report').open`, 'public report closed before leaving spectator', options.timeoutMs);
  const beforeResume = await evaluate(cdp, firstPage, `document.querySelector('#connectionStatus').textContent`);
  const beforeResumeLp = await evaluate(cdp, firstPage, `document.querySelector('#aiPanel').textContent`);
  await firstPage.cdp.send('Page.setWebLifecycleState', { state: 'frozen' });
  await firstPage.cdp.send('Page.setWebLifecycleState', { state: 'active' });
  await firstPage.cdp.send('Page.bringToFront');
  await waitForPage(cdp, firstPage, `document.body.dataset.onlineConnection === 'connected' && /已同步最新战况|连接已恢复/.test(document.querySelector('#connectionStatus').textContent)`, 'foreground reconciles after browser freeze', options.timeoutMs);
  assert.equal(await evaluate(cdp, firstPage, `document.querySelector('#aiPanel').textContent`), beforeResumeLp);
  assert.equal(await evaluate(cdp, firstPage, `!document.querySelector('#actionStage').hidden`), false, 'Foreground replayed historical action');
  await click(cdp, spectatorPage, "#watchLeave");
  await waitForPage(cdp, firstPage, textMatchExpression("#onlineSpectatorCount", "观众 0"), "spectator left count", options.timeoutMs);
  assert.equal(await evaluate(cdp, spectatorPage, visibleExpression("#watchBoard")), false, "Leaving spectator retained the public board");
  const lifecycle = { refreshedPendingResponse: true, refreshedSpectator: true, restoredRematchAcceptance: true, secondPlayerSummoned: true, spectatorLeft: true, openingTurn, battleHandoff, keyboardField, attackPreviewReturn, inspectorCloseFocus, guidanceLayouts, publicReportLayouts, responseLayouts, responseTakeover, responseBackground, resultLayouts, resultTakeover, landscapeHeader, vitalsAfterDamage, vitalsScreenshot, browserFreezeResumed: true, beforeResume };
  const reportPath = path.join(options.artifactDir, `online-action-stage-${roomCode}.json`);
  await writeFile(reportPath, `${JSON.stringify({ roomCode, screenshotPath, workspaceScreenshotPath, handFeedbackPath, pendingFeedback, fieldScreenshotPath, fieldCardLayout, handLayouts, inspectorLayouts, detailClickBoundary, ordinaryControls, handNavigationChecks, keyboardHand, monsterEffectsPath, attackChoicePath, attackChoiceLayouts, mobileLayout, selectionAppearance, firstStages, secondStages, rhythm, spectatorSummary, lifecycle }, null, 2)}\n`, "utf8");
  console.log(`online-browser-smoke passed (${roomCode}, consent spectator, queued action stage, refreshed trap response, 1200 damage, refreshed rematch, 2P summon)`);
  console.log(`screenshot: ${screenshotPath}`);
  console.log(`stage report: ${reportPath}`);
  }
} catch (error) {
  if (process.env.GITHUB_ACTIONS) {
    const message = String(error.message || error).split("\n")[0].slice(0, 2000).replaceAll("%", "%25").replaceAll("\r", "%0D");
    console.error(`::error title=Online browser smoke failure::${message}`);
  }
  try {
    const reportPath = await saveFailureArtifacts({
      artifactDir: options.artifactDir,
      error,
      roomCode,
      pages: [["p1", firstPage], ["p2", secondPage], ["spectator", spectatorPage]],
      cdp
    });
    console.error(`online-browser-smoke failure report: ${reportPath}`);
  } catch (artifactError) {
    console.error(`Unable to save online browser failure artifacts: ${artifactError.message}`);
  }
  throw error;
} finally {
  firstPage?.cdp.close();
  secondPage?.cdp.close();
  spectatorPage?.cdp.close();
  if (firstBrowser?.child && firstBrowser.child.exitCode == null) firstBrowser.child.kill();
  if (secondBrowser?.child && secondBrowser.child.exitCode == null) secondBrowser.child.kill();
  if (spectatorBrowser?.child && spectatorBrowser.child.exitCode == null) spectatorBrowser.child.kill();
  await Promise.all([
    removeBrowserProfileDir(firstProfileDir).catch(() => {}),
    removeBrowserProfileDir(secondProfileDir).catch(() => {}),
    removeBrowserProfileDir(spectatorProfileDir).catch(() => {})
  ]);
}
