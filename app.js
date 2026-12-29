/* 入口のページ（ホーム画面のアイコンで開く形）— 2026-12-29〜

   みやび国語塾の報告書アプリ（Google の上で動いている「本体」）を、画面いっぱいの枠の中で開きます。
   アドレスの欄が出ないので、ふつうのアプリのように使えます。**中身も記録も本体のまま**で、ここには何も置いていません。

   - mypage/ … 保護者様用（藍）　　staff/ … 先生・管理者・経理用（焦茶）。どちらもこの1つのファイルで動きます
   - 保護者コードは、アドレスの # の後ろ（#c=…）で受け取ります。**# の後ろは通信に乗らないので、この場所を貸している会社には届きません**
   - 覚えるのは保護者コードだけ（この端末の中）。職員のコードは覚えません
   - 本体とは postMessage で話します。相手が本体の枠であることを確かめてから、コードを渡します
     本体の側（Index の shellHello）も、いちばん外側がこのページであることを確かめてから動き出します
   - 直したら README.md の「直すとき」を見ること */
(() => {
"use strict";

/* ===== 決めごと ===== */
/** 本体のアドレス。「デプロイを管理」から新しいバージョンにしても変わりません */
const APP = "https://script.google.com/macros/s/AKfycbzgJ3RDghX0iw1vtHhoEmWBbNZ1s_mAQqv2oOon7XDyXcBDRSGYhMqGY78FfiAX3Z49/exec";
/** 本体の画面が置かれる場所（Google が決めた形）。ここから届いた知らせだけを受け取ります */
const FROM = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com$/;
/** 「もう少しお待ちください」「時間がかかっています」を出すまでの時間（ミリ秒） */
const WAIT_A = 8000, WAIT_B = 25000;

const root = document.documentElement;
const STAFF = root.dataset.kind === "staff";
const NAME = STAFF ? "みやび 職員" : "みやび国語塾";
const $ = id => document.getElementById(id);

/* ===== 端末のようす ===== */
const UA = navigator.userAgent;
const IPAD = /iPad/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1);
const IOS = IPAD || /iPhone|iPod/.test(UA);
const ANDROID = /Android/.test(UA);
const LINE = /\bLine\//.test(UA);
/** ホーム画面のアイコンから開かれたか */
const ALONE = navigator.standalone === true || ["standalone", "fullscreen", "minimal-ui", "window-controls-overlay"]
  .some(m => window.matchMedia("(display-mode: " + m + ")").matches);

/* ===== この端末に覚えるもの ===== */
const MEM = "miyabi-" + (STAFF ? "staff" : "mypage") + ":";
const mem = {
  get(k){ try{ return localStorage.getItem(MEM + k) || ""; }catch(e){ return ""; } },
  put(k, v){ try{ if(v) localStorage.setItem(MEM + k, v); else localStorage.removeItem(MEM + k); }catch(e){} }
};
/** 本体から預かる小さな控え。iPhone では、枠の中で覚えたものがアプリを閉じると消えるため、代わりにここで覚えます
 *  （seen … 新着の印／draft … 先生の書きかけ／lock … コードを続けて間違えた回数） */
const KEEP = ["seen", "draft", "lock"];
function keepAll(){ const o = {}; KEEP.forEach(k => { const v = mem.get("keep-" + k); if(v) o[k] = v; }); return o; }
function keepPut(k, v){
  if(KEEP.indexOf(k) < 0) return;
  v = v == null ? "" : String(v);
  if(v.length <= 300000) mem.put("keep-" + k, v);
}

/* ===== 保護者コード ===== */
/** アドレスの #c=… を読む */
function hashCode(){
  const m = /[#&]c=([^&]*)/.exec(location.hash);
  if(!m) return "";
  let v = "";
  try{ v = decodeURIComponent(m[1]).trim(); }catch(e){}
  return /^[\x21-\x7e]{1,64}$/.test(v) ? v : "";
}
let CODE = "";
let SLOT = "";       /* 覚える場所の名前。iPhone のアイコンだけ、行き先のコードごとに分けます（きょうだいで2つ入れても混ざらないように） */
if(!STAFF){
  const h = hashCode();
  if(IOS && ALONE && h) SLOT = "@" + h;
  const kept = mem.get("code" + SLOT);
  /* iPhone のアイコンは、入れたときのアドレス（#c=… 付き）でいつも開きます。
     あとからコードを入れ直した・ログアウトした、のほうが新しいので、覚えてあるものを先に使います */
  if(IOS && ALONE) CODE = kept || (mem.get("out" + SLOT) ? "" : h);
  else { CODE = h || kept; if(h) mem.put("out", ""); }
  if(CODE && CODE !== kept) mem.put("code" + SLOT, CODE);
}
/** アドレスの欄を整える。iPhone は、このアドレスがそのままアイコンの行き先になるので、コードを # の後ろに残します。
 *  ほかの端末は、覚えられたらアドレスから消します */
function tidyUrl(){
  const keepHash = CODE && (IOS || mem.get("code") !== CODE);
  try{ history.replaceState(history.state, "", location.pathname + (keepHash ? "#c=" + encodeURIComponent(CODE) : "")); }catch(e){}
}
function remember(code){
  code = String(code || "").trim();
  if(STAFF || !/^[\x21-\x7e]{1,64}$/.test(code)) return;
  CODE = code;
  mem.put("code" + SLOT, code); mem.put("out" + SLOT, "");
  if(!ALONE) tidyUrl();
}
function forget(){
  CODE = "";
  mem.put("code" + SLOT, ""); mem.put("out" + SLOT, "1");
  if(!ALONE) tidyUrl();
}

/* ===== 本体の枠 ===== */
let frame = null, timers = [], view = "";
function show(v){ view = v; root.dataset.view = v; }
function say(text, help){
  $("msg").textContent = text;
  $("help").hidden = !help;
  $("load").classList.toggle("stopped", !!help);
}
function openApp(){
  timers.forEach(clearTimeout); timers = [];
  if(frame){ frame.remove(); frame = null; }
  show("load");
  if(navigator.onLine === false){ say("インターネットにつながっていません。\n電波やWi-Fiをご確認ください。", true); return; }
  say("読み込んでいます…", false);
  /* 枠は毎回作り直します（同じ枠のアドレスを替えると、「戻る」の行き先が1つ増えてしまうため） */
  frame = document.createElement("iframe");
  frame.title = NAME;
  frame.allow = "clipboard-read; clipboard-write; fullscreen; web-share";
  frame.src = APP + (STAFF ? "?shell=1" : "?p=parent&shell=1");
  $("box").appendChild(frame);
  timers.push(setTimeout(() => say("読み込んでいます…\nもう少しお待ちください。", false), WAIT_A));
  timers.push(setTimeout(() => say("時間がかかっています。", true), WAIT_B));
}
/** 知らせの送り主が、本体の枠の中か（枠は何重かになっているので、外側へたどって確かめる） */
function inside(w){
  for(let i = 0; w && i < 6; i++){
    if(frame && w === frame.contentWindow) return true;
    const p = w.parent;
    if(p === w) return false;
    w = p;
  }
  return false;
}
window.addEventListener("message", e => {
  const d = e.data;
  if(!d || d.miyabi !== 1 || !FROM.test(e.origin) || !inside(e.source)) return;
  if(d.t === "hello"){
    e.source.postMessage({miyabi:1, t:"start", kind:STAFF ? "staff" : "parent", code:CODE, alone:ALONE, keep:keepAll()}, e.origin);
  } else if(d.t === "ready"){
    timers.forEach(clearTimeout); timers = [];
    if(view !== "app"){ show("app"); try{ frame.focus({preventScroll:true}); }catch(x){} }
  } else if(d.t === "login") remember(d.code);
  else if(d.t === "logout") forget();
  else if(d.t === "keep") keepPut(d.k, d.v);
  else if(d.t === "reload") openApp();
});
window.addEventListener("online", () => { if(view === "load" && !frame) openApp(); });
/* iPhone：文字を入れ終わってキーボードが閉じたあと、画面が上にずれたままになることがあるので戻します */
if(IOS && window.visualViewport) window.visualViewport.addEventListener("resize", () => {
  if(view === "app" && window.visualViewport.height > window.innerHeight - 80) window.scrollTo(0, 0);
});

/* ===== 案内（スマートフォンのブラウザで開かれたとき） ===== */
const IC = {
  share:'<path d="M12 3v12"/><path d="m8 7 4-4 4 4"/><path d="M8 11H6a1.5 1.5 0 0 0-1.5 1.5v7A1.5 1.5 0 0 0 6 21h12a1.5 1.5 0 0 0 1.5-1.5v-7A1.5 1.5 0 0 0 18 11h-2"/>',
  dots:'<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>',
  vdots:'<circle cx="12" cy="5.5" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="18.5" r="1.3" fill="currentColor"/>',
  plus:'<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8"/><path d="M8 12h8"/>',
  check:'<path d="M20 6 9 17l-5-5"/>'
};
const ic = k => '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[k] + "</svg>";
/** 「|」のところでだけ行が変わるようにします（言葉の途中で折れないように） */
const ph = t => t.split("|").map(x => '<span class="ph">' + x + "</span>").join("");
const li = (text, k, sub) => '<li><span class="t">' + ph(text) + "</span>" + (k ? '<span class="key">' + ic(k) + "</span>" : "") + (sub ? "<small>" + ph(sub) + "</small>" : "") + "</li>";
/** 押すものを順に。言葉は Apple・Google の説明書のとおり（iPhone は iOS 26 から「…」の中に「共有」が入った） */
function steps(){
  const add = li("ホーム画面に追加", "plus", "見つからないときは、|下へ動かすか、|「その他」を押す");
  if(IPAD) return li("画面の上の、|この印", "share") + add + li("追加");
  if(IOS && /CriOS\//.test(UA)) return li("画面の右上の、|この印", "share") + add + li("追加");
  if(IOS){
    const ver = Number((/Version\/(\d+)/.exec(UA) || [])[1] || 0);
    if(ver >= 26) return li("画面の右下の、|この印", "dots", "見当たらないときは、|2の印から")
      + li("共有", "share") + add
      + li("追加", "", "「ウェブアプリとして開く」は、|オンのままで");
    return li("画面の下の、|この印", "share") + add + li("右上の「追加」");
  }
  return li("画面の右上の、|この印", "vdots")
    + li("ホーム画面に追加", "", "「インストールして|ショートカットを作成」と|出る機種もあります")
    + li("インストール");
}
let ask = null;      /* Android：「ホーム画面に追加」のボタンを押したときに出す、ブラウザの確かめの画面 */
function guide(done){
  show("guide");
  const head = '<img class="logo" src="../icons/logo-' + (STAFF ? "staff" : "mypage") + '.png" alt="みやび国語塾" width="210" height="32">'
    + '<p class="who">' + (STAFF ? "先生・職員用" : "保護者様 マイページ") + "</p>";
  const app = '<div class="app"><img src="../icons/' + (STAFF ? "staff" : "mypage") + '-192.png" alt="" width="64" height="64"><div><b>' + NAME
    + "</b><span>ホーム画面のアイコン</span></div></div>";
  const here = '<button type="button" class="link" id="here">' + (LINE ? "このまま、LINEの中で開く" : "入れずに、このまま開く") + "</button>";
  let body = "";
  if(done){
    body = '<h1>ホーム画面に入りました</h1><p class="lead">' + ph("これからは、|ホーム画面の|「" + NAME + "」を|押して開いてください。") + "<br>" + ph("出るまで、|少しかかることがあります。") + "</p>";
  } else if(LINE){
    const go = location.pathname + "?openExternalBrowser=1" + (CODE ? "#c=" + encodeURIComponent(CODE) : "");
    body = "<h1>" + (IOS ? "Safari" : "ブラウザ") + 'で開いてください</h1><p class="lead">' + ph("ホーム画面にアイコンを|入れると、|押すだけで開けます。") + "<br>" + ph("LINEの中からは|入れられないため、|いちど" + (IOS ? "Safari" : "ブラウザ") + "で|開きます。")
      + '</p><a class="btn" id="out" href="' + go + '">' + (IOS ? "Safari" : "ブラウザ") + "で開く</a>";
  } else {
    body = "<h1>" + ph("ホーム画面に|アイコンを入れると、") + "<br>押すだけで開けます</h1><p class=\"lead\">" + ph(ask ? "はじめに1回だけ、|入れてください。" : "はじめに1回だけ、|次の順に押してください。") + "</p>"
      + (ask ? '<button type="button" class="btn" id="add">ホーム画面に追加する</button>' : '<ol class="steps">' + steps() + "</ol>");
  }
  $("guide").innerHTML = head + '<section class="card">' + app + body + "</section>" + (done ? "" : here);
  if($("here")) $("here").onclick = () => { try{ sessionStorage.setItem(MEM + "here", "1"); }catch(e){} openApp(); };
  if($("add")) $("add").onclick = async () => {
    const p = ask;
    if(!p) return;
    ask = null;
    p.prompt();
    const r = await p.userChoice.catch(() => null);
    /* 「キャンセル」のときは、手で入れる順を出します（ブラウザの確かめの画面は、続けて2回は出せないため） */
    if(view === "guide" && !(r && r.outcome === "accepted")) guide();
  };
}
window.addEventListener("beforeinstallprompt", e => {
  if(!ANDROID) return;                       /* パソコンは、ブラウザの「インストール」の印に任せます */
  e.preventDefault(); ask = e;
  if(view === "guide" && !LINE) guide();
});
window.addEventListener("appinstalled", () => { if(view === "guide") guide(true); });

/* ===== 始まり ===== */
$("again").onclick = openApp;
if(window.top !== window.self){
  /* ほかのサイトのページの中に入れられている。にせのページにこの画面を重ねて押させる手口を防ぐため、何も開きません */
  show("load"); say("このページは、ほかのページの中では開けません。", false);
  $("load").classList.add("stopped");
} else {
  tidyUrl();
  if(!IOS){
    /* iPhone には付けません（付けると、アイコンの行き先が決まった1つになり、コードを引き継げないため） */
    const m = document.createElement("link");
    m.rel = "manifest"; m.href = "manifest.webmanifest";
    document.head.appendChild(m);
  } else {
    /* 文字の欄を押したときに、画面が勝手に大きくならないように */
    document.querySelector("meta[name=viewport]").content += ", maximum-scale=1";
    root.classList.add("ios");
  }
  let here = "";
  try{ here = sessionStorage.getItem(MEM + "here") || ""; }catch(e){}
  if(ALONE || here || !(IOS || ANDROID)) openApp(); else guide();
  if("serviceWorker" in navigator) navigator.serviceWorker.register("../sw.js", {scope:"../"}).catch(() => {});
}
})();
