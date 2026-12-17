// =========================================================
// js/hybrid.js — Dedicated Centre Court 6P Hybrid Engine
// =========================================================

window.HybridEngine = {
  pairKey(a, b) {
    return a < b ? `${a}-${b}` : `${b}-${a}`;
  },

  analyzeHistory(matchesList) {
    const n = app.players.length || 6;
    const sP = Array(n).fill(0), dP = Array(n).fill(0), tP = Array(n).fill(0);
    const sOpp = new Set(), dPart = new Set(), dOpp = new Set();
    matchesList.forEach(m => {
      const t1 = (m.team_a_name || []).map(nm => app.players.findIndex(p => p.player_name === nm)).filter(i => i >= 0);
      const t2 = (m.team_b_name || []).map(nm => app.players.findIndex(p => p.player_name === nm)).filter(i => i >= 0);
      [...t1, ...t2].forEach(i => { tP[i]++; if (m.match_type === 'SINGLES') sP[i]++; else dP[i]++; });
      if (m.match_type === 'SINGLES' && t1[0] >= 0 && t2[0] >= 0) sOpp.add(this.pairKey(t1[0], t2[0]));
      else {
        if (t1.length === 2) dPart.add(this.pairKey(t1[0], t1[1]));
        if (t2.length === 2) dPart.add(this.pairKey(t2[0], t2[1]));
        t1.forEach(a => t2.forEach(b => dOpp.add(this.pairKey(a, b))));
      }
    });
    return { sP, dP, tP, sOpp, dPart, dOpp };
  },

  getConsecutiveStreak(matchesList, pName) {
    let st = 0;
    for (let i = matchesList.length - 1; i >= 0; i--) {
      const act = [...(matchesList[i].team_a_name || []), ...(matchesList[i].team_b_name || [])];
      if (act.includes(pName)) st++; else break;
    }
    return st;
  },

  playedSinglesLast(matchesList, pName) {
    if (!matchesList.length) return false;
    const last = matchesList[matchesList.length - 1];
    if (last.match_type !== 'SINGLES') return false;
    return [...(last.team_a_name || []), ...(last.team_b_name || [])].includes(pName);
  },

  computeUsedMinutes(matchesList) {
    let tot = app.session?.warmup_min || 8;
    const buf = app.session?.buffer_min || 4;
    matchesList.forEach((m, i) => {
      tot += m.match_type === 'SINGLES' ? HYBRID_RULES.singlesDurationMin : HYBRID_RULES.doublesDurationMin;
      if (i < matchesList.length - 1) tot += buf;
    });
    return tot;
  },

  async generateInitialSchedule() {
    const names = app.players.slice(0, 6).map(p => p.player_name);
    const OPTIMAL_6P = [
      { type: 'DOUBLES', t1: [0, 1], t2: [2, 3], rest: [4, 5] },
      { type: 'SINGLES', t1: [4], t2: [5], rest: [0, 1, 2, 3] },
      { type: 'DOUBLES', t1: [0, 4], t2: [2, 5], rest: [1, 3] },
      { type: 'SINGLES', t1: [1], t2: [3], rest: [0, 2, 4, 5] },
      { type: 'DOUBLES', t1: [1, 4], t2: [3, 5], rest: [0, 2] },
      { type: 'SINGLES', t1: [0], t2: [2], rest: [1, 3, 4, 5] },
      { type: 'SINGLES', t1: [3], t2: [4], rest: [0, 1, 2, 5] },
      { type: 'SINGLES', t1: [0], t2: [5], rest: [1, 2, 3, 4] },
      { type: 'SINGLES', t1: [1], t2: [2], rest: [0, 3, 4, 5] },
    ];
    const perm = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5);
    const rows = OPTIMAL_6P.map((tpl, idx) => ({
      session_id: app.session.id,
      match_number: idx + 1,
      court_number: 1,
      match_type: tpl.type,
      team_a_name: tpl.t1.map(i => names[perm[i]]),
      team_b_name: tpl.t2.map(i => names[perm[i]]),
      rest_players: tpl.rest.map(i => names[perm[i]]),
      score_team_a: 0,
      score_team_b: 0,
      status: 'pending'
    }));
    await sb.from('matches').delete().eq('session_id', app.session.id);
    await sb.from('matches').insert(rows);
    await fetchSessionData();
  },

  pickNextSmartMatch(existing) {
    const n = app.players.length;
    const all = Array.from({ length: n }, (_, i) => i);
    const hist = this.analyzeHistory(existing);
    const minTot = Math.min(...hist.tP), minDbl = Math.min(...hist.dP);
    const eligS = all.filter(i => app.singlesAllowed[i] !== false);
    const minSgl = eligS.length ? Math.min(...eligS.map(i => hist.sP[i])) : 0;

    let bestS = null, bestSScore = -Infinity;
    for (let i = 0; i < eligS.length; i++) {
      for (let j = i + 1; j < eligS.length; j++) {
        const p1 = eligS[i], p2 = eligS[j];
        const n1 = app.players[p1].player_name, n2 = app.players[p2].player_name;
        let sc = -(hist.sP[p1] - minSgl) * 600 - (hist.sP[p2] - minSgl) * 600 - (hist.tP[p1] - minTot) * 500 - (hist.tP[p2] - minTot) * 500;
        if (this.playedSinglesLast(existing, n1)) sc -= 180;
        if (this.playedSinglesLast(existing, n2)) sc -= 180;
        if (this.getConsecutiveStreak(existing, n1) >= 2) sc -= 220;
        if (this.getConsecutiveStreak(existing, n2) >= 2) sc -= 220;
        if (hist.sOpp.has(this.pairKey(p1, p2))) sc -= 120;
        sc += Math.random() * 5;
        if (sc > bestSScore) { bestSScore = sc; bestS = [p1, p2]; }
      }
    }

    let bestD = null, bestDScore = -Infinity;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) for (let c = b + 1; c < n; c++) for (let d = c + 1; d < n; d++) {
      const four = [a, b, c, d];
      [[[four[0], four[1]], [four[2], four[3]]], [[four[0], four[2]], [four[1], four[3]]], [[four[0], four[3]], [four[1], four[2]]]].forEach(([t1, t2]) => {
        let sc = 0;
        four.forEach(p => {
          const nm = app.players[p].player_name;
          sc -= (hist.tP[p] - minTot) * 550 + (hist.dP[p] - minDbl) * 450;
          if (this.playedSinglesLast(existing, nm)) sc -= 160;
          if (this.getConsecutiveStreak(existing, nm) >= 2) sc -= 200;
        });
        if (hist.dPart.has(this.pairKey(t1[0], t1[1]))) sc -= 90;
        if (hist.dPart.has(this.pairKey(t2[0], t2[1]))) sc -= 90;
        sc += Math.random() * 5;
        if (sc > bestDScore) { bestDScore = sc; bestD = { t1, t2 }; }
      });
    }

    const sCount = existing.filter(m => m.match_type === 'SINGLES').length;
    const dCount = existing.filter(m => m.match_type === 'DOUBLES').length;
    const chooseS = bestS && (!bestD || sCount < dCount * 2);

    const nextNum = existing.length + 1;
    if (chooseS) {
      const rest = all.filter(i => !bestS.includes(i)).map(i => app.players[i].player_name);
      return { session_id: app.session.id, match_number: nextNum, court_number: 1, match_type: 'SINGLES', team_a_name: [app.players[bestS[0]].player_name], team_b_name: [app.players[bestS[1]].player_name], rest_players: rest, score_team_a: 0, score_team_b: 0, status: 'pending' };
    }
    if (bestD) {
      const act = new Set([...bestD.t1, ...bestD.t2]);
      const rest = all.filter(i => !act.has(i)).map(i => app.players[i].player_name);
      return { session_id: app.session.id, match_number: nextNum, court_number: 1, match_type: 'DOUBLES', team_a_name: bestD.t1.map(i => app.players[i].player_name), team_b_name: bestD.t2.map(i => app.players[i].player_name), rest_players: rest, score_team_a: 0, score_team_b: 0, status: 'pending' };
    }
    return null;
  },

  async addNextMatch() {
    if (!app.isHost) return showToast('Unlock Host dulu!');
    const next = this.pickNextSmartMatch(app.matches);
    if (!next) return showToast('Tidak ada kombinasi valid');
    await sb.from('matches').insert([next]);
    showToast(`Match #${next.match_number} (${next.match_type}) ditambahkan!`);
  },

  async rebalanceUpcoming() {
    if (!app.isHost) return showToast('Unlock Host dulu!');
    const locked = app.matches.filter(m => m.status === 'finished' || m.status === 'ongoing');
    if (!locked.length && app.singlesAllowed.every(Boolean)) {
      await this.generateInitialSchedule();
      return showToast('Schedule rebuilt: 2 Dbl + 2 Sgl & rest setelah Singles!');
    }
    const target = Math.max(9, app.matches.length);
    const rebuilt = [...locked];
    while (rebuilt.length < target) {
      const next = this.pickNextSmartMatch(rebuilt);
      if (!next) break;
      rebuilt.push(next);
    }
    await sb.from('matches').delete().eq('session_id', app.session.id).eq('status', 'pending');
    const toInsert = rebuilt.slice(locked.length).map((m, i) => ({ ...m, match_number: locked.length + i + 1 }));
    if (toInsert.length) await sb.from('matches').insert(toInsert);
    await fetchSessionData();
    showToast('Upcoming matches berhasil di-reoptimize!');
  },

  async adjustScore(matchId, team, delta) {
    if (!app.isHost) return showToast('Unlock Host dulu!');
    const m = app.matches.find(x => x.id === matchId);
    if (!m || m.status === 'finished') return;
    const maxG = m.match_type === 'SINGLES' ? HYBRID_RULES.singlesGamesTotal : HYBRID_RULES.doublesGamesTotal;
    let s1 = m.score_team_a || 0, s2 = m.score_team_b || 0;
    if (team === 'A') { s1 = Math.min(maxG, Math.max(0, s1 + delta)); if (s1 + s2 > maxG) s2 = Math.max(0, maxG - s1); }
    else { s2 = Math.min(maxG, Math.max(0, s2 + delta)); if (s1 + s2 > maxG) s1 = Math.max(0, maxG - s2); }
    const status = (s1 > 0 || s2 > 0) ? 'ongoing' : 'pending';
    await sb.from('matches').update({ score_team_a: s1, score_team_b: s2, status }).eq('id', matchId);
  },

  async toggleLockFinal(matchId) {
    if (!app.isHost) return showToast('Unlock Host dulu!');
    const m = app.matches.find(x => x.id === matchId);
    if (!m) return;
    const req = m.match_type === 'SINGLES' ? HYBRID_RULES.singlesGamesTotal : HYBRID_RULES.doublesGamesTotal;
    if (m.status !== 'finished') {
      if ((m.score_team_a + m.score_team_b) !== req) {
        return showToast(`${m.match_type} wajib Total ${req} Games (skrg: ${m.score_team_a + m.score_team_b})`);
      }
      await sb.from('matches').update({ status: 'finished' }).eq('id', matchId);
      showToast(`Match #${m.match_number} locked Final!`);
    } else {
      const nextSt = (m.score_team_a > 0 || m.score_team_b > 0) ? 'ongoing' : 'pending';
      await sb.from('matches').update({ status: nextSt }).eq('id', matchId);
    }
    await fetchSessionData();
    await syncStandingsToSupabase();
  }
};
