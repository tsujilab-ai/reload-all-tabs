import { test } from "node:test";
import assert from "node:assert/strict";

import { SKIP_PREFIXES, isReloadable, hasReloadableId, reloadAllTabs, makeClickHandler } from "../reload.js";

// chrome.tabs の代わり。query の引数と reload の呼び出しを記録する
function fakeTabs(tabs, { failIds = [] } = {}) {
  const calls = { query: [], reload: [] };
  return {
    calls,
    async query(filter) {
      calls.query.push(filter);
      return tabs;
    },
    async reload(...args) {
      calls.reload.push(args);
      if (failIds.includes(args[0])) throw new Error("discarded");
    },
  };
}

const silentLog = () => {
  const warned = [];
  return { warned, warn: (...args) => warned.push(args) };
};

test("通常の Web ページ・ローカルファイルはリロード対象", () => {
  for (const url of ["https://example.com/", "http://localhost:8000/a", "file:///C:/tmp/a.html"]) {
    assert.equal(isReloadable(url), true, url);
  }
});

test("除外スキームはすべてリロードしない", () => {
  const samples = {
    "chrome://": "chrome://settings/",
    "chrome-untrusted://": "chrome-untrusted://terminal/",
    "edge://": "edge://flags/",
    "about:": "about:blank",
    "devtools://": "devtools://devtools/bundled/inspector.html",
  };
  assert.deepEqual([...SKIP_PREFIXES].sort(), Object.keys(samples).sort());
  for (const url of Object.values(samples)) {
    assert.equal(isReloadable(url), false, url);
  }
});

test("スキームの大文字小文字は区別しない", () => {
  assert.equal(isReloadable("CHROME://settings"), false);
  assert.equal(isReloadable("About:Blank"), false);
});

test("除外スキームが先頭以外に現れても除外しない", () => {
  assert.equal(isReloadable("https://example.com/?next=chrome://settings"), true);
  assert.equal(isReloadable("https://about.example.com/"), true);
});

test("URL が無いタブはリロードを試みる（従来どおり）", () => {
  assert.equal(isReloadable(""), true);
  assert.equal(isReloadable(undefined), true);
  assert.equal(isReloadable(null), true);
});

test("タブ ID は 0 以上の整数だけ有効", () => {
  assert.equal(hasReloadableId({ id: 0 }), true);
  assert.equal(hasReloadableId({ id: 42 }), true);
  assert.equal(hasReloadableId({ id: -1 }), false); // chrome.tabs.TAB_ID_NONE
  assert.equal(hasReloadableId({}), false);
  assert.equal(hasReloadableId({ id: "3" }), false);
});

test("全ウィンドウの全タブを取得し、特殊ページを飛ばして通常リロードする", async () => {
  const tabs = fakeTabs([
    { id: 1, url: "https://example.com/" },
    { id: 2, url: "chrome://extensions/" },
    { id: 3, url: "http://localhost:8000/" },
    { id: 4, url: "about:blank" },
  ]);
  const result = await reloadAllTabs(tabs, silentLog());
  assert.deepEqual(tabs.calls.query, [{}]); // windowType 等で絞らない
  // 第2引数（bypassCache）を渡さない＝通常リロード
  assert.deepEqual(tabs.calls.reload, [[1], [3]]);
  assert.deepEqual(result, { reloaded: 2, skipped: 2, failed: 0 });
});

test("1つのタブで失敗しても残りのタブを続けてリロードする", async () => {
  const tabs = fakeTabs(
    [
      { id: 1, url: "https://a.example/" },
      { id: 2, url: "https://b.example/" },
      { id: 3, url: "https://c.example/" },
    ],
    { failIds: [2] },
  );
  const log = silentLog();
  const result = await reloadAllTabs(tabs, log);
  assert.deepEqual(tabs.calls.reload, [[1], [2], [3]]);
  assert.deepEqual(result, { reloaded: 2, skipped: 0, failed: 1 });
  assert.equal(log.warned.length, 1);
});

test("ID の無いタブは reload を呼ばない（省略すると現在のタブが二重にリロードされる）", async () => {
  const tabs = fakeTabs([
    { url: "https://a.example/" },
    { id: -1, url: "https://b.example/" },
    { id: 5, url: "https://c.example/" },
  ]);
  const result = await reloadAllTabs(tabs, silentLog());
  assert.deepEqual(tabs.calls.reload, [[5]]);
  assert.deepEqual(result, { reloaded: 1, skipped: 2, failed: 0 });
});

