import { makeClickHandler } from "./reload.js";

// ツールバーのアイコンがクリックされたら、全ウィンドウの全タブを通常リロードする。
// 判定とリロードの本体は reload.js（chrome:// などの特殊ページ・破棄済みタブは飛ばす。
// 実行中の連打は無視し、タブの取得に失敗しても警告にとどめる）。
chrome.action.onClicked.addListener(makeClickHandler(chrome.tabs));
