// =========================================================
// js/sparing.js — Sparing / Head-to-Head Engine (Tim A vs Tim B)
// =========================================================

async function createSparingSession() {
  const title = document.getElementById('sparing-title').value.trim() || 'Sparing Community Match';
  const sport = document.getElementById('sparing-sport').value;
  const category = document.getElementById('sparing-category').value; // 'single' | 'double'
  const teamAName = document.getElementById('sparing-team-a').value.trim() || 'Tim A';
  const teamBName = document.getElementById('sparing-team-b').value.trim() || 'Tim B';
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

  // Masukkan nama Tim A & Tim B sebagai roster awal
  const seedPlayers = [
    { session_id: data.id, player_name: teamAName, team_name: 'A' },
    { session_id: data.id, player_name: teamBName, team_name: 'B' }
  ];
  await sb.from('session_players').insert(seedPlayers);

  // Otomatis buat Match #1 langsung siap main
  await sb.from('matches').insert([{
    session_id: data.id,
    match_number: 1,
    match_type: category === 'single' ? 'SINGLES' : 'DOUBLES',
    court_number: 1,
    team_a_name: [teamAName],
    team_b_name: [teamBName],
    rest_players: [],
    score_team_a: 0,
    score_team_b: 0,
    status: 'ongoing'
  }]);

  localStorage.setItem(`kort_host_${roomCode}`, hostToken);
  app.isHost = true;
  await enterSession(data);
  switchTab('schedule');
  showToast(`Sparing ${roomCode} aktif! Host Token: ${hostToken}`);
}

window.SparingEngine = {
  async addNextMatch() {
    if (!app.isHost || !app.session) return showToast('Hanya Host yang bisa tambah match sparing!');
    const nextNum = app.matches.length + 1;
    const isSingle = app.session.match_category === 'single';
    const teamA = app.players[0]?.player_name || 'Tim A';
    const teamB = app.players[1]?.player_name || 'Tim B';

    const { error } = await sb.from('matches').insert([{
      session_id: app.session.id,
      match_number: nextNum,
      match_type: isSingle ? 'SINGLES' : 'DOUBLES',
      court_number: 1,
      team_a_name: [teamA],
      team_b_name: [teamB],
      rest_players: [],
      score_team_a: 0,
      score_team_b: 0,
      status: 'pending'
    }]);

    if (error) return showToast('Error: ' + error.message);
    showToast(`Set / Match #${nextNum} ditambahkan!`);
  },

  async adjustScore(matchId, team, delta) {
    if (!app.isHost) return;
    const m = app.matches.find(x => x.id === matchId);
    if (!m || m.status === 'finished') return;
    const field = team === 'A' ? 'score_team_a' : 'score_team_b';
    const nextVal = Math.max(0, (m[field] || 0) + delta);
    await sb.from('matches').update({
      [field]: nextVal,
      status: 'ongoing'
    }).eq('id', matchId);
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
