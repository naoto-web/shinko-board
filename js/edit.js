// edit.js — 件の詳細・直す・足す（下から出る板）
//   書けるのは税理士側だけ（1段目）。顧問先側と「相手の画面」は読むだけ
var EDIT = (function () {
  var el = UI.el;
  var KINDS = ['やること', '送るもの', '聞くこと', 'メモ'];
  var KIND_HINT = {
    'やること': '相手に動いてもらう作業。1件に作業は1つ',
    '送るもの': 'こちらが送る・用意するもの',
    '聞くこと': '相手に聞く論点。期限・声かけなしで一覧に置く',
    'メモ': 'こちらだけのメモ。相手には出ない'
  };

  function close() {
    document.getElementById('sheet').hidden = true;
    document.getElementById('sheetBody').innerHTML = '';
  }

  function show(kids) {
    var body = document.getElementById('sheetBody');
    body.innerHTML = '';
    kids.forEach(function (k) { if (k) body.appendChild(k); });
    document.getElementById('sheet').hidden = false;
    body.scrollTop = 0;
  }

  function head(title) {
    return el('div', { class: 'sheet-head' }, [el('h2', { text: title }), el('button', { class: 'ghost', text: '閉じる', onclick: close })]);
  }

  function sideName(app, side) { return side === 'z' ? app.me.board.zei : app.me.board.komon; }

  // ── 読むだけ ──
  function readOnly(app, o) {
    var dl = el('dl', { class: 'read' });
    function add(k, v) { if (v) { dl.appendChild(el('dt', { text: k })); dl.appendChild(el('dd', { text: v })); } }
    add('種類', o.kind);
    add('どっちの番', sideName(app, o.turn) + 'の番');
    add('状態', o.state);
    add('期限', o.due ? UI.dueText(o.due) + (UI.isLate(o) ? '（過ぎています）' : '') : '');
    add('期限を過ぎたら', o.after);
    add('区分', o.kubun);
    add('人', o.who);
    add('くわしい説明', o.body);
    add('証拠', o.kind === 'やること' ? (o.proof ? '写真・スクショが要る' : '要らない') : '');
    var redo = (o.why && o.why.indexOf('やり直し') === 0) ? el('div', { class: 'reply-title warn', text: o.why }) : null;
    var mada = (o.state === 'まだ') ? el('div', { class: 'hint', text: '「まだ」と伝えてあります（' + (o.why || '') + (o.when ? '・できそうな日 ' + UI.dueText(o.when) : '') + '）' }) : null;
    var wait = (o.state === '確認待ち') ? el('div', { class: 'hint', text: '送ってあります。' + sideName(app, 'z') + 'の確認を待っています' }) : null;
    show([head('#' + o.no + ' ' + o.title), redo, mada, wait, REPLY.komon(app, o), dl, app.me.side === 'k' ? REPLY.photos(o) : null]);
  }

  // ── 直す・足す ──
  function form(app, o) {
    var isNew = !o;
    var v = o ? JSON.parse(JSON.stringify(o)) : { kind: 'やること', title: '', body: '', kubun: app.kubun || '', turn: 'k', state: '置いてある', due: '', after: '', proof: true, show: true, who: '', link: '' };
    var turnTouched = !isNew, proofTouched = !isNew;
    var busy = false;

    var fTitle = el('input', { type: 'text', value: v.title, placeholder: '例：会社印の注文の画面のスクショを送る' });
    var fBody = el('textarea', {});
    fBody.value = v.body;
    var fKind = el('select', {}, KINDS.map(function (k) { return el('option', { value: k, text: k, selected: k === v.kind }); }));
    var kindHint = el('div', { class: 'hint', text: KIND_HINT[v.kind] });
    var kubunList = [''].concat(app.me.board.kubun || []);
    if (v.kubun && kubunList.indexOf(v.kubun) < 0) kubunList.push(v.kubun);
    var fKubun = el('select', {}, kubunList.map(function (k) { return el('option', { value: k, text: k || '（なし）', selected: k === v.kubun }); }));
    var fDue = el('input', { type: 'datetime-local', value: UI.dueToInput(v.due) });
    var fAfter = el('input', { type: 'text', value: v.after, placeholder: '例：12/5 9:00 に電話します' });
    var whoId = 'whoList' + Date.now();
    var fWho = el('input', { type: 'text', value: v.who || '', list: whoId, placeholder: 'だれの分か（複数は「・」で区切る）' });
    var whoData = el('datalist', { id: whoId }, UI.whoList(app.items).map(function (w) { return el('option', { value: w }); }));
    var fLink = el('input', { type: 'text', value: v.link, placeholder: 'カレンダーの予定・正本mdの場所（相手には出ない）' });
    var fProof = el('input', { type: 'checkbox', checked: v.proof });
    var fShow = el('input', { type: 'checkbox', checked: v.show });
    var segZ = el('button', { type: 'button', text: sideName(app, 'z') + 'の番' });
    var segK = el('button', { type: 'button', text: sideName(app, 'k') + 'の番' });
    var proofRow = el('label', { class: 'check' }, [fProof, el('span', { text: '済みにするとき写真・スクショが要る' })]);
    var showRow = el('label', { class: 'check' }, [fShow, el('span', { text: sideName(app, 'k') + 'に見せる' })]);
    var dueWrap = el('div', {}, []);

    function paintTurn() { segZ.className = v.turn === 'z' ? 'on' : ''; segK.className = v.turn === 'k' ? 'on' : ''; }
    segZ.addEventListener('click', function () { v.turn = 'z'; turnTouched = true; paintTurn(); });
    segK.addEventListener('click', function () { v.turn = 'k'; turnTouched = true; paintTurn(); });
    fProof.addEventListener('change', function () { proofTouched = true; });

    function paintKind() {
      var k = fKind.value;
      kindHint.textContent = KIND_HINT[k];
      if (!turnTouched) { v.turn = (k === '送るもの' || k === 'メモ') ? 'z' : 'k'; paintTurn(); }
      if (!proofTouched) fProof.checked = k === 'やること';
      proofRow.hidden = k !== 'やること';
      showRow.hidden = k === 'メモ';
      dueWrap.hidden = k === '聞くこと';
    }
    fKind.addEventListener('change', paintKind);

    dueWrap.appendChild(el('div', { class: 'field' }, [el('label', { text: '期限（時刻まで）' }), fDue]));
    dueWrap.appendChild(el('div', { class: 'field' }, [el('label', { text: '期限を過ぎたら（相手にも見える）' }), fAfter]));

    function collect() {
      var k = fKind.value;
      return {
        kind: k, title: fTitle.value.trim(), body: fBody.value, kubun: fKubun.value, turn: v.turn,
        due: k === '聞くこと' ? '' : UI.inputToDue(fDue.value), after: k === '聞くこと' ? '' : fAfter.value.trim(),
        proof: k === 'やること' ? fProof.checked : false, show: k === 'メモ' ? false : fShow.checked, link: fLink.value.trim(), who: fWho.value.trim()
      };
    }

    function send(patch, doneText) {
      if (busy) return;
      var data = collect();
      Object.keys(patch || {}).forEach(function (k) { data[k] = patch[k]; });
      if (!data.title) { UI.toast('件名を入れてください', true); return; }
      busy = true;
      btnBox.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
      UI.toast('保存しています…');
      var p = isNew ? API.post('add', { item: data }) : API.post('update', { no: o.no, patch: data, up: o.up });
      p.then(function (res) {
        MAIN.putItem(res.item);
        UI.toast(doneText || (isNew ? '#' + res.item.no + ' を足しました' : '保存しました'));
        close();
      }).catch(function (e) {
        busy = false;
        btnBox.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
        if (e.res && e.res.item) MAIN.putItem(e.res.item);
        UI.toast(e.message, true);
      });
    }

    var btnBox = el('div', { class: 'btns' });
    btnBox.appendChild(el('button', { class: 'btn main', text: isNew ? '足す' : '保存', onclick: function () { send(); } }));
    if (!isNew) {
      var closedNow = o.state === '済み' || o.state === '取り下げ';
      var canCall = o.kind === 'やること' || o.kind === '送るもの';
      if (closedNow) {
        btnBox.appendChild(el('button', { class: 'btn', text: '元に戻す（置いてある）', onclick: function () { send({ state: '置いてある' }, '戻しました'); } }));
      } else {
        if (canCall && o.state !== '声かけ中') btnBox.appendChild(el('button', { class: 'btn', text: '声かけにする', onclick: function () { send({ state: '声かけ中' }, '声かけにしました'); } }));
        if (o.state === '声かけ中') btnBox.appendChild(el('button', { class: 'btn', text: '声かけを外す', onclick: function () { send({ state: '置いてある' }, '声かけを外しました'); } }));
        btnBox.appendChild(el('button', { class: 'btn', text: '済みにする', onclick: function () { send({ state: '済み' }, '済みにしました'); } }));
        btnBox.appendChild(el('button', { class: 'btn warn', text: '取り下げ', onclick: function () { if (confirm('#' + o.no + ' を取り下げますか？（消えずに「済み・取り下げ」に残ります）')) send({ state: '取り下げ' }, '取り下げました'); } }));
      }
    }

    var hist = el('div', { class: 'hist' });
    if (!isNew) {
      hist.appendChild(el('button', { class: 'ghost', text: '履歴を見る', onclick: function () {
        hist.innerHTML = '読んでいます…';
        API.post('history', { no: o.no }).then(function (res) {
          hist.innerHTML = '';
          res.rows.reverse().forEach(function (r) { hist.appendChild(el('div', { text: r[0].slice(5, 16) + '　' + r[2] + '　' + r[3] + '　' + r[4] })); });
        }).catch(function (e) { hist.textContent = e.message; });
      } }));
    }

    var stateLine = isNew ? null : el('div', { class: 'hint', text: '状態：' + o.state + (o.why ? '（' + o.why + '）' : '') + '　足した人：' + (o.by || '') + '　' + (o.at || '').slice(0, 16) });

    show([
      head(isNew ? '件を足す' : '#' + o.no),
      stateLine,
      isNew ? null : REPLY.zei(app, o),
      el('div', { class: 'field' }, [el('label', { text: '件名（1件に作業は1つ）' }), fTitle]),
      el('div', { class: 'two' }, [
        el('div', { class: 'field' }, [el('label', { text: '種類' }), fKind]),
        el('div', { class: 'field' }, [el('label', { text: '区分' }), fKubun])
      ]),
      kindHint,
      el('div', { class: 'field' }, [el('label', { text: 'どっちの番' }), el('div', { class: 'seg' }, [segZ, segK])]),
      el('div', { class: 'field' }, [el('label', { text: '人（しぼり込みに使う）' }), fWho, whoData]),
      dueWrap,
      el('div', { class: 'field' }, [el('label', { text: 'くわしい説明' }), fBody]),
      proofRow, showRow,
      el('div', { class: 'field' }, [el('label', { text: 'つながり' }), fLink]),
      btnBox, hist
    ]);
    paintTurn();
    paintKind();
    if (isNew) fTitle.focus();
  }

  function open(app, o) {
    if (app.me.side === 'z' && app.viewSide === 'z') form(app, o);
    else readOnly(app, o);
  }

  function add(app) { form(app, null); }

  document.addEventListener('click', function (e) { if (e.target && e.target.getAttribute && e.target.getAttribute('data-close')) close(); });

  return { open: open, add: add, close: close };
})();
