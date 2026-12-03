// Outage Sentinel frontend. Read-only view of server state; no browser notifications.
(() => {
  const $ = (id) => id === 'live' ? document.querySelector('.live') : document.getElementById(id);
  const ICON = { operational: '✓', degraded: '!', outage: '✕' };
  const initials = (n) => n.replace(/^Microsoft\s+/, '').split(/[\s(&/]+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const POLL_MS = 10000;
  const LABEL = { operational: 'Operational', degraded: 'Degraded', outage: 'Outage' };
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const state = { data: null, region: 'GLOBAL', watchedOnly: false, prev: null, seenNotifs: new Set() };
  try { state.region = localStorage.getItem('region') || 'GLOBAL'; state.watchedOnly = localStorage.getItem('watchedOnly') === '1'; } catch {}

  async function api(path, body) {
    const opts = body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
    const res = await fetch(path, opts);
    if (!res.ok) throw new Error(`${path} → ${res.status}`);
    return res.json();
  }

  function toast(title, msg = '', kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.innerHTML = `<b>${esc(title)}</b>${msg ? `<span>${esc(msg)}</span>` : ''}`;
    $('toasts').appendChild(el);
    setTimeout(() => el.remove(), 5000);
  }

  function statusFor(svc) {
    return state.region === 'GLOBAL' ? svc.status : (svc.regions?.[state.region]?.status || svc.status);
  }

  const fmtTime = (ts) => {
    if (!ts) return '—';
    const d = new Date(ts.replace(' ', 'T'));
    return isNaN(d) ? ts : d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  function spark(hist, st) {
    const pts = hist.map((h) => h.l).filter((v) => v != null);
    if (pts.length < 2) return '<svg class="spark"></svg>';
    const W = 300, H = 36, max = Math.max(...pts), min = Math.min(...pts), rng = Math.max(1, max - min);
    const xy = pts.map((v, i) => [(i / (pts.length - 1)) * W, H - 4 - ((v - min) / rng) * (H - 8)]);
    const d = xy.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    const c = { operational: 'var(--accent)', degraded: 'var(--warn)', outage: 'var(--bad)' }[st];
    const id = 'g' + Math.random().toString(36).slice(2, 8);
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".35"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs><path d="${d} L${W} ${H} L0 ${H}Z" fill="url(#${id})"/><path d="${d}" fill="none" stroke="${c}" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
  }

  async function refresh() {
    try {
      const data = await api('/api/status');
      $('live').classList.remove('off'); $('live').lastChild.textContent = 'LIVE';
      // Toasts only for new server events after first load (no repeats, no OS/browser popups)
      if (state.data) {
        for (const n of data.notifications.slice().reverse()) {
          if (!state.seenNotifs.has(n.id)) toast(n.title, n.message, n.type);
        }
      }
      data.notifications.forEach((n) => state.seenNotifs.add(n.id));
      state.data = data;
      render();
    } catch (e) {
      $('live').classList.add('off'); $('live').lastChild.textContent = 'OFFLINE';
      $('lastCheck').textContent = 'Server unreachable — is server.py running?';
    }
  }

  function render() {
    const { services, regions, incidents, notifications, config } = state.data;
    const counts = { operational: 0, degraded: 0, outage: 0 };
    services.forEach((s) => counts[statusFor(s)]++);

    const setK = (id, v) => { const el = $(id); el.textContent = v; el.classList.toggle('zero', v === 0); };
    setK('statUp', counts.operational); setK('statDeg', counts.degraded); setK('statOut', counts.outage);
    const lats = services.map((s) => s.latency_ms).filter((v) => v != null);
    $('statLat').innerHTML = lats.length ? `${Math.round(lats.reduce((a, b) => a + b, 0) / lats.length)}<small>ms</small>` : '–';
    $('heroIcon').textContent = counts.outage ? '✕' : counts.degraded ? '!' : '✓';
    $('heroEyebrow').textContent = counts.outage ? 'ACTIVE OUTAGE' : counts.degraded ? 'DEGRADED PERFORMANCE' : 'SYSTEM STATUS';
    const hero = $('hero');
    hero.className = 'hero ' + (counts.outage ? 'bad' : counts.degraded ? 'warn' : 'ok');
    const where = state.region === 'GLOBAL' ? '' : ` in ${regions[state.region]?.name}`;
    const affected = counts.outage + counts.degraded;
    $('heroTitle').textContent = affected ? `${affected} service${affected > 1 ? 's' : ''} affected${where}` : `All systems operational${where}`;
    $('heroSub').textContent = `${services.length} services monitored · checks every ${config.interval_seconds}s${config.auto_check ? '' : ' (paused)'}`;
    $('lastCheck').textContent = `last check ${fmtTime(config.last_global_check)}`;

    // Region chips
    const chips = [['GLOBAL', '◎', 'Global']].concat(Object.values(regions).map((r) => [r.code, r.flag, r.name]));
    $('regions').innerHTML = chips.map(([code, flag, name]) => {
      const n = code === 'GLOBAL' ? 0 : services.filter((s) => s.regions?.[code]?.status !== 'operational').length;
      return `<button class="chip ${state.region === code ? 'active' : ''}" data-region="${code}">${flag} ${esc(name)}${n ? `<span class="n">${n}</span>` : ''}</button>`;
    }).join('');

    // Services
    const order = { outage: 0, degraded: 1, operational: 2 };
    const list = services
      .filter((s) => !state.watchedOnly || s.watched)
      .sort((a, b) => order[statusFor(a)] - order[statusFor(b)] || (b.watched - a.watched));
    $('services').innerHTML = list.map((s) => {
      const st = statusFor(s);
      const active = s.incidents?.find((i) => i.is_active && (state.region === 'GLOBAL' || i.region_code === 'GLOBAL' || i.region_code === state.region));
      const bad = Object.entries(s.regions || {}).filter(([, r]) => r.status !== 'operational');
      const hist = (s.history || []).slice(-40);
      const pad = Array(Math.max(0, 40 - hist.length)).fill('<i class="none"></i>').join('');
      const up = hist.length ? Math.round(100 * hist.filter((h) => h.s === 'operational').length / hist.length) : null;
      return `<article class="card ${st}">
        <div class="card-top">
          <div class="svc-icon">${esc(initials(s.name))}</div>
          <div class="card-title"><h4>${esc(s.name)}</h4><p>${esc(s.category)}</p></div>
          ${s.is_simulated ? '<span class="pill sim">SIM</span>' : ''}<span class="pill">${ICON[st]} ${LABEL[st]}</span>
        </div>
        ${st !== 'operational' && active ? `<div class="incident-line">${esc(active.title)}</div>` : ''}
        <div class="metrics">
          <div><span>Latency</span><b>${s.latency_ms != null ? s.latency_ms + 'ms' : '—'}</b></div>
          <div><span>HTTP</span><b>${s.http_code || '—'}</b></div>
          <div><span>Checked</span><b>${fmtTime(s.last_checked)}</b></div>
        </div>
        ${spark(hist, st)}
        <div class="uptime" title="Last ${hist.length} checks">${pad}${hist.map((h) => `<i class="${h.s}" title="${esc(h.t)} · ${h.s}${h.l != null ? ' · ' + h.l + 'ms' : ''}"></i>`).join('')}</div>
        <div class="uptime-meta"><span>${hist.length} checks</span><span>${up != null ? up + '% up' : '—'}</span></div>
        ${state.region === 'GLOBAL' && bad.length && bad.length < Object.keys(s.regions).length
          ? `<div class="rdots">${bad.map(([c, r]) => `<span class="rdot ${r.status}">${regions[c]?.flag} ${esc(regions[c]?.name)}</span>`).join('')}</div>` : ''}
        <div class="card-actions">
          <button class="watch ${s.watched ? 'on' : ''}" data-watch="${s.id}" title="macOS alerts for this service">${s.watched ? '● Watching' : '○ Watch'}</button>
          <button data-check="${s.id}">↻ Recheck</button>
          <a class="grow" href="${esc(s.direct_web_url)}" target="_blank" rel="noopener">Open ↗</a>
        </div>
      </article>`;
    }).join('') || '<p class="dim">No watched services.</p>';

    // Incidents
    const activeInc = incidents.filter((i) => i.is_active).length;
    $('incCount').textContent = activeInc ? `${activeInc} active` : incidents.length;
    $('incCount').classList.toggle('hot', activeInc > 0);
    $('incidents').innerHTML = incidents.length ? incidents.slice(0, 15).map((i) => `
      <li><span class="d ${i.is_active ? i.status : 'resolved'}"></span>
        <div>${esc(i.title)}</div>
        <div class="meta">${esc(i.service_name)} · ${esc(i.region_name)} · ${fmtTime(i.created_at)}${i.is_active ? '' : ' · resolved'}</div></li>`).join('')
      : '<li class="empty">✓ No incidents recorded</li>';

    // Activity
    $('activity').innerHTML = notifications.length ? notifications.slice(0, 30).map((n) => `
      <li><span class="d ${n.type}"></span>
        <div>${esc(n.title)}</div>
        <div class="meta">${esc(n.message)} · ${fmtTime(n.timestamp)}</div></li>`).join('')
      : '<li class="empty">Quiet so far</li>';
  }

  // --- Events ---
  $('regions').addEventListener('click', (e) => {
    const b = e.target.closest('[data-region]'); if (!b) return;
    state.region = b.dataset.region;
    try { localStorage.setItem('region', state.region); } catch {}
    render();
  });

  $('watchedOnly').checked = state.watchedOnly;
  $('watchedOnly').addEventListener('change', (e) => {
    state.watchedOnly = e.target.checked;
    try { localStorage.setItem('watchedOnly', state.watchedOnly ? '1' : '0'); } catch {}
    render();
  });

  $('services').addEventListener('click', async (e) => {
    const w = e.target.closest('[data-watch]');
    const c = e.target.closest('[data-check]');
    try {
      if (w) { await api('/api/toggle-watch', { service_id: w.dataset.watch }); await refresh(); }
      if (c) { c.disabled = true; c.textContent = 'Checking…'; await api('/api/check', { service_id: c.dataset.check }); await refresh(); }
    } catch (err) { toast('Request failed', err.message, 'outage'); }
  });

  $('checkBtn').addEventListener('click', async (e) => {
    const b = e.currentTarget; b.disabled = true; b.innerHTML = '<i class="spin"></i><span>Checking</span>';
    try { await api('/api/check', {}); await refresh(); } catch (err) { toast('Check failed', err.message, 'outage'); }
    b.disabled = false; b.innerHTML = '<span>Run check</span>';
  });

  $('clearLog').addEventListener('click', async () => { await api('/api/notifications/clear', {}); refresh(); });

  // Settings
  const sForm = $('settingsForm');
  $('settingsBtn').addEventListener('click', () => {
    const c = state.data?.config || {};
    for (const el of sForm.elements) {
      if (!el.name) continue;
      if (el.type === 'checkbox') el.checked = !!c[el.name]; else el.value = String(c[el.name] ?? el.value);
    }
    $('settingsDlg').showModal();
  });
  $('settingsDlg').addEventListener('close', async () => {
    if ($('settingsDlg').returnValue !== 'save') return;
    const body = {};
    for (const el of sForm.elements) {
      if (!el.name) continue;
      body[el.name] = el.type === 'checkbox' ? el.checked : Number(el.value);
    }
    await api('/api/settings', body); toast('Settings saved'); refresh();
  });

  // Simulate
  $('simBtn').addEventListener('click', () => {
    if (!state.data) return;
    $('simService').innerHTML = state.data.services.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
    $('simRegion').innerHTML = '<option value="GLOBAL">All regions</option>' +
      Object.values(state.data.regions).map((r) => `<option value="${r.code}">${r.flag} ${esc(r.name)}</option>`).join('');
    $('simDlg').showModal();
  });
  $('simDlg').addEventListener('close', async () => {
    const v = $('simDlg').returnValue;
    try {
      if (v === 'apply') await api('/api/simulate', Object.fromEntries(new FormData($('simForm'))));
      else if (v === 'reset') await api('/api/reset', {});
      else return;
      refresh();
    } catch (err) { toast('Simulation failed', err.message, 'outage'); }
  });

  refresh();
  setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
