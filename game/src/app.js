// BotArena UI: arena live duel, replay stepper, leaderboard, version
// comparison and developer export/import — all driven by engine.js.
import { runDuel, exportDuelLogJson, importDuelLogJson } from './engine.js';
import { builtInBots, botById, roundRobinLeaderboard, compareBotVersions } from './bots.js';

const $ = (id) => document.getElementById(id);
const FACES = { sprint: '🏃', marge: '💰', taktik: '🧠', 'taktik-v1': '🧩', 'zufall-fix': '🎲', sniper: '🎯' };
let log = null, cursor = 0, timer = null, replayLog = null, replayCursor = 0;

for (const sel of [$('botX'), $('botY')]) {
  sel.innerHTML = builtInBots.map((b) => `<option value="${b.id}">${b.name} ${b.version}</option>`).join('');
}
$('botX').value = 'taktik'; $('botY').value = 'sprint';

document.querySelectorAll('#tabs button').forEach((btn) => {
  btn.onclick = () => {
    document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.id === 'tab-' + btn.dataset.tab));
    if (btn.dataset.tab === 'board') renderLeaderboard();
    if (btn.dataset.tab === 'compare') renderCompare();
  };
});

function allRows(l) { return [...l.leg1, ...l.leg2]; }
function botName(id) { const b = botById(id); return `${b.name} ${b.version}`; }

function renderDuel(el, l, cur, title) {
  const rows = allRows(l);
  const row = rows[Math.min(cur, rows.length - 1)];
  const legBotA = row.leg === 1 ? l.botX : l.botY;
  const legBotB = row.leg === 1 ? l.botY : l.botX;
  const done = cur >= rows.length - 1;
  const shown = rows.slice(0, cur + 1);
  el.innerHTML = `
  <div class="card orderCard">
    <div class="big">${title}</div>
    <div class="hashLine" style="font-size:26px">Seed <b>${l.seed}</b> · Duel-log hash <b>${l.hash}</b></div>
    <div class="muted">Leg ${row.leg} of 2 (seats ${row.leg === 1 ? 'as drawn' : 'swapped'}) · Order ${row.index} of 30 · step ${cur + 1}/${rows.length}</div>
    <div class="progress"><div style="width:${((cur + 1) / rows.length) * 100}%"></div></div>
  </div>
  <div class="versus">
    ${botCard('botX', legBotA, 'Seat A · tie priority', row.scoreA, row.capacityA)}
    <div class="vs">VS</div>
    ${botCard('botY', legBotB, 'Seat B', row.scoreB, row.capacityB)}
  </div>
  <div class="card orderCard">
    <div style="font-size:26px;font-weight:800">📦 Order #${row.index}</div>
    <div class="orderGrid">
      <span class="chip">Size <b>${row.size}</b> units</span>
      <span class="chip">Ceiling <b>${row.ceiling}</b> pts</span>
      <span class="chip">Cost <b>${row.cost}</b> pts (3/unit)</span>
    </div>
    <div class="bidRow">
      <div class="bid ${row.winner === 'A' ? 'win' : ''}">Seat A bid: <b>${row.bidA ?? 'pass'}</b>${row.winner === 'A' ? ` 🏆 +${row.profit}` : ''}</div>
      <div class="bid ${row.winner === 'B' ? 'win' : ''}">Seat B bid: <b>${row.bidB ?? 'pass'}</b>${row.winner === 'B' ? ` 🏆 +${row.profit}` : ''}</div>
    </div>
    <p style="font-size:19px">${row.reason}</p>
    ${done ? `<p class="big">${l.winner === 'draw' ? '🤝 Draw' : '🏆 ' + botName(l.winner) + ' wins'} ${l.totalX} – ${l.totalY}</p>` : ''}
  </div>
  <div class="card"><table><tr><th>Leg</th><th>#</th><th>Size</th><th>Ceil</th><th>Cost</th><th>Bid A</th><th>Bid B</th><th>Winner</th><th>Profit</th><th>Cap A</th><th>Cap B</th><th>Score A</th><th>Score B</th></tr>
  ${shown.map((r, i) => `<tr class="${i === cur ? 'current' : 'done'}"><td>${r.leg}</td><td>${r.index}</td><td>${r.size}</td><td>${r.ceiling}</td><td>${r.cost}</td><td>${r.bidA ?? 'pass'}</td><td>${r.bidB ?? 'pass'}</td><td>${r.winner ?? '—'}</td><td>${r.profit}</td><td>${r.capacityA}</td><td>${r.capacityB}</td><td>${r.scoreA}</td><td>${r.scoreB}</td></tr>`).join('')}
  </table></div>`;
}
function botCard(cls, id, seat, score, cap) {
  const b = botById(id);
  return `<div class="botCard ${cls}"><div class="face">${FACES[id] || '🤖'}</div>
  <div class="name">${b.name} ${b.version}</div><div class="muted">${seat}</div>
  <div class="score">${score}</div><div class="cap">capacity left ${cap} / 24</div>
  <div class="capBar"><div class="capFill" style="width:${(cap / 24) * 100}%"></div></div>
  <div class="muted">${b.blurb}</div></div>`;
}

