import { cp, lstat, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = join(root, ".tmp", "star-card-duel-static");
const productionSocket = "wss://play-card-game-6lm.pages.dev/duel";
const endpoint = process.env.DUEL_GUEST_URL ?? (process.env.CF_PAGES_BRANCH === "codex/pvp-online-duel" ? productionSocket : "");
if (endpoint && !["ws://127.0.0.1:5315/duel", productionSocket].includes(endpoint)) {
  throw new Error("Unexpected guest endpoint");
}

await rm(out, { recursive: true, force: true });
await mkdir(join(out, "src"), { recursive: true });
// Preserve atlas coordinates and transparency. Only publish runtime art, never the source archive.
const artDir = join(out, "assets", "art");
await mkdir(artDir, { recursive: true });
const artwork = new Map();
for (const file of await readdir(join(root, "assets"), { withFileTypes: true })) {
  if (!file.isFile() || !/^(monster-|card-art-).*\.png$/.test(file.name)) continue;
  const bytes = await sharp(join(root, "assets", file.name)).webp({ quality: 80 }).toBuffer();
  const hash = createHash("sha256").update(bytes).digest("hex").slice(0, 12);
  const name = file.name.replace(/\.png$/, `.${hash}.webp`);
  await writeFile(join(artDir, name), bytes);
  artwork.set(file.name, `art/${name}`);
}
function artPath(file) {
  if (!artwork.has(file)) throw new Error(`Missing card artwork: ${file}`);
  return artwork.get(file);
}
await writeFile(join(out, "_headers"), "/assets/art/*\n  Cache-Control: public, max-age=31536000, immutable\n");
const hints = ["card-art-spells-01.png", "card-art-traps-01.png"].map(file =>
  `<link rel="preload" as="image" fetchpriority="low" href="assets/${artPath(file)}">`
).join("\n  ");
let html = "";
for (const page of endpoint ? ["index.html", "online.html", "watch.html"] : ["index.html"]) {
  let content = await readFile(join(root, page), "utf8");
  if (!endpoint) {
    // Keep friends on the same origin as the deployed room service.
    if (process.env.CF_PAGES_BRANCH === "codex/mobile-arena") {
      content = content.replace(/href="\/(online|watch)\.html"/g, 'href="https://play-card-game-6lm.pages.dev/$1" target="_blank" rel="noopener"');
    } else {
      content = content.replace(/^ *<a [^>]*href="\/(online|watch)\.html"[^>]*>.*?<\/a>\r?\n/gm, "");
    }
    if (content.includes("online.html")) throw new Error("Unexpected multiplayer link");
  } else if (page !== "index.html") {
    content = content.replace("<head>", `<head><meta name="guest-duel" content="${endpoint}">`)
      .replace("当前账号", "好友房").replace('id="logoutButton"', 'id="logoutButton" hidden')
      .replace("登录状态会跨刷新保留；未结束的房间也会按账号自动恢复。", "免注册，昵称仅供展示。请只与好友分享房间码。刷新可重连，服务重启后房间失效。");
  }
  if (page !== "watch.html") content = content.replace("</head>", `  ${hints}\n</head>`);
  await writeFile(join(out, page), content);
  html += content;
}
await writeFile(join(out, "404.html"), '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>页面不存在</title><h1>页面不存在</h1><a href="/">返回星魂决斗</a></html>');
await cp(join(root, "assets"), join(out, "assets"), {
  recursive: true,
  filter: async path => {
    const info = await lstat(path);
    if (info.isDirectory()) return path !== join(root, "assets", "source");
    return info.isFile() && (/\.(wav|mp3|webp|svg|jpg)$/i.test(path) || /duelist-(ai|player)\.png$/.test(path));
  }
});
for (const [, css] of html.matchAll(/href="([\w-]+\.css)/g)) {
  await cp(join(root, css), join(out, css));
}

const modules = new Set(Array.from(html.matchAll(/src="\/?src\/([\w-]+\.js)/g), m => m[1]));
for (const name of modules) {
  const code = await readFile(join(root, "src", name), "utf8");
  for (const [, dependency] of code.matchAll(/(?:from\s+|import\s*\(?\s*)["']\.\/([\w-]+\.js)/g)) {
    modules.add(dependency);
  }
  const published = code.replace(/(?:monster-|card-art-)[\w-]+\.png/g, artPath);
  await writeFile(join(out, "src", name), published);
}
console.log(`Built ${modules.size} browser modules in ${out}`);
