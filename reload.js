// 全タブリロードの判定と実行。chrome.* には直接触らず、tabs API を引数で受け取る
// （node --test で偽の tabs API を渡して確かめるため）。

// リロードできない・してはいけない特殊ページのスキーム
export const SKIP_PREFIXES = Object.freeze([
  "chrome://",
  "chrome-untrusted://",
  "edge://",
  "about:",
  "devtools://",
]);

// URL が特殊ページでなければ true。URL が取れないタブは従来どおりリロードを試みる。
export function isReloadable(url) {
  const lower = (typeof url === "string" ? url : "").toLowerCase();
  return !SKIP_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

// chrome.tabs.reload は tabId を省略すると現在のタブをリロードするので、
// ID の無いタブ（TAB_ID_NONE = -1 を含む）は対象にしない。
export function hasReloadableId(tab) {
  return Number.isInteger(tab.id) && tab.id >= 0;
}

// メモリ節約（Memory Saver 等）で中身を捨てた破棄済みタブと、まだ読み込んでいないタブは true。
// これらをリロードすると、数十枚が1クリックで一斉に読み込まれて低スペックの PC が固まるので飛ばす
// （開けばその時に読み込まれる）。
export function isUnloaded(tab) {
  return tab.discarded === true || tab.status === "unloaded";
}

// 全ウィンドウの全タブを通常リロードし、件数を返す。
export async function reloadAllTabs(tabsApi, log = console) {
  // windowType を指定せず全ウィンドウの全タブを取得する。
  const tabs = await tabsApi.query({});
  const result = { reloaded: 0, skipped: 0, failed: 0 };

  for (const tab of tabs) {
    // 読み込み中のタブは url が空で pendingUrl に行き先が入っていることがある
    const url = tab.url || tab.pendingUrl || "";
    if (!hasReloadableId(tab) || !isReloadable(url) || isUnloaded(tab)) {
      result.skipped += 1;
      continue;
    }

    try {
      // bypassCache を省略（= false）すると通常リロードになる。
      await tabsApi.reload(tab.id);
      result.reloaded += 1;
    } catch (e) {
      // 閉じかけのタブなどリロードに失敗したものは警告だけ出して続行する（破棄済みタブは上で飛ばしている）。
      result.failed += 1;
      log.warn(`タブ ${tab.id} (${url}) のリロードに失敗:`, e);
    }
  }
  return result;
}

// アイコンのクリックに登録する処理。実行中にもう一度クリックされたら何もしない（連打で全タブを二重に
// リロードしない）。タブの取得に失敗しても例外を外へ出さず警告にし、次のクリックで動けるようにする。
// 結果（件数）を返し、何もしなかったときは null。
export function makeClickHandler(tabsApi, log = console) {
  let running = false;
  return async () => {
    if (running) return null;
    running = true;
    try {
      return await reloadAllTabs(tabsApi, log);
    } catch (e) {
      log.warn("全タブのリロードに失敗:", e);
      return null;
    } finally {
      running = false;
    }
  };
}