function startDuel() {
  log = runDuel(botById($('botX').value), botById($('botY').value), Number($('seed').value) || 0);
  cursor = 0; renderDuel($('arenaView'), log, cursor, '⚔️ Live duel');
  play();
}
function play() {
  stop();
  timer = setInterval(() => {
    if (cursor < allRows(log).length - 1) { cursor++; renderDuel($('arenaView'), log, cursor, '⚔️ Live duel'); }
    else stop();
  }, Number($('speed').value));
  $('playPause').textContent = '⏸ Pause';
}
function stop() { if (timer) clearInterval(timer); timer = null; $('playPause').textContent = '▶ Play'; }
$('newDuel').onclick = startDuel;
$('playPause').onclick = () => (timer ? stop() : play());
$('stepFwd').onclick = () => { stop(); cursor = Math.min(allRows(log).length - 1, cursor + 1); renderDuel($('arenaView'), log, cursor, '⚔️ Live duel'); };
$('stepBack').onclick = () => { stop(); cursor = Math.max(0, cursor - 1); renderDuel($('arenaView'), log, cursor, '⚔️ Live duel'); };

function openReplay() {
  replayLog = runDuel(botById($('botX').value), botById($('botY').value), Number($('replaySeed').value) || 0);
  replayCursor = 17;
  renderDuel($('replayView'), replayLog, replayCursor, '⏪ Replay from seed');
}
$('openReplay').onclick = openReplay;
$('replayFwd').onclick = () => { replayCursor = Math.min(59, replayCursor + 1); renderDuel($('replayView'), replayLog, replayCursor, '⏪ Replay from seed'); };
$('replayBack').onclick = () => { replayCursor = Math.max(0, replayCursor - 1); renderDuel($('replayView'), replayLog, replayCursor, '⏪ Replay from seed'); };

function renderLeaderboard() {
  const seeds = [1, 7, 42, 2026, 20261224];
  const rows = roundRobinLeaderboard(builtInBots, seeds, runDuel);
  $('boardView').innerHTML = `<div class="card"><h2>🏆 Round-robin leaderboard</h2>
  <p class="muted">Every pair, ${seeds.length} seeds, both seat orders inside each duel. 3 pts per win, 1 per draw.</p>
  <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th></tr>
  ${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${FACES[r.bot.id]} ${r.bot.name} ${r.bot.version}</td><td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td><td><b>${r.points}</b></td><td>${r.avgScore.toFixed(1)}</td></tr>`).join('')}
  </table></div>`;
}

function renderCompare() {
  const x = botById('taktik-v1'), y = botById('taktik');
  const opponents = [botById('sprint'), botById('marge'), botById('sniper')];
  const seeds = [42, 20261224];
  const c = compareBotVersions(x, y, opponents, seeds, runDuel);
  $('compareView').innerHTML = `<div class="card"><h2>🔬 Version comparison: Taktik v1 → v2</h2>
  <p class="muted">Same three opponents, same seeds (${seeds.join(', ')}). v2 total <b>${c.totalY}</b> vs v1 total <b>${c.totalX}</b> (diff ${c.diff >= 0 ? '+' : ''}${c.diff}).</p>
  <table><tr><th>Opponent</th><th>Seed</th><th>v1 score</th><th>v2 score</th><th>Opp vs v1</th><th>Opp vs v2</th></tr>
  ${c.rows.map((r) => `<tr><td>${botName(r.opponent)}</td><td>${r.seed}</td><td>${r.scoreX}</td><td>${r.scoreY}</td><td>${r.oppVsX}</td><td>${r.oppVsY}</td></tr>`).join('')}
  </table><h3>Orders where the result changed (${c.changedOrders.length})</h3>
  <table><tr><th>Opponent</th><th>Seed</th><th>Leg</th><th>#</th><th>Size</th><th>Ceil</th><th>v1 bid</th><th>v2 bid</th><th>Winner v1</th><th>Winner v2</th></tr>
  ${c.changedOrders.slice(0, 18).map((r) => `<tr><td>${botName(r.opponent)}</td><td>${r.seed}</td><td>${r.leg}</td><td>${r.index}</td><td>${r.size}</td><td>${r.ceiling}</td><td>${r.xBid ?? 'pass'}</td><td>${r.yBid ?? 'pass'}</td><td>${r.xWinner ?? '—'}</td><td>${r.yWinner ?? '—'}</td></tr>`).join('')}
  </table></div>`;
}

$('exportLog').onclick = () => {
  $('logText').value = exportDuelLogJson(log);
  $('devMsg').textContent = `Exported duel log · seed ${log.seed} · hash ${log.hash}`;
};
$('importLog').onchange = async (e) => {
  try {
    const imported = importDuelLogJson(await e.target.files[0].text());
    replayLog = imported; replayCursor = 0;
    $('devMsg').textContent = `Imported OK · hash ${imported.hash} verified · open the Replay tab.`;
    renderDuel($('replayView'), replayLog, 0, '⏪ Imported replay');
  } catch (err) { $('devMsg').textContent = 'Import failed: ' + err.message; }
};

// Screenshot / deep-link states: ?view=arena|replay|board|compare&step=N
const params = new URLSearchParams(location.search);
log = runDuel(botById('taktik'), botById('sprint'), 20261224);
cursor = Number(params.get('step') ?? 23);
renderDuel($('arenaView'), log, cursor, '⚔️ Live duel');
openReplay();
const view = params.get('view');
if (view) document.querySelector(`#tabs button[data-tab="${view}"]`)?.click();
