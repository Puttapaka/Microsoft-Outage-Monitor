// Outage Sentinel: shows what server.py has measured. Never uses browser notifications.
(() => {
  const $ = (id) => document.getElementById(id);
  const POLL_MS = 10000;
  const SHORT = {
    'teams-web': 'Teams', 'outlook-web': 'Outlook', 'office-web': 'Microsoft 365 apps', 'entra-web': 'Entra sign-in',
    'sharepoint-web': 'SharePoint', 'onedrive-web': 'OneDrive', 'azure-portal-web': 'Azure portal',
    'admin-portal-web': 'Admin center', 'powerbi-web': 'Power BI', 'defender-web': 'Defender portal',
  };
  const WORD = { operational: 'Up', degraded: 'Degraded', outage: 'Down' };
  const nameOf = (s) => SHORT[s.service_id ?? s.id] || s.name || s.service_name;

  let data = null, offline = false, scene = null, selected = -1, hovered = -1, lastCheck = null;
  const seen = new Set(), rows = [];

  async function api(path, body) {
    const res = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(`The monitor answered with error ${res.status}`);
    return res.json();
  }
  function toast(text) {
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = text;
    $('toasts').append(el);
    setTimeout(() => el.remove(), 6000);
  }
  async function attempt(what, fn) {
    try { await fn(); } catch (e) { toast(`${what}. ${e instanceof TypeError ? 'The monitor is not running.' : e.message + '.'}`); }
  }

  const parse = (ts) => new Date(ts.replace(' ', 'T'));
  const clock = (d, sec) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', ...(sec && { second: '2-digit' }) });
  const dayClock = (d) => (d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString([], { month: 'short', day: 'numeric' })) + ', ' + clock(d);
  const every = (s) => s < 60 ? `${s} seconds` : s === 60 ? 'minute' : `${s / 60} minutes`;
  function lasted(ms) {
    const m = Math.round(ms / 60000);
    return m < 1 ? 'under a minute' : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  }

  const statusOf = (s) => s.status;
  const incidentOf = (s) => s.incidents.find((i) => i.is_active);
  const placeOf = (code) => !code || code === 'GLOBAL' ? '' : ` in ${data.regions[code]?.name || code}`;

  async function refresh() {
    try {
      const next = await api('/api/status');
      const first = !data;
      data = next; offline = false;
      for (const n of [...next.notifications].reverse()) {
        if (!first && !seen.has(n.id)) {
          const verb = { outage: 'is down', degraded: 'is degraded', resolved: 'is back up' }[n.type];
          if (verb) toast(`${nameOf(n)} ${verb}${placeOf(n.region_code)}`);
        }
        seen.add(n.id);
      }
    } catch { offline = true; }
    render();
  }

  function renderHeadline() {
    let state = 'waiting', head = 'Waiting for the first check', sub = 'Checking Microsoft services from this Mac.';
    if (offline) {
      head = 'The monitor isn’t running';
      sub = 'Start it with python3 server.py. This page reconnects by itself.' + (data?.config.last_global_check ? ` Readings below are from ${clock(parse(data.config.last_global_check))}.` : '');
    } else if (data) {
      const { services, config } = data;
      const down = services.filter((s) => statusOf(s) === 'outage'), slow = services.filter((s) => statusOf(s) === 'degraded');
      const simulated = services.some((s) => s.is_simulated);
      const bad = down.length ? down : slow;
      const where = bad.length === 1 ? placeOf(incidentOf(bad[0])?.region_code) : '';
      if (!data.network_ok && !bad.length) {
        head = 'This Mac is offline'; sub = 'Service status is unknown until the connection returns. Checks continue in the background.';
      } else if (bad.length || services.some((s) => s.history?.length)) {
        state = down.length ? 'down' : slow.length ? 'degraded' : 'up';
        const word = down.length ? 'down' : 'degraded';
        head = !bad.length ? 'Everything is up' : bad.length === 1 ? `${nameOf(bad[0])} is ${word}${where}` : `${bad.length} services are ${word}${where}`;
        sub = (simulated ? 'This is a simulation. ' : '')
          + (down.length && slow.length ? `${slow.length} more degraded. ` : '')
          + (config.auto_check ? `${services.length} services, checked every ${every(config.interval_seconds)} from this Mac.` : 'Automatic checks are off. Turn them on in Settings.')
          + (config.last_global_check ? ` Last check ${clock(parse(config.last_global_check), true)}.` : '');
      }
      $('endSim').hidden = !simulated;
    }
    if (document.body.dataset.state !== state) { document.body.dataset.state = state; scene?.setMood(state); }
    if ($('headline').textContent !== head) $('headline').textContent = head;
    $('subline').textContent = sub;
    document.title = state === 'up' || state === 'waiting' ? 'Outage Sentinel' : `${head} | Outage Sentinel`;
  }

  const ms = (v) => v == null ? 'No data' : `${Math.round(v).toLocaleString()} ms`;
  const reading = (h) => !h || h.s === 'unknown' ? 'No data' : h.s === 'outage' ? 'Down' : ms(h.l);

  // Flat version of the history, used only when the 3D scene can't load
  const mini = (hist) => hist.slice(-44).map((h, i, all) => {
    if (h.s === 'unknown') return '';
    const tall = h.s === 'outage' ? 100 : Math.max(5, Math.sqrt(Math.min(h.l ?? 0, 4000) / 4000) * 100);
    return `<rect class="${h.s}" x="${(44 - all.length + i) * 10}" y="${100 - tall}" width="8" height="${tall}"/>`;
  }).join('');

  function makeRows() {
    data.services.forEach((s, i) => {
      const li = document.createElement('li');
      li.innerHTML = '<button type="button" aria-pressed="false"><span class="dot"></span><span class="name"></span><svg class="mini" viewBox="0 0 440 100" preserveAspectRatio="none" aria-hidden="true"></svg><span class="val"></span></button>';
      const b = li.firstChild;
      b.querySelector('.name').textContent = nameOf(s);
      b.onclick = () => select(selected === i ? -1 : i);
      $('services').append(li); rows.push(b);
    });
  }

  function renderServices() {
    if (!rows.length) makeRows();
    data.services.forEach((s, i) => {
      const last = s.history?.at(-1), st = s.status !== 'operational' ? s.status : data.network_ok && last && last.s !== 'unknown' ? s.status : 'unknown';
      const b = rows[i];
      b.dataset.s = st;
      b.setAttribute('aria-pressed', String(selected === i));
      b.querySelector('.val').textContent = st === 'outage' || st === 'degraded' ? WORD[st] : reading(last);
      if (document.body.classList.contains('no3d')) b.querySelector('.mini').innerHTML = mini(s.history || []);
    });
  }

  function renderDetail() {
    const s = data.services[selected];
    $('detail').hidden = !s;
    if (!s) return;
    const inc = incidentOf(s), hist = (s.history || []).slice(-44);
    const times = hist.filter((h) => !h.sim && h.l != null && h.s !== 'outage').map((h) => h.l).sort((a, b) => a - b);
    $('dName').textContent = nameOf(s);
    $('dInfo').textContent = !inc ? `${s.description}.`
      : inc.is_simulated ? `${WORD[s.status]}${placeOf(inc.region_code)} in a simulation. Live checks are paused for this service.`
      : `${WORD[s.status]} since ${clock(parse(inc.created_at))}. ${inc.title.replace(`${s.name}: `, '')}.`;
    $('dLatest').textContent = reading(hist.at(-1));
    $('dTypical').textContent = ms(times[times.length >> 1]);
    $('dSlowest').textContent = ms(times.at(-1));
    $('dAlerts').checked = s.watched;
    $('dOpen').href = s.direct_web_url; $('dOpen').textContent = 'Open app';
    $('dOpen').setAttribute('aria-label', `Open ${nameOf(s)}`);
  }

  function select(i) {
    if (i === selected) return;
    selected = i; scene?.select(i); renderServices(); renderDetail();
    if (scene && i >= 0 && innerWidth <= 900) scrollTo({ top: 0, behavior: 'smooth' });
  }

  function feedScene() {
    if (!scene || !data) return;
    const fresh = lastCheck !== null && lastCheck !== data.config.last_global_check;
    lastCheck = data.config.last_global_check;
    scene.setData(data.services.map((s) => s.history || []), fresh);
    const oldest = Math.min(...data.services.map((s) => s.history?.length >= 44 ? s.history.at(-44).ts : Infinity));
    scene.setAge(isFinite(oldest) ? clock(new Date(oldest)) : '');
  }

  function renderIncidents() {
    const ul = $('incidents');
    const active = data.incidents.filter((i) => i.is_active).length;
    $('logCount').textContent = active || ''; $('logCount').classList.toggle('hot', active > 0);
    $('clearLog').hidden = !data.incidents.some((i) => !i.is_active);
    if (!data.incidents.length) {
      ul.innerHTML = '<li class="none">None since the monitor started. When a service fails two checks in a row, it’s listed here.</li>';
      return;
    }
    ul.replaceChildren(...data.incidents.map((i) => {
      const li = document.createElement('li'), time = document.createElement('time'), what = document.createElement('span'), how = document.createElement('span');
      const from = parse(i.created_at), to = i.resolved_at ? parse(i.resolved_at) : new Date();
      time.textContent = dayClock(from); time.dateTime = from.toISOString();
      what.textContent = `${nameOf(i)} ${i.status === 'outage' ? 'down' : 'degraded'}${placeOf(i.region_code)}${i.is_simulated ? ' (simulated)' : ''}`;
      how.textContent = i.is_active ? `Ongoing, ${lasted(to - from)}` : `Lasted ${lasted(to - from)}`;
      if (i.is_active) how.className = 'ongoing';
      li.append(what, how, time);
      return li;
    }));
  }

  function fillRegions(select, all) {
    select.replaceChildren(new Option(all, 'GLOBAL'), ...Object.values(data.regions).map((r) => new Option(r.name, r.code)));
  }

  function render() {
    if (data) { renderServices(); renderDetail(); renderIncidents(); if (!offline) feedScene(); }
    renderHeadline();
  }

  // Actions
  $('checkBtn').onclick = async ({ currentTarget: b }) => {
    b.disabled = true; b.textContent = 'Checking';
    await attempt('Couldn’t check', () => api('/api/check', {}));
    await refresh();
    b.disabled = false; b.textContent = 'Check now';
  };
  $('endSim').onclick = () => attempt('Couldn’t end the simulation', () => api('/api/reset', {})).then(refresh);
  $('clearLog').onclick = () => attempt('Couldn’t clear incidents', () => api('/api/notifications/clear', {})).then(refresh);

  $('dClose').onclick = () => { const b = rows[selected]; select(-1); b?.focus(); };
  $('dAlerts').onchange = () => attempt('Couldn’t change alerts', () => api('/api/toggle-watch', { service_id: data.services[selected].id })).then(refresh);
  $('dCheck').onclick = async ({ currentTarget: b }) => {
    const id = data.services[selected]?.id;
    b.disabled = true; b.textContent = 'Checking';
    await attempt('Couldn’t check', () => api('/api/check', { service_id: id }));
    await refresh();
    b.disabled = false; b.textContent = 'Check again';
  };
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && selected >= 0 && !document.querySelector('dialog[open]')) $('dClose').click(); });

  // Dialogs
  $('logBtn').onclick = () => $('logDlg').showModal();
  document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });
  const fields = [...$('settingsForm').elements].filter((el) => el.name);
  $('settingsBtn').onclick = () => {
    if (!data || offline) return toast('Settings are available once the monitor is running.');
    for (const el of fields) el.type === 'checkbox' ? el.checked = !!data.config[el.name] : el.value = data.config[el.name];
    $('settingsDlg').showModal();
  };
  $('settingsForm').onsubmit = (e) => {
    e.preventDefault();
    attempt('Couldn’t save settings', async () => {
      await api('/api/settings', Object.fromEntries(fields.map((el) => [el.name, el.type === 'checkbox' ? el.checked : Number(el.value)])));
      $('settingsDlg').close(); toast('Settings saved');
    }).then(refresh);
  };
  $('simBtn').onclick = () => {
    if (!data || offline) return toast('Simulations are available once the monitor is running.');
    $('simService').replaceChildren(...data.services.map((s) => new Option(nameOf(s), s.id)));
    fillRegions($('simRegion'), 'All regions');
    $('simDlg').showModal();
  };
  $('simForm').onsubmit = (e) => {
    e.preventDefault();
    attempt('Couldn’t start the simulation', async () => {
      await api('/api/simulate', Object.fromEntries(new FormData(e.target)));
      $('simDlg').close();
    }).then(refresh);
  };

  // The scene is an enhancement: without WebGL, or if Three.js can't load, flat charts take its place
  async function startScene() {
    try {
      const { createScene } = await import('./scene.js');
      scene = createScene($('scene'), {
        onPick: (i) => select(i === selected ? -1 : i),
        onHover(h) {
          if (hovered >= 0) rows[hovered]?.classList.remove('hover');
          hovered = h ? h.lane : -1;
          $('tip').hidden = !h;
          if (!h) return;
          rows[h.lane]?.classList.add('hover');
          $('tip').innerHTML = '<b></b><span></span>';
          $('tip').firstChild.textContent = `${nameOf(data.services[h.lane])}, ${reading(h.sample)}`;
          $('tip').lastChild.textContent = clock(new Date(h.sample.ts), true) + (h.sample.sim ? ', simulated' : '');
          const w = $('tip').offsetWidth;
          $('tip').style.transform = `translate(${Math.min(h.x + 14, innerWidth - w - 8)}px, ${Math.max(8, h.y - 60)}px)`;
        },
      });
      scene.setNames(data.services.map(nameOf));
      scene.setMood(document.body.dataset.state);
      feedScene();
      document.body.classList.add('ready');
    } catch (e) {
      console.warn('3D view unavailable, showing flat charts instead.', e);
      scene = null; document.body.classList.add('no3d'); if (data) renderServices();
    }
  }

  (async () => {
    await refresh();
    while (!data) await new Promise((r) => setTimeout(r, 1000));
    startScene();
  })();
  setInterval(() => { if (!document.hidden) refresh(); }, POLL_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();
