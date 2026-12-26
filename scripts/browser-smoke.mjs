import { existsSync } from "node:fs";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { removeBrowserProfileDir } from "./browser-smoke-cleanup.mjs";

const DEFAULT_BASE_URL = "http://127.0.0.1:5177";
const DEFAULT_SMOKE_VIEWPORT = { width: 1280, height: 820 };
const DEFAULT_VIRTUAL_TIME_BUDGET_MS = 60000;
const SMOKE_VIRTUAL_BUDGETS = {
  "trio-gauntlet-demo": 240000,
  "trio-ascension-attack-opening": 240000,
  "trio-ascension-hold-opening": 240000,
  "trio-ascension-attack-rebuild": 360000,
  "trio-ascension-hold-rebuild": 360000,
  "trio-ascension-attack-late": 580000,
  "trio-ascension-hold-late": 580000
};
const SMOKE_VIEWPORTS = {
  "spectator-layout-desktop": { width: 1920, height: 1080 },
  "spectator-layout-mobile": { width: 390, height: 844 },
  "spectator-layout-narrow": { width: 320, height: 720 },
  "spectator-layout-landscape": { width: 866, height: 488 },
  "custom-deck-editor-basic": { width: 390, height: 844 },
  "custom-deck-editor-desktop": { width: 1920, height: 1080 },
  "duel-layout-density-basic": { width: 1280, height: 720 },
  "trio-phase-transition-basic": { width: 1700, height: 1000 },
  "responsive-workbench-wide-basic": { width: 1700, height: 1000 },
  "responsive-workbench-4k-basic": { width: 3840, height: 2160 },
  "mobile-hand-choice-fit-basic": { width: 390, height: 844 },
  "portrait-chain-resolution-review": { width: 342, height: 666 },
  "short-desktop-ai-card-reveal-queue": { width: 1150, height: 716 },
  "objective-hierarchy-mobile-basic": { width: 390, height: 844 },
  "campaign-objective-tracker-basic": { width: 768, height: 1024 },
  "pre-duel-deck-scroll-preview": { width: 390, height: 844 },
  "card-detail-viewer": { width: 390, height: 844 },
  "hand-reorder-basic": { width: 390, height: 844 },
  // Headless Chrome applies --window-size to the outer window on Windows; this yields an 844x390 content viewport.
  "landscape-hand-choice-fit-basic": { width: 866, height: 488 },
  "short-landscape-target-picker-basic": { width: 590, height: 394 },
  "short-landscape-tribute-basic": { width: 590, height: 394 },
  "short-landscape-fusion-materials-basic": { width: 590, height: 394 },
  "short-landscape-fusion-result-basic": { width: 590, height: 394 },
  "short-landscape-attack-preview-basic": { width: 590, height: 394 },
  "short-landscape-workspace-basic": { width: 502, height: 418 },
  "short-landscape-direct-attack-basic": { width: 590, height: 394 },
  "short-landscape-trap-decline-basic": { width: 590, height: 394 },
  "short-landscape-trap-resolution-basic": { width: 590, height: 394 },
  "short-landscape-turn-handoff-basic": { width: 590, height: 394 },
  "fusion-occlusion-desktop": { width: 1280, height: 720 },
  "fusion-occlusion-tablet": { width: 768, height: 1024 },
  "fusion-occlusion-landscape": { width: 1024, height: 600 },
  "fusion-occlusion-mobile": { width: 390, height: 844 }
};
const DEFAULT_SMOKES = [
  "spectator-layout-desktop",
  "spectator-layout-mobile",
  "spectator-layout-narrow",
  "spectator-layout-landscape",
  "custom-deck-editor-basic",
  "custom-deck-editor-desktop",
  "game-over-event",
  "post-duel-log-review",
  "mode-auto-end",
  "turn-handoff-basic",
  "short-landscape-turn-handoff-basic",
  "battle-trap",
  "basic-expansion",
  "chain-trap-choice",
  "chain-resolution-review",
  "portrait-chain-resolution-review",
  "pause-detail",
  "ai-card-reveal-queue",
  "short-desktop-ai-card-reveal-queue",
  "combo-spell",
  "equipment-spell",
  "effect-marker-stacking-basic",
  "support-target-readability-basic",
  "short-landscape-target-picker-basic",
  "short-landscape-tribute-basic",
  "short-landscape-fusion-materials-basic",
  "short-landscape-fusion-result-basic",
  "short-landscape-attack-preview-basic",
  "short-landscape-workspace-basic",
  "short-landscape-direct-attack-basic",
  "short-landscape-trap-decline-basic",
  "short-landscape-trap-resolution-basic",
  "ai-fusion-planning-basic",
  "fusion-occlusion-desktop",
  "fusion-occlusion-tablet",
  "fusion-occlusion-landscape",
  "fusion-occlusion-mobile",
  "trio-omega-story-demo",
  "trio-omega-vow-demo",
  "finale-sunflare-target-lock-basic",
  "sunflare-target-choice-basic",
  "sunflare-hidden-target-readability-basic",
  "sunflare-target-timeout-recovery-basic",
  "trio-staged-tribute-planning-basic",
  "trio-live-turn-replanning-basic",
  "trio-omega-ascension-opening-basic",
  "trio-star-rebuild-hold",
  "trio-star-rebuild-cut",
  "trio-star-pressured-rebuild",
  "trio-phase-transition-basic",
  "trio-adaptive-counter-basic",
  "trio-backrow-counter-basic",
  "trio-rush-finale-basic",
  "trio-omega-finale-demo",
  "trio-omega-finale-rush",
  "pre-duel-deck-preview",
  "settings-menu-basic",
  "responsive-workbench-wide-basic",
  "responsive-workbench-4k-basic",
  "campaign-hub-basic",
  "campaign-objective-tracker-basic",
  "campaign-reward-unlock-basic",
  "card-detail-viewer",
  "hand-reorder-basic",
  "trio-gauntlet-preview-basic",
  "trio-gauntlet-demo",
  "trio-omega-challenge",
  "trio-omega-full-duel",
  "trio-omega-autopilot-fails",
  "trio-omega-happy-clicker-fails",
  "protagonist-comeback-autopilot-fails",
  "trio-tribute-summon"
];

