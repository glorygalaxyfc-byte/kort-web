// =========================================================
// js/lobby.js — Lobby Navigation, Session CRUD, Open League
// =========================================================

function showLobbyPanel(name) {
  ['lobby-cards', 'lobby-create-panel', 'lobby-join-panel', 'lobby-sparing-panel', 'lobby-league-panel'].forEach(id => {
    document.getElementById(id)?.classList.add('hidden');
  });
  if (name === 'cards') document.getElementById('lobby-cards')?.classList.remove('hidden');
  if (name === 'create') { document.getElementById('lobby-create-panel')?.classList.remove('hidden'); loadLeagues(); }
  if (name === 'join') document.getElementById('lobby-join-panel')?.classList.remove('hidden');
  if (name === 'sparing') document.getElementById('lobby-sparing-panel')?.classList.remove('hidden');
  if (name === 'league') { document.getElementById('lobby-league-panel')?.classList.remove('hidden'); loadLeagues(); }
  if (window.lucide) lucide.createIcons();
}

function handleCreateEngineChange() {
  const eng = document.getElementById('create-engine').value;
  document.getElementById('create-hybrid-info')?.classList.toggle('hidden', eng !== 'hybrid');
  document.getElementById('create-extra-mabar')?.classList.toggle('hidden', eng === 'hybrid');
  if (eng === 'hybrid') document.getElementById('create-sport').value = 'tennis';
}

function getMyLeagueCodes() {
  try { return JSON.parse(localStorage.getItem('kort_my_leagues') || '[]'); }
  catch { return []; }
}

function saveMyLeagueCode(code) {
  if (!code) return;
  const clean = code.trim().toUpperCase();
  const list = getMyLeagueCodes();
  if (!list.includes(clean)) {
    list.push(clean);
    localStorage.setItem('kort_my_leagues', JSON.stringify(list));
  }
}

async function loadLeagues() {
  const myCodes = getMyLeagueCodes();
  let leagues = [];

  if (myCodes.length > 0) {
    const { data } = await sb
      .from('leagues')
      .select('*')
      .in('access_code', myCodes)
      .order('created_at', { ascending: false });
    leagues = data || [];
  }

  app.leagues = leagues;

  const sel = document.getElementById('create-league-select');
  if (sel) {
    sel.innerHTML =
      `<option value="">— Sesi Lepas (Bukan Liga) —</option>` +
      app.leagues.map(l => `<option value="${l.id}">${esc(l.name)} (${l.sport_type.toUpperCase()})</option>`).join('');
  }

  const list = document.getElementById('league-list-container');
  if (!list) return;
  if (!app.leagues.length) {
    list.innerHTML = `<div class="text-xs text-slate-400 py-3 text-center">Belum ada liga di perangkat ini. Buat baru atau masukkan Kode Liga komunitasmu!</div>`;
    return;
  }

  list.innerHTML = app.leagues.map(l => `
    <button onclick="viewLeagueStandings('${l.id}','${esc(l.name)}')"
            class="w-full p-3 rounded-xl border border-slate-200 hover:border-club-900 bg-slate-50 flex items-center justify-between text-left cursor-pointer">
      <div>
        <div class="text-xs font-extrabold text-club-950">${esc(l.name)}</div>
        <div class="text-[10px] text-slate-500 uppercase">
          ${l.sport_type} • Kode: <span class="font-mono font-bold text-club-900">${esc(l.access_code || '-')}</span>
        </div>
      </div>
      <span class="text-xs font-bold text-emerald-700">Klasemen →</span>
    </button>`).join('');
}

async function createLeague() {
  const name = document.getElementById('new-league-name').value.trim();
  const sport = document.getElementById('new-league-sport').value;
  if (!name) return showToast('Isi nama liga dulu bre!');

  const accessCode = genCode();
  const { error } = await sb.from('leagues').insert([{
    name, sport_type: sport, access_code: accessCode
  }]);
  if (error) return showToast('Error: ' + error.message);

  saveMyLeagueCode(accessCode);
  document.getElementById('new-league-name').value = '';
  showToast(`Liga dibuat! Bagikan kode: ${accessCode}`);
  loadLeagues();
}

async function joinLeagueByCode() {
  const input = document.getElementById('join-league-code');
  const code = (input?.value || '').trim().toUpperCase();
  if (code.length < 4) return showToast('Masukkan kode liga yang valid!');

  const { data, error } = await sb
    .from('leagues')
    .select('*')
    .eq('access_code', code)
    .maybeSingle();
  if (error || !data) return showToast('Liga dengan kode tersebut tidak ditemukan!');

  saveMyLeagueCode(code);
  if (input) input.value = '';
  showToast(`Berhasil gabung liga: ${data.name}`);
  loadLeagues();
}

