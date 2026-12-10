import { runBrowserSmokes } from "./browser-smoke.mjs";
import { compareAscensionRebuildRuns, summarizeAscensionLateRuns, summarizeAscensionRuns } from "../src/finale-balance-audit.js";
import { scenarioSetups } from "../src/data.js";

const args = Object.fromEntries(process.argv.slice(2).map((arg) => arg.replace(/^--/, "").split("=", 2)));
const baseUrl = args["base-url"] || process.env.SMOKE_BASE_URL || "http://127.0.0.1:5177";
const stage = args.stage || "opening";
if (!["opening", "rebuild", "late"].includes(stage)) throw new Error("--stage must be opening, rebuild, or late");
const seeds = (args.seeds || (stage === "rebuild" ? "1" : "1,2,3,4,5,6")).split(",").map(Number);
if (seeds.some((seed) => !Number.isSafeInteger(seed) || seed <= 0) || new Set(seeds).size !== seeds.length) {
  throw new Error("--seeds must contain distinct positive integers separated by commas");
}

const policies = {
  attack: `trio-ascension-attack-${stage}`,
  hold: `trio-ascension-hold-${stage}`
};
const runs = { attack: [], hold: [] };
for (const seed of seeds) {
  const results = await runBrowserSmokes({
    baseUrl,
    smokes: Object.values(policies),
    seed: String(seed),
    timeoutMs: stage === "late" ? 180000 : stage === "rebuild" ? 120000 : 60000
  });
  for (const [policy, smoke] of Object.entries(policies)) {
    const { detail } = results.find((item) => item.smoke === smoke);
    runs[policy].push({ seed, ...JSON.parse(decodeURIComponent(detail)) });
  }
}

const scenarioId = "protagonistTrioOmegaAscension";
const scenario = scenarioSetups[scenarioId];
console.log(JSON.stringify({
  scenarioId,
  stage,
  seeds,
  aiDeckShuffleRange: scenario.aiDeckShuffleRange,
  ...(stage === "rebuild" && { comparisons: runs.attack.map((attack, index) => compareAscensionRebuildRuns(attack, runs.hold[index])) }),
  results: Object.fromEntries(Object.entries(runs).map(([policy, samples]) => [
    policy, {
      ...(stage === "opening" && { summary: summarizeAscensionRuns(samples) }),
      ...(stage === "late" && { summary: summarizeAscensionLateRuns(samples) }),
      samples
    }
  ]))
}, null, 2));
