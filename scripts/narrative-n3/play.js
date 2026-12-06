const el = id => document.getElementById(id);
let saveId = sessionStorage.getItem('n3-active-save');
let revision = 0;
let turnKey = null;
let refreshTimer;
let requestedSave;

async function api(path, method = 'GET', data) {
  const response = await fetch(path, { method, cache: 'no-store',
    ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}) });
  if (response.status === 204) return null;
  const result = await response.json();
  if (!response.ok) throw Error(result.code ?? response.status);
  return result;
}
const gamePath = () => '/api/games/' + encodeURIComponent(saveId);
const n3Path = () => gamePath() + '/narrative/n3';
const pending = new Set(['QUEUED', 'DISPATCH_RESERVED', 'IN_FLIGHT', 'RAW_RECEIVED', 'RENDER_VALIDATED']);

async function refreshStory() {
  const save = saveId;
  const key = turnKey;
  if (!key) return;
  const view = await api(n3Path() + '/' + key).catch(() => null);
  if (save !== saveId || key !== turnKey) return;
  if (!view) {
    el('status').textContent = '当前回合无 N3 展示记录。';
    return;
  }
  el('feedback').replaceChildren(...view.factualFeedback.map(line => Object.assign(document.createElement('li'), { textContent: line })));
  el('prose').textContent = view.artifact?.renderedProse ?? '';
  el('status').textContent = [view.state, view.artifact?.source].filter(Boolean).join(' · ');
  if (pending.has(view.state)) refreshTimer = setTimeout(() => { void refreshStory(); }, 130);
}

async function refreshGame() {
  const save = saveId;
  if (!save) return;
  const current = await api(gamePath());
  if (save !== saveId) return;
  revision = current.save.revision;
  turnKey = current.latestReceipt?.idempotencyKey ?? null;
  el('location').textContent = current.scene.location + ' · 修订 ' + revision;
  const suggested = await api(gamePath() + '/action-suggestions');
  if (save !== saveId) return;
  el('suggestions').replaceChildren(...suggested.actions.slice(0, 20).map(action => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: action.label });
    button.addEventListener('click', () => { void run(() => submit(action.text, action.intent, current.save.state.playerId)); });
    return button;
  }));
  await refreshStory();
}

async function submit(text, intent, actorId) {
  const key = crypto.randomUUID();
  const body = intent ? { requestNarrative: true, intent: {
    ...intent, idempotencyKey: key, saveId, actorId, branchId: 'root', expectedRevision: revision,
  } } : { text, idempotencyKey: key, expectedRevision: revision };
  const result = await api(intent ? '/api/turns' : gamePath() + '/turns', 'POST', body);
  if (result.status !== 'accepted') throw Error(result.receipt?.decision?.message ?? result.receipt?.decision?.question ?? '行动未结算');
  el('action').value = '';
  await refreshGame();
}

async function run(operation) {
  if (requestedSave) return;
  requestedSave = true;
  clearTimeout(refreshTimer);
  el('new').disabled = true;
  el('send').disabled = true;
  el('status').textContent = '读取游戏…';
  try { await operation(); } catch (error) { el('status').textContent = String(error.message); }
  finally {
    requestedSave = false;
    el('new').disabled = false;
    for (const id of ['send', 'export', 'erase']) el(id).disabled = !saveId;
  }
}
el('new').addEventListener('click', () => { void run(async () => {
  await api('/api/auth/guest', 'POST', {});
  const created = await api('/api/games', 'POST', { idempotencyKey: crypto.randomUUID(), choices: {} });
  saveId = created.save.saveId;
  sessionStorage.setItem('n3-active-save', saveId);
  el('status').textContent = '已创建存档。';
  el('feedback').replaceChildren();
  el('prose').textContent = '';
  await refreshGame();
}); });
el('turn').addEventListener('submit', event => { event.preventDefault(); void run(() => submit(el('action').value)); });
el('erase').addEventListener('click', () => {
  if (!confirm('清空此存档的 N3 卷宗与衍生记忆？')) return;
  void run(async () => {
    await api(n3Path() + '/archive', 'DELETE');
    el('prose').textContent = '';
    el('feedback').replaceChildren();
    el('status').textContent = '卷宗已清空。';
  });
});
el('export').addEventListener('click', () => {
  void run(async () => {
    const items = [];
    let cursor = null;
    do {
      const page = await api(n3Path() + '/archive' + (cursor === null ? '' : '?before=' + cursor));
      items.push(...page.items);
      cursor = page.before;
    } while (cursor !== null);
    const url = URL.createObjectURL(new Blob([JSON.stringify({ schemaVersion: 1, kind: 'n3-presentation-export', items }, null, 2)],
      { type: 'application/json' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'jiuxiao-n3-archive.json' });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    el('status').textContent = '已导出卷宗。';
  });
});
if (saveId) void run(refreshGame);
