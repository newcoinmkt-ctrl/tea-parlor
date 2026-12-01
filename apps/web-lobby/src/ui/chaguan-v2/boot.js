/* 茶馆 UI v2 — pre-paint flag boot (classic script, runs in <head> before CSS paints).
 * Mirrors config.js resolution (query → localStorage → default) so there is no legacy flash.
 * Never touches --tg-vh / viewport sizing (ship3b owns that in app.js). */
(function () {
  try {
    var q = new URLSearchParams(location.search || '');
    var ls = window.localStorage;
    if (q.get('cgReset') === '1') ['tp_cg_ui', 'tp_cg_avatar', 'tp_cg_theme', 'tp_cg_poker'].forEach(function (k) { try { ls.removeItem(k); } catch (e) {} });
    function flag(qk, sk, choices, dflt) {
      var v = q.get(qk);
      if (choices.indexOf(v) >= 0) { try { ls.setItem(sk, v); } catch (e) {} return v; }
      var s = null; try { s = ls.getItem(sk); } catch (e) {}
      return choices.indexOf(s) >= 0 ? s : dflt;
    }
    var root = document.documentElement;
    root.setAttribute('data-cg-ui', flag('cgui', 'tp_cg_ui', ['v2', 'legacy'], 'v2'));
    root.setAttribute('data-cg-theme', flag('cgTheme', 'tp_cg_theme', ['dark', 'light'], 'dark'));
    root.setAttribute('data-cg-avatar', flag('cgAvatar', 'tp_cg_avatar', ['mascot', 'tg'], 'mascot'));
    root.setAttribute('data-cg-poker', flag('cgPoker', 'tp_cg_poker', ['texas', 'zhajinhua', 'niuniu'], 'texas'));
  } catch (e) { /* never block boot */ }
})();
