// ui.js — 画面の小さな部品（要素づくり・お知らせ・期限の表示）
var UI = (function () {
  var WEEK = ['日', '月', '火', '水', '木', '金', '土'];

  function el(tag, attrs, kids) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v == null || v === false) return;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  var toastTimer = null;
  function toast(text, isErr) {
    var t = document.getElementById('toast');
    t.textContent = text;
    t.className = 'toast' + (isErr ? ' err' : '');
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, isErr ? 6000 : 2200);
  }

  // 期限の文字（2026-12-04 か 2026-12-04 18:00）→ Date。時刻なしはその日の終わり
  function dueDate(s) {
    if (!s) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})(?: (\d{2}):(\d{2}))?$/.exec(s);
    if (!m) return null;
    if (m[4] == null) return new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59);
    return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], 0);
  }

  function isLate(item) {
    if (item.state === '済み' || item.state === '取り下げ') return false;
    var d = dueDate(item.due);
    return !!d && d.getTime() < Date.now();
  }

  function dueText(s) {
    var d = dueDate(s);
    if (!d) return '';
    var t = (d.getMonth() + 1) + '/' + d.getDate() + '(' + WEEK[d.getDay()] + ')';
    if (s.length > 10) t += ' ' + s.slice(11);
    return t;
  }

  // 期限の文字 ⇔ 入力欄（datetime-local）の値
  function dueToInput(s) {
    if (!s) return '';
    return s.length > 10 ? s.replace(' ', 'T') : s + 'T23:59';
  }
  function inputToDue(v) { return v ? v.replace('T', ' ').slice(0, 16) : ''; }

  // 写真を長い辺1600pxまでのJPEGにして、base64の文字で返す（送る量を小さくする）
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var max = 1600, s = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * s);
        c.height = Math.round(img.height * s);
        var g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.8).split(',')[1]);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error(file.name)); };
      img.src = url;
    });
  }

  // 件の「人」（だれの分か）。「・」「、」「,」で区切って複数入れられる。名前はコードに書かず、台帳に入っているものから作る
  function whoOf(item) {
    return String(item.who || '').split(/[・、,，\s]+/).filter(Boolean);
  }
  function whoList(items) {
    var count = {}, order = [];
    items.forEach(function (o) { whoOf(o).forEach(function (w) { if (!count[w]) { count[w] = 0; order.push(w); } count[w]++; }); });
    return order.sort(function (a, b) { return count[b] - count[a]; });
  }
  function hasWho(item, who) { return !who || whoOf(item).indexOf(who) >= 0; }

  return { whoOf: whoOf, whoList: whoList, hasWho: hasWho, shrink: shrink, el: el, toast: toast, dueDate: dueDate, isLate: isLate, dueText: dueText, dueToInput: dueToInput, inputToDue: inputToDue };
})();
