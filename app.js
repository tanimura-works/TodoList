/* ============================================================
   Constants & state
   ============================================================ */

const CAT_LABELS = { work: '仕事', personal: '個人', urgent: '急ぎ' };
const WEEK_DAYS  = ['日', '月', '火', '水', '木', '金', '土'];
const STORAGE_KEY = 'todo-tasks-v2';

let tasks     = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
let nextId    = tasks.length ? Math.max(...tasks.map(t => t.id)) + 1 : 1;
let allFilter = 'all';
let editingId = null;   // null = add mode, number = edit mode

/* ============================================================
   Helpers
   ============================================================ */

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
}

function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-'
    + String(d.getMonth() + 1).padStart(2, '0') + '-'
    + String(d.getDate()).padStart(2, '0');
}

function formatDateJa(dateStr, timeStr = '') {
  if (!dateStr) return '';
  const [y, m, d] = dateStr.split('-');
  const day = new Date(+y, +m - 1, +d).getDay();
  const base = `${y}.${m}.${d} ${WEEK_DAYS[day]}`;
  return timeStr ? `${base} ${timeStr}` : base;
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ============================================================
   View switching
   ============================================================ */

function switchView(view, btn) {
  document.getElementById('view-todo').style.display = view === 'todo' ? '' : 'none';
  document.getElementById('view-all').style.display  = view === 'all'  ? '' : 'none';
  document.querySelectorAll('.nav-btn:not(.accent)').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  if (view === 'all') renderAll();
  if (view === 'todo') renderToday();
}

/* ============================================================
   Task card HTML builder
   ============================================================ */

function buildCard(task, showDate = false) {
  const tagHtml = task.cat
    ? `<span class="tag ${task.cat}">${CAT_LABELS[task.cat] || task.cat}</span>`
    : '';
  const dateHtml = showDate && task.date
    ? `<span class="card-date">${formatDateJa(task.date)}</span>`
    : '';
  const timeHtml = task.time
    ? `<span class="card-time">${task.time}</span>`
    : '';
  const tagsRow = (task.cat || dateHtml || timeHtml)
    ? `<div class="card-tags">${tagHtml}${dateHtml}${timeHtml}</div>`
    : '';
  const memoHtml = task.memo
    ? `<div class="card-memo">${esc(task.memo)}</div>`
    : '';
  const urlHtml = task.url
    ? `<div class="card-url">
        <a href="${esc(task.url)}" target="_blank" rel="noopener">
          <svg class="url-icon" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.5">
            <path d="M5 2H2a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h7a1 1 0 0 0 1-1V7"/>
            <path d="M8 1h3v3M11 1 6 6" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>${esc(task.url)}
        </a>
      </div>`
    : '';

  return `
    <div class="task-card ${task.done ? 'done' : ''}" id="card-${task.id}">
      <div class="card-top">
        <label class="check-wrap">
          <input type="checkbox" ${task.done ? 'checked' : ''} onchange="toggleTask(${task.id})" />
          <div class="check-box">
            <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
              <path d="M1 4L3.5 6.5L9 1" stroke="#fff" stroke-width="1.5"
                    stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
        </label>
        <div class="card-body">
          <div class="card-name">${esc(task.name)}</div>
          ${tagsRow}
        </div>
        <div class="card-actions">
          <button class="icon-btn" title="編集" onclick="openModal(${task.id})">✎</button>
          <button class="icon-btn del" title="削除" onclick="deleteTask(${task.id})">×</button>
        </div>
      </div>
      ${memoHtml}
      ${urlHtml}
    </div>`;
}

/* ============================================================
   TODAY view
   ============================================================ */

function renderToday() {
  const today  = todayStr();
  const todays = tasks
    .filter(t => t.date === today)
    .sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99'));
  const done   = todays.filter(t => t.done).length;
  const total  = todays.length;

  document.getElementById('progress-fill').style.width =
    total ? (done / total * 100) + '%' : '0%';

  document.getElementById('todo-meta').textContent =
    total ? `${done} / ${total} 件完了` : '';

  const list = document.getElementById('todo-list');
  list.innerHTML = todays.length
    ? todays.map(t => buildCard(t, false)).join('')
    : '<div class="empty">今日のタスクはありません</div>';
}

/* ============================================================
   ALL view
   ============================================================ */

function setAllFilter(f, btn) {
  allFilter = f;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderAll();
}

function renderAll() {
  const query = (document.getElementById('search-input')?.value || '').trim().toLowerCase();

  let visible = tasks.filter(t => {
    if (allFilter === 'done'   && !t.done) return false;
    if (allFilter === 'active' &&  t.done) return false;
    if (query && !t.name.toLowerCase().includes(query)
              && !(t.memo || '').toLowerCase().includes(query)) return false;
    return true;
  });

  // Sort by date+time descending
  visible = [...visible].sort((a, b) => {
    const da = (a.date || '') + (a.time || '');
    const db = (b.date || '') + (b.time || '');
    return db.localeCompare(da);
  });

  const list = document.getElementById('all-list');
  if (!visible.length) {
    list.innerHTML = '<div class="empty">タスクなし</div>';
    return;
  }

  // Group by date
  const groups = {};
  visible.forEach(t => {
    const key = t.date || 'no-date';
    if (!groups[key]) groups[key] = [];
    groups[key].push(t);
  });

  let html = '';
  Object.keys(groups).sort((a, b) => b.localeCompare(a)).forEach(dateKey => {
    const label = dateKey === 'no-date' ? '日付なし' : formatDateJa(dateKey);
    html += `<div class="date-group-label">${label}</div>`;
    html += groups[dateKey].map(t => buildCard(t, false)).join('');
  });

  list.innerHTML = html;
}

/* ============================================================
   Actions
   ============================================================ */

function toggleTask(id) {
  const task = tasks.find(t => t.id === id);
  if (task) task.done = !task.done;
  save();
  // Re-render whichever view is active
  if (document.getElementById('view-todo').style.display !== 'none') renderToday();
  else renderAll();
}

function deleteTask(id) {
  tasks = tasks.filter(t => t.id !== id);
  save();
  renderToday();
  renderAll();
}

/* ============================================================
   Modal
   ============================================================ */

function openModal(id = null) {
  editingId = id;
  const overlay = document.getElementById('modal-overlay');
  const title   = document.getElementById('modal-title');
  const submit  = document.getElementById('modal-submit');

  if (id !== null) {
    // Edit mode — pre-fill fields
    const task = tasks.find(t => t.id === id);
    if (!task) return;
    title.textContent  = 'タスクを編集';
    submit.textContent = '保存する';
    document.getElementById('f-date').value = task.date  || '';
    document.getElementById('f-time').value = task.time  || '';
    document.getElementById('f-name').value = task.name  || '';
    document.getElementById('f-cat').value  = task.cat   || '';
    document.getElementById('f-memo').value = task.memo  || '';
    document.getElementById('f-url').value  = task.url   || '';
  } else {
    // Add mode — reset fields, default date = today
    title.textContent  = 'タスクを追加';
    submit.textContent = '追加する';
    document.getElementById('f-date').value = todayStr();
    document.getElementById('f-time').value = '';
    document.getElementById('f-name').value = '';
    document.getElementById('f-cat').value  = '';
    document.getElementById('f-memo').value = '';
    document.getElementById('f-url').value  = '';
  }

  overlay.classList.add('open');
  setTimeout(() => document.getElementById('f-name').focus(), 50);
}

function closeModal(e) {
  if (e && e.target !== document.getElementById('modal-overlay')) return;
  document.getElementById('modal-overlay').classList.remove('open');
  editingId = null;
}

function submitModal() {
  const date = document.getElementById('f-date').value.trim();
  const time = document.getElementById('f-time').value.trim();
  const name = document.getElementById('f-name').value.trim();
  const cat  = document.getElementById('f-cat').value;
  const memo = document.getElementById('f-memo').value.trim();
  const url  = document.getElementById('f-url').value.trim();

  if (!date || !name) {
    // Simple inline validation highlight
    if (!date) document.getElementById('f-date').style.borderColor = '#C0392B';
    if (!name) document.getElementById('f-name').style.borderColor = '#C0392B';
    setTimeout(() => {
      document.getElementById('f-date').style.borderColor = '';
      document.getElementById('f-name').style.borderColor = '';
    }, 1500);
    return;
  }

  if (editingId !== null) {
    // Update existing task
    const task = tasks.find(t => t.id === editingId);
    if (task) Object.assign(task, { date, time, name, cat, memo, url });
  } else {
    // Add new task
    tasks.unshift({ id: nextId++, date, time, name, cat, memo, url, done: false });
  }

  save();
  document.getElementById('modal-overlay').classList.remove('open');
  editingId = null;
  renderToday();
  renderAll();
}

/* ============================================================
   Keyboard shortcuts
   ============================================================ */

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    document.getElementById('modal-overlay').classList.remove('open');
    editingId = null;
  }
});

/* ============================================================
   Init
   ============================================================ */

function setTodayDate() {
  const d = new Date();
  document.getElementById('today-date').textContent =
    d.getFullYear() + '.' +
    String(d.getMonth() + 1).padStart(2, '0') + '.' +
    String(d.getDate()).padStart(2, '0') + ' ' +
    WEEK_DAYS[d.getDay()];
}

setTodayDate();
renderToday();
