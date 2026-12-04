// listpc.js — パソコン用の一覧（画面の幅が広い・税理士側が自分の画面を見ているときだけ）
//   1件1行の表・しぼり込み・並べ替え・何件かまとめて「済み／取り下げ／期限を変える」
//   件を押すと、右側に件の詳細（edit.js の板）が出る。スマホの並び（list.js）は変えない
var LISTPC = (function () {
  var el = UI.el;
  var MIN_WIDTH = 1000;
  var VIEWS = [['open', '残っている'], ['mine', 'いま自分が動く'], ['late', '期限切れ'], ['closed', '済み・取り下げ'], ['all', 'すべて']];
  var COLS = [['no', '#'], ['kind', '種類'], ['kubun', '区分'], ['who', '人'], ['title', '件名'], ['turn', '番'], ['state', '状態'], ['due', '期限'], ['up', '更新']];
  var f = { view: 'open', turn: '', kind: '', q: '' };
  var sort = { key: 'pri', asc: true };
  var picked = {};
  var lastOpen = 0;
  var busy = false;
  var tableBox = null, bulkBox = null, countBox = null;

  function on(app) {
    return !!app.me && app.me.side === 'z' && app.viewSide === 'z' && window.innerWidth >= MIN_WIDTH;
  }

  function closed(o) { return o.state === '済み' || o.state === '取り下げ'; }
  function needMe(o) { return !closed(o) && o.kind !== 'メモ' && (o.turn === 'z' || o.state === '確認待ち' || (o.state === 'まだ' && !!o.when)); }
  function sideName(app, side) { return side === 'z' ? app.me.board.zei : app.me.board.komon; }

  function hit(app, o) {
    if (app.kubun && o.kubun !== app.kubun) return false;
    if (!UI.hasWho(o, app.who)) return false;
    if (f.turn && o.turn !== f.turn) return false;
    if (f.kind && o.kind !== f.kind) return false;
    if (f.view === 'open' && closed(o)) return false;
    if (f.view === 'closed' && !closed(o)) return false;
    if (f.view === 'late' && !UI.isLate(o)) return false;
    if (f.view === 'mine' && !needMe(o)) return false;
    if (f.q) {
      var text = ('#' + o.no + ' ' + o.title + ' ' + (o.body || '') + ' ' + (o.after || '') + ' ' + (o.link || '')).toLowerCase();
      var words = f.q.toLowerCase().split(/[\s　]+/).filter(Boolean);
      for (var i = 0; i < words.length; i++) if (text.indexOf(words[i]) < 0) return false;
    }
    return true;
  }

  function sortValue(o, key) {
    if (key === 'no') return o.no;
    if (key === 'due') return o.due || '9999';
    return String(o[key] == null ? '' : o[key]);
  }
  // 優先の順：税理士側が動く件（確認待ち→「いつできそうか」つきのまだ→期限切れ→そのほか）→ 相手の番の期限切れ → 声かけ中・まだ → 相手の番 → 相手に聞くこと → メモ → 済み・取り下げ
  //   同じ段の中は期限の近い順（期限なしは後ろ）→ 番号順
  function rank(o) {
    if (closed(o)) return 9;
    if (o.kind === 'メモ') return 8;
    var late = UI.isLate(o);
    if (needMe(o)) return o.state === '確認待ち' ? 0 : (o.state === 'まだ' ? 1 : (late ? 2 : 3));
    if (late) return 4;
    if (o.state === '声かけ中' || o.state === 'まだ') return 5;
    return o.kind === '聞くこと' ? 7 : 6;
  }
  function compare(a, b) {
    if (sort.key === 'pri') {
      var r = rank(a) - rank(b);
      if (r) return r;
      var p = a.due || '9999', q = b.due || '9999';
      return p < q ? -1 : p > q ? 1 : a.no - b.no;
    }
    var x = sortValue(a, sort.key), y = sortValue(b, sort.key);
    var c = x < y ? -1 : x > y ? 1 : 0;
    if (!sort.asc) c = -c;
    return c || a.no - b.no;
  }

  function chips(list, current, pick) {
    return el('div', { class: 'pc-chips' }, list.map(function (p) {
      return el('button', { class: 'chip' + (current === p[0] ? ' on' : ''), text: p[1], onclick: function () { pick(p[0]); } });
    }));
  }

  function pickedList(app) {
    return app.items.filter(function (o) { return picked[o.no]; });
  }

  // ── まとめて操作 ──
  function runBulk(app, list, makePatch, doneText) {
    if (busy || !list.length) return;
    busy = true;
    var ok = 0, ng = [];
    paintBulk(app);
    function next(i) {
      if (i >= list.length) {
        busy = false;
        picked = {};
        ng.forEach(function (n) { picked[n] = true; });
        UI.toast(ng.length ? ok + '件 ' + doneText + '・できなかった件：#' + ng.join(' #') + '（選んだままにしてあります）' : ok + '件 ' + doneText, ng.length > 0);
        render(app);
        return;
      }
      var o = list[i];
      UI.toast('保存しています… ' + (i + 1) + '／' + list.length);
      API.post('update', { no: o.no, patch: makePatch(o), up: o.up }).then(function (res) {
        ok++;
        MAIN.putItem(res.item);
      }).catch(function (e) {
        ng.push(o.no);
        if (e.res && e.res.item) MAIN.putItem(e.res.item);
      }).then(function () { next(i + 1); });
    }
    next(0);
  }

  function paintBulk(app) {
    if (!bulkBox) return;
    var list = pickedList(app);
    bulkBox.innerHTML = '';
    bulkBox.hidden = !list.length;
    if (!list.length) return;
    var open = list.filter(function (o) { return !closed(o); });
    var shut = list.filter(closed);
    var fDue = el('input', { type: 'datetime-local', class: 'pc-due' });
    var kids = [el('span', { class: 'pc-bulk-count', text: list.length + '件を選んでいます' })];
    if (open.length) {
      kids.push(el('button', { class: 'ghost', text: '済みにする', onclick: function () {
        if (confirm(open.length + '件を「済み」にしますか？\n#' + open.map(function (o) { return o.no; }).join(' #'))) runBulk(app, open, function () { return { state: '済み' }; }, '済みにしました');
      } }));
      kids.push(el('button', { class: 'ghost warn', text: '取り下げ', onclick: function () {
        if (confirm(open.length + '件を取り下げますか？（消えずに「済み・取り下げ」に残ります）\n#' + open.map(function (o) { return o.no; }).join(' #'))) runBulk(app, open, function () { return { state: '取り下げ' }; }, '取り下げました');
      } }));
      kids.push(el('span', { class: 'pc-sep', text: '期限' }));
      kids.push(fDue);
      kids.push(el('button', { class: 'ghost', text: 'この期限にする', onclick: function () {
        var due = UI.inputToDue(fDue.value);
        var target = open.filter(function (o) { return o.kind !== '聞くこと'; });
        if (!due) { UI.toast('期限の日時を入れてください', true); return; }
        if (!target.length) { UI.toast('「聞くこと」には期限を付けません', true); return; }
        if (confirm(target.length + '件の期限を ' + UI.dueText(due) + ' にしますか？')) runBulk(app, target, function () { return { due: due }; }, '期限を変えました');
      } }));
    }
    if (shut.length && !open.length) {
      kids.push(el('button', { class: 'ghost', text: '元に戻す（置いてある）', onclick: function () {
        if (confirm(shut.length + '件を「置いてある」に戻しますか？')) runBulk(app, shut, function () { return { state: '置いてある' }; }, '戻しました');
      } }));
    }
    kids.push(el('button', { class: 'ghost', text: '選ぶのをやめる', onclick: function () { picked = {}; paintTable(app); paintBulk(app); } }));
    kids.forEach(function (k) { if (busy && k.tagName === 'BUTTON') k.disabled = true; bulkBox.appendChild(k); });
  }

  // ── 表 ──
  function stateCell(o) {
    var kids = [];
    if (o.state === '声かけ中' || o.state === '確認待ち') kids.push(el('span', { class: 'badge call', text: o.state }));
    else if (o.state === 'まだ') kids.push(el('span', { class: 'badge', text: 'まだ' + (o.why ? '：' + o.why : '') }));
    else kids.push(el('span', { text: o.state }));
    if (o.state === 'まだ' && o.when) kids.push(el('span', { class: 'pc-sub', text: ' ' + UI.dueText(o.when) + 'ならできる' }));
    if (o.state !== 'まだ' && o.why && o.why.indexOf('やり直し') === 0) kids.push(el('span', { class: 'badge late', text: 'やり直し' }));
    return kids;
  }

  function titleCell(o) {
    var kids = [el('span', { class: 'pc-title', text: o.title })];
    var marks = [];
    if (!o.show && o.kind !== 'メモ') marks.push('見せない');
    if (o.proof && o.kind === 'やること') marks.push('写真が要る');
    if (o.files && o.files.length) marks.push('写真' + o.files.length + '枚');
    if (marks.length) kids.push(el('span', { class: 'pc-sub', text: '　' + marks.join('・') }));
    if (o.body) kids.push(el('div', { class: 'pc-body', text: o.body }));
    return kids;
  }

  function paintTable(app) {
    if (!tableBox) return;
    var rows = app.items.filter(function (o) { return hit(app, o); }).sort(compare);
    countBox.textContent = rows.length + '件（全 ' + app.items.length + '件）';
    tableBox.innerHTML = '';
    var allPicked = rows.length > 0 && rows.every(function (o) { return picked[o.no]; });
    var headAll = el('input', { type: 'checkbox', checked: allPicked, 'aria-label': '出ている件をぜんぶ選ぶ' });
    headAll.addEventListener('change', function () {
      rows.forEach(function (o) { if (headAll.checked) picked[o.no] = true; else delete picked[o.no]; });
      paintTable(app);
      paintBulk(app);
    });
    var headRow = el('tr', {}, [el('th', { class: 'pc-c-chk' }, [headAll])].concat(COLS.map(function (c) {
      var mark = sort.key === c[0] ? (sort.asc ? ' ▲' : ' ▼') : '';
      return el('th', { class: 'pc-c-' + c[0] + ' pc-sort', text: c[1] + mark, onclick: function () {
        if (sort.key === c[0]) sort.asc = !sort.asc; else { sort.key = c[0]; sort.asc = true; }
        render(app);
      } });
    })));
    var body = el('tbody');
    rows.forEach(function (o) {
      var late = UI.isLate(o);
      var chk = el('input', { type: 'checkbox', checked: !!picked[o.no], 'aria-label': '#' + o.no + ' を選ぶ' });
      chk.addEventListener('change', function () {
        if (chk.checked) picked[o.no] = true; else delete picked[o.no];
        tr.classList.toggle('picked', chk.checked);
        headAll.checked = rows.every(function (r) { return picked[r.no]; });
        paintBulk(app);
      });
      var chkCell = el('td', { class: 'pc-c-chk' }, [chk]);
      chkCell.addEventListener('click', function (e) { e.stopPropagation(); });
      var cls = (closed(o) ? 'closed ' : '') + (picked[o.no] ? 'picked ' : '') + (lastOpen === o.no ? 'opened ' : '') + (needMe(o) ? 'mine' : '');
      var tr = el('tr', { class: cls, onclick: function () { lastOpen = o.no; EDIT.open(app, o); paintTable(app); } }, [
        chkCell,
        el('td', { class: 'pc-c-no', text: '#' + o.no }),
        el('td', { class: 'pc-c-kind', text: o.kind }),
        el('td', { class: 'pc-c-kubun', text: o.kubun }),
        el('td', { class: 'pc-c-who', text: o.who || '' }),
        el('td', { class: 'pc-c-title' }, titleCell(o)),
        el('td', { class: 'pc-c-turn', text: sideName(app, o.turn) }),
        el('td', { class: 'pc-c-state' }, stateCell(o)),
        el('td', { class: 'pc-c-due' + (late ? ' late' : ''), text: o.due ? (late ? '切れ ' : '') + UI.dueText(o.due) : '' }),
        el('td', { class: 'pc-c-up', text: String(o.up || '').slice(5, 10).replace('-', '/') })
      ]);
      body.appendChild(tr);
    });
    tableBox.appendChild(el('table', { class: 'pc-table' }, [el('thead', {}, [headRow]), body]));
    if (!rows.length) tableBox.appendChild(el('div', { class: 'empty', text: 'この条件に合う件はありません' }));
  }

  function kubunChips(app) {
    var used = {};
    app.items.forEach(function (o) { if (o.kubun) used[o.kubun] = 1; });
    var list = (app.me.board.kubun || []).filter(function (k) { return used[k]; });
    Object.keys(used).forEach(function (k) { if (list.indexOf(k) < 0) list.push(k); });
    if (list.length < 2) { app.kubun = ''; return null; }
    var pairs = [['', 'すべて']].concat(list.map(function (k) { return [k, k]; }));
    return chips(pairs, app.kubun, function (k) { app.kubun = k; render(app); });
  }

  function whoChips(app) {
    var list = UI.whoList(app.items);
    if (list.indexOf(app.who) < 0) app.who = '';
    if (!list.length) return null;
    var pairs = [['', 'すべて']].concat(list.map(function (w) { return [w, w]; }));
    return chips(pairs, app.who, function (w) { app.who = w; render(app); });
  }

  function line(label, node) {
    return node ? el('div', { class: 'pc-line' }, [el('span', { class: 'pc-label', text: label }), node]) : null;
  }

  function render(app) {
    var home = document.getElementById('home');
    home.innerHTML = '';
    document.getElementById('kubunBar').innerHTML = '';
    document.getElementById('whoBar').innerHTML = '';
    var known = {};
    app.items.forEach(function (o) { known[o.no] = 1; });
    Object.keys(picked).forEach(function (n) { if (!known[n]) delete picked[n]; });

    var fQ = el('input', { type: 'search', class: 'pc-q', placeholder: 'さがす（件名・説明・番号。空白で区切ると両方を含む件）', value: f.q });
    fQ.addEventListener('input', function () { f.q = fQ.value.trim(); paintTable(app); });
    var kinds = [['', 'すべて'], ['やること', 'やること'], ['送るもの', '送るもの'], ['聞くこと', '聞くこと'], ['メモ', 'メモ']];
    var turns = [['', '両方'], ['z', sideName(app, 'z')], ['k', sideName(app, 'k')]];
    countBox = el('span', { class: 'pc-count' });
    bulkBox = el('div', { class: 'pc-bulk', hidden: true });
    tableBox = el('div', { class: 'pc-tablebox' });

    var bar = el('div', { class: 'pc-bar' }, [
      line('表示', chips(VIEWS, f.view, function (v) { f.view = v; render(app); })),
      line('番', chips(turns, f.turn, function (v) { f.turn = v; render(app); })),
      line('種類', chips(kinds, f.kind, function (v) { f.kind = v; render(app); })),
      line('区分', kubunChips(app)),
      line('人', whoChips(app)),
      line('並び', chips([['pri', '優先の順'], ['due', '期限の近い順'], ['no', '番号順']], sort.key, function (v) { sort.key = v; sort.asc = true; render(app); })),
      el('div', { class: 'pc-line' }, [el('span', { class: 'pc-label', text: 'さがす' }), fQ, countBox])
    ]);
    home.appendChild(bar);
    home.appendChild(bulkBox);
    home.appendChild(tableBox);
    paintTable(app);
    paintBulk(app);
  }

  return { on: on, render: render };
})();
