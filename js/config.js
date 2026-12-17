// =========================================================
// js/config.js — Supabase Init, Global State & Helpers
// =========================================================

const SUPABASE_URL = 'https://ngezjcgwsrcxzcyjmxee.supabase.co';
const SUPABASE_KEY = 'sb_publishable_yF_Ata8FqWZWDBXUhPkE8A_qp6M8-gp';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const HYBRID_RULES = {
  totalMinutes: 180,
  doublesGamesTotal: 5,
  singlesGamesTotal: 4,
  doublesDurationMin: 17,
  singlesDurationMin: 14,
};

const app = {
  session: null,
  isHost: false,
  players: [],        // session_players rows
  matches: [],        // matches rows
  singlesAllowed: [true, true, true, true, true, true],
  leagues: [],
  activeTab: 'schedule',
  realtimeChannel: null,
  storyPhoto: null,
  storyAccentIdx: 0,
};

function genCode() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let r = '';
  for (let i = 0; i < 6; i++) r += c[Math.floor(Math.random() * c.length)];
  return r;
}

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function showToast(msg) {
  const el = document.getElementById('toast');
  const txt = document.getElementById('toast-message');
  if (!el || !txt) return;
  txt.textContent = msg;
  el.classList.remove('translate-y-24', 'opacity-0');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('translate-y-24', 'opacity-0'), 2600);
}

function formatClock(startHHMM, offsetMin) {
  const [hh, mm] = (startHHMM || '19:00').split(':').map(n => parseInt(n, 10) || 0);
  const tot = (hh * 60 + mm + offsetMin) % 1440;
  return `${String(Math.floor(tot / 60)).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
}

function getLocalSinglesAllowed() {
  if (!app.session) return [true, true, true, true, true, true];
  try {
    const saved = JSON.parse(localStorage.getItem(`kort_sa_${app.session.room_code}`));
    if (Array.isArray(saved) && saved.length === 6) return saved;
  } catch (e) {}
  return [true, true, true, true, true, true];
}

function saveLocalSinglesAllowed() {
  if (!app.session) return;
  localStorage.setItem(`kort_sa_${app.session.room_code}`, JSON.stringify(app.singlesAllowed));
}

async function fetchSessionData() {
  if (!app.session) return;
  const [pRes, mRes] = await Promise.all([
    sb.from('session_players').select('*').eq('session_id', app.session.id).order('created_at', { ascending: true }),
    sb.from('matches').select('*').eq('session_id', app.session.id).order('match_number', { ascending: true }),
  ]);
  app.players = pRes.data || [];
  app.matches = mRes.data || [];
  if (typeof renderAll === 'function') renderAll();
}

function subscribeRealtime(sessionId) {
  if (app.realtimeChannel) sb.removeChannel(app.realtimeChannel);
  app.realtimeChannel = sb.channel(`kort_${sessionId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'session_players', filter: `session_id=eq.${sessionId}` }, fetchSessionData)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `session_id=eq.${sessionId}` }, fetchSessionData)
    .subscribe();
}

async function syncStandingsToSupabase() {
  if (typeof computeSortedStandings !== 'function') return;
  const stats = computeSortedStandings();
  await Promise.all(stats.map(s =>
    sb.from('session_players').update({
      played_count: s.totalPlayed,
      matches_won: s.won,
      point_diff: s.diff,
      points_earned: s.totalPts
    }).eq('id', s.id)
  ));
}

function copyRoomCode() {
  if (!app.session) return;
  navigator.clipboard.writeText(app.session.room_code);
  showToast(`Kode ${app.session.room_code} disalin!`);
}

function copyInviteLink() {
  if (!app.session) return;
  navigator.clipboard.writeText(`https://kort.my.id/?code=${app.session.room_code}`);
  showToast('Invite link disalin!');
}

function copyWhatsApp() {
  if (!app.session) return;
  const sorted = computeSortedStandings();
  const isHybrid = app.session.engine_type === 'hybrid';
  const lines = [
    `🎾 *${app.session.title.toUpperCase()}*`,
    `🔑 Code: *${app.session.room_code}* | 🔗 https://kort.my.id/?code=${app.session.room_code}`,
    `━━━━━━━━━━━━━━━━━━`,
    isHybrid ? `*LEADERBOARD (1 GAME = 1 PT)*` : `*STANDINGS MABAR (${app.session.match_category.toUpperCase()})*`,
    ...sorted.map(s => `#${s.rank} *${s.name}* — *${s.totalPts} pts* (${s.won}W-${s.lost}L-${s.tie}T | WR ${s.winRate.toFixed(0)}%)`),
  ];
  navigator.clipboard.writeText(lines.join('\n'));
  showToast('Rekap disalin untuk WhatsApp!');
}
