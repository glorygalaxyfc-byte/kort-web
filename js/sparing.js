// =========================================================
// js/sparing.js — Sparing Engine (Team A vs Team B with Rosters)
// =========================================================

async function createSparingSession() {
  const title = document.getElementById('sparing-title').value.trim() || 'Sparing Community Match';
  const sport = document.getElementById('sparing-sport').value;
  const category = document.getElementById('sparing-category').value; // 'single' | 'double'
  const teamALabel = document.getElementById('sparing-team-a').value.trim() || 'Tim A';
  const teamBLabel = document.getElementById('sparing-team-b').value.trim() || 'Tim B';
  const courts = parseInt(document.getElementById('sparing-courts').value, 10) || 1;
  const startTime = document.getElementById('sparing-start-time').value || '19:00';
  const roomCode = genCode(), hostToken = genCode();

  const { data, error } = await sb.from('sessions').insert([{
    title,
    engine_type: 'sparing',
    sport_type: sport,
    match_category: category,
    partner_mode: 'fix',
    court_count: courts,
    league_id: null,
    room_code: roomCode,
    host_token: hostToken,
    start_time: startTime,
    warmup_min: 5,
    buffer_min: 2
  }]).select().single();

  if (error) return showToast('Error: ' + error.message);

  // Simpan nama klub/tim di localStorage (biar rapi tanpa ubah skema DB)
  localStorage.setItem(`kort_team_a_${roomCode}`, teamALabel);
  localStorage.setItem(`kort_team_b_${roomCode}`, teamBLabel);

  // Seed pemain awal per tim sesuai kategori
  const perTeam = category === 'single' ? 1 : 2;
  const seedPlayers = [];
  for (let i = 1; i <= perTeam; i++) {
    seedPlayers.push({ session_id: data.id, player_name: `${teamALabel} P${i}`, team_name: 'A' });
  }
  for (let i = 1; i <= perTeam; i++) {
    seedPlayers.push({ session_id: data.id, player_name: `${teamBLabel} P${i}`, team_name: 'B' });
  }
  await sb.from('session_players').insert(seedPlayers);

  localStorage.setItem(`kort_host_${roomCode}`, hostToken);
  app.isHost = true;
  await enterSession(data);
  switchTab('roster'); // Arahkan ke tab Players dulu buat isi nama pemain tiap tim
  showToast(`Sparing ${roomCode} aktif! Isi pemain Tim A & B lalu klik Done.`);
}

window.SparingEngine = {
  getTeamLabels() {
    const code = app.session?.room_code || '';
    return {
      A: localStorage.getItem(`kort_team_a_${code}`) || 'Tim A',
      B: localStorage.getItem(`kort_team_b_${code}`) || 'Tim B'
    };
  },

  async addPlayerToTeam(team) {
    if (!app.isHost || !app.session) return;
    const labels = this.getTeamLabels();
    const count = app.players.filter(p => (p.team_name || 'A') === team).length;
    await sb.from('session_players').insert([{
      session_id: app.session.id,
      player_name: `${team === 'A' ? labels.A : labels.B} P${count + 1}`,
      team_name: team
    }]);
    await fetchSessionData();
  },

  // Pilih pemain dengan jumlah main paling sedikit agar adil
  pickFairPlayers(teamList, needCount) {
    const playedCount = new Map(teamList.map(p => [p.player_name, 0]));
    app.matches.forEach(m => {
      [...(m.team_a_name || []), ...(m.team_b_name || [])].forEach(n => {
        if (playedCount.has(n)) playedCount.set(n, playedCount.get(n) + 1);
      });
    });
    const sorted = [...teamList].sort((a, b) => (playedCount.get(a.player_name) || 0) - (playedCount.get(b.player_name) || 0));
    return sorted.slice(0, needCount).map(p => p.player_name);
  },

  async addNextMatch() {
    if (!app.isHost || !app.session) return showToast('Hanya Host yang bisa tambah match sparing!');
    const isSingle = app.session.match_category === 'single';
    const need = isSingle ? 1 : 2;
    const teamAPlayers = app.players.filter(p => (p.team_name || 'A') === 'A');
    const teamBPlayers = app.players.filter(p => p.team_name === 'B');

    if (teamAPlayers.length < need || teamBPlayers.length < need) {
      return showToast(`Minimal ${need} pemain per tim untuk format ${isSingle ? 'Single' : 'Double'}!`);
    }

    const pickedA = this.pickFairPlayers(teamAPlayers, need);
    const pickedB = this.pickFairPlayers(teamBPlayers, need);
    const resting = [...teamAPlayers, ...teamBPlayers]
      .map(p => p.player_name)
      .filter(n => !pickedA.includes(n) && !pickedB.includes(n));

    const nextNum = app.matches.length + 1;
    const { error } = await sb.from('matches').insert([{
      session_id: app.session.id,
      match_number: nextNum,
      match_type: isSingle ? 'SINGLES' : 'DOUBLES',
      court_number: 1,
      team_a_name: pickedA,
      team_b_name: pickedB,
      rest_players: resting,
      score_team_a: 0,
      score_team_b: 0,
      status: 'pending'
    }]);

    if (error) return showToast('Error: ' + error.message);
    showToast(`Match #${nextNum} dibuat: ${pickedA.join(' & ')} vs ${pickedB.join(' & ')}`);
  },

  async adjustScore(matchId, team, delta) {
    if (!app.isHost) return;
    const m = app.matches.find(x => x.id === matchId);
    if (!m || m.status === 'finished') return;
    const field = team === 'A' ? 'score_team_a' : 'score_team_b';
    const nextVal = Math.max(0, (m[field] || 0) + delta);
    await sb.from('matches').update({ [field]: nextVal, status: 'ongoing' }).eq('id', matchId);
  },

  async toggleLockFinal(matchId) {
    if (!app.isHost) return;
    const m = app.matches.find(x => x.id === matchId);
    if (!m) return;
    const nextStatus = m.status === 'finished' ? 'ongoing' : 'finished';
    await sb.from('matches').update({ status: nextStatus }).eq('id', matchId);
    showToast(nextStatus === 'finished' ? 'Match dikunci (Final)!' : 'Match dibuka kembali');
  }
};
