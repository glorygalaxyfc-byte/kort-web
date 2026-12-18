// =========================================================
// js/story.js — 9:16 Multi-Template Broadcast Story Studio
// Templates: Standings | MVP | Top 3 Podium | Match Recap
// =========================================================

const STORY_ACCENTS = [
  { name: "KORT Emerald & Gold", bgTop: "#062418", bgMid: "#0d4a31", bgBot: "#04160f", primary: "#facc15", pillBg: "#072d1e" },
  { name: "Broadcast Blue & Gold", bgTop: "#0a2a6b", bgMid: "#0d47a1", bgBot: "#062418", primary: "#facc15", pillBg: "#0a2e73" },
  { name: "Clay Terracotta", bgTop: "#4a1c10", bgMid: "#7c2d12", bgBot: "#2c0f08", primary: "#fde047", pillBg: "#5c210e" }
];

function drawRoundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSlantedRect(ctx, x, y, w, h, slant, r) {
  ctx.beginPath();
  ctx.moveTo(x + slant + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w - 2, y + r);
  ctx.lineTo(x + w - slant - r, y + h);
  ctx.quadraticCurveTo(x + w - slant, y + h, x + w - slant - r - 4, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x + 2, y + h - r);
  ctx.lineTo(x + slant, y + r);
  ctx.quadraticCurveTo(x + slant, y, x + slant + r, y);
  ctx.closePath();
}

function openStoryModal() {
  if (!app.storyTemplate) app.storyTemplate = 'standings';
  document.getElementById('story-modal')?.classList.remove('hidden');
  document.getElementById('story-modal')?.classList.add('flex');
  updateStoryTemplateButtons();
  renderStoryCanvas();
}

function closeStoryModal() {
  document.getElementById('story-modal')?.classList.add('hidden');
  document.getElementById('story-modal')?.classList.remove('flex');
}

function setStoryTemplate(tpl) {
  app.storyTemplate = tpl;
  updateStoryTemplateButtons();
  renderStoryCanvas();
}

function updateStoryTemplateButtons() {
  const active = app.storyTemplate || 'standings';
  document.querySelectorAll('.st-btn').forEach(btn => {
    const isSel = btn.dataset.st === active;
    btn.className = isSel
      ? 'st-btn py-1.5 rounded-lg text-[10px] font-extrabold bg-club-950 text-champagne-300 cursor-pointer'
      : 'st-btn py-1.5 rounded-lg text-[10px] font-bold text-slate-600 cursor-pointer';
  });
}

function toggleStoryAccent() {
  app.storyAccentIdx = (app.storyAccentIdx + 1) % STORY_ACCENTS.length;
  renderStoryCanvas();
  showToast(`Theme: ${STORY_ACCENTS[app.storyAccentIdx].name}`);
}

function handleStoryPhotoUpload(e) {
  const f = e.target.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    const img = new Image();
    img.onload = () => {
      app.storyPhoto = img;
      document.getElementById('story-remove-photo-btn')?.classList.remove('hidden');
      renderStoryCanvas();
    };
    img.src = ev.target.result;
  };
  r.readAsDataURL(f);
}

function removeStoryPhoto() {
  app.storyPhoto = null;
  document.getElementById('story-remove-photo-btn')?.classList.add('hidden');
  renderStoryCanvas();
}

function removeWhiteBgFromImage(img) {
  const c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);

  const imgData = ctx.getImageData(0, 0, c.width, c.height);
  const d = imgData.data;
  const w = c.width;
  const h = c.height;

  // Toleransi warna putih background (235 = putih s/d abu sangat terang)
  const threshold = 235;
  const isBg = (idx) =>
    d[idx] >= threshold && d[idx + 1] >= threshold && d[idx + 2] >= threshold;

  const visited = new Uint8Array(w * h);
  const stack = [];

  // Mulai dari seluruh tepi luar gambar (atas, bawah, kiri, kanan)
  for (let x = 0; x < w; x++) {
    stack.push(x, 0, x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    stack.push(0, y, w - 1, y);
  }

  while (stack.length > 0) {
    const y = stack.pop();
    const x = stack.pop();
    if (x < 0 || x >= w || y < 0 || y >= h) continue;

    const p = y * w + x;
    if (visited[p]) continue;
    visited[p] = 1;

    const idx = p * 4;
    if (!isBg(idx)) continue;

    // Jadikan transparan
    d[idx + 3] = 0;

    // Lanjut ke 4 arah tetangga
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }

  ctx.putImageData(imgData, 0, 0);
  return c;
}

