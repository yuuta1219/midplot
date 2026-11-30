const $ = (s) => document.querySelector(s);
const api = async (path, opts = {}) => {
  const res = await fetch(path, {
    ...opts,
    headers: { 'content-type': 'application/json' },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
};

let meta;          // { acts, beats }
let story = null;  // いま開いている話
const dirty = new Set(); // 打っている途中でまだ保存していない欄

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove('show'), 1400);
}

function autosize(el) {
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 'px';
}

function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

// ---- 一覧 ----
async function loadList(selectSlug) {
  const list = await api('/api/stories');
  const picker = $('#picker');
  picker.innerHTML = list.map((s) => `<option value="${s.slug}">${escapeHtml(s.title)}（${s.filled}/15）</option>`).join('');
  picker.hidden = !list.length;
  if (!list.length) {
    $('#main').hidden = true;
    $('#empty').hidden = false;
    story = null;
    return;
  }
  $('#empty').hidden = true;
  const want = selectSlug && list.some((s) => s.slug === selectSlug) ? selectSlug : list[0].slug;
  picker.value = want;
  if (!story || story.slug !== want) await openStory(want);
}

const escapeHtml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---- 話を開く ----
async function openStory(slug) {
  story = await api(`/api/stories/${slug}`);
  dirty.clear();
  if (location.hash.slice(1) !== slug) history.replaceState(null, '', `#${slug}`);
  $('#main').hidden = false; // 先に出しておかないと、欄の高さが測れない
  renderBoard();
}

function renderBoard() {
  $('#title').value = story.title;
  $('#logline').value = story.logline;
  autosize($('#logline'));
  document.title = `${story.title} — midplot`;

  const board = $('#board');
  board.innerHTML = '';
  for (const a of meta.acts) {
    const beats = meta.beats.filter((b) => b.act === a.act);
    const col = document.createElement('div');
    col.className = `act a${a.act}`;
    col.innerHTML = `<h2>${a.name}<small>p.${beats[0].page.split('-')[0]}–${beats.at(-1).page.split('-').at(-1)}</small></h2>`;
    for (const b of beats) {
      const card = document.createElement('article');
      card.className = 'card';
      card.dataset.id = b.id;
      card.innerHTML = `
        <header><span class="num">${b.id}</span><span class="name">${b.name}</span><span class="en">${b.en}</span></header>
        <div class="hint">${b.hint}</div>
        <textarea placeholder="ここに書く"></textarea>`;
      const ta = card.querySelector('textarea');
      ta.value = story.beats[b.id] || '';
      const save = debounce(() => saveBeat(b.id, ta.value), 600);
      ta.addEventListener('input', () => { dirty.add(b.id); autosize(ta); save(); });
      col.append(card);
    }
    board.append(col);
  }
  updateFilled();
  requestAnimationFrame(() => board.querySelectorAll('textarea').forEach(autosize));
}

function updateFilled() {
  let n = 0;
  const segs = meta.beats.map((b) => {
    const on = Boolean((story.beats[b.id] || '').trim());
    if (on) n++;
    document.querySelector(`.card[data-id="${b.id}"]`)?.classList.toggle('filled', on);
    return `<i class="a${b.act}${on ? ' on' : ''}" title="${b.id}. ${b.name}"></i>`;
  });
  $('#segs').innerHTML = segs.join('');
  $('#count').textContent = `15ビート中 ${n} 書いた`;
}

async function saveBeat(id, text) {
  const slug = story.slug;
  try {
    await api(`/api/stories/${slug}/beats/${id}`, { method: 'PUT', body: { text } });
    if (story.slug !== slug) return;
    story.beats[id] = text;
    dirty.delete(id);
    updateFilled();
    toast('保存した');
  } catch (e) {
    toast(`保存できなかった: ${e.message}`);
  }
}

const saveInfo = debounce(async () => {
  try {
    const s = await api(`/api/stories/${story.slug}/info`, {
      method: 'PUT', body: { title: $('#title').value, logline: $('#logline').value },
    });
    story.title = s.title;
    story.logline = s.logline;
    dirty.delete('info');
    document.title = `${story.title} — midplot`;
    const opt = $('#picker').selectedOptions[0];
    if (opt) opt.textContent = `${s.title}（${s.filled}/15）`;
    toast('保存した');
  } catch (e) {
    toast(`保存できなかった: ${e.message}`);
  }
}, 600);

$('#title').addEventListener('input', () => { dirty.add('info'); saveInfo(); });
$('#logline').addEventListener('input', (e) => { dirty.add('info'); autosize(e.target); saveInfo(); });
$('#picker').addEventListener('change', (e) => openStory(e.target.value));
window.addEventListener('hashchange', () => {
  const slug = location.hash.slice(1);
  if (slug && slug !== story?.slug) loadList(slug);
});

// ---- ファイルが外で変わったとき（Claude が直したときなど） ----
async function onRemoteChange(slug) {
  if (!story || slug !== story.slug) return loadList(story?.slug);
  const fresh = await api(`/api/stories/${slug}`);
  for (const b of meta.beats) {
    const next = fresh.beats[b.id] || '';
    if (next === (story.beats[b.id] || '')) continue;
    story.beats[b.id] = next;
    if (dirty.has(b.id)) continue; // 打っている途中の欄は上書きしない
    const card = document.querySelector(`.card[data-id="${b.id}"]`);
    const ta = card.querySelector('textarea');
    ta.value = next;
    autosize(ta);
    card.classList.add('flash');
    setTimeout(() => card.classList.remove('flash'), 50);
  }
  if (!dirty.has('info')) {
    if (fresh.title !== story.title) $('#title').value = fresh.title;
    if (fresh.logline !== story.logline) { $('#logline').value = fresh.logline; autosize($('#logline')); }
    story.title = fresh.title;
    story.logline = fresh.logline;
  }
  updateFilled();
  loadList(story.slug);
}

function listen() {
  const es = new EventSource('/api/events');
  es.onopen = () => $('#live').classList.add('on');
  es.onerror = () => $('#live').classList.remove('on');
  es.onmessage = (e) => onRemoteChange(JSON.parse(e.data).slug);
}

// ---- 新しい話 ----
$('#newBtn').addEventListener('click', () => {
  $('#newForm').reset();
  $('#newErr').textContent = '';
  $('#newDlg').showModal();
});
$('#newForm').addEventListener('submit', async (e) => {
  if (e.submitter?.value !== 'ok') return;
  e.preventDefault();
  const f = new FormData(e.target);
  try {
    const s = await api('/api/stories', { method: 'POST', body: { title: f.get('title'), slug: f.get('slug') } });
    $('#newDlg').close();
    story = null;
    await loadList(s.slug);
  } catch (err) {
    $('#newErr').textContent = err.message;
  }
});

// ---- はじめ ----
meta = await api('/api/meta');
await loadList(location.hash.slice(1));
listen();
