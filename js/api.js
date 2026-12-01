// api.js — 窓口（GAS）とのやりとり。鍵は端末に入れたものを毎回そえる
var API = (function () {
  var URL = 'https://script.google.com/macros/s/AKfycbyK3onWM6ct6aygLnFbnvCZnRUCMrRXyUXDSTJ-rZKCy-kDXVhXl3krDpRWvCJ0oWu58A/exec';

  function post(action, data) {
    var body = { key: STORE.getKey(), action: action };
    Object.keys(data || {}).forEach(function (k) { body[k] = data[k]; });
    return fetch(URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (res) { return res.json(); })
      .then(function (j) {
        if (!j.ok) { var e = new Error(j.error || '失敗しました'); e.res = j; throw e; }
        return j;
      });
  }

  return { post: post };
})();