function handleStoryLogoUpload(e) {
  const f = e.target.files?.[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = ev => {
    const img = new Image();
    img.onload = () => {
      app.storyLogo = removeWhiteBgFromImage(img);
      document.getElementById('story-remove-logo-btn')?.classList.remove('hidden');
      renderStoryCanvas();
      showToast('Logo dipasang (auto-transparent)!');
    };
    img.src = ev.target.result;
  };
  r.readAsDataURL(f);
}

function removeStoryLogo() {
  app.storyLogo = null;
  document.getElementById('story-remove-logo-btn')?.classList.add('hidden');
  renderStoryCanvas();
}

function getStoryCopy() {
  const isHybrid = app.session?.engine_type === 'hybrid';
  const sport = (app.session?.sport_type || 'tennis').toUpperCase();
  const cat = (app.session?.match_category || 'double').toUpperCase();
  if (isHybrid) {
    return {
      topWord: 'HYBRID',
      subTag: 'TWO FORMATS. ONE GAME.',
      sportLabel: sport
    };
  }
  if (app.session?.engine_type === 'sparing' && window.SparingEngine && tpl === 'standings') {
    drawSparingDuelStory(ctx, W, H, acc);
  } else if (tpl === 'mvp') {
  return {
    topWord: `MABAR ${sport}`,
    subTag: `${cat} MATCH. REAL STATS.`,
    sportLabel: sport
  };
}

function drawStoryBackground(ctx, W, H, acc) {
  if (app.storyPhoto) {
    const ratio = Math.max(W / app.storyPhoto.width, H / app.storyPhoto.height);
    ctx.drawImage(app.storyPhoto, (W - app.storyPhoto.width * ratio) / 2, (H - app.storyPhoto.height * ratio) / 2, app.storyPhoto.width * ratio, app.storyPhoto.height * ratio);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(6, 22, 58, 0.78)');
    g.addColorStop(1, 'rgba(4, 15, 40, 0.94)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, acc.bgTop);
    g.addColorStop(0.5, acc.bgMid);
    g.addColorStop(1, acc.bgBot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Subtle diagonal light rays
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(420, 0); ctx.lineTo(180, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(640, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 680); ctx.closePath(); ctx.fill();
    ctx.restore();

    // Court line accent
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(-20, 1740); ctx.lineTo(W + 20, 1880); ctx.stroke();
  }
}

function drawStoryHeader(ctx, W, acc, word1, word2, tagline) {
  ctx.save();

  // Left brand mark (Custom Community Logo OR default KORT K-Logo)
  const logoBoxX = 56;
  const logoBoxY = 122;
  const logoBoxW = 166;
  const logoBoxH = 166;

  if (app.storyLogo) {
    const pad = 0;
    const maxW = logoBoxW - pad * 2;
    const maxH = logoBoxH - pad * 2;
    const scale = Math.min(maxW / app.storyLogo.width, maxH / app.storyLogo.height);
    const dw = app.storyLogo.width * scale;
    const dh = app.storyLogo.height * scale;
    const dx = logoBoxX + (logoBoxW - dw) / 2;
    const dy = logoBoxY + (logoBoxH - dh) / 2;
    ctx.drawImage(app.storyLogo, dx, dy, dw, dh);
  } else {
    // Default KORT Official Logo image
    if (!window._kortDefaultLogoImg) {
      window._kortDefaultLogoImg = new Image();
      window._kortDefaultLogoImg.src = './logo-kort.png';
      window._kortDefaultLogoImg.onload = () => { renderStoryCanvas(); };
    }
    
    if (window._kortDefaultLogoImg.complete && window._kortDefaultLogoImg.naturalWidth !== 0) {
      const maxW = logoBoxW;
      const maxH = logoBoxH;
      const scale = Math.min(maxW / window._kortDefaultLogoImg.width, maxH / window._kortDefaultLogoImg.height);
      const dw = window._kortDefaultLogoImg.width * scale;
      const dh = window._kortDefaultLogoImg.height * scale;
      const dx = logoBoxX + (logoBoxW - dw) / 2;
      const dy = logoBoxY + (logoBoxH - dh) / 2;
      ctx.drawImage(window._kortDefaultLogoImg, dx, dy, dw, dh);
    } else {
      // Fallback text if image loading
      ctx.textAlign = 'left';
      ctx.fillStyle = '#fff';
      ctx.font = '900 50px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('KORT', 62, 198);
      ctx.fillStyle = acc.primary;
      ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
      ctx.fillText((app.session?.sport_type || 'TENNIS').toUpperCase(), 64, 232);
    }
  }

  // Vertical divider
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(256, 122);
  ctx.lineTo(256, 288);
  ctx.stroke();

  // Main Broadcast Headline (LOCKED textAlign left!)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = 'italic 900 72px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(word1, 290, 186);

  drawSlantedRect(ctx, 282, 206, 738, 86, 20, 16);
  ctx.fillStyle = acc.primary;
  ctx.fill();
  ctx.fillStyle = '#062418';
  ctx.font = 'italic 900 62px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(word2, 324, 271);

  // Tagline bar
  ctx.textAlign = 'center';
  ctx.fillStyle = acc.primary;
  ctx.fillRect(140, 344, 100, 4);
  ctx.fillRect(W - 240, 344, 100, 4);
  ctx.fillStyle = '#fff';
  ctx.font = 'italic 800 27px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(tagline, W / 2, 353);

  // Session title subtitle
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText((app.session?.title || 'KORT SESSION').toUpperCase().slice(0, 36), W / 2, 396);

  ctx.restore();
}

function drawFooterStats(ctx, W, acc) {
  const y = 1525, x = 56, w = W - 112, h = 190;
  drawRoundedRect(ctx, x, y, w, h, 36);
  ctx.fillStyle = 'rgba(6, 36, 24, 0.85)';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = acc.primary;
  ctx.stroke();

  const items = [
    { val: app.players.length, label: 'TOTAL PLAYERS' },
    { val: app.matches.length, label: 'TOTAL MATCHES' },
    { val: app.session?.court_count || 1, label: 'COURT' }
  ];

  const colW = w / 3;
  items.forEach((it, i) => {
    const cx = x + colW * i + colW / 2;
    if (i > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(x + colW * i, y + 36); ctx.lineTo(x + colW * i, y + h - 36); ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = 'italic 900 72px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(String(it.val), cx, y + 108);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(it.label, cx, y + 150);
  });

  // Bottom watermark
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`ROOM ${app.session?.room_code || ''}  •  KORT.MY.ID  •  @anggahenfer`, W / 2, 1805);
}

function drawSparingDuelStory(ctx, W, H, acc) {
  const h = SparingEngine.getHeadToHeadSummary();
  const copy = getStoryCopy();

  drawStoryHeader(ctx, W, acc, 'SPARING', 'DUEL VS', copy.subTag);

  // Subtle gold radial glow di tengah
  const grad = ctx.createRadialGradient(W / 2, 950, 60, W / 2, 950, 480);
  grad.addColorStop(0, 'rgba(250, 204, 21, 0.22)');
  grad.addColorStop(1, 'rgba(6, 36, 24, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 420, W, 1080);

  // Card utama Duel VS
  drawRoundedRect(ctx, 72, 500, W - 144, 920, 44);
  ctx.fillStyle = 'rgba(255,255,255,0.96)';
  ctx.fill();

  // Tim A
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f766e';
  ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TIM A', W / 2, 610);

  ctx.fillStyle = '#062418';
  ctx.font = 'italic 900 72px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(h.teamA.toUpperCase().slice(0, 14), W / 2, 695);

  // Score Box (Match Wins)
  drawSlantedRect(ctx, W / 2 - 260, 765, 520, 210, 20, 28);
  ctx.fillStyle = acc.pillBg;
  ctx.fill();

  ctx.fillStyle = acc.primary;
  ctx.font = 'italic 900 120px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`${h.winA}  -  ${h.winB}`, W / 2, 905);

  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`TOTAL PTS  •  ${h.ptsA} vs ${h.ptsB}`, W / 2, 955);

  // Tim B
  ctx.fillStyle = '#d97706';
  ctx.font = '800 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('TIM B', W / 2, 1110);

  ctx.fillStyle = '#062418';
  ctx.font = 'italic 900 72px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(h.teamB.toUpperCase().slice(0, 14), W / 2, 1195);

  // Subtitle status
  ctx.fillStyle = '#64748b';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(h.draw > 0 ? `${h.draw} Match Draw` : 'HEAD-TO-HEAD FINAL', W / 2, 1320);
}
function renderStoryCanvas() {
  const canvas = document.getElementById('story-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = 1080, H = 1920;
  const acc = STORY_ACCENTS[app.storyAccentIdx || 0];
  const tpl = app.storyTemplate || 'standings';
  const sorted = computeSortedStandings();
  const copy = getStoryCopy();

  ctx.clearRect(0, 0, W, H);
  drawStoryBackground(ctx, W, H, acc);

  if (app.session?.engine_type === 'sparing' && window.SparingEngine && tpl === 'standings') {
    drawSparingDuelStory(ctx, W, H, acc);
  } else if (tpl === 'mvp') {
    drawStoryHeader(ctx, W, acc, 'SESSION', 'MVP AWARD', copy.subTag);
    const mvp = sorted[0];
    if (mvp) {
      drawRoundedRect(ctx, 84, 490, W - 168, 920, 44);
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.fill();

      drawSlantedRect(ctx, W / 2 - 170, 540, 340, 68, 16, 16);
      ctx.fillStyle = acc.primary; ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = '#062418';
      ctx.font = 'italic 900 34px "Plus Jakarta Sans", sans-serif';
      const title = mvp.lost === 0 && mvp.won > 0 ? 'UNBEATEN MVP' : 'TOP PERFORMER';
      ctx.fillText(title, W / 2, 586);

      ctx.fillStyle = '#062418';
      ctx.font = 'italic 900 96px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(mvp.name.toUpperCase().slice(0, 12), W / 2, 745);

      ctx.fillStyle = '#64748b';
      ctx.font = '700 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${mvp.won}W  •  ${mvp.lost}L  •  ${mvp.tie}T`, W / 2, 810);

      // Big KPI Boxes
      const kpis = [
        { k: 'TOTAL PTS', v: String(mvp.totalPts) },
        { k: 'WIN RATE', v: `${mvp.winRate.toFixed(1)}%` },
        { k: 'MATCHES', v: String(mvp.totalPlayed) },
        { k: 'POINT DIFF', v: `${mvp.diff > 0 ? '+' : ''}${mvp.diff}` }
      ];
      kpis.forEach((it, idx) => {
        const col = idx % 2, row = Math.floor(idx / 2);
        const bx = 134 + col * 426, by = 890 + row * 230;
        drawRoundedRect(ctx, bx, by, 386, 195, 28);
        ctx.fillStyle = acc.pillBg; ctx.fill();
        ctx.fillStyle = acc.primary;
        ctx.font = 'italic 900 72px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(it.v, bx + 193, by + 112);
        ctx.fillStyle = '#fff';
        ctx.font = '700 24px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(it.k, bx + 193, by + 158);
      });
    }
  } else if (tpl === 'podium') {
    drawStoryHeader(ctx, W, acc, 'TOP 3', 'PODIUM', copy.subTag);
    const top3 = sorted.slice(0, 3);
    const slots = [
      { idx: 1, x: 96, y: 760, w: 280, h: 640, color: '#cbd5e1', badge: '#2' },
      { idx: 0, x: 400, y: 600, w: 280, h: 800, color: acc.primary, badge: '#1' },
      { idx: 2, x: 704, y: 840, w: 280, h: 560, color: '#d97706', badge: '#3' }
    ];
    slots.forEach(sl => {
      const p = top3[sl.idx];
      if (!p) return;
      drawRoundedRect(ctx, sl.x, sl.y, sl.w, sl.h, 34);
      ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
      drawSlantedRect(ctx, sl.x + 65, sl.y - 36, 150, 72, 14, 16);
      ctx.fillStyle = sl.color; ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = '#062418';
      ctx.font = 'italic 900 40px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(sl.badge, sl.x + sl.w / 2, sl.y + 14);

      ctx.fillStyle = '#062418';
      ctx.font = 'italic 900 40px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(p.name.slice(0, 10), sl.x + sl.w / 2, sl.y + 135);

      ctx.fillStyle = acc.pillBg;
      drawRoundedRect(ctx, sl.x + 30, sl.y + 175, sl.w - 60, 120, 22); ctx.fill();
      ctx.fillStyle = acc.primary;
      ctx.font = 'italic 900 58px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${p.totalPts}`, sl.x + sl.w / 2, sl.y + 245);
      ctx.fillStyle = '#fff';
      ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('POINTS', sl.x + sl.w / 2, sl.y + 276);

      ctx.fillStyle = '#334155';
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${p.won}W-${p.lost}L`, sl.x + sl.w / 2, sl.y + 365);
      ctx.fillStyle = '#0f766e';
      ctx.font = 'italic 800 32px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`${p.winRate.toFixed(0)}% WR`, sl.x + sl.w / 2, sl.y + 425);
    });
  } else if (tpl === 'recap') {
    drawStoryHeader(ctx, W, acc, 'MATCHDAY', 'RECAP', copy.subTag);
    const done = app.matches.filter(m => m.status === 'finished');
    const totalPtsAll = app.matches.reduce((sum, m) => sum + (m.score_team_a || 0) + (m.score_team_b || 0), 0);
    const bestWR = [...sorted].sort((a, b) => b.winRate - a.winRate || b.won - a.won)[0];
    const mostPlayed = [...sorted].sort((a, b) => b.totalPlayed - a.totalPlayed)[0];

    const cards = [
      { title: 'TOTAL POINTS / GAMES PLAYED', val: `${totalPtsAll}`, sub: `${done.length} / ${app.matches.length} matches finished` },
      { title: 'BEST WIN RATE', val: bestWR ? `${bestWR.name}` : '-', sub: bestWR ? `${bestWR.winRate.toFixed(1)}% (${bestWR.won}W-${bestWR.lost}L)` : '' },
      { title: 'MOST ACTIVE PLAYER', val: mostPlayed ? `${mostPlayed.name}` : '-', sub: mostPlayed ? `${mostPlayed.totalPlayed} matches played` : '' }
    ];
    cards.forEach((c, idx) => {
      const cy = 490 + idx * 310;
      drawRoundedRect(ctx, 72, cy, W - 144, 260, 36);
      ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = '#64748b';
      ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(c.title, 128, cy + 72);
      ctx.fillStyle = '#062418';
      ctx.font = 'italic 900 72px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(c.val.slice(0, 14), 128, cy + 168);
      ctx.fillStyle = '#0f766e';
      ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(c.sub, 128, cy + 218);
    });
  } else {
    // DEFAULT: STANDINGS (Matches reference layout)
    drawStoryHeader(ctx, W, acc, copy.topWord, 'STANDINGS', copy.subTag);
    const isHybrid = app.session?.engine_type === 'hybrid';
    const tx = 44, tw = W - 88, hy = 465, hh = 74;

    drawRoundedRect(ctx, tx, hy, tw, hh, 30);
    ctx.fillStyle = acc.pillBg; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.stroke();

    ctx.font = 'italic 800 21px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#fff';

    if (isHybrid) {
      const cols = { r: tx + 52, p: tx + 112, d: tx + 350, s: tx + 412, tot: tx + 476, w: tx + 538, l: tx + 592, t: tx + 644, dp: tx + 706, sp: tx + 768, pts: tx + 845, wr: tx + 936 };
      ctx.textAlign = 'center'; ctx.fillText('RANK', cols.r, hy + 45);
      ctx.textAlign = 'left'; ctx.fillText('PLAYER', cols.p, hy + 45);
      ctx.textAlign = 'center';
      ctx.fillText('DBL', cols.d, hy + 45); ctx.fillText('SGL', cols.s, hy + 45); ctx.fillText('TOT', cols.tot, hy + 45);
      ctx.fillText('W', cols.w, hy + 45); ctx.fillText('L', cols.l, hy + 45); ctx.fillText('T', cols.t, hy + 45);
      ctx.fillText('DP', cols.dp, hy + 45); ctx.fillText('SP', cols.sp, hy + 45);
      ctx.fillStyle = acc.primary; ctx.fillText('PTS', cols.pts, hy + 45);
      ctx.fillStyle = '#fff'; ctx.fillText('WR%', cols.wr, hy + 45);

      sorted.slice(0, 8).forEach((p, idx) => {
        const ry = hy + hh + 20 + idx * 116;
        drawRoundedRect(ctx, tx, ry, tw, 98, 28);
        ctx.fillStyle = 'rgba(255,255,255,0.97)'; ctx.fill();
        drawSlantedRect(ctx, tx + 6, ry + 6, 86, 86, 12, 22);
        ctx.fillStyle = p.rank === 1 ? acc.primary : '#cbd5e1'; ctx.fill();

        ctx.textAlign = 'center'; ctx.fillStyle = '#062418';
        ctx.font = 'italic 900 34px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`#${p.rank}`, tx + 49, ry + 61);

        ctx.textAlign = 'left'; ctx.font = 'italic 800 32px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(p.name.slice(0, 10), cols.p, ry + 60);

        ctx.textAlign = 'center'; ctx.font = 'italic 700 28px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(`${p.doublesPlayed}`, cols.d, ry + 59);
        ctx.fillText(`${p.singlesPlayed}`, cols.s, ry + 59);
        ctx.fillText(`${p.totalPlayed}`, cols.tot, ry + 59);
        ctx.fillStyle = '#047857'; ctx.fillText(`${p.won}`, cols.w, ry + 59);
        ctx.fillStyle = '#dc2626'; ctx.fillText(`${p.lost}`, cols.l, ry + 59);
        ctx.fillStyle = '#475569'; ctx.fillText(`${p.tie}`, cols.t, ry + 59);
        ctx.fillStyle = '#0f172a';
        ctx.fillText(`${p.doublesPts}`, cols.dp, ry + 59);
        ctx.fillText(`${p.singlesPts}`, cols.sp, ry + 59);

        drawSlantedRect(ctx, cols.pts - 38, ry + 8, 76, 82, 10, 16);
        ctx.fillStyle = acc.pillBg; ctx.fill();
        ctx.fillStyle = acc.primary; ctx.font = 'italic 900 34px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`${p.totalPts}`, cols.pts, ry + 61);

        drawSlantedRect(ctx, cols.wr - 46, ry + 8, 92, 82, 10, 16);
        ctx.fillStyle = acc.bgMid; ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'italic 800 24px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`${p.winRate.toFixed(1)}%`, cols.wr, ry + 57);
      });
    } else {
      // Pure Mabar clean layout
      const cols = { r: tx + 54, p: tx + 118, mp: tx + 435, w: tx + 515, l: tx + 590, t: tx + 662, df: tx + 738, pts: tx + 835, wr: tx + 934 };
      ctx.textAlign = 'center'; ctx.fillText('RANK', cols.r, hy + 45);
      ctx.textAlign = 'left'; ctx.fillText('PLAYER', cols.p, hy + 45);
      ctx.textAlign = 'center';
      ctx.fillText('MP', cols.mp, hy + 45); ctx.fillText('W', cols.w, hy + 45);
      ctx.fillText('L', cols.l, hy + 45); ctx.fillText('T', cols.t, hy + 45);
      ctx.fillText('DIFF', cols.df, hy + 45);
      ctx.fillStyle = acc.primary; ctx.fillText('PTS', cols.pts, hy + 45);
      ctx.fillStyle = '#fff'; ctx.fillText('WR%', cols.wr, hy + 45);

      sorted.slice(0, 8).forEach((p, idx) => {
        const ry = hy + hh + 20 + idx * 116;
        drawRoundedRect(ctx, tx, ry, tw, 98, 28);
        ctx.fillStyle = 'rgba(255,255,255,0.97)'; ctx.fill();
        drawSlantedRect(ctx, tx + 6, ry + 6, 86, 86, 12, 22);
        ctx.fillStyle = p.rank === 1 ? acc.primary : '#cbd5e1'; ctx.fill();

        ctx.textAlign = 'center'; ctx.fillStyle = '#062418';
        ctx.font = 'italic 900 36px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`#${p.rank}`, tx + 49, ry + 61);

        ctx.textAlign = 'left'; ctx.font = 'italic 800 34px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(p.name.slice(0, 12), cols.p, ry + 60);

        ctx.textAlign = 'center'; ctx.font = 'italic 700 30px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#0f172a'; ctx.fillText(`${p.totalPlayed}`, cols.mp, ry + 59);
        ctx.fillStyle = '#047857'; ctx.fillText(`${p.won}`, cols.w, ry + 59);
        ctx.fillStyle = '#dc2626'; ctx.fillText(`${p.lost}`, cols.l, ry + 59);
        ctx.fillStyle = '#475569'; ctx.fillText(`${p.tie}`, cols.t, ry + 59);
        ctx.fillStyle = '#0f172a'; ctx.fillText(`${p.diff > 0 ? '+' : ''}${p.diff}`, cols.df, ry + 59);

        drawSlantedRect(ctx, cols.pts - 40, ry + 8, 80, 82, 10, 16);
        ctx.fillStyle = acc.pillBg; ctx.fill();
        ctx.fillStyle = acc.primary; ctx.font = 'italic 900 36px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`${p.totalPts}`, cols.pts, ry + 61);

        drawSlantedRect(ctx, cols.wr - 46, ry + 8, 92, 82, 10, 16);
        ctx.fillStyle = acc.bgMid; ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = 'italic 800 20px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`${p.winRate.toFixed(1)}%`, cols.wr, ry + 57);
      });
    }
  }

  drawFooterStats(ctx, W, acc);
}

function downloadStoryImage() {
  const tpl = (app.storyTemplate || 'standings').toUpperCase();
  const a = document.createElement('a');
  a.download = `KORT-${tpl}-${app.session?.room_code || 'STORY'}.png`;
  a.href = document.getElementById('story-canvas').toDataURL('image/png');
  a.click();
  showToast(`HD 9:16 ${tpl} PNG disimpan!`);
}

async function shareStoryImage() {
  const tpl = (app.storyTemplate || 'standings').toUpperCase();
  document.getElementById('story-canvas').toBlob(async blob => {
    const f = new File([blob], `KORT-${tpl}-${app.session?.room_code}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      await navigator.share({ files: [f], title: app.session?.title });
    } else downloadStoryImage();
  }, 'image/png');
}
