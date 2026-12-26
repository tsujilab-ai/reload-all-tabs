// manifest.json の約束（QA u18 の提案テストを取り込み）。権限や service worker の形が崩れてもユニットテストで止める。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));

test("manifest: tabs 権限が無いとタブの URL が見えず、特殊ページを飛ばせない", () => {
  assert.ok(manifest.permissions.includes("tabs"));
});

test("manifest: 権限は tabs だけ（ホスト権限・scripting を持たない）", () => {
  assert.deepEqual(manifest.permissions, ["tabs"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
});

test("manifest: reload.js を import するので service worker は module", () => {
  assert.equal(manifest.background.type, "module");
  assert.equal(manifest.background.service_worker, "background.js");
});

test("manifest: default_popup があると onClicked が発火しない", () => {
  assert.equal(manifest.action.default_popup, undefined);
});

test("manifest: ストアに要る 16/32/48/128 のアイコンが、書いたとおりの大きさの PNG で在る", () => {
  assert.deepEqual(Object.keys(manifest.icons), ["16", "32", "48", "128"]);
  assert.deepEqual(manifest.action.default_icon, manifest.icons);
  for (const [size, path] of Object.entries(manifest.icons)) {
    const png = readFileSync(new URL(`../${path}`, import.meta.url));
    assert.equal(png.toString("latin1", 1, 4), "PNG", path);
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [Number(size), Number(size)], path);
  }
});

test("manifest: ストアの概要になる description は 132 文字以内", () => {
  assert.ok(manifest.description.length > 0 && manifest.description.length <= 132);
});
