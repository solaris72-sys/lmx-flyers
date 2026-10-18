(function () {
  // Default view: Richmond, CA
  var HOME = [37.9358, -122.3477];

  var map, batchLayer, scanLayer, draftMarker;
  var draftPin = null;
  // The tab being shown: woodworking flyers or private lessons flyers. batches and scans hold
  // only that tab's; allBatches and allScans hold everything.
  var kind = 'woodworking';
  try { kind = localStorage.getItem('kind') || kind; } catch (e) {}
  var allBatches = [];
  var allScans = [];
  var batches = [];
  var scans = [];

  function $(id) { return document.getElementById(id); }

  function escapeHtml(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function api(path, options) {
    options = options || {};
    if (options.body && typeof options.body !== 'string') {
      options.body = JSON.stringify(options.body);
      options.headers = { 'content-type': 'application/json' };
    }
    return fetch('/api/' + path, options).then(function (res) {
      if (res.status === 401) { showLogin(); throw new Error('Unauthorized'); }
      return res.json().then(function (data) {
        if (!res.ok) throw new Error(data.error || data.reason || 'Something went wrong');
        return data;
      });
    });
  }

  function googleMapsLink(lat, lng) {
    return 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng;
  }

  function place(scan) {
    return [scan.city, scan.region].filter(Boolean).join(', ') || 'Unknown';
  }

  function formatTime(iso) {
    return new Date(iso).toLocaleString('en-US', {
      month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
    });
  }

  function formatDate(ymd) {
    if (!ymd) return '';
    var parts = ymd.split('-');
    return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-US', {
      month: 'short', day: 'numeric', year: 'numeric'
    });
  }

  function scansFor(code) {
    return scans.filter(function (s) { return s.code === code; });
  }

  function kindOf(batch) {
    return batch.kind || 'woodworking';
  }

  function flyerLink(batch, tabs) {
    var scanUrl = location.origin + '/s/' + batch.code;
    return (kindOf(batch) === 'lessons' ? 'lessons-flyer/' : 'flyer/') + '?u=' + encodeURIComponent(scanUrl) + '&c=' + batch.code +
      '&n=' + encodeURIComponent(batch.name) + (tabs ? '&tabs=1' : '');
  }

  // ---------- Auth ----------
  function showLogin() {
    $('app').hidden = true;
    $('login').hidden = false;
    $('password').focus();
  }

  function showApp() {
    $('login').hidden = true;
    $('app').hidden = false;
    initMap();
    load();
  }

  $('login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    $('login-error').textContent = '';
    api('auth-login', { method: 'POST', body: { password: $('password').value } })
      .then(showApp)
      .catch(function (err) {
        if (err.message !== 'Unauthorized') $('login-error').textContent = err.message;
        else $('login-error').textContent = 'Incorrect password';
      });
  });

  $('logout').addEventListener('click', function () {
    api('auth-logout', { method: 'POST' }).catch(function () {}).then(showLogin);
  });

  $('send-summary').addEventListener('click', function () {
    var btn = $('send-summary');
    var status = $('email-status');
    btn.disabled = true;
    status.classList.remove('error');
    status.textContent = 'Sending...';
    api('send-summary', { method: 'POST' })
      .then(function () { status.textContent = 'Sent to your email'; })
      .catch(function (err) { status.classList.add('error'); status.textContent = err.message; })
      .then(function () { btn.disabled = false; });
  });

  // ---------- Map ----------
  function initMap() {
    if (map) return;
    map = L.map('map').setView(HOME, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    scanLayer = L.layerGroup().addTo(map);
    batchLayer = L.layerGroup().addTo(map);
    map.on('click', function (e) { setDraftPin(e.latlng.lat, e.latlng.lng); });
  }

  function setDraftPin(lat, lng, label) {
    draftPin = { lat: lat, lng: lng };
    if (draftMarker) draftMarker.setLatLng([lat, lng]);
    else draftMarker = L.marker([lat, lng], { draggable: true }).addTo(map);
    draftMarker.off('dragend').on('dragend', function () {
      var p = draftMarker.getLatLng();
      setDraftPin(p.lat, p.lng);
    });
    var status = $('pin-status');
    status.textContent = label ? 'Location: ' + label : 'Location: pin dropped (drag to adjust)';
    status.classList.add('set');
  }

  function clearDraftPin() {
    draftPin = null;
    if (draftMarker) { map.removeLayer(draftMarker); draftMarker = null; }
    var status = $('pin-status');
    status.textContent = 'Location: click the map to drop a pin';
    status.classList.remove('set');
  }

  function drawMap() {
    batchLayer.clearLayers();
    scanLayer.clearLayers();
    var points = [];

    batches.forEach(function (b) {
      if (b.lat == null || b.lng == null) return;
      var count = scansFor(b.code).length;
      L.circleMarker([b.lat, b.lng], {
        radius: 9, color: '#3D2009', weight: 2, fillColor: '#C49A6C', fillOpacity: 1
      }).bindPopup(
        '<strong>' + escapeHtml(b.name) + '</strong><br>' +
        count + ' scan' + (count === 1 ? '' : 's') + ' &middot; ' + escapeHtml(b.code) + '<br>' +
        '<a href="' + googleMapsLink(b.lat, b.lng) + '" target="_blank" rel="noopener">Open in Google Maps</a>'
      ).addTo(batchLayer);
      points.push([b.lat, b.lng]);
    });

    scans.forEach(function (s) {
      if (s.lat == null || s.lng == null) return;
      var batch = batches.find(function (b) { return b.code === s.code; });
      L.circleMarker([s.lat, s.lng], {
        radius: 6, stroke: false, fillColor: '#A0673A', fillOpacity: 0.55
      }).bindPopup(
        escapeHtml(place(s)) + '<br>' + escapeHtml(formatTime(s.at)) + '<br>' +
        escapeHtml(batch ? batch.name : s.code)
      ).addTo(scanLayer);
      points.push([s.lat, s.lng]);
    });

    if (points.length) map.fitBounds(points, { padding: [40, 40], maxZoom: 14 });
  }

  $('use-location').addEventListener('click', function () {
    if (!navigator.geolocation) return;
    $('pin-status').textContent = 'Location: finding you...';
    navigator.geolocation.getCurrentPosition(function (pos) {
      setDraftPin(pos.coords.latitude, pos.coords.longitude, 'your current location');
      map.setView([pos.coords.latitude, pos.coords.longitude], 16);
    }, function () {
      $('pin-status').textContent = 'Location: could not get your location, click the map instead';
    });
  });

  function searchPlace() {
    var q = $('place-search').value.trim();
    if (!q) return;
    fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(q))
      .then(function (res) { return res.json(); })
      .then(function (results) {
        if (!results.length) { $('pin-status').textContent = 'Location: no match, try another search or click the map'; return; }
        var r = results[0];
        setDraftPin(Number(r.lat), Number(r.lon), r.display_name.split(',').slice(0, 2).join(','));
        map.setView([Number(r.lat), Number(r.lon)], 16);
      })
      .catch(function () { $('pin-status').textContent = 'Location: search failed, click the map instead'; });
  }
  $('search-btn').addEventListener('click', searchPlace);
  $('place-search').addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); searchPlace(); }
  });

  // ---------- Batches ----------
  $('batch-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = e.target;
    $('batch-error').textContent = '';
    api('batches', {
      method: 'POST',
      body: {
        name: form.name.value,
        postedOn: form.postedOn.value,
        flyers: form.flyers.value,
        notes: form.notes.value,
        kind: kind,
        lat: draftPin ? draftPin.lat : null,
        lng: draftPin ? draftPin.lng : null
      }
    }).then(function () {
      form.reset();
      form.flyers.value = 10;
      $('place-search').value = '';
      clearDraftPin();
      load();
    }).catch(function (err) { $('batch-error').textContent = err.message; });
  });

  function renderBatches() {
    var el = $('batches');
    if (!batches.length) {
      el.innerHTML = '<p class="empty">No batches yet. Create one, then print its flyers.</p>';
      return;
    }
    el.innerHTML = batches.map(function (b) {
      var list = scansFor(b.code);
      var last = list[0];
      var meta = [
        b.postedOn ? 'Posted ' + formatDate(b.postedOn) : 'Not posted yet',
        b.flyers ? b.flyers + ' flyers' : '',
        last ? 'last scan ' + formatTime(last.at) : '',
        b.lat == null ? 'no map pin' : ''
      ].filter(Boolean).join(' · ');
      return '<div class="batch">' +
        '<div class="batch-head">' +
          '<span class="batch-name">' + escapeHtml(b.name) + '</span>' +
          '<span class="batch-code">' + escapeHtml(b.code) + '</span>' +
          '<span class="batch-count">' + list.length + ' scan' + (list.length === 1 ? '' : 's') + '</span>' +
        '</div>' +
        '<div class="batch-meta">' + escapeHtml(meta) + '</div>' +
        (b.notes ? '<div class="batch-meta">' + escapeHtml(b.notes) + '</div>' : '') +
        '<div class="batch-actions">' +
          '<a class="small" href="' + flyerLink(b) + '" target="_blank">Print flyer</a>' +
          (kindOf(b) === 'woodworking' ? '<a class="small" href="' + flyerLink(b, true) + '" target="_blank">Print with tabs</a>' : '') +
          (b.lat != null ? '<a class="small" href="' + googleMapsLink(b.lat, b.lng) + '" target="_blank" rel="noopener">Google Maps</a>' : '') +
          '<button class="small" data-pin="' + escapeHtml(b.code) + '">' + (b.lat == null ? 'Set pin' : 'Move pin') + '</button>' +
          '<button class="small danger" data-delete="' + escapeHtml(b.code) + '">Delete</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  $('batches').addEventListener('click', function (e) {
    var del = e.target.getAttribute('data-delete');
    var pin = e.target.getAttribute('data-pin');
    if (del) {
      var batch = batches.find(function (b) { return b.code === del; });
      var n = scansFor(del).length;
      var msg = 'Delete "' + batch.name + '"' + (n ? ' and its ' + n + ' scan' + (n === 1 ? '' : 's') : '') +
        '? Flyers already printed with this code will still go to the website, but won\'t be counted.';
      if (!window.confirm(msg)) return;
      api('batches?code=' + encodeURIComponent(del), { method: 'DELETE' }).then(load);
    }
    if (pin) {
      if (!draftPin) {
        alert('Drop a pin on the map first (or use the search or "Use my location"), then click this again.');
        return;
      }
      api('batches', { method: 'PUT', body: { code: pin, lat: draftPin.lat, lng: draftPin.lng } })
        .then(function () { clearDraftPin(); load(); });
    }
  });

  // ---------- Scans ----------
  function renderScans() {
    var el = $('scans');
    if (!scans.length) {
      el.innerHTML = '<p class="empty">No scans yet.</p>';
      return;
    }
    el.innerHTML = '<table><thead><tr><th>When</th><th>Batch</th><th>Approx. location</th><th class="scan-device">Phone</th></tr></thead><tbody>' +
      scans.slice(0, 100).map(function (s) {
        var batch = batches.find(function (b) { return b.code === s.code; });
        return '<tr>' +
          '<td>' + escapeHtml(formatTime(s.at)) + '</td>' +
          '<td>' + escapeHtml(batch ? batch.name : s.code) + '</td>' +
          '<td>' + escapeHtml(place(s)) + '</td>' +
          '<td class="scan-device">' + escapeHtml(s.device) + '</td>' +
        '</tr>';
      }).join('') + '</tbody></table>';
  }

  function renderTotals() {
    var weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    var week = scans.filter(function (s) { return s.at >= weekAgo; }).length;
    $('totals').textContent = scans.length + ' scans total · ' + week + ' this week · ' +
      batches.length + ' batch' + (batches.length === 1 ? '' : 'es');
  }

  function render() {
    batches = allBatches.filter(function (b) { return kindOf(b) === kind; });
    var codes = batches.map(function (b) { return b.code; });
    scans = allScans.filter(function (s) { return codes.indexOf(s.code) !== -1; });
    Array.prototype.forEach.call(document.querySelectorAll('#kind-tabs button'), function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-kind') === kind);
    });
    renderTotals();
    renderBatches();
    renderScans();
    drawMap();
  }

  $('kind-tabs').addEventListener('click', function (e) {
    var k = e.target.getAttribute('data-kind');
    if (!k || k === kind) return;
    kind = k;
    try { localStorage.setItem('kind', kind); } catch (err) {}
    render();
  });

  function load() {
    Promise.all([api('batches'), api('scans')]).then(function (results) {
      allBatches = results[0];
      allScans = results[1];
      render();
    }).catch(function () {});
  }

  // ---------- Start ----------
  fetch('/api/auth-check').then(function (res) {
    if (res.ok) showApp(); else showLogin();
  }).catch(showLogin);
})();
