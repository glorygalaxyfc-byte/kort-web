// =========================================================
// js/mabar.js — Smart Pure Mabar Engine (Single / Double)
// Anti-Repeat Partner, Opponent & 4-Player Pod
// Scoring: Free / Unlimited (Manual Lock Final)
// =========================================================

window.MabarEngine = {
  pairKey(a, b) {
    return a < b ? `${a}|${b}` : `${b}|${a}`;
  },

  getHistory(players, matches) {
    const played = new Map(players.map(p => [p.player_name, 0]));
    const partner = new Map();
    const opponent = new Map();
    const together = new Map(); // how often two players were in the same match

    const inc = (map, k) => map.set(k, (map.get(k) || 0) + 1);

    matches.forEach(m => {
      const tA = m.team_a_name || [];
      const tB = m.team_b_name || [];
      const all = [...tA, ...tB];

      all.forEach(n => {
        if (played.has(n)) played.set(n, played.get(n) + 1);
      });

      // Partners
      if (tA.length === 2) inc(partner, this.pairKey(tA[0], tA[1]));
      if (tB.length === 2) inc(partner, this.pairKey(tB[0], tB[1]));

      // Opponents
      tA.forEach(a => tB.forEach(b => inc(opponent, this.pairKey(a, b))));

      // Same match (pod)
      for (let i = 0; i < all.length; i++) {
        for (let j = i + 1; j < all.length; j++) {
          inc(together, this.pairKey(all[i], all[j]));
        }
      }
    });

    return { played, partner, opponent, together };
  },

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

    const hist = this.getHistory(players, app.matches);
    const allNames = players.map(p => p.player_name);
    const lastPlayers = new Set();
    app.matches.slice(-courts).forEach(m => {
      [...(m.team_a_name || []), ...(m.team_b_name || [])].forEach(n => lastPlayers.add(n));
    });

    const newMatches = [];
    const baseMatchNum = app.matches.length;
    const perCourt = category === 'single' ? 2 : 4;
    const maxPossibleCourts = Math.min(courts, Math.floor(allNames.length / perCourt));

    const usedThisRound = new Set();

    // Helper: pick best 4 players for a Mix Double match
    const pickBestMixGroup = (pool) => {
      const minPlayed = Math.min(...pool.map(n => hist.played.get(n) || 0));
      let best = null;
      let bestScore = Infinity;

      // Shuffle pool first for tie-break variety
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      // Sample up to 60 random combos if pool is large, else check all
      const trials = shuffled.length <= 10 ? null : 60;

      const evalGroup = (g) => {
        let score = 0;
        // 1. Heavily penalize playing ahead of others
        g.forEach(n => {
          score += ((hist.played.get(n) || 0) - minPlayed) * 1000;
          // 2. Slight penalty for playing back-to-back (keeps it fair, doesn't lock pods)
          if (lastPlayers.has(n)) score += 120;
        });
        // 3. Strongly penalize grouping the same 4 people together again
        for (let i = 0; i < g.length; i++) {
          for (let j = i + 1; j < g.length; j++) {
            score += (hist.together.get(this.pairKey(g[i], g[j])) || 0) * 180;
          }
        }
        // Small random jitter
        score += Math.random() * 5;
        if (score < bestScore) {
          bestScore = score;
          best = g;
        }
      };

      if (!trials) {
        const n = shuffled.length;
        for (let a = 0; a < n; a++) {
          for (let b = a + 1; b < n; b++) {
            for (let c = b + 1; c < n; c++) {
              for (let d = c + 1; d < n; d++) {
                evalGroup([shuffled[a], shuffled[b], shuffled[c], shuffled[d]]);
              }
            }
          }
        }
      } else {
        for (let t = 0; t < trials; t++) {
          const g = [...shuffled].sort(() => Math.random() - 0.5).slice(0, 4);
          evalGroup(g);
        }
      }
      return best;
    };

    // Helper: pick best 2v2 split inside a 4-player group (avoid repeat partner & opponent)
    const pickBestSplit = (g) => {
      const splits = [
        [[g[0], g[1]], [g[2], g[3]]],
        [[g[0], g[2]], [g[1], g[3]]],
        [[g[0], g[3]], [g[1], g[2]]],
      ];
      let best = splits[0];
      let bestScore = Infinity;

      splits.forEach(([tA, tB]) => {
        let score = 0;
        score += (hist.partner.get(this.pairKey(tA[0], tA[1])) || 0) * 500;
        score += (hist.partner.get(this.pairKey(tB[0], tB[1])) || 0) * 500;
        tA.forEach(a => tB.forEach(b => {
          score += (hist.opponent.get(this.pairKey(a, b)) || 0) * 100;
        }));
        score += Math.random() * 5;
        if (score < bestScore) {
          bestScore = score;
          best = [tA, tB];
        }
      });
      return best;
    };

    if (category === 'single') {
      for (let c = 0; c < maxPossibleCourts; c++) {
        const pool = allNames.filter(n => !usedThisRound.has(n));
        const minPlayed = Math.min(...pool.map(n => hist.played.get(n) || 0));
        let bestPair = [pool[0], pool[1]];
        let bestScore = Infinity;

        for (let i = 0; i < pool.length; i++) {
          for (let j = i + 1; j < pool.length; j++) {
            const p1 = pool[i], p2 = pool[j];
            let score = ((hist.played.get(p1) || 0) - minPlayed) * 1000 +
                        ((hist.played.get(p2) || 0) - minPlayed) * 1000;
            if (lastPlayers.has(p1)) score += 120;
            if (lastPlayers.has(p2)) score += 120;
            score += (hist.opponent.get(this.pairKey(p1, p2)) || 0) * 400;
            score += Math.random() * 5;
            if (score < bestScore) {
              bestScore = score;
              bestPair = [p1, p2];
            }
          }
        }

        const [p1, p2] = bestPair;
        usedThisRound.add(p1); usedThisRound.add(p2);
        hist.played.set(p1, (hist.played.get(p1) || 0) + 1);
        hist.played.set(p2, (hist.played.get(p2) || 0) + 1);

        newMatches.push({
          session_id: app.session.id,
          match_number: baseMatchNum + c + 1,
          court_number: c + 1,
          match_type: 'SINGLES',
          team_a_name: [p1],
          team_b_name: [p2],
          rest_players: allNames.filter(n => n !== p1 && n !== p2),
          score_team_a: 0, score_team_b: 0,
          status: 'pending'
        });
      }
    } else if (partnerMode === 'fix') {
      const teams = [];
      for (let i = 0; i + 1 < allNames.length; i += 2) {
        teams.push([allNames[i], allNames[i + 1]]);
      }
      if (teams.length < 2) return showToast('Minimal 2 pasangan (4 pemain) untuk Fix Partner!');

      const teamPlayed = new Map(teams.map((_, i) => [i, 0]));
      const matchupCount = new Map();
      app.matches.forEach(m => {
        const keyA = (m.team_a_name || []).slice().sort().join('|');
        const keyB = (m.team_b_name || []).slice().sort().join('|');
        let idxA = -1, idxB = -1;
        teams.forEach((t, i) => {
          const tk = t.slice().sort().join('|');
          if (tk === keyA) { teamPlayed.set(i, teamPlayed.get(i) + 1); idxA = i; }
          if (tk === keyB) { teamPlayed.set(i, teamPlayed.get(i) + 1); idxB = i; }
        });
        if (idxA >= 0 && idxB >= 0) {
          const mk = this.pairKey(String(idxA), String(idxB));
          matchupCount.set(mk, (matchupCount.get(mk) || 0) + 1);
        }
      });

      const usedTeams = new Set();
      const fixCourts = Math.min(courts, Math.floor(teams.length / 2));

      for (let c = 0; c < fixCourts; c++) {
        const avail = teams.map((_, i) => i).filter(i => !usedTeams.has(i));
        const minTP = Math.min(...avail.map(i => teamPlayed.get(i) || 0));
        let bestPair = [avail[0], avail[1]];
        let bestScore = Infinity;

        for (let i = 0; i < avail.length; i++) {
          for (let j = i + 1; j < avail.length; j++) {
            const a = avail[i], b = avail[j];
            let score = ((teamPlayed.get(a) || 0) - minTP) * 1000 +
                        ((teamPlayed.get(b) || 0) - minTP) * 1000;
            score += (matchupCount.get(this.pairKey(String(a), String(b))) || 0) * 500;
            score += Math.random() * 5;
            if (score < bestScore) {
              bestScore = score;
              bestPair = [a, b];
            }
          }
        }

        const [idxA, idxB] = bestPair;
        usedTeams.add(idxA); usedTeams.add(idxB);
        teamPlayed.set(idxA, (teamPlayed.get(idxA) || 0) + 1);
        teamPlayed.set(idxB, (teamPlayed.get(idxB) || 0) + 1);

        const tA = teams[idxA];
        const tB = teams[idxB];
        const active = new Set([...tA, ...tB]);
        newMatches.push({
          session_id: app.session.id,
          match_number: baseMatchNum + c + 1,
          court_number: c + 1,
          match_type: 'DOUBLES',
          team_a_name: tA,
          team_b_name: tB,
          rest_players: allNames.filter(n => !active.has(n)),
          score_team_a: 0, score_team_b: 0,
          status: 'pending'
        });
      }
    } else {
      // Double Mix Partner (Anti-Repeat)
      for (let c = 0; c < maxPossibleCourts; c++) {
        const pool = allNames.filter(n => !usedThisRound.has(n));
        const group = pickBestMixGroup(pool);
        if (!group) break;
        const [tA, tB] = pickBestSplit(group);

        group.forEach(n => {
          usedThisRound.add(n);
          hist.played.set(n, (hist.played.get(n) || 0) + 1);
        });
        const pkA = this.pairKey(tA[0], tA[1]);
        const pkB = this.pairKey(tB[0], tB[1]);
        hist.partner.set(pkA, (hist.partner.get(pkA) || 0) + 1);
        hist.partner.set(pkB, (hist.partner.get(pkB) || 0) + 1);
        for (let i = 0; i < group.length; i++) {
          for (let j = i + 1; j < group.length; j++) {
            const tk = this.pairKey(group[i], group[j]);
            hist.together.set(tk, (hist.together.get(tk) || 0) + 1);
          }
        }

        const active = new Set(group);
        newMatches.push({
          session_id: app.session.id,
          match_number: baseMatchNum + c + 1,
          court_number: c + 1,
          match_type: 'DOUBLES',
          team_a_name: tA,
          team_b_name: tB,
          rest_players: allNames.filter(n => !active.has(n)),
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