function browserCandidates() {
  const candidates = [];
  if (process.env.BROWSER_BIN) candidates.push(process.env.BROWSER_BIN);
  if (process.platform === "win32") {
    candidates.push(
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"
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
  for (const candidate of browserCandidates()) {
    if (!candidate.includes(path.sep) || existsSync(candidate)) return candidate;
  }
  throw new Error("No Chrome/Edge browser found. Set BROWSER_BIN to a Chromium-compatible executable.");
}

function parseArgs(argv) {
  const smokes = [];
  let baseUrl = process.env.SMOKE_BASE_URL || DEFAULT_BASE_URL;
  let timeoutMs = Number(process.env.SMOKE_TIMEOUT_MS) || undefined;
  let seed = "";
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--base-url") {
      baseUrl = argv[index + 1] || baseUrl;
      index += 1;
    } else if (arg === "--timeout-ms") {
      timeoutMs = Number(argv[index + 1]) || timeoutMs;
      index += 1;
    } else if (arg === "--seed") {
      seed = argv[index + 1] || "";
      index += 1;
    } else {
      smokes.push(arg);
    }
  }
  return { baseUrl, timeoutMs, seed, smokes: smokes.length ? smokes : DEFAULT_SMOKES };
}

async function assertServerReachable(baseUrl) {
  try {
    const response = await fetch(baseUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
  } catch (error) {
    throw new Error(`Dev server is not reachable at ${baseUrl}. Start it with npm run serve. ${error.message}`);
  }
}

function runBrowser({ browserBin, profileDir, url, timeoutMs, viewport = null, virtualTimeBudgetMs = DEFAULT_VIRTUAL_TIME_BUDGET_MS }) {
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--mute-audio",
    `--user-data-dir=${profileDir}`,
    "--run-all-compositor-stages-before-draw",
    `--virtual-time-budget=${virtualTimeBudgetMs}`,
    "--dump-dom",
    url
  ];
  if (viewport) {
    args.splice(3, 0, `--window-size=${viewport.width},${viewport.height}`);
  }
  return new Promise((resolve, reject) => {
    const child = spawn(browserBin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(Object.assign(new Error(`Browser smoke timed out after ${timeoutMs}ms: ${url}`), { browserResult: { stdout, stderr } }));
    }, timeoutMs);
    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(Object.assign(error, { browserResult: { stdout, stderr } }));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

function smokeStatusFromDom(html) {
  const status = html.match(/data-smoke-status="([^"]+)"/)?.[1] || "";
  const detail = html.match(/data-smoke-detail="([^"]*)"/)?.[1] || "";
  return { status, detail };
}

