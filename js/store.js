// store.js — スマホ側の保存
//   鍵＝localStorage（小さい設定だけ）／前回の画面の写し＝IndexedDB（本物のデータはサーバーの台帳）
//   保存に失敗したら黙って捨てず、画面に出す
var STORE = (function () {
  var KEY_NAME = 'shinko-board:key';
  var DB_NAME = 'shinko-board';
  var dbPromise = null;

  function getKey() {
    try { return localStorage.getItem(KEY_NAME) || ''; } catch (e) { return ''; }
  }
  function setKey(k) {
    try { localStorage.setItem(KEY_NAME, k); return true; }
    catch (e) { UI.toast('鍵をこの端末に保存できませんでした（' + e.name + '）', true); return false; }
  }

  function db() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore('snap'); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
    return dbPromise;
  }

  function loadSnap() {
    return db().then(function (d) {
      return new Promise(function (resolve) {
        var r = d.transaction('snap').objectStore('snap').get('last');
        r.onsuccess = function () { resolve(r.result || null); };
        r.onerror = function () { resolve(null); };
      });
    }).catch(function () { return null; });
  }

  function saveSnap(snap) {
    return db().then(function (d) {
      return new Promise(function (resolve, reject) {
        var tx = d.transaction('snap', 'readwrite');
        tx.objectStore('snap').put(snap, 'last');
        tx.oncomplete = resolve;
        tx.onerror = function () { reject(tx.error); };
      });
    }).catch(function (e) { UI.toast('画面の写しを保存できませんでした（' + (e && e.name) + '）', true); });
  }

  return { getKey: getKey, setKey: setKey, loadSnap: loadSnap, saveSnap: saveSnap };
})();
