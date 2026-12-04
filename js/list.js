// list.js — ホームの一覧
//   税理士側＝上に「いま自分が動くもの」と「期限を過ぎている」、下に相手の番・聞くこと・メモ・済み
//   顧問先側（と「相手の画面」）＝上に「いまお願いしたいこと」（声かけ中＋期限切れ）、下に一覧
var LIST = (function () {
  var el = UI.el;
  var openClosed = false;

  function closed(o) { return o.state === '済み' || o.state === '取り下げ'; }

  function byDue(a, b) {
    var x = a.due || '9999', y = b.due || '9999';
    return x < y ? -1 : x > y ? 1 : a.no - b.no;
  }
  function byCall(a, b) {
    var p = (a.state === '声かけ中' ? 0 : 1) - (b.state === '声かけ中' ? 0 : 1);
    if (p) return p;
    var x = a.order == null ? 99 : a.order, y = b.order == null ? 99 : b.order;
    return x !== y ? x - y : byDue(a, b);
  }

  function sideName(app, side) { return side === 'z' ? app.me.board.zei : app.me.board.komon; }

  function row(app, o, opt) {
    var late = UI.isLate(o);
    var meta = [];
    if (opt && opt.turn) meta.push(el('span', { class: 'badge' + (o.turn === app.viewSide ? ' turn-me' : ''), text: sideName(app, o.turn) + 'の番' }));
    if (o.state === '声かけ中') meta.push(el('span', { class: 'badge call', text: '声かけ中' }));
    if (o.state === 'まだ') meta.push(el('span', { class: 'badge', text: 'まだ' + (o.why ? '：' + o.why : '') }));
    if (o.state === 'まだ' && o.when) meta.push(el('span', { text: 'できそうな日 ' + UI.dueText(o.when) }));
    if (o.state !== 'まだ' && o.why && o.why.indexOf('やり直し') === 0) meta.push(el('span', { class: 'badge late', text: 'やり直し' }));
    if (o.state === '確認待ち') meta.push(el('span', { class: 'badge call', text: '確認待ち' }));
    if (o.state === '取り下げ') meta.push(el('span', { class: 'badge', text: '取り下げ' }));
    if (o.due) meta.push(el('span', { class: 'due' + (late ? ' late' : ''), text: (late ? '期限切れ ' : '期限 ') + UI.dueText(o.due) }));
    if (o.kubun) meta.push(el('span', { text: o.kubun }));
    if (o.who) meta.push(el('span', { text: o.who }));
    if (o.proof && o.kind === 'やること') meta.push(el('span', { text: '写真が要る' }));
    if (app.viewSide === 'z' && !o.show && o.kind !== 'メモ') meta.push(el('span', { text: '見せない' }));
    return el('button', { class: 'row' + (closed(o) ? ' closed' : ''), onclick: function () { EDIT.open(app, o); } }, [
      el('span', { class: 'no', text: '#' + o.no }),
      el('span', { class: 'mid' }, [el('span', { class: 'title', text: o.title }), meta.length ? el('span', { class: 'meta' }, meta) : null])
    ]);
  }

  function card(app, o) {
    var late = UI.isLate(o);
    var kids = [el('div', { class: 'title', text: '#' + o.no + ' ' + o.title })];
    if (o.due) kids.push(el('div', { class: 'line' + (late ? ' late' : ''), text: (late ? '期限切れ ' : '') + UI.dueText(o.due) + ' まで' }));
    if (o.after) kids.push(el('div', { class: 'line', text: '過ぎたら：' + o.after }));
    if (o.why && o.why.indexOf('やり直し') === 0) kids.push(el('div', { class: 'line late', text: o.why }));
    return el('button', { class: 'card' + (late ? ' late' : ''), onclick: function () { EDIT.open(app, o); } }, kids);
  }

  function group(cls, title, items, render, emptyText) {
    var g = el('section', { class: 'group ' + cls }, [
      el('div', { class: 'group-head' }, [el('span', { text: title }), el('span', { class: 'count', text: '（' + items.length + '）' })])
    ]);
    if (!items.length && emptyText) g.appendChild(el('div', { class: 'empty', text: emptyText }));
    items.forEach(function (o) { g.appendChild(render(o)); });
    return g;
  }

  function closedGroup(app, items, home) {
    if (!items.length) return;
    var g = el('section', { class: 'group' });
    var head = el('div', { class: 'group-head fold', onclick: function () { openClosed = !openClosed; render(app); } }, [
      el('span', { text: (openClosed ? '▼' : '▶') + ' 済み・取り下げ' }), el('span', { class: 'count', text: '（' + items.length + '）' })
    ]);
    g.appendChild(head);
    if (openClosed) items.slice().sort(function (a, b) { return a.up < b.up ? 1 : -1; }).forEach(function (o) { g.appendChild(row(app, o)); });
    home.appendChild(g);
  }

  function renderKubun(app) {
    var bar = document.getElementById('kubunBar');
    bar.innerHTML = '';
    var used = {};
    app.items.forEach(function (o) { if (o.kubun && !closed(o)) used[o.kubun] = 1; });
    var list = (app.me.board.kubun || []).filter(function (k) { return used[k]; });
    Object.keys(used).forEach(function (k) { if (list.indexOf(k) < 0) list.push(k); });
    if (list.length < 2) { app.kubun = ''; return; }
    [''].concat(list).forEach(function (k) {
      bar.appendChild(el('button', { class: 'chip' + (app.kubun === k ? ' on' : ''), text: k || 'すべて', onclick: function () { app.kubun = k; render(app); } }));
    });
  }

  function renderWho(app) {
    var bar = document.getElementById('whoBar');
    bar.innerHTML = '';
    var list = UI.whoList(app.items.filter(function (o) { return !closed(o); }));
    if (list.indexOf(app.who) < 0) app.who = '';
    if (!list.length) return;
    [''].concat(list).forEach(function (w) {
      bar.appendChild(el('button', { class: 'chip' + (app.who === w ? ' on' : ''), text: w || '人：すべて', onclick: function () { app.who = w; render(app); } }));
    });
  }

  function render(app) {
    var home = document.getElementById('home');
    home.innerHTML = '';
    renderKubun(app);
    renderWho(app);
    var items = app.items.filter(function (o) { return (!app.kubun || o.kubun === app.kubun) && UI.hasWho(o, app.who); });
    var open = items.filter(function (o) { return !closed(o); });
    var me = app.viewSide, other = me === 'z' ? 'k' : 'z';
    var work = open.filter(function (o) { return o.kind !== '聞くこと' && o.kind !== 'メモ'; });
    var ask = open.filter(function (o) { return o.kind === '聞くこと'; }).sort(byDue);
    var memo = open.filter(function (o) { return o.kind === 'メモ'; }).sort(byDue);

    if (me === 'k') {
      var top = work.filter(function (o) { return o.turn === 'k' && (o.state === '声かけ中' || UI.isLate(o)); }).sort(byCall);
      var g = el('section', { class: 'group now' }, [el('div', { class: 'group-head' }, [el('span', { text: 'いまお願いしたいこと' })])]);
      if (!top.length) g.appendChild(el('div', { class: 'empty', text: 'いまはありません' }));
      top.forEach(function (o) { g.appendChild(card(app, o)); });
      home.appendChild(g);
      home.appendChild(group('', sideName(app, 'k') + 'の番', work.filter(function (o) { return o.turn === 'k'; }).sort(byDue), function (o) { return row(app, o); }));
      var waiting = work.filter(function (o) { return o.state === '確認待ち'; }).sort(byDue);
      if (waiting.length) home.appendChild(group('', '確認待ち（送ってある）', waiting, function (o) { return row(app, o); }));
      home.appendChild(group('', sideName(app, 'z') + 'の番', work.filter(function (o) { return o.turn === 'z' && o.state !== '確認待ち'; }).sort(byDue), function (o) { return row(app, o); }));
    } else {
      // 税理士側がいま動くもの＝自分の番・確認待ち（写真を見る）・「いつできそうか」が出ている「まだ」
      var needMe = function (o) { return o.turn === 'z' || o.state === '確認待ち' || (o.state === 'まだ' && !!o.when); };
      var first = function (o) { return o.state === '確認待ち' ? 0 : (o.state === 'まだ' ? 1 : 2); };
      var mine = work.filter(needMe).sort(function (a, b) { return first(a) - first(b) || byDue(a, b); });
      var late = work.filter(function (o) { return !needMe(o) && UI.isLate(o); }).sort(byDue);
      var theirs = work.filter(function (o) { return !needMe(o) && !UI.isLate(o); }).sort(byCall);
      home.appendChild(group('now', 'いま' + sideName(app, 'z') + 'が動くもの', mine, function (o) { return row(app, o); }, 'ありません'));
      if (late.length) home.appendChild(group('late', '期限を過ぎている（' + sideName(app, 'k') + 'の番）', late, function (o) { return row(app, o); }));
      home.appendChild(group('', sideName(app, 'k') + 'の番', theirs, function (o) { return row(app, o); }, 'ありません'));
    }
    if (ask.length) home.appendChild(group('', '聞くこと', ask, function (o) { return row(app, o, { turn: true }); }));
    if (me === 'z' && memo.length) home.appendChild(group('', 'メモ（相手には見せない）', memo, function (o) { return row(app, o); }));
    closedGroup(app, items.filter(closed), home);
  }

  return { render: render };
})();
