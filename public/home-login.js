// Sign-in through LMX Home. Opening the app signed out goes there and comes straight back to the same page.
// If the session ends while you're working, or after Log out, the sign-in screen shows a button instead.
window.HomeLogin = (function () {
  var RETURN = 'signInReturn', TRIED = 'signInTried', OUT = 'signedOut';
  var get = function (k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } };
  var set = function (k, v) { try { if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch (e) {} };
  var here = function () { return location.pathname + location.search + location.hash; };
  var started = false;
  var never = new Promise(function () {});

  function go() {
    set(OUT, null);
    set(RETURN, here());
    set(TRIED, String(Date.now()));
    location.href = '/api/sign-in';
    return never;
  }

  function signedIn() {
    return fetch('/api/auth-check').then(function (res) {
      if (res.ok) return true;
      if (res.status === 401) return false;
      throw new Error('Could not reach the server.');
    });
  }

  return {
    // Resolves once signed in and on the right page. Rejects if the sign-in screen should show.
    check: function () {
      return signedIn().then(function (ok) {
        if (!ok) {
          // Signed out on purpose, or just came back without it working: don't go round in circles
          if (get(OUT) || Date.now() - Number(get(TRIED) || 0) < 20000) throw new Error('signed out');
          return go();
        }
        var back = get(RETURN);
        set(RETURN, null); set(TRIED, null); set(OUT, null);
        started = true;
        if (back && back.charAt(0) === '/' && back.charAt(1) !== '/' && back !== here()) {
          history.replaceState(null, '', back);
          location.reload();
          return never;
        }
      });
    },

    signedOut: function () { set(OUT, '1'); started = false; },

    // The button on the sign-in screen. Mid-work it uses a new tab, and this page carries on when you return.
    button: function (el, resume) {
      var waiting = false;
      el.addEventListener('click', function () {
        var installed = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
        if (!started || installed) { go(); return; }
        waiting = true;
        window.open('/api/sign-in', '_blank', 'noopener');
      });
      window.addEventListener('focus', function () {
        if (!waiting) return;
        signedIn().then(function (ok) { if (ok && waiting) { waiting = false; resume(); } }).catch(function () {});
      });
    }
  };
})();
