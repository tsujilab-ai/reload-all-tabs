// 実 Chrome での通し確認（手動用・CI では回さない。QA u18 のハーネスを取り込み）。依存なし。
// headless Chrome（使い捨てプロファイル）に拡張を読み込み、CDP の Extensions.triggerAction で本物の onClicked 経路を通し、
// ローカルサーバへのアクセス数でリロードを数える。
// 使い方: node tests/e2e/browser.mjs [--scenario=main|fail]
//   main: 通常の4ページは各1回だけ通常リロード・破棄済み（chrome.tabs.discard）のタブは読み込まない・特殊ページは動かない
//   fail: タブ一覧を取った直後に1枚を閉じても、残りを続けてリロードし警告を出す
//   環境変数 BROWSER=<Chrome の実行ファイル>（既定は Windows の標準の場所）
// 終わると Chrome を止めて PID を表示する。確認に失敗すれば終了コード 1。
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DEFAULT_BROWSER = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const EXT_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SETTLE_MS = 3000;
const opt = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const scenario = opt.scenario ?? "main";
const profileDir = mkdtempSync(join(tmpdir(), "reload-all-tabs-e2e-"));

// ---- ローカルサーバ: パスごとのアクセス数 ----
const hits = new Map();
const hitLog = [];
const server = http.createServer((req, res) => {
  const p = req.url.split("?")[0];
  if (p !== "/favicon.ico") {
    hits.set(p, (hits.get(p) ?? 0) + 1);
    hitLog.push({ t: Date.now(), p, cc: req.headers["cache-control"] ?? null, pragma: req.headers["pragma"] ?? null, inm: req.headers["if-none-match"] ?? null });
  }
  res.writeHead(200, { "content-type": "text/html", etag: '"v1"', "cache-control": "max-age=3600" });
  res.end(`<!doctype html><title>${p}</title>page ${p}`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

const chrome = spawn(
  process.env.BROWSER || DEFAULT_BROWSER,
  ["--headless=new", `--user-data-dir=${profileDir}`, "--no-first-run", "--no-default-browser-check",
    "--remote-debugging-pipe", "--enable-unsafe-extension-debugging", "about:blank"],
  { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
);
console.log(`PID chrome=${chrome.pid} (server は このプロセス内 pid=${process.pid})`);
const toChrome = chrome.stdio[3];
const fromChrome = chrome.stdio[4];
let nextId = 1;
const pending = new Map();
const events = [];
let buf = "";
fromChrome.on("data", (chunk) => {
  buf += chunk.toString("utf8");
  let i;
  while ((i = buf.indexOf("\0")) >= 0) {
    const msg = JSON.parse(buf.slice(0, i));
    buf = buf.slice(i + 1);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method) events.push(msg);
  }
});
function send(method, params = {}, sessionId) {
  const id = nextId++;
  const payload = { id, method, params };
  if (sessionId) payload.sessionId = sessionId;
  toChrome.write(JSON.stringify(payload) + "\0");
  return new Promise((resolve) => pending.set(id, resolve));
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const unwrap = (m) => { if (m.error) throw new Error(JSON.stringify(m.error)); return m.result; };

const results = [];
const check = (name, ok, detail = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  -- " + detail : ""}`); };

try {
  const extId = unwrap(await send("Extensions.loadUnpacked", { path: EXT_DIR })).id;
  let sw;
  for (let n = 0; n < 40 && !sw; n++) {
    const { targetInfos } = unwrap(await send("Target.getTargets"));
    sw = targetInfos.find((t) => t.type === "service_worker" && t.url.startsWith(`chrome-extension://${extId}/`));
    if (!sw) await sleep(250);
  }
  check("拡張の service worker（ES Modules）が起動する", !!sw);
  const { sessionId: swSession } = unwrap(await send("Target.attachToTarget", { targetId: sw.targetId, flatten: true }));
  unwrap(await send("Runtime.enable", {}, swSession));
  const swEval = async (expression) => {
    const r = unwrap(await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, swSession));
    if (r.exceptionDetails) throw new Error("SW exception: " + JSON.stringify(r.exceptionDetails));
    return r.result.value;
  };

  // ---- タブ構成: 3 ウィンドウ ----
  const planned = [];
  const add = async (label, url, newWindow = false) => {
    planned.push({ label, url, id: unwrap(await send("Target.createTarget", { url, newWindow })).targetId });
  };
  await add("W1 http /a", `${base}/a`, true);
  await add("W1 http /b", `${base}/b`);
  await add("W1 about:blank", "about:blank");
  await add("W2 http /c", `${base}/c`, true);
  await add("W2 chrome://version", "chrome://version");
  await add("W2 data:", "data:text/html,<title>d</title>data");
  await add("W3 http /d", `${base}/d`, true);
  await add("W3 chrome://settings", "chrome://settings");
  await add("W3 http /e", `${base}/e`);
  await sleep(2500);
  const tabList = JSON.parse(await swEval("chrome.tabs.query({}).then(t=>JSON.stringify(t.map(x=>({id:x.id,w:x.windowId,url:x.url,active:x.active}))))"));
  const tabOf = (suffix) => tabList.find((t) => (t.url || "").endsWith(suffix));

  // ページ側の印: リロードされると window.__e2e が消える（サーバに届かない特殊ページ用）
  const sess = new Map();
  for (const p of planned) {
    const a = unwrap(await send("Target.attachToTarget", { targetId: p.id, flatten: true }));
    sess.set(p.id, a.sessionId);
    await send("Runtime.evaluate", { expression: "window.__e2e = 'alive'" }, a.sessionId);
  }

  let discardedId = null;
  if (scenario === "main") {
    // /b（W1 の中で前面でないタブ）を破棄する。Memory Saver が捨てたタブと同じ状態
    const b = tabOf("/b");
    const r = JSON.parse(await swEval(`chrome.tabs.discard(${b.id}).then((t) => JSON.stringify({ id: t && t.id, discarded: t && t.discarded }))`));
    discardedId = r.id;
    check("前提: /b のタブを chrome.tabs.discard で破棄できた", r.discarded === true, JSON.stringify(r));
  } else {
    // タブ一覧を取った直後に /b を閉じる（閉じかけのタブ＝reload が reject する）
    const victim = tabOf("/b").id;
    await swEval(`(() => { const orig = chrome.tabs.query.bind(chrome.tabs);
      chrome.tabs.query = async (...a) => { const r = await orig(...a); await chrome.tabs.remove(${victim}); return r; }; return true; })()`);
  }

  const before = Object.fromEntries(hits);
  const tReload = Date.now();
  const all = unwrap(await send("Target.getTargets", { filter: [{ type: "tab" }, {}] })).targetInfos;
  const tabTarget = all.find((t) => t.type === "tab") ?? all.find((t) => t.targetId === planned[0].id);
  const fired = await send("Extensions.triggerAction", { id: extId, targetId: tabTarget.targetId });
  check("アイコンのクリック（Extensions.triggerAction）を送れた", !fired.error, JSON.stringify(fired.error ?? {}));
  await sleep(SETTLE_MS);

  const after = Object.fromEntries(hits);
  const delta = {};
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) delta[k] = (after[k] ?? 0) - (before[k] ?? 0);
  console.log("アクセス数の増分:", JSON.stringify(delta));
  const marks = {};
  for (const p of planned) {
    const r = await send("Runtime.evaluate", { expression: "String(window.__e2e)", returnByValue: true }, sess.get(p.id));
    marks[p.label] = r.result?.result?.value ?? "（取れない）";
  }
  console.log("ページの印（alive=リロードされず / undefined=リロードされた）:", JSON.stringify(marks));

  if (scenario === "main") {
    check("通常の4ページ（/a /c /d /e）は各1回だけリロードされた", ["/a", "/c", "/d", "/e"].every((p) => delta[p] === 1), JSON.stringify(delta));
    check("破棄済みの /b はリロードされず、破棄されたまま", delta["/b"] === 0 && JSON.parse(await swEval(`chrome.tabs.get(${discardedId}).then((t) => JSON.stringify(t.discarded))`)) === true, `delta=${delta["/b"]}`);
    const rl = hitLog.filter((h) => h.t >= tReload);
    check("通常リロード（キャッシュを無視しない: max-age=0 で再検証、no-cache ではない）", rl.length > 0 && rl.every((h) => h.cc === "max-age=0" && h.pragma === null && h.inm === '"v1"'), JSON.stringify(rl.slice(0, 2)));
    check("特殊ページ（about:blank・chrome://）は動かない", ["W1 about:blank", "W2 chrome://version", "W3 chrome://settings"].every((k) => marks[k] === "alive"), JSON.stringify(marks));
    check("data: はリロードする（README の仕様）", marks["W2 data:"] === "undefined", marks["W2 data:"]);
  } else {
    const warned = events.some((e) => e.sessionId === swSession && e.method === "Runtime.consoleAPICalled" && e.params.type === "warning");
    check("途中の1枚を閉じても /a /c /d /e はリロードし、警告を出す", ["/a", "/c", "/d", "/e"].every((p) => delta[p] === 1) && delta["/b"] === 0 && warned, JSON.stringify(delta));
  }
} catch (e) {
  check("FATAL スクリプト自体が例外", false, String(e.stack || e));
} finally {
  await Promise.race([send("Browser.close"), sleep(3000)]);
  await sleep(800);
  if (chrome.exitCode === null && chrome.signalCode === null) {
    try { execFileSync("taskkill", ["/PID", String(chrome.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* already gone */ }
  }
  console.log(`stopped PID ${chrome.pid}`);
  server.close();
  server.closeAllConnections?.();
  try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* locked */ }
}
const failed = results.filter((ok) => !ok).length;
console.log(`RESULT scenario=${scenario} total=${results.length} pass=${results.length - failed} fail=${failed}`);
process.exit(failed ? 1 : 0);
