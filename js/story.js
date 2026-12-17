// =========================================================
// js/story.js — 9:16 Broadcast IG Story Studio
// =========================================================

const STORY_ACCENTS = [
  { name: "Championship Gold", primary: "#facc15" },
  { name: "Grand Slam Emerald", primary: "#34d399" },
  { name: "Clay Court Terracotta", primary: "#fb923c" }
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
  document.getElementById('story-modal')?.classList.remove('hidden');
  document.getElementById('story-modal')?.classList.add('flex');
  renderStoryCanvas();
}

function closeStoryModal() {
  document.getElementById('story-modal')?.classList.add('hidden');
  document.getElementById('story-modal')?.classList.remove('flex');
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

function renderStoryCanvas() {
  const canvas = document.getElementById('story-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = 1080, H = 1920;
  const acc = STORY_ACCENTS[app.storyAccentIdx];
  ctx.clearRect(0, 0, W, H);

  if (app.storyPhoto) {
    const ratio = Math.max(W / app.storyPhoto.width, H / app.storyPhoto.height);
    ctx.drawImage(app.storyPhoto, (W - app.storyPhoto.width * ratio) / 2, (H - app.storyPhoto.height * ratio) / 2, app.storyPhoto.width * ratio, app.storyPhoto.height * ratio);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(6,38,22,0.78)');
    g.addColorStop(1, 'rgba(4,24,14,0.92)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  } else {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a3a22');
    g.addColorStop(0.45, '#115935');
    g.addColorStop(1, '#08301c');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 10;
    ctx.beginPath(); ctx.moveTo(0, 1520); ctx.lineTo(W, 1790); ctx.stroke();
  }

  ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.font = 'italic 900 94px "Plus Jakarta Sans", sans-serif'; ctx.fillText('FINAL', 335, 212);
  drawSlantedRect(ctx, 275, 232, 690, 96, 22, 16); ctx.fillStyle = acc.primary; ctx.fill();
  ctx.fillStyle = '#072416'; ctx.font = 'italic 900 84px "Plus Jakarta Sans", sans-serif'; ctx.fillText('STANDINGS', 308, 308);
  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'italic 800 30px "Plus Jakarta Sans", sans-serif'; ctx.fillText((app.session?.title || 'KORT SESSION').toUpperCase().slice(0, 34), W / 2, 392);
  ctx.fillStyle = acc.primary; ctx.font = '700 22px "Plus Jakarta Sans", sans-serif'; ctx.fillText('KORT.MY.ID  •  COMMUNITY SPORTS ECOSYSTEM', W / 2, 434);

  const tx = 56, tw = W - 112, hy = 480, hh = 68;
  drawRoundedRect(ctx, tx, hy, tw, hh, 34); ctx.fillStyle = 'rgba(4,34,20,0.92)'; ctx.fill(); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.stroke();
  drawSlantedRect(ctx, tx + tw - 155, hy + 4, 151, hh - 8, 14, 28); ctx.fillStyle = acc.primary; ctx.fill();
  const cols = { pos: tx + 58, player: tx + 135, d: tx + 430, s: tx + 505, mp: tx + 585, w: tx + 665, l: tx + 735, t: tx + 802, pts: tx + tw - 76 };
  ctx.font = 'italic 800 26px "Plus Jakarta Sans", sans-serif'; ctx.fillStyle = '#fff'; ctx.textAlign = 'center';
  ctx.fillText('POS', cols.pos, hy + 44); ctx.textAlign = 'left'; ctx.fillText('PLAYER', cols.player, hy + 44); ctx.textAlign = 'center';
  ctx.fillText('D', cols.d, hy + 44); ctx.fillText('S', cols.s, hy + 44); ctx.fillText('MP', cols.mp, hy + 44); ctx.fillText('W', cols.w, hy + 44); ctx.fillText('L', cols.l, hy + 44); ctx.fillText('T', cols.t, hy + 44);
  ctx.fillStyle = '#072416'; ctx.fillText('PTS', cols.pts, hy + 44);

  computeSortedStandings().slice(0, 7).forEach((p, idx) => {
    const ry = hy + hh + 22 + idx * 120;
    drawRoundedRect(ctx, tx, ry, tw, 104, 24); ctx.fillStyle = 'rgba(255,255,255,0.96)'; ctx.fill();
    drawSlantedRect(ctx, tx + 6, ry + 6, 102, 92, 12, 18);
    ctx.fillStyle = p.rank === 1 ? '#f59e0b' : (p.rank === 2 ? '#94a3b8' : (p.rank === 3 ? '#b45309' : '#e2e8f0')); ctx.fill();
    ctx.textAlign = 'center'; ctx.fillStyle = p.rank <= 3 ? '#fff' : '#0f172a'; ctx.font = 'italic 900 44px "Plus Jakarta Sans", sans-serif'; ctx.fillText(`${p.rank}`, tx + 57, ry + 68);
    ctx.textAlign = 'left'; ctx.fillStyle = '#072416'; ctx.font = 'italic 800 42px "Plus Jakarta Sans", sans-serif'; ctx.fillText(p.name.slice(0, 12), cols.player, ry + 67);
    ctx.textAlign = 'center'; ctx.fillStyle = '#0f172a'; ctx.font = 'italic 700 36px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`${p.doublesPlayed}`, cols.d, ry + 65); ctx.fillText(`${p.singlesPlayed}`, cols.s, ry + 65); ctx.fillText(`${p.totalPlayed}`, cols.mp, ry + 65);
    ctx.fillText(`${p.won}`, cols.w, ry + 65); ctx.fillText(`${p.lost}`, cols.l, ry + 65); ctx.fillText(`${p.tie}`, cols.t, ry + 65);
    drawSlantedRect(ctx, tx + tw - 150, ry + 6, 144, 92, 14, 18); ctx.fillStyle = '#0a4226'; ctx.fill();
    ctx.fillStyle = acc.primary; ctx.font = 'italic 900 48px "Plus Jakarta Sans", sans-serif'; ctx.fillText(`${p.totalPts}`, cols.pts, ry + 70);
  });

  ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = 'italic 700 24px "Plus Jakarta Sans", sans-serif'; ctx.fillText('—   ONE COURT. EVERY MATCH.   —', W / 2, 1685);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.font = '600 22px "Plus Jakarta Sans", sans-serif'; ctx.fillText(`SESSION ${app.session?.room_code || ''}  •  KORT.MY.ID  •  @anggahenfer`, W / 2, 1735);
}

function downloadStoryImage() {
  const a = document.createElement('a');
  a.download = `KORT-${app.session?.room_code || 'STORY'}.png`;
  a.href = document.getElementById('story-canvas').toDataURL('image/png');
  a.click();
  showToast('HD 9:16 PNG disimpan!');
}

async function shareStoryImage() {
  document.getElementById('story-canvas').toBlob(async blob => {
    const f = new File([blob], `KORT-${app.session?.room_code}.png`, { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) {
      await navigator.share({ files: [f], title: app.session?.title });
    } else downloadStoryImage();
  }, 'image/png');
}
