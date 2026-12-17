import { cp, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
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
let html = "";
for (const page of endpoint ? ["index.html", "online.html", "watch.html"] : ["index.html"]) {
  let content = await readFile(join(root, page), "utf8");
  if (!endpoint) {
    content = content.replace(/^ *<a [^>]*href="\/online\.html"[^>]*>.*?<\/a>\r?\n/gm, "");
    if (content.includes("online.html")) throw new Error("Unexpected multiplayer link");
  } else if (page !== "index.html") {
    content = content.replace("<head>", `<head><meta name="guest-duel" content="${endpoint}">`)
      .replace("当前账号", "好友房").replace('id="logoutButton"', 'id="logoutButton" hidden')
      .replace("登录状态会跨刷新保留；未结束的房间也会按账号自动恢复。", "免注册，昵称仅供展示。请只与好友分享房间码。刷新可重连，服务重启后房间失效。");
  }
  await writeFile(join(out, page), content);
  html += content;
}
await writeFile(join(out, "404.html"), '<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>页面不存在</title><h1>页面不存在</h1><a href="/">返回星魂决斗</a></html>');
await cp(join(root, "assets"), join(out, "assets"), {
  recursive: true,
  filter: async path => {
    const info = await lstat(path);
    return info.isDirectory() || (info.isFile() && /\.(png|wav|mp3|webp|svg|jpg)$/i.test(path));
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
  await writeFile(join(out, "src", name), code);
}
console.log(`Built ${modules.size} browser modules in ${out}`);
