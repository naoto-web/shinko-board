// main.js — 起動（鍵の取り込み→前回の写しを先に出す→最新を読む）・相手の画面への切り替え・インストール
var MAIN = (function () {
  var app = { me: null, items: [], viewSide: 'z', kubun: '' };
  var loading = false;
  // 鍵の持ち主・台帳の設定を、この起動でサーバーから読んだか（前回の写しのままなら false）
  var meFresh = false;

  function stamp(text) { document.getElementById('stamp').textContent = text; }

  function paintChrome() {
    var me = app.me;
    document.getElementById('boardName').textContent = me.side === 'z' ? me.board.komon : me.board.zei;
    var btnAs = document.getElementById('btnAs');
    btnAs.hidden = me.side !== 'z';
    btnAs.className = 'ghost' + (app.viewSide === 'k' ? ' on' : '');
    btnAs.textContent = app.viewSide === 'k' ? '自分の画面に戻る' : me.board.komon + 'の画面';
    var bar = document.getElementById('asBar');
    bar.hidden = !(me.side === 'z' && app.viewSide === 'k');
    bar.textContent = me.board.komon + 'にはこう見えています（見せない件・メモは出ません）。ここでは直せません。';
    document.getElementById('btnAdd').hidden = !(me.side === 'z' && app.viewSide === 'z');
  }

  function paint() {
    if (!app.me) return;
    paintChrome();
    LIST.render(app);
  }

  function notice(text) {
    document.getElementById('home').innerHTML = '';
    document.getElementById('home').appendChild(UI.el('div', { class: 'notice', text: text }));
  }

  function load() {
    if (loading) return Promise.resolve();
    loading = true;
    stamp('読んでいます…');
    var first = meFresh ? Promise.resolve({}) : API.post('me');
    return first.then(function (res) {
      if (res.side) { app.me = res; meFresh = true; app.viewSide = res.side; }
      return API.post('list', app.me.side === 'z' && app.viewSide === 'k' ? { as: 'k' } : {});
    }).then(function (res) {
      app.items = res.items;
      stamp('最新：' + res.time.slice(5, 16));
      paint();
      if (app.viewSide === app.me.side) STORE.saveSnap({ who: STORE.getKey().slice(0, 8), me: app.me, items: app.items, time: res.time });
      openAsked();
    }).catch(function (e) {
      stamp('読めませんでした');
      UI.toast(e.message, true);
      if (!app.me) notice(e.message === '鍵が違います' ? '鍵が違います。もらったリンクをもう一度開いてください。' : 'つながりませんでした。↻ で読み直してください。');
    }).then(function () { loading = false; });
  }

  // 保存したあと、返ってきた1件を一覧に入れる（読み直しを待たない）
  function putItem(item) {
    var i = -1;
    app.items.forEach(function (o, n) { if (o.no === item.no) i = n; });
    if (i >= 0) app.items[i] = item; else app.items.push(item);
    paint();
    STORE.saveSnap({ who: STORE.getKey().slice(0, 8), me: app.me, items: app.items, time: item.up });
  }

  // LINEに貼った1行のリンク（?n=番号）から来たら、読み終わったあとその件を開く
  var openNo = 0;

  function takeKeyFromUrl() {
    var u = new URL(location.href), k = u.searchParams.get('k'), n = u.searchParams.get('n');
    if (n) { openNo = Number(n) || 0; u.searchParams.delete('n'); }
    if (k && STORE.setKey(k)) u.searchParams.delete('k');
    if (k || n) history.replaceState(null, '', u.pathname + (u.search || '') + u.hash);
  }

  function openAsked() {
    if (!openNo || !app.me) return;
    var hit = app.items.filter(function (o) { return o.no === openNo; })[0];
    openNo = 0;
    if (hit) EDIT.open(app, hit); else UI.toast('その番号の件は見つかりませんでした', true);
  }

  function setupInstall() {
    var deferred = null, btn = document.getElementById('btnInstall');
    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; btn.hidden = false; });
    btn.addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function () { deferred = null; btn.hidden = true; });
    });
    window.addEventListener('appinstalled', function () { btn.hidden = true; });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
  }

  function boot() {
    takeKeyFromUrl();
    setupInstall();
    document.getElementById('btnReload').addEventListener('click', load);
    document.getElementById('btnAdd').addEventListener('click', function () { EDIT.add(app); });
    document.getElementById('btnAs').addEventListener('click', function () {
      app.viewSide = app.viewSide === 'z' ? 'k' : 'z';
      app.kubun = '';
      paintChrome();
      load();
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && app.me) load(); });
    if (!STORE.getKey()) { notice('鍵つきのリンクから開いてください。'); return; }
    STORE.loadSnap().then(function (snap) {
      if (snap && snap.me && !app.me && snap.who === STORE.getKey().slice(0, 8)) {
        app.me = snap.me;
        app.items = snap.items || [];
        app.viewSide = snap.me.side;
        stamp('前回：' + String(snap.time || '').slice(5, 16) + '（最新を読んでいます…）');
        paint();
      }
      load();
    });
  }

  boot();
  return { putItem: putItem, load: load };
})();
