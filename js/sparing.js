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
    buffer_min: 2,
    team_a_label: teamALabel,
    team_b_label: teamBLabel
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
  // Ambil nama tim langsung dari Supabase (fallback ke default)
  getTeamLabels() {
    return {
      A: app.session?.team_a_label || 'Tim A',
      B: app.session?.team_b_label || 'Tim B'
    };
  },

  // Simpan perubahan nama tim ke Supabase biar semua HP langsung ikut berubah
  async setTeamLabel(teamKey, newName) {
    if (!app.isHost || !app.session) return;
    const clean = (newName || '').trim() || (teamKey === 'A' ? 'Tim A' : 'Tim B');
    const field = teamKey === 'A' ? 'team_a_label' : 'team_b_label';

    const { error } = await sb
      .from('sessions')
      .update({ [field]: clean })
      .eq('id', app.session.id);

    if (error) return showToast('Error: ' + error.message);

    app.session[field] = clean;
    renderAll();
    showToast(`Nama tim diperbarui: ${clean}`);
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
  // Helper: acak array (Fisher-Yates)
  shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  },

  // Hitung seberapa sering pasangan (p1, p2) pernah main bareng / lawan
  pairKey(a, b) {
    return [a, b].sort().join('||');
  },

  getMatchHistoryCounts() {
    const played = new Map();
    const partnerCount = new Map();
    const vsCount = new Map();

    app.matches.forEach(m => {
      const tA = m.team_a_name || [];
      const tB = m.team_b_name || [];

      [...tA, ...tB].forEach(n => played.set(n, (played.get(n) || 0) + 1));

      if (tA.length === 2) {
        const k = this.pairKey(tA[0], tA[1]);
        partnerCount.set(k, (partnerCount.get(k) || 0) + 1);
      }
      if (tB.length === 2) {
        const k = this.pairKey(tB[0], tB[1]);
        partnerCount.set(k, (partnerCount.get(k) || 0) + 1);
      }

      tA.forEach(a => tB.forEach(b => {
        const k = this.pairKey(a, b);
        vsCount.set(k, (vsCount.get(k) || 0) + 1);
      }));
    });

    return { played, partnerCount, vsCount };
  },

  // Pilih kombinasi tim yang paling adil & paling jarang berulang
  pickBestMatchup(teamAPlayers, teamBPlayers, need) {
    const { played, partnerCount, vsCount } = this.getMatchHistoryCounts();

    const sortFairShuffled = (list) =>
      this.shuffle(list).sort((a, b) => (played.get(a.player_name) || 0) - (played.get(b.player_name) || 0));

    let best = null;
    let bestScore = Infinity;

    // Coba 40 kombinasi acak lalu ambil yang skor bentroknya paling rendah
    for (let attempt = 0; attempt < 40; attempt++) {
      const candA = sortFairShuffled(teamAPlayers).slice(0, need).map(p => p.player_name);
      const candB = sortFairShuffled(teamBPlayers).slice(0, need).map(p => p.player_name);

      let score = 0;
      if (need === 2) {
        score += (partnerCount.get(this.pairKey(candA[0], candA[1])) || 0) * 10;
        score += (partnerCount.get(this.pairKey(candB[0], candB[1])) || 0) * 10;
      }
      candA.forEach(a => candB.forEach(b => {
        score += (vsCount.get(this.pairKey(a, b)) || 0) * 3;
      }));

      if (score < bestScore) {
        bestScore = score;
        best = { pickedA: candA, pickedB: candB };
        if (score === 0) break; // Kombinasi 100% fresh ketemu!
      }
    }

    return best;
  },

  // Simpan & ambil gender pemain ('M' = Putra, 'F' = Putri)
  getPlayerGenders() {
    const code = app.session?.room_code || '';
    try {
      return JSON.parse(localStorage.getItem(`kort_gender_${code}`) || '{}');
    } catch {
      return {};
    }
  },

  togglePlayerGender(playerName) {
    if (!app.isHost || !app.session) return;
    const code = app.session.room_code;
    const map = this.getPlayerGenders();
    map[playerName] = map[playerName] === 'F' ? 'M' : 'F';
    localStorage.setItem(`kort_gender_${code}`, JSON.stringify(map));
    renderPlayerInputs();
  },

  async addNextMatch(forceCategory = null) {
    if (!app.isHost || !app.session) return showToast('Hanya Host yang bisa tambah match sparing!');
    const isSingle = app.session.match_category === 'single';
    const need = isSingle ? 1 : 2;
    const genders = this.getPlayerGenders();

    const teamAAll = app.players.filter(p => (p.team_name || 'A') === 'A');
    const teamBAll = app.players.filter(p => p.team_name === 'B');

    // Pisahkan Putra (M) & Putri (F)
    const teamAM = teamAAll.filter(p => (genders[p.player_name] || 'M') === 'M');
    const teamBM = teamBAll.filter(p => (genders[p.player_name] || 'M') === 'M');
    const teamAF = teamAAll.filter(p => genders[p.player_name] === 'F');
    const teamBF = teamBAll.filter(p => genders[p.player_name] === 'F');

    // Tentukan match kali ini Putra atau Putri (bergantian sesuai nomor match)
    const canMale = teamAM.length >= need && teamBM.length >= need;
    const canFemale = teamAF.length >= need && teamBF.length >= need;

    let poolA = teamAAll, poolB = teamBAll;
    if (forceCategory === 'F' && canFemale) {
      poolA = teamAF; poolB = teamBF;
    } else if (forceCategory === 'M' && canMale) {
      poolA = teamAM; poolB = teamBM;
    } else if (canMale && canFemale) {
      // Bergantian: Match genap Putri, ganjil Putra
      const isFemaleTurn = (app.matches.length % 2 === 1);
      poolA = isFemaleTurn ? teamAF : teamAM;
      poolB = isFemaleTurn ? teamBF : teamBM;
    } else if (canFemale && !canMale) {
      poolA = teamAF; poolB = teamBF;
    } else if (canMale && !canFemale) {
      poolA = teamAM; poolB = teamBM;
    }

    if (poolA.length < need || poolB.length < need) {
      return showToast(`Minimal ${need} pemain per tim untuk format ${isSingle ? 'Single' : 'Double'}!`);
    }

    const { pickedA, pickedB } = this.pickBestMatchup(poolA, poolB, need);
    const resting = [...teamAAll, ...teamBAll]
      .map(p => p.player_name)
      .filter(n => !pickedA.includes(n) && !pickedB.includes(n));

    // Rotasi otomatis sesuai jumlah court (app.session.court_count)
    const totalCourts = Math.max(1, app.session.court_count || 1);
    const courtNum = (app.matches.length % totalCourts) + 1;
    const nextNum = app.matches.length + 1;

    const { error } = await sb.from('matches').insert([{
      session_id: app.session.id,
      match_number: nextNum,
      match_type: isSingle ? 'SINGLES' : 'DOUBLES',
      court_number: courtNum,
      team_a_name: pickedA,
      team_b_name: pickedB,
      rest_players: resting,
      score_team_a: 0,
      score_team_b: 0,
      status: 'pending'
    }]);

    if (error) return showToast('Error: ' + error.message);
    showToast(`Match #${nextNum} (Court ${courtNum}): ${pickedA.join(' & ')} vs ${pickedB.join(' & ')}`);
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
  },

  getHeadToHeadSummary() {
    let winA = 0, winB = 0, draw = 0;
    let ptsA = 0, ptsB = 0;

    app.matches.forEach(m => {
      if (m.status !== 'finished') return;
      const sA = m.score_team_a || 0;
      const sB = m.score_team_b || 0;
      ptsA += sA;
      ptsB += sB;
      if (sA > sB) winA++;
      else if (sB > sA) winB++;
      else draw++;
    });

    const labels = this.getTeamLabels();
    return { teamA: labels.A, teamB: labels.B, winA, winB, draw, ptsA, ptsB };
  }
};