async function viewLeagueStandings(leagueId, leagueName) {
  document.getElementById('league-standings-wrapper')?.classList.remove('hidden');
  document.getElementById('selected-league-title').textContent = leagueName;
  const { data } = await sb.from('league_standings').select('*').eq('league_id', leagueId).order('total_points', { ascending: false });
  const tbody = document.getElementById('league-standings-body');
  if (!data || !data.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-5 text-center text-slate-400">Belum ada data pertandingan di liga ini.</td></tr>`;
    return;
  }
  tbody.innerHTML = data.map((r, i) => `
    <tr class="${i === 0 ? 'bg-champagne-50' : ''}">
      <td class="py-2.5 pl-3 pr-2 font-mono font-extrabold text-champagne-500">#${i + 1}</td>
      <td class="py-2.5 px-2 font-bold text-club-950">${esc(r.player_name)}</td>
      <td class="py-2.5 px-2 text-center font-mono">${r.matchdays_played}</td>
      <td class="py-2.5 px-2 text-center font-mono">${r.total_matches}</td>
      <td class="py-2.5 px-2 text-center font-bold text-emerald-700">${r.total_wins}</td>
      <td class="py-2.5 px-2 text-center font-mono">${r.total_point_diff > 0 ? '+' : ''}${r.total_point_diff}</td>
      <td class="py-2.5 px-2 text-right font-mono font-extrabold">${r.total_points}</td>
      <td class="py-2.5 pl-2 pr-3 text-right font-mono font-bold text-emerald-800">${r.win_rate}%</td>
    </tr>`).join('');
}

async function createSession() {
  const title = document.getElementById('create-title').value.trim() || 'Friday Night Centre Court';
  const engine = document.getElementById('create-engine').value;
  const sport = document.getElementById('create-sport').value;
  const category = engine === 'hybrid' ? 'hybrid' : document.getElementById('create-category').value;
  const partner = engine === 'hybrid' ? 'mix' : (category === 'single' ? 'single' : document.getElementById('create-partner').value);
  const courts = engine === 'hybrid' ? 1 : (parseInt(document.getElementById('create-courts').value, 10) || 1);
  const leagueId = document.getElementById('create-league-select').value || null;
  const startTime = document.getElementById('create-start-time').value || '19:00';
  const warmupMin = parseInt(document.getElementById('create-warmup').value, 10) || 8;
  const bufferMin = parseInt(document.getElementById('create-buffer').value, 10) || 4;
  const roomCode = genCode(), hostToken = genCode();

  const { data, error } = await sb.from('sessions').insert([{
    title, engine_type: engine, sport_type: sport, match_category: category,
    partner_mode: partner, court_count: courts, league_id: leagueId,
    room_code: roomCode, host_token: hostToken, start_time: startTime,
    warmup_min: warmupMin, buffer_min: bufferMin
  }]).select().single();
  if (error) return showToast('Error: ' + error.message);

  if (engine === 'hybrid') {
    const seedPlayers = ['Player 1', 'Player 2', 'Player 3', 'Player 4', 'Player 5', 'Player 6'].map(name => ({
      session_id: data.id, player_name: name, team_name: 'A'
    }));
    await sb.from('session_players').insert(seedPlayers);
  } else {
    const seedCount = category === 'single' ? 2 : 4;
    const seedPlayers = Array.from({ length: seedCount }, (_, i) => ({
      session_id: data.id, player_name: `Player ${i + 1}`, team_name: 'A'
    }));
    await sb.from('session_players').insert(seedPlayers);
  }

  localStorage.setItem(`kort_host_${roomCode}`, hostToken);
  app.isHost = true;
  await enterSession(data);
  if (engine === 'hybrid') {
    await HybridEngine.generateInitialSchedule();
    switchTab('roster');
  } else {
    switchTab('roster');
  }
  showToast(`Room ${roomCode} aktif! Host Token: ${hostToken}`);
}

async function joinByCode(codeParam) {
  const code = (codeParam || document.getElementById('join-room-code').value || '').trim().toUpperCase();
  if (code.length < 4) return showToast('Masukkan kode room valid');
  const { data, error } = await sb.from('sessions').select('*').eq('room_code', code).maybeSingle();
  if (error || !data) return showToast('Room tidak ditemukan!');
  app.isHost = localStorage.getItem(`kort_host_${code}`) === data.host_token;
  enterSession(data);
}

async function reclaimHostByToken() {
  const token = document.getElementById('reclaim-host-token').value.trim().toUpperCase();
  const { data } = await sb.from('sessions').select('*').eq('host_token', token).maybeSingle();
  if (!data) return showToast('Host Token salah!');
  localStorage.setItem(`kort_host_${data.room_code}`, token);
  app.isHost = true;
  enterSession(data);
  showToast('Host Mode dipulihkan!');
}

