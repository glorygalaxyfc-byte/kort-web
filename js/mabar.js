// =========================================================
// js/mabar.js — Dedicated Pure Mabar Engine (Single / Double)
// Scoring: Free / Unlimited (Manual Lock Final)
// =========================================================

window.MabarEngine = {
  async generateRound() {
    if (!app.isHost || !app.session) return showToast('Unlock Host dulu!');

    const players = app.players || [];
    const category = app.session.match_category || 'double';
    const partnerMode = app.session.partner_mode || 'mix';
    const courts = Math.max(1, parseInt(app.session.court_count, 10) || 1);
    const minNeeded = category === 'single' ? 2 : 4;

    if (players.length < minNeeded) {
      return showToast(`Minimal ${minNeeded} pemain untuk ${category === 'single' ? 'Single' : 'Double'}!`);
    }

    const playedMap = new Map(players.map(p => [p.player_name, 0]));
    app.matches.forEach(m => {
      [...(m.team_a_name || []), ...(m.team_b_name || [])].forEach(name => {
        if (playedMap.has(name)) playedMap.set(name, playedMap.get(name) + 1);
      });
    });

    const lastPlayers = new Set();
    app.matches.slice(-courts).forEach(m => {
      [...(m.team_a_name || []), ...(m.team_b_name || [])].forEach(n => lastPlayers.add(n));
    });

    const sorted = [...players].sort((a, b) => {
      const diff = (playedMap.get(a.player_name) || 0) - (playedMap.get(b.player_name) || 0);
      if (diff !== 0) return diff;
      const aLast = lastPlayers.has(a.player_name) ? 1 : 0;
      const bLast = lastPlayers.has(b.player_name) ? 1 : 0;
      if (aLast !== bLast) return aLast - bLast;
      return Math.random() - 0.5;
    });

    const newMatches = [];
    const baseMatchNum = app.matches.length;
    const perCourt = category === 'single' ? 2 : 4;
    const maxPossibleCourts = Math.min(courts, Math.floor(sorted.length / perCourt));

    if (category === 'single') {
      for (let c = 0; c < maxPossibleCourts; c++) {
        const p1 = sorted[c * 2].player_name;
        const p2 = sorted[c * 2 + 1].player_name;
        const active = new Set([p1, p2]);
        const rest = players.map(p => p.player_name).filter(n => !active.has(n));
        newMatches.push({
          session_id: app.session.id,
          match_number: baseMatchNum + c + 1,
          court_number: c + 1,
          match_type: 'SINGLES',
          team_a_name: [p1],
          team_b_name: [p2],
          rest_players: rest,
          score_team_a: 0, score_team_b: 0,
          status: 'pending'
        });
      }
    } else if (partnerMode === 'fix') {
      const teams = [];
      for (let i = 0; i + 1 < players.length; i += 2) {
        teams.push([players[i].player_name, players[i + 1].player_name]);
      }
      if (teams.length < 2) return showToast('Minimal 2 pasangan (4 pemain) untuk Fix Partner!');

      const teamPlayed = new Map(teams.map((_, i) => [i, 0]));
      app.matches.forEach(m => {
        const keyA = (m.team_a_name || []).slice().sort().join('|');
        const keyB = (m.team_b_name || []).slice().sort().join('|');
        teams.forEach((t, i) => {
          const tk = t.slice().sort().join('|');
          if (tk === keyA || tk === keyB) teamPlayed.set(i, teamPlayed.get(i) + 1);
        });
      });

      const teamOrder = teams.map((_, i) => i).sort((a, b) => {
        const d = (teamPlayed.get(a) || 0) - (teamPlayed.get(b) || 0);
        return d !== 0 ? d : Math.random() - 0.5;
      });

      const fixCourts = Math.min(courts, Math.floor(teamOrder.length / 2));
      for (let c = 0; c < fixCourts; c++) {
        const tA = teams[teamOrder[c * 2]];
        const tB = teams[teamOrder[c * 2 + 1]];
        const active = new Set([...tA, ...tB]);
        const rest = players.map(p => p.player_name).filter(n => !active.has(n));
        newMatches.push({
          session_id: app.session.id,
          match_number: baseMatchNum + c + 1,
          court_number: c + 1,
          match_type: 'DOUBLES',
          team_a_name: tA,
          team_b_name: tB,
          rest_players: rest,
          score_team_a: 0, score_team_b: 0,
          status: 'pending'
        });
      }
    } else {
      for (let c = 0; c < maxPossibleCourts; c++) {
        const group = sorted.slice(c * 4, c * 4 + 4).map(p => p.player_name);
        for (let i = group.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [group[i], group[j]] = [group[j], group[i]];
        }
        const tA = [group[0], group[1]];
        const tB = [group[2], group[3]];
        const active = new Set(group);
        const rest = players.map(p => p.player_name).filter(n => !active.has(n));
        newMatches.push({
          session_id: app.session.id,
          match_number: baseMatchNum + c + 1,
          court_number: c + 1,
          match_type: 'DOUBLES',
          team_a_name: tA,
          team_b_name: tB,
          rest_players: rest,
          score_team_a: 0, score_team_b: 0,
          status: 'pending'
        });
      }
    }

    if (!newMatches.length) return showToast('Tidak ada match baru yang bisa dibuat');
    const { error } = await sb.from('matches').insert(newMatches);
    if (error) return showToast('Error: ' + error.message);

    await fetchSessionData();
    showToast(`${newMatches.length} match Mabar (${category.toUpperCase()}) ditambahkan!`);
  },

  async adjustScore(matchId, team, delta) {
    if (!app.isHost) return showToast('Unlock Host dulu!');
    const m = app.matches.find(x => x.id === matchId);
    if (!m || m.status === 'finished') return;
    let s1 = m.score_team_a || 0;
    let s2 = m.score_team_b || 0;
    if (team === 'A') s1 = Math.max(0, s1 + delta);
    else s2 = Math.max(0, s2 + delta);
    const status = (s1 > 0 || s2 > 0) ? 'ongoing' : 'pending';
    await sb.from('matches').update({ score_team_a: s1, score_team_b: s2, status }).eq('id', matchId);
  },

  async toggleLockFinal(matchId) {
    if (!app.isHost) return showToast('Unlock Host dulu!');
    const m = app.matches.find(x => x.id === matchId);
    if (!m) return;
    if (m.status !== 'finished') {
      await sb.from('matches').update({ status: 'finished' }).eq('id', matchId);
      showToast(`Match #${m.match_number} selesai (Final)!`);
    } else {
      const nextSt = (m.score_team_a > 0 || m.score_team_b > 0) ? 'ongoing' : 'pending';
      await sb.from('matches').update({ status: nextSt }).eq('id', matchId);
    }
    await fetchSessionData();
    await syncStandingsToSupabase();
  }
};