test("破棄済み（discarded）・未読み込み（unloaded）のタブは reload を呼ばない（一斉に読み込んで重くしない）", async () => {
  const tabs = fakeTabs([
    { id: 9, url: "https://x/", discarded: true },
    { id: 10, url: "https://y/", status: "unloaded" },
    { id: 11, url: "https://z/", discarded: false, status: "complete" },
  ]);
  const result = await reloadAllTabs(tabs, silentLog());
  assert.deepEqual(tabs.calls.reload, [[11]]);
  assert.deepEqual(result, { reloaded: 1, skipped: 2, failed: 0 });
});

test("url が空でも読み込み中の pendingUrl で特殊ページを見分ける", async () => {
  const tabs = fakeTabs([
    { id: 1, url: "", pendingUrl: "chrome://settings/" },
    { id: 2, pendingUrl: "https://example.com/" },
  ]);
  const result = await reloadAllTabs(tabs, silentLog());
  assert.deepEqual(tabs.calls.reload, [[2]]);
  assert.deepEqual(result, { reloaded: 1, skipped: 1, failed: 0 });
});

test("data:・view-source:・chrome-extension:// は意図して飛ばさない（README の仕様）", () => {
  for (const url of ["data:text/html,x", "view-source:https://example.com/", "chrome-extension://abcdefghijklmnop/page.html"]) {
    assert.equal(isReloadable(url), true, url);
  }
});

test("クリックの処理: 実行中にもう一度クリックされても二重に実行しない。終われば次のクリックは動く", async () => {
  let release;
  const gate = new Promise((r) => { release = r; });
  const tabs = fakeTabs([{ id: 1, url: "https://a.example/" }]);
  const query = tabs.query.bind(tabs);
  tabs.query = async (filter) => { await gate; return query(filter); };
  const log = silentLog();
  const onClick = makeClickHandler(tabs, log);
  const first = onClick();
  const second = await onClick(); // 1回目が終わる前
  assert.equal(second, null, "実行中の2回目は何もしない");
  release();
  assert.deepEqual(await first, { reloaded: 1, skipped: 0, failed: 0 });
  assert.deepEqual(await onClick(), { reloaded: 1, skipped: 0, failed: 0 });
  assert.equal(tabs.calls.query.length, 2);
  assert.deepEqual(tabs.calls.reload, [[1], [1]]);
});

test("クリックの処理: タブの取得に失敗しても例外を外へ出さず警告にし、次のクリックは動く", async () => {
  const tabs = fakeTabs([{ id: 1, url: "https://a.example/" }]);
  let fail = true;
  const query = tabs.query.bind(tabs);
  tabs.query = async (filter) => {
    if (fail) throw new Error("query failed");
    return query(filter);
  };
  const log = silentLog();
  const onClick = makeClickHandler(tabs, log);
  assert.equal(await onClick(), null);
  assert.equal(log.warned.length, 1);
  fail = false;
  assert.deepEqual(await onClick(), { reloaded: 1, skipped: 0, failed: 0 });
});

test("タブが1つも無くても落ちない", async () => {
  const tabs = fakeTabs([]);
  const result = await reloadAllTabs(tabs, silentLog());
  assert.deepEqual(tabs.calls.reload, []);
  assert.deepEqual(result, { reloaded: 0, skipped: 0, failed: 0 });
});

test("background.js はアイコンのクリックで chrome.tabs の全タブリロードを呼ぶ", async () => {
  let onClicked;
  const tabs = fakeTabs([
    { id: 7, url: "https://example.com/" },
    { id: 8, url: "chrome://newtab/" },
  ]);
  globalThis.chrome = {
    action: { onClicked: { addListener: (fn) => { onClicked = fn; } } },
    tabs,
  };
  try {
    await import("../background.js");
    assert.equal(typeof onClicked, "function", "クリックのリスナーが登録されていない");
    await onClicked({ id: 7 });
    assert.deepEqual(tabs.calls.reload, [[7]]);
  } finally {
    delete globalThis.chrome;
  }
});