async function enterSession(session) {
  app.session = session;
  app.singlesAllowed = getLocalSinglesAllowed();
  document.getElementById('lobby-view')?.classList.add('hidden');
  const av = document.getElementById('app-view');
  av?.classList.remove('hidden'); av?.classList.add('flex');

  const u = new URL(window.location.href);
  u.searchParams.set('code', session.room_code);
  window.history.replaceState({}, '', u.toString());

  document.getElementById('hdr-title').textContent = session.title;
  document.getElementById('hdr-code').textContent = session.room_code;
  document.getElementById('hdr-meta').textContent = session.engine_type === 'hybrid'
    ? `1 Court • 3h • Start ${session.start_time}`
    : `${session.engine_type.toUpperCase()} • ${session.match_category.toUpperCase()} • ${session.court_count} Court`;

  document.getElementById('roster-title').value = session.title;
  document.getElementById('roster-start-time').value = session.start_time || '19:00';
  document.getElementById('roster-warmup').value = session.warmup_min || 8;
  document.getElementById('roster-buffer').value = session.buffer_min || 4;
  document.getElementById('rules-strip')?.classList.toggle('hidden', session.engine_type !== 'hybrid');
  document.getElementById('add-extra-player-btn')?.classList.toggle('hidden', session.engine_type === 'hybrid');

  await fetchSessionData();
  subscribeRealtime(session.id);
  updateHostUI();
  if (window.lucide) lucide.createIcons();
}

function returnToLobby() {
  if (app.realtimeChannel) sb.removeChannel(app.realtimeChannel);
  app.session = null;
  document.getElementById('app-view')?.classList.add('hidden');
  document.getElementById('app-view')?.classList.remove('flex');
  document.getElementById('lobby-view')?.classList.remove('hidden');
  showLobbyPanel('cards');
}

function updateHostUI() {
  const icon = document.getElementById('host-lock-icon');
  const txt = document.getElementById('host-badge-text');
  const banner = document.getElementById('host-info-banner');
  if (app.isHost && app.session) {
    txt.textContent = 'Host Active';
    icon?.setAttribute('data-lucide', 'unlock');
    banner?.classList.remove('hidden');
    document.getElementById('banner-room').textContent = app.session.room_code;
    document.getElementById('banner-token').textContent = app.session.host_token;
    document.getElementById('endless-play-bar')?.classList.remove('hidden');
    document.getElementById('top-extend-btn')?.classList.remove('hidden');
    document.getElementById('mobile-top-extend-btn')?.classList.remove('hidden');
  } else {
    txt.textContent = 'Unlock Host';
    icon?.setAttribute('data-lucide', 'lock');
    banner?.classList.add('hidden');
    document.getElementById('endless-play-bar')?.classList.add('hidden');
    document.getElementById('top-extend-btn')?.classList.add('hidden');
    document.getElementById('mobile-top-extend-btn')?.classList.add('hidden');
  }
  renderAll();
  if (window.lucide) lucide.createIcons();
}

function openHostModal() {
  if (app.isHost) { app.isHost = false; updateHostUI(); return showToast('Mode Penonton aktif'); }
  document.getElementById('host-token-input').value = '';
  document.getElementById('host-modal')?.classList.remove('hidden');
  document.getElementById('host-modal')?.classList.add('flex');
}
function closeHostModal() {
  document.getElementById('host-modal')?.classList.add('hidden');
  document.getElementById('host-modal')?.classList.remove('flex');
}
function verifyHostToken() {
  const entered = document.getElementById('host-token-input').value.trim().toUpperCase();
  if (app.session && entered === app.session.host_token) {
    app.isHost = true;
    localStorage.setItem(`kort_host_${app.session.room_code}`, entered);
    closeHostModal();
    updateHostUI();
    showToast('Host Mode Unlocked!');
  } else showToast('Host Token salah!');
}

async function saveSessionMeta() {
  if (!app.isHost || !app.session) return;
  const title = document.getElementById('roster-title').value.trim() || app.session.title;
  const start_time = document.getElementById('roster-start-time').value || '19:00';
  const warmup_min = parseInt(document.getElementById('roster-warmup').value, 10) || 8;
  const buffer_min = parseInt(document.getElementById('roster-buffer').value, 10) || 4;
  await sb.from('sessions').update({ title, start_time, warmup_min, buffer_min }).eq('id', app.session.id);
  Object.assign(app.session, { title, start_time, warmup_min, buffer_min });
  document.getElementById('hdr-title').textContent = title;
  renderSchedule();
  showToast('Pengaturan sesi disimpan');
}

function switchTab(name) {
  app.activeTab = name;
  ['schedule', 'leaderboard', 'fairness', 'roster'].forEach(t => {
    document.getElementById(`tab-panel-${t}`)?.classList.toggle('hidden', t !== name);
    const dt = document.getElementById(`tab-btn-${t}`);
    const mb = document.getElementById(`mob-tab-${t}`);
    if (t === name) {
      if (dt) dt.className = 'px-3.5 py-2 rounded-xl bg-club-900 text-white text-sm font-bold flex items-center gap-1.5 cursor-pointer';
      if (mb) mb.className = 'flex-1 py-1.5 rounded-xl bg-club-100/80 text-club-950 flex flex-col items-center gap-0.5 font-extrabold';
    } else {
      if (dt) dt.className = 'px-3.5 py-2 rounded-xl text-slate-600 hover:bg-slate-100 text-sm font-bold flex items-center gap-1.5 cursor-pointer';
      if (mb) mb.className = 'flex-1 py-1.5 flex flex-col items-center gap-0.5 text-slate-400 font-semibold';
    }
  });
}
