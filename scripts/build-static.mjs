import { cp, lstat, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const out = join(root, ".tmp", "star-card-duel-static");
const html = (await readFile(join(root, "index.html"), "utf8"))
  .replace(/^ *<a [^>]*href="\/online\.html"[^>]*>.*?<\/a>\r?\n/m, "");
if (html.includes("online.html")) throw new Error("Unexpected multiplayer link");

await rm(out, { recursive: true, force: true });
await mkdir(join(out, "src"), { recursive: true });
await writeFile(join(out, "index.html"), html);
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

const modules = new Set(Array.from(html.matchAll(/src="src\/([\w-]+\.js)/g), m => m[1]));
for (const name of modules) {
  const code = await readFile(join(root, "src", name), "utf8");
  for (const [, dependency] of code.matchAll(/(?:from\s+|import\s*\(?\s*)["']\.\/([\w-]+\.js)/g)) {
    modules.add(dependency);
  }
  await writeFile(join(out, "src", name), code);
}
console.log(`Built ${modules.size} browser modules in ${out}`);
