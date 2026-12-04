// main.js — 起動（鍵の取り込み→前回の写しを先に出す→最新を読む）・相手の画面への切り替え・インストール
var MAIN = (function () {
  var app = { me: null, items: [], viewSide: 'z', kubun: '', who: '' };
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
    // 画面の幅が広く、税理士側が自分の画面を見ているときだけパソコン用の表にする
    var pc = LISTPC.on(app);
    document.body.classList.toggle('pc', pc);
    if (pc) LISTPC.render(app); else LIST.render(app);
  }

  function notice(text) {
    document.getElementById('home').innerHTML = '';
    document.getElementById('home').appendChild(UI.el('div', { class: 'notice', text: text }));
  }

  // もらったリンクをまるごと貼っても、鍵だけ貼ってもよい
  function extractKey(text) {
    var s = String(text || '').trim();
    var m = /[?&#]k=([A-Za-z0-9]+)/.exec(s);
    if (m) return m[1];
    return /^[A-Za-z0-9]{16,64}$/.test(s) ? s : '';
  }

  // 鍵を入れる画面。iPhoneのホーム画面アプリは Safari と保存場所が別で、リンクで開いても鍵が入らないため、アプリの中で貼れるようにする
  function keyGate(text) {
    var home = document.getElementById('home');
    home.innerHTML = '';
    var input = UI.el('textarea', { class: 'keybox', rows: '3', placeholder: 'もらったリンクをここに貼る' });
    var go = UI.el('button', { class: 'btn main', text: 'これで開く', onclick: function () {
      var k = extractKey(input.value);
      if (!k) { UI.toast('リンクが読み取れませんでした。もらった文をそのまま貼ってください', true); return; }
      if (!STORE.setKey(k)) return;
      app.me = null;
      meFresh = false;
      notice('読んでいます…');
      load();
    } });
    home.appendChild(UI.el('div', { class: 'keygate' }, [
      UI.el('div', { class: 'keygate-title', text: text }),
      UI.el('div', { class: 'hint', text: 'もらったリンク（https://… で始まる1行）をコピーして、下に貼ってください。' }),
      input,
      UI.el('div', { class: 'btns' }, [go])
    ]));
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
      if (e.message === '鍵が違います') { app.me = null; document.getElementById('kubunBar').innerHTML = ''; keyGate('鍵が違います'); }
      else if (!app.me) notice('つながりませんでした。↻ で読み直してください。');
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
      app.who = '';
      paintChrome();
      load();
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && app.me) load(); });
    // 窓の幅を変えてスマホの並び⇔パソコンの並びの境目をまたいだら、描き直す
    window.addEventListener('resize', function () {
      if (app.me && LISTPC.on(app) !== document.body.classList.contains('pc')) paint();
    });
    if (!STORE.getKey()) { keyGate('最初の1回だけ、鍵を入れます'); return; }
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
