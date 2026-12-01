// reply.js — 2段目：返事のやりとり
//   顧問先側＝［済み＋写真］［まだ → 理由 → いつできそうか］
//   税理士側＝確認待ちの写真を見て［OK］［やり直し］／「いつできそうか」に［それでOK］［電話する］／LINEに貼る1行
var REPLY = (function () {
  var el = UI.el;
  var WHY = [['時間がない', '時間がない'], ['相手待ち', '相手待ち（メンバー・業者など）'], ['やり方が分からない', 'やり方が分からない']];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function endOfDay(addDays) {
    var d = new Date();
    d.setDate(d.getDate() + addDays);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' 23:59';
  }

  function run(box, promise, doneText) {
    box.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
    UI.toast('送っています…');
    return promise.then(function (res) {
      MAIN.putItem(res.item);
      UI.toast(doneText);
      EDIT.close();
    }).catch(function (e) {
      box.querySelectorAll('button').forEach(function (b) { b.disabled = false; });
      if (e.res && e.res.item) MAIN.putItem(e.res.item);
      UI.toast(e.message, true);
    });
  }

  // 送ってある写真（押すと読み込んで出す）
  function photos(o) {
    if (!o.files || !o.files.length) return null;
    var box = el('div', { class: 'photos' }, [el('div', { class: 'hint', text: '送ってある写真（' + o.files.length + '枚）押すと開きます' })]);
    o.files.forEach(function (f, i) {
      var slot = el('div', { class: 'photo-slot' });
      var btn = el('button', { class: 'ghost', text: '写真' + (i + 1) + '（' + String(f.at || '').slice(5, 16) + '）', onclick: function () {
        btn.disabled = true;
        btn.textContent = '読んでいます…';
        API.post('file', { no: o.no, id: f.id }).then(function (res) {
          slot.innerHTML = '';
          slot.appendChild(el('img', { class: 'photo', src: 'data:image/jpeg;base64,' + res.data, alt: '写真' + (i + 1) }));
        }).catch(function (e) { btn.disabled = false; btn.textContent = '写真' + (i + 1); UI.toast(e.message, true); });
      } });
      slot.appendChild(btn);
      box.appendChild(slot);
    });
    return box;
  }

  // ── 顧問先側 ──
  function canReply(o) {
    return o.kind === 'やること' && o.turn === 'k' && ['置いてある', '声かけ中', 'まだ'].indexOf(o.state) >= 0;
  }

  function komon(app, o) {
    if (app.me.side !== 'k' || !canReply(o)) return null;
    var box = el('div', { class: 'reply' });
    var area = el('div', {});
    var btns = el('div', { class: 'btns' }, [
      el('button', { class: 'btn main', text: o.proof ? '済み＋写真を送る' : '済みにする', onclick: function () { o.proof ? showDone() : sendDone([]); } }),
      el('button', { class: 'btn', text: 'まだ', onclick: showMada })
    ]);

    function sendDone(files) {
      if (!o.proof && !confirm('#' + o.no + ' を済みにしますか？')) return;
      run(box, API.post('done', { no: o.no, files: files }), o.proof ? '送りました。確認を待ちます' : '済みにしました');
    }

    function showDone() {
      area.innerHTML = '';
      var picked = [];
      var input = el('input', { type: 'file', accept: 'image/*', multiple: true });
      var list = el('div', { class: 'thumbs' });
      var send = el('button', { class: 'btn main', text: '送る', disabled: true, onclick: function () {
        send.disabled = true;
        UI.toast('写真を小さくしています…');
        Promise.all(picked.map(UI.shrink)).then(function (datas) {
          sendDone(datas.map(function (d, i) { return { name: 'p' + (i + 1) + '.jpg', data: d }; }));
        }).catch(function (e) { send.disabled = false; UI.toast('写真を読めませんでした（' + e.message + '）', true); });
      } });
      input.addEventListener('change', function () {
        picked = Array.prototype.slice.call(input.files, 0, 6);
        list.innerHTML = '';
        picked.forEach(function (f) { list.appendChild(el('img', { class: 'thumb', src: URL.createObjectURL(f), alt: f.name })); });
        send.disabled = !picked.length;
        if (input.files.length > 6) UI.toast('写真は6枚までです（先の6枚を使います）', true);
      });
      area.appendChild(el('div', { class: 'field' }, [el('label', { text: '写真・スクショを選ぶ（6枚まで）' }), input]));
      area.appendChild(list);
      area.appendChild(el('div', { class: 'btns' }, [send]));
    }

    function showMada() {
      area.innerHTML = '';
      area.appendChild(el('div', { class: 'hint', text: 'まだの理由を選んでください' }));
      var whyBox = el('div', { class: 'btns col' });
      WHY.forEach(function (w) {
        whyBox.appendChild(el('button', { class: 'btn', text: w[1], onclick: function () { pickWhen(w[0]); } }));
      });
      area.appendChild(whyBox);
    }

    function pickWhen(why) {
      if (why === 'やり方が分からない') {
        run(box, API.post('mada', { no: o.no, why: why, when: '' }), '伝えました。連絡を待ってください');
        return;
      }
      area.innerHTML = '';
      area.appendChild(el('div', { class: 'hint', text: '理由：' + why + '　→　いつできそうですか' }));
      function send(when) { run(box, API.post('mada', { no: o.no, why: why, when: when }), '伝えました'); }
      var pick = el('input', { type: 'datetime-local' });
      area.appendChild(el('div', { class: 'btns' }, [
        el('button', { class: 'btn', text: '今日中', onclick: function () { send(endOfDay(0)); } }),
        el('button', { class: 'btn', text: '明日', onclick: function () { send(endOfDay(1)); } })
      ]));
      area.appendChild(el('div', { class: 'field' }, [el('label', { text: '日付を選ぶ' }), pick]));
      area.appendChild(el('div', { class: 'btns' }, [el('button', { class: 'btn main', text: 'この日で伝える', onclick: function () {
        if (!pick.value) { UI.toast('日付を選んでください', true); return; }
        send(UI.inputToDue(pick.value));
      } })]));
    }

    box.appendChild(btns);
    box.appendChild(area);
    return box;
  }

  // ── 税理士側 ──
  function lineText(app, o) {
    var t = '【進行ボード】#' + o.no + ' ' + o.title;
    if (o.due) t += '\n期限：' + UI.dueText(o.due);
    // リンクは付けない。iPhoneではLINEから開いた画面とホーム画面のアプリで鍵が別＝リンクを押しても開けないため
    return t + '\nホーム画面の「進行ボード」を開いて、#' + o.no + ' を押してください';
  }

  function zei(app, o) {
    var box = el('div', { class: 'reply' });
    var has = false;
    if (o.state === '確認待ち') {
      has = true;
      box.appendChild(el('div', { class: 'reply-title', text: app.me.board.komon + 'から「済み」が届いています。写真を見て確かめてください' }));
      var p = photos(o);
      if (p) box.appendChild(p);
      box.appendChild(el('div', { class: 'btns' }, [
        el('button', { class: 'btn main', text: 'OK（済みにする）', onclick: function () { run(box, API.post('ok', { no: o.no }), '済みにしました'); } }),
        el('button', { class: 'btn warn', text: 'やり直し', onclick: function () {
          var note = prompt('どこを直してほしいかを1行で（' + app.me.board.komon + 'に見えます）');
          if (note && note.trim()) run(box, API.post('redo', { no: o.no, note: note.trim() }), '戻しました');
        } })
      ]));
    } else {
      var p2 = photos(o);
      if (p2) { has = true; box.appendChild(p2); }
    }
    if (o.state === 'まだ') {
      has = true;
      box.appendChild(el('div', { class: 'reply-title', text: app.me.board.komon + '：まだ（' + (o.why || '') + '）' + (o.when ? '　できそうな日 ' + UI.dueText(o.when) : '') }));
      var b = el('div', { class: 'btns' });
      if (o.when) b.appendChild(el('button', { class: 'btn main', text: 'それでOK（期限を ' + UI.dueText(o.when) + ' に）', onclick: function () { run(box, API.post('whenok', { no: o.no }), '期限を変えました'); } }));
      if (o.when) b.appendChild(el('button', { class: 'btn', text: '電話する', onclick: function () { run(box, API.post('denwa', { no: o.no }), '「電話する」にしました'); } }));
      box.appendChild(b);
    }
    if (o.kind === 'やること' && o.turn === 'k' && o.show && o.state !== '済み' && o.state !== '取り下げ') {
      has = true;
      box.appendChild(el('div', { class: 'btns' }, [el('button', { class: 'btn', text: 'LINEに貼る1行をコピー', onclick: function () {
        var t = lineText(app, o);
        navigator.clipboard.writeText(t).then(function () { UI.toast('コピーしました'); }).catch(function () { prompt('コピーしてください', t); });
      } })]));
    }
    return has ? box : null;
  }

  return { komon: komon, zei: zei, photos: photos };
})();