function browserProfileRoots() {
  return [
    path.join(process.cwd(), ".tmp"),
    path.join(tmpdir(), "star-card-duel-browser-smoke")
  ];
}

async function createBrowserProfileDir() {
  const errors = [];
  for (const root of browserProfileRoots()) {
    try {
      await mkdir(root, { recursive: true });
      return await mkdtemp(path.join(root, "browser-smoke-profile-"));
    } catch (error) {
      errors.push(`${root}: ${error.message}`);
    }
  }
  throw new Error(`Unable to create browser smoke profile directory. ${errors.join(" | ")}`);
}

async function runSmoke({ smoke, baseUrl, timeoutMs = smoke === "trio-gauntlet-demo" ? 90000 : 45000, browserBin, seed = "" }) {
  const profileDir = await createBrowserProfileDir();
  const page = smoke.startsWith("spectator-layout-") ? "/watch.html" : "/";
  const url = `${baseUrl}${page}?test=1&smoke=${encodeURIComponent(smoke)}${seed ? `&seed=${encodeURIComponent(seed)}` : ""}&t=${Date.now()}`;
  let smokeError = null, result = null;
  try {
    result = await runBrowser({
      browserBin,
      profileDir,
      url,
      timeoutMs,
      viewport: SMOKE_VIEWPORTS[smoke] || DEFAULT_SMOKE_VIEWPORT,
      virtualTimeBudgetMs: SMOKE_VIRTUAL_BUDGETS[smoke] || DEFAULT_VIRTUAL_TIME_BUDGET_MS
    });
    const { status, detail } = smokeStatusFromDom(result.stdout);
    if (result.code !== 0) {
      throw new Error(`${smoke} browser exited with ${result.code}: ${result.stderr.trim()}`);
    }
    if (status !== "passed") {
      const diagnostic = result.stderr.trim() || result.stdout.slice(0, 500);
      throw new Error(`${smoke} ${status || "missing-status"} ${detail ? `(${detail})` : ""}\n${diagnostic}`);
    }
    return { smoke, detail };
  } catch (error) {
    smokeError = error;
    try {
      const artifactDir = path.resolve(".tmp", "browser-smoke-failures", smoke.replace(/[^a-zA-Z0-9_-]/g, "_"));
      const captured = result || error.browserResult || {};
      await mkdir(artifactDir, { recursive: true });
      await Promise.all([
        writeFile(path.join(artifactDir, "page.html"), captured.stdout || "", "utf8"),
        writeFile(path.join(artifactDir, "browser.stderr.log"), captured.stderr || "", "utf8"),
        writeFile(path.join(artifactDir, "failure.json"), JSON.stringify({ smoke, url, timeoutMs, code: captured.code ?? null, error: error.message, status: smokeStatusFromDom(captured.stdout || "") }, null, 2), "utf8")
      ]);
      console.error(`Browser smoke failure evidence: ${artifactDir}`);
    } catch (captureError) { console.error(`Unable to save browser smoke evidence: ${captureError.message}`); }
    throw error;
  } finally {
    try {
      await removeBrowserProfileDir(profileDir);
    } catch (cleanupError) {
      if (!smokeError) throw cleanupError;
      console.error(`Browser profile cleanup also failed: ${cleanupError.message || cleanupError}`);
    }
  }
}

export async function runBrowserSmokes(options, onPass = () => {}) {
  const browserBin = resolveBrowserBin();
  await assertServerReachable(options.baseUrl);
  const results = [];
  for (const smoke of options.smokes) {
    const result = await runSmoke({ ...options, smoke, browserBin });
    results.push(result);
    onPass(result);
  }
  return results;
}

if (import.meta.main) runBrowserSmokes(parseArgs(process.argv.slice(2)), ({ smoke, detail }) => {
  console.log(`${smoke} passed ${detail ? `(${detail})` : ""}`);
}).catch((error) => {
  if (process.env.GITHUB_ACTIONS) {
    const message = String(error.message || error).split("\n")[0].slice(0, 2000).replaceAll("%", "%25").replaceAll("\r", "%0D");
    console.error(`::error title=Browser smoke failure::${message}`);
  }
  console.error(error.message || error);
  process.exitCode = 1;
});
