'use strict';

/* ================================================================
   Bookmark Out — Dashboard App

   Reads Chrome bookmarks via chrome.bookmarks API, displays them
   grouped by folder, with search, edit, delete, and dedup.
   ================================================================ */

/* ---- State ---- */

let bookmarkTree = [];
let allBookmarks = [];    // flat list of all bookmarks
let folderMap    = {};    // folderId -> { id, title, children }
let currentView  = 'all'; // 'all' | 'folders' | 'category'
let searchQuery  = '';
let dedupResults = [];
let categories = [];       // { id, name }[]
let categoryAssignments = {}; // bookmarkId -> categoryId
let clickCounts = {};       // url -> click count
let expandedCats = new Set(); // category IDs that are expanded
let stackedBookmarks = [];    // [{ id, title, url }]


/* ---- Bookmark API wrappers ---- */

async function loadBookmarks() {
  const tree = await chrome.bookmarks.getTree();
  bookmarkTree = tree;

  const flat = [];
  const folders = {};

  function walk(nodes, parentTitle) {
    for (const node of nodes) {
      if (node.children) {
        const folderTitle = node.title || parentTitle;
        folders[node.id] = { id: node.id, title: folderTitle, parentTitle };
        walk(node.children, node.title || parentTitle);
      } else if (node.url) {
        flat.push({
          id: node.id,
          title: node.title || '',
          url: node.url,
          parentId: node.parentId,
          parentTitle: node.parentId ? folders[node.parentId]?.title || '' : '',
          dateAdded: node.dateAdded,
        });
      }
    }
  }

  // Chrome's bookmark tree root → Bookmark bar → children
  // Root node itself has children (Bookmarks bar, Other bookmarks, Mobile bookmarks)
  for (const root of tree) {
    if (root.children) {
      walk(root.children, root.title || '');
    }
  }

  allBookmarks = flat;
  folderMap = folders;
  return { flat, folders, tree };
}

async function removeBookmark(id) {
  await chrome.bookmarks.remove(id);
}

async function updateBookmark(id, changes) {
  await chrome.bookmarks.update(id, changes);
}


/* ---- Data helpers ---- */

function findDuplicates() {
  const urlMap = {};
  for (const bm of allBookmarks) {
    if (!urlMap[bm.url]) urlMap[bm.url] = [];
    urlMap[bm.url].push(bm);
  }
  return Object.entries(urlMap)
    .filter(([, list]) => list.length > 1)
    .map(([url, list]) => ({ url, count: list.length, bookmarks: list }));
}

function filterBookmarks(query) {
  if (!query.trim()) return allBookmarks;
  const q = query.toLowerCase().trim();
  return allBookmarks.filter(bm =>
    (bm.title || '').toLowerCase().includes(q) ||
    (bm.url || '').toLowerCase().includes(q)
  );
}


/* ---- UI Helpers ---- */

/* ---- Category system ---- */

async function loadCategories() {
  const result = await chrome.storage.local.get(['bm_categories', 'bm_cat_assignments']);
  categories = result.bm_categories || [];
  categoryAssignments = result.bm_cat_assignments || {};
}

async function saveCategories() {
  await chrome.storage.local.set({ bm_categories: categories });
}

async function saveAssignments() {
  await chrome.storage.local.set({ bm_cat_assignments: categoryAssignments });
}

async function addCategory(name) {
  name = name.trim();
  if (!name) return;
  const id = 'cat_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  categories.push({ id, name });
  await saveCategories();
  renderCatBar();
  renderCurrentView();
  showToast(`分类 "${name}" 已创建`);
}

async function removeCategory(id) {
  const cat = categories.find(c => c.id === id);
  if (!cat) return;
  if (!confirm(`确认删除分类 "${cat.name}"？书签不会被删除。`)) return;
  categories = categories.filter(c => c.id !== id);
  for (const bmId of Object.keys(categoryAssignments)) {
    if (categoryAssignments[bmId] === id) delete categoryAssignments[bmId];
  }
  await saveCategories();
  await saveAssignments();
  renderCatBar();
  renderCurrentView();
  showToast(`分类 "${cat.name}" 已删除`);
}

async function assignBookmark(bmId, catId) {
  categoryAssignments[bmId] = catId;
  await saveAssignments();
  renderCurrentView();
}

async function unassignBookmark(bmId) {
  delete categoryAssignments[bmId];
  await saveAssignments();
  renderCurrentView();
}


/* ---- Click tracking ---- */

async function loadClickCounts() {
  const result = await chrome.storage.local.get('bm_click_counts');
  clickCounts = result.bm_click_counts || {};
}

async function saveClickCounts() {
  await chrome.storage.local.set({ bm_click_counts: clickCounts });
}

async function incrementClickCount(url) {
  clickCounts[url] = (clickCounts[url] || 0) + 1;
  await saveClickCounts();
}

function sortByClicks(bookmarks) {
  return [...bookmarks].sort((a, b) => {
    const aClicks = clickCounts[a.url] || 0;
    const bClicks = clickCounts[b.url] || 0;
    if (bClicks !== aClicks) return bClicks - aClicks;
    return (a.title || '').localeCompare(b.title || '');
  });
}

/* ---- Stack / Dock ---- */

async function loadStackedBookmarks() {
  const result = await chrome.storage.local.get('bm_stacked');
  stackedBookmarks = result.bm_stacked || [];
}

async function saveStackedBookmarks() {
  await chrome.storage.local.set({ bm_stacked: stackedBookmarks });
}

async function addToStack(bmId) {
  const bm = allBookmarks.find(b => b.id === bmId);
  if (!bm) return false;
  if (stackedBookmarks.some(s => s.id === bmId)) {
    showToast('该书签已在叠放中');
    return false;
  }
  if (stackedBookmarks.length >= 10) {
    showToast('叠放已达上限 (10个)');
    return false;
  }
  stackedBookmarks.push({ id: bm.id, title: bm.title, url: bm.url });
  await saveStackedBookmarks();
  renderStack();
  showToast('已添加到叠放');
  return true;
}

async function removeFromStack(bmId) {
  stackedBookmarks = stackedBookmarks.filter(s => s.id !== bmId);
  await saveStackedBookmarks();
  renderStack();
}

async function clearStack() {
  if (stackedBookmarks.length === 0) return;
  if (!confirm('确认清空叠放？')) return;
  stackedBookmarks = [];
  await saveStackedBookmarks();
  renderStack();
  showToast('叠放已清空');
}


/* ---- UI Helpers ---- */

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return '早上好，zoe';
  if (hour < 18) return '下午好，zoe';
  return '晚上好，zoe';
}

function getDateDisplay() {
  return new Date().toLocaleDateString('zh-CN', {
    year: 'numeric', month: 'long', day: 'numeric', weekday: 'long',
  });
}

function getDomain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

function showToast(message) {
  const toast = document.getElementById('toast');
  document.getElementById('toastText').textContent = message;
  toast.classList.add('visible');
  setTimeout(() => toast.classList.remove('visible'), 2500);
}


/* ---- Renderers ---- */

function renderBookmarkRow(bm, showFolderName = false, showRemoveCat = false) {
  const domain = getDomain(bm.url);
  const favicon = `https://www.google.com/s2/favicons?domain=${domain}&sz=16`;
  const safeUrl = bm.url.replace(/"/g, '&quot;');
  const safeTitle = (bm.title || '').replace(/"/g, '&quot;');
  const folderLabel = showFolderName ? ` <span style="color:var(--muted);font-size:11px;">· ${escapeHtml(bm.parentTitle)}</span>` : '';

  const removeCatBtn = showRemoveCat ? `<button class="bookmark-action-btn" data-action="remove-from-cat" title="移出分类" style="color:var(--accent-rose);"><svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" width="13" height="13"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" /></svg></button>` : '';

  const assignedCat = categoryAssignments[bm.id];
  const catLabel = assignedCat ? categories.find(c => c.id === assignedCat) : null;
  const catBadge = catLabel ? ` <span style="color:var(--accent-sage);font-size:10px;font-weight:600;">· ${escapeHtml(catLabel.name)}</span>` : '';

  return `<div class="bookmark-row" draggable="true" data-id="${bm.id}" data-url="${safeUrl}" data-title="${safeTitle}" data-action="open">
    <img class="bookmark-favicon" src="${favicon}" alt="" onerror="this.style.display='none'">
    <span class="bookmark-title">${highlightMatch(escapeHtml(bm.title || bm.url))}${folderLabel}${catBadge}</span>
    <span class="bookmark-url">${highlightMatch(escapeHtml(domain))}</span>
    <div class="bookmark-actions">
      ${removeCatBtn}
      <button class="bookmark-action-btn" data-action="categorize" title="分类" style="color:var(--accent-sage);">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" width="13" height="13"><path stroke-linecap="round" stroke-linejoin="round" d="M9.568 3H5.25A2.25 2.25 0 0 0 3 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 0 0 5.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 0 0 9.568 3Z" /><path stroke-linecap="round" stroke-linejoin="round" d="M6 6h.008v.008H6V6Z" /></svg>
      </button>
      <button class="bookmark-action-btn edit" data-action="edit" title="编辑">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" /></svg>
      </button>
      <button class="bookmark-action-btn delete" data-action="delete" title="删除">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" /></svg>
      </button>
    </div>
  </div>`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function highlightMatch(text) {
  if (!searchQuery.trim()) return text;
  const q = searchQuery.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(${q})`, 'gi');
  return text.replace(re, '<mark>$1</mark>');
}

function renderAllView(bookmarks) {
  if (bookmarks.length === 0) {
    showEmptyState();
    return;
  }
  const grid = document.getElementById('bookmarkGrid');
  grid.style.columns = 'none';

  const html = `<div class="bookmark-list">${bookmarks.map(bm => renderBookmarkRow(bm, true)).join('')}</div>`;
  grid.innerHTML = html;
  updateStats(bookmarks.length);
}

/* ---- Category bar and view ---- */

function renderCatBar() {
  const bar = document.getElementById('catBar');
  const pills = document.getElementById('catPills');
  if (!bar || !pills) return;

  bar.style.display = 'flex';

  if (categories.length === 0) {
    pills.innerHTML = `<span style="color:var(--muted);font-size:13px;margin-right:8px;">暂无分类</span>
      <button class="cat-add-pill" id="catAddBtn" title="新建分类">+</button>`;
    return;
  }

  pills.innerHTML = categories.map(c =>
    `<div class="cat-pill" draggable="true" data-cat-id="${c.id}">
      <span class="cat-pill-name">${escapeHtml(c.name)}</span>
      <button class="cat-pill-remove" data-action="remove-cat" data-cat-id="${c.id}" title="删除分类">✕</button>
    </div>`
  ).join('') +
    `<button class="cat-add-pill" id="catAddBtn" title="新建分类">+</button>`;
}

function renderCategoryView(bookmarksSource) {
  const source = bookmarksSource || allBookmarks;
  const isSearching = searchQuery.trim().length > 0;
  const grid = document.getElementById('bookmarkGrid');
  grid.style.columns = 'none';

  if (categories.length === 0) {
    const sa = document.getElementById('stackArea');
    if (sa) sa.style.display = 'none';
    showEmptyState();
    return;
  }

  const groups = {};
  for (const cat of categories) groups[cat.id] = { cat, bookmarks: [] };
  groups['_uncategorized'] = { cat: null, bookmarks: [] };

  for (const bm of source) {
    const catId = categoryAssignments[bm.id] || '_uncategorized';
    if (groups[catId]) {
      groups[catId].bookmarks.push(bm);
    } else {
      groups['_uncategorized'].bookmarks.push(bm);
    }
  }

  const catIds = categories.map(c => c.id);

  // Sort bookmarks: categorized by clicks, uncategorized by newest first
  for (const id of Object.keys(groups)) {
    if (id === '_uncategorized') {
      groups[id].bookmarks = [...groups[id].bookmarks].sort((a, b) => (b.dateAdded || 0) - (a.dateAdded || 0));
    } else {
      groups[id].bookmarks = sortByClicks(groups[id].bookmarks);
    }
  }

  const uncatRows = groups['_uncategorized'].bookmarks.length > 0
    ? groups['_uncategorized'].bookmarks.map(bm => renderBookmarkRow(bm, false)).join('')
    : `<div class="bookmark-row" style="color:var(--muted);font-size:13px;justify-content:center;padding:14px;cursor:default;">拖拽书签到这里</div>`;

  const html = catIds.map(id => {
    const group = groups[id];
    // 搜索时自动展开有结果的分类，收起无结果的分类
    const isExpanded = isSearching
      ? group.bookmarks.length > 0
      : expandedCats.has(id);
    const rows = group.bookmarks.length > 0
      ? group.bookmarks.map(bm => renderBookmarkRow(bm, false, true)).join('')
      : `<div class="bookmark-row" style="color:var(--muted);font-size:13px;justify-content:center;padding:14px;cursor:default;">拖拽书签到这里</div>`;
    const rowsCount = group.bookmarks.length;
    // Count clicks for this category (sum of all bookmarks)
    const totalClicks = group.bookmarks.reduce((sum, bm) => sum + (clickCounts[bm.url] || 0), 0);
    return `<div class="category-card${isExpanded ? ' expanded' : ''}" draggable="true" data-action="toggle-cat" data-cat-id="${id}">
      <div class="category-header">
        <span class="cat-drag-handle" title="拖拽排序">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" width="14" height="14"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" /></svg>
        </span>
        <svg class="cat-chevron" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" width="14" height="14"><path stroke-linecap="round" stroke-linejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
        <span class="category-name">${escapeHtml(group.cat.name)}</span>
        <span class="category-count">${rowsCount} 个书签</span>
        ${totalClicks > 0 ? `<span class="category-clicks">${totalClicks} 次点击</span>` : ''}
      </div>
      <div class="category-bookmarks"${isExpanded ? '' : ' style="display:none"'}>${rows}</div>
    </div>`;
  }).join('') +
    `<div class="category-card uncategorized${isSearching ? ' expanded' : (expandedCats.has('_uncategorized') ? ' expanded' : '')}" data-action="toggle-cat" data-cat-id="_uncategorized">
      <div class="category-header">
        <svg class="cat-chevron" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor" width="14" height="14"><path stroke-linecap="round" stroke-linejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" /></svg>
        <span class="category-name" style="color:var(--muted);font-style:italic;">未分类</span>
        <span class="category-count">${groups['_uncategorized'].bookmarks.length} 个书签</span>
      </div>
      <div class="category-bookmarks"${isSearching ? '' : (expandedCats.has('_uncategorized') ? '' : ' style="display:none"')}>${uncatRows}</div>
    </div>`;

  grid.innerHTML = html;
  updateStats(source.length, categories.length, 'category');
}

/* ---- Stack render ---- */

const STACK_COLORS = ['#5a7a62','#5a6b7a','#b35a5a','#c8713a','#7a6b5a','#5a7a7a','#7a5a7a','#6b7a5a','#b38a5a','#5a7a8a'];

function stackColor(title) {
  let h = 0;
  for (let i = 0; i < (title || '').length; i++) h = title.charCodeAt(i) + ((h << 5) - h);
  return STACK_COLORS[Math.abs(h) % STACK_COLORS.length];
}

function stackChar(title) {
  return (title || '?').trim().charAt(0) || '?';
}

function renderStack() {
  const stackArea = document.getElementById('stackArea');
  const stackTrack = document.getElementById('stackTrack');
  const stackCount = document.getElementById('stackCount');
  const stackEmpty = document.getElementById('stackEmpty');
  if (!stackTrack) return;

  stackCount.textContent = `${stackedBookmarks.length} / 10`;

  if (stackedBookmarks.length === 0) {
    stackTrack.innerHTML = `<div class="stack-empty" id="stackEmpty">拖拽书签到这里</div>`;
    return;
  }

  stackTrack.innerHTML = stackedBookmarks.map((bm, idx) => {
    const domain = getDomain(bm.url);
    const safeTitle = escapeHtml(bm.title || domain);
    const firstChar = stackChar(bm.title);
    const bgColor = stackColor(bm.title);
    return `<div class="stack-item" data-action="open" data-id="${bm.id}" data-url="${bm.url}" data-title="${safeTitle}" data-index="${idx}" title="${safeTitle}">
      <button class="stack-item-remove" data-action="stack-remove" data-id="${bm.id}" title="移出叠放">&times;</button>
      <span class="stack-item-char" style="background-color:${bgColor}">${escapeHtml(firstChar)}</span>
      <span class="stack-item-title">${safeTitle}</span>
    </div>`;
  }).join('');
}

function renderDuplicates() {
  dedupResults = findDuplicates();
  const panel = document.getElementById('duplicatesPanel');
  const list  = document.getElementById('duplicatesList');
  const title = document.getElementById('duplicatesTitle');

  if (dedupResults.length === 0) {
    panel.style.display = 'none';
    showToast('未发现重复！');
    return;
  }

  title.textContent = `找到 ${dedupResults.length} 个重复网址`;
  list.innerHTML = dedupResults.map(group => {
    const names = group.bookmarks.map(bm => escapeHtml(bm.title || bm.url)).join(', ');
    return `<div class="duplicate-group">
      <span class="chip-text" title="${escapeHtml(group.url)}">${escapeHtml(group.url)}</span>
      <span class="dupe-count">${group.count}x</span>
      <button class="dupe-remove-btn" data-action="remove-dupe-group" data-url="${escapeHtml(group.url)}" title="Keep one, remove the rest">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke-width="2" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
      </button>
    </div>`;
  }).join('');

  panel.style.display = 'block';
}

function showEmptyState() {
  const grid = document.getElementById('bookmarkGrid');
  const empty = document.getElementById('emptyState');
  const subtitle = document.getElementById('emptySubtitle');

  grid.innerHTML = '';
  grid.style.display = 'none';
  empty.style.display = 'flex';

  if (searchQuery) {
    subtitle.textContent = `没有书签匹配 "${searchQuery}"。`;
  } else if (currentView === 'category') {
    subtitle.textContent = '点击上方 + 按钮创建分类。';
  } else {
    subtitle.textContent = '换个搜索词或视图试试。';
  }
}

function updateStats(bmCount, folderCount, label) {
  const countEl = document.getElementById('bookmarkCount');
  const folderEl = document.getElementById('folderCount');
  const grid = document.getElementById('bookmarkGrid');
  const empty = document.getElementById('emptyState');

  grid.style.display = '';
  empty.style.display = 'none';

  countEl.textContent = `${bmCount} bookmark${bmCount !== 1 ? 's' : ''}`;

  if (folderCount !== undefined) {
    const lbl = label || 'folder';
    folderEl.textContent = `${folderCount} ${lbl}${folderCount !== 1 ? 's' : ''}`;
  } else {
    folderEl.textContent = '';
  }
}

async function refreshDashboard() {
  await loadBookmarks();
  await loadCategories();
  await loadClickCounts();
  await loadStackedBookmarks();
  renderCatBar();
  renderCurrentView();
}

function renderCurrentView() {
  const grid = document.getElementById('bookmarkGrid');
  grid.style.display = '';
  const stackArea = document.getElementById('stackArea');

  // If searching, search all bookmarks and switch to flat view
  const filtered = searchQuery.trim() ? filterBookmarks(searchQuery) : null;

  if (currentView === 'category') {
    const source = filtered || allBookmarks;
    if (stackArea) stackArea.style.display = '';
    renderStack();
    renderCategoryView(source);
  } else {
    // 'all' view (default)
    if (stackArea) stackArea.style.display = 'none';
    const source = filtered || allBookmarks;
    renderAllView(source);
  }
}


/* ---- Event handlers ---- */

document.addEventListener('click', async (e) => {
  const actionEl = e.target.closest('[data-action]');
  if (!actionEl) return;

  const action = actionEl.dataset.action;

  // ---- Open bookmark in new tab ----
  if (action === 'open') {
    // Stack items should also increment click count
    const bmUrl = actionEl.dataset.url;
    if (bmUrl) {
      incrementClickCount(bmUrl);
      window.open(bmUrl, '_blank');
    }
    return;
  }

  // ---- Stack item remove ----
  if (action === 'stack-remove') {
    e.stopPropagation();
    const id = actionEl.dataset.id;
    if (id) removeFromStack(id);
    return;
  }

  // ---- Toolbar view switch ----
  if (action === 'set-view') {
    document.querySelectorAll('.toolbar-btn[data-view]').forEach(b => b.classList.remove('active'));
    actionEl.classList.add('active');
    currentView = actionEl.dataset.view;
    renderCurrentView();
    return;
  }

  // ---- Open edit modal ----
  if (action === 'edit') {
    const row = actionEl.closest('.bookmark-row');
    if (!row) return;
    document.getElementById('editId').value = row.dataset.id;
    document.getElementById('editName').value = row.dataset.title;
    document.getElementById('editUrl').value = row.dataset.url;
    document.getElementById('editModal').style.display = 'flex';
    document.getElementById('editName').focus();
    return;
  }

  // ---- Delete bookmark ----
  if (action === 'delete') {
    const row = actionEl.closest('.bookmark-row');
    if (!row) return;
    const id = row.dataset.id;
    const title = row.dataset.title || '该书签';
    if (!confirm(`确认删除 "${title}"？`)) return;

    try {
      await chrome.bookmarks.remove(id);
      showToast('书签已删除');
      await refreshDashboard();
    } catch (err) {
      showToast('删除失败：' + err.message);
    }
    return;
  }

  // ---- Categorize bookmark ----
  if (action === 'categorize') {
    const existing = document.querySelector('.cat-dropdown-menu');
    if (existing) { existing.remove(); return; }

    const row = actionEl.closest('.bookmark-row');
    if (!row) return;
    const bmId = row.dataset.id;

    const rect = actionEl.getBoundingClientRect();
    const dropdown = document.createElement('div');
    dropdown.className = 'cat-dropdown-menu';
    dropdown.dataset.targetBmId = bmId;
    dropdown.style.position = 'fixed';
    dropdown.style.top = (rect.bottom + 4) + 'px';
    dropdown.style.left = Math.max(8, rect.right - 140) + 'px';

    let html = categories.map(c => {
      const active = categoryAssignments[bmId] === c.id;
      return `<div class="cat-dropdown-item${active ? ' active' : ''}" data-action="pick-category" data-cat-id="${c.id}" data-bm-id="${bmId}">${escapeHtml(c.name)}${active ? ' ✓' : ''}</div>`;
    }).join('');
    html += `<div class="cat-dropdown-item${!categoryAssignments[bmId] ? ' active' : ''}" data-action="pick-category" data-cat-id="" data-bm-id="${bmId}">未分类${!categoryAssignments[bmId] ? ' ✓' : ''}</div>`;

    dropdown.innerHTML = html;
    document.body.appendChild(dropdown);
    return;
  }

  // ---- Pick category from dropdown ----
  if (action === 'pick-category') {
    const bmId = actionEl.dataset.bmId;
    const catId = actionEl.dataset.catId;
    if (!bmId) return;
    if (!catId) {
      await unassignBookmark(bmId);
      showToast('已移出分类');
    } else {
      await assignBookmark(bmId, catId);
      const cat = categories.find(c => c.id === catId);
      showToast(`已归类到 ${cat ? cat.name : '分类'}`);
    }
    document.querySelector('.cat-dropdown-menu')?.remove();
    renderCurrentView();
    return;
  }

  // ---- Close modal ----
  if (action === 'close-modal') {
    document.getElementById('editModal').style.display = 'none';
    return;
  }

  // ---- Remove from category ----
  if (action === 'remove-from-cat') {
    const row = actionEl.closest('.bookmark-row');
    if (!row) return;
    await unassignBookmark(row.dataset.id);
    showToast('已移出分类');
    return;
  }

  // ---- Save edit ----
  if (action === 'save-edit') {
    const id = document.getElementById('editId').value;
    const name = document.getElementById('editName').value.trim();
    const url = document.getElementById('editUrl').value.trim();

    if (!name || !url) {
      showToast('名称和网址不能为空');
      return;
    }

    try {
      await chrome.bookmarks.update(id, { title: name, url });
      showToast('书签已更新');
      document.getElementById('editModal').style.display = 'none';
      await refreshDashboard();
    } catch (err) {
      showToast('保存失败：' + err.message);
    }
    return;
  }

  // ---- Toggle category expand/collapse ----
  if (action === 'toggle-cat') {
    const catId = actionEl.dataset.catId;
    if (!catId) return;
    const card = actionEl.closest('.category-card');
    if (!card) return;
    const body = card.querySelector('.category-bookmarks');
    if (!body) return;

    if (expandedCats.has(catId)) {
      expandedCats.delete(catId);
      card.classList.remove('expanded');
      body.style.display = 'none';
    } else {
      expandedCats.add(catId);
      card.classList.add('expanded');
      body.style.display = '';
    }
    return;
  }

  // ---- Delete category ----
  if (action === 'remove-cat') {
    const catId = actionEl.dataset.catId;
    if (catId) await removeCategory(catId);
    return;
  }

  // ---- Find duplicates ----
  if (action === 'find-duplicates') {
    renderDuplicates();
    return;
  }

  // ---- Close duplicates panel ----
  if (action === 'close-duplicates') {
    document.getElementById('duplicatesPanel').style.display = 'none';
    return;
  }

  // ---- Remove duplicate group (keep one) ----
  if (action === 'remove-dupe-group') {
    const url = actionEl.dataset.url;
    const group = dedupResults.find(g => g.url === url);
    if (!group || group.bookmarks.length <= 1) return;

    const toRemove = group.bookmarks.slice(1); // keep first, remove rest
    for (const bm of toRemove) {
      try { await chrome.bookmarks.remove(bm.id); } catch {}
    }
    showToast(`已删除 ${toRemove.length} 个重复书签`);
    await refreshDashboard();
    renderDuplicates(); // re-render panel
    return;
  }

  // ---- Remove all duplicates ----
  if (action === 'remove-all-dupes') {
    let totalRemoved = 0;
    for (const group of dedupResults) {
      const toRemove = group.bookmarks.slice(1);
      for (const bm of toRemove) {
        try { await chrome.bookmarks.remove(bm.id); totalRemoved++; } catch {}
      }
    }
    showToast(`已删除 ${totalRemoved} 个重复书签`);
    document.getElementById('duplicatesPanel').style.display = 'none';
    await refreshDashboard();
    return;
  }
});

// ---- Keyboard shortcuts ----
document.addEventListener('keydown', (e) => {
  // Escape to close modal
  if (e.key === 'Escape') {
    const modal = document.getElementById('editModal');
    if (modal.style.display === 'flex') {
      modal.style.display = 'none';
      return;
    }
  }

  // Ctrl+F / Cmd+F to focus search
  if ((e.ctrlKey || e.metaKey) && e.key === 'f') {
    e.preventDefault();
    document.getElementById('searchInput').focus();
  }
});

// ---- Search ----
document.addEventListener('input', (e) => {
  if (e.target.id === 'searchInput') {
    searchQuery = e.target.value;
    renderCurrentView();
  }
});

// ---- Drag and drop: bookmark assignment, category reorder & stack ----
document.addEventListener('dragstart', (e) => {
  const row = e.target.closest('.bookmark-row');
  if (row) {
    e.dataTransfer.setData('text/plain', row.dataset.id);
    e.dataTransfer.effectAllowed = 'move';
    row.classList.add('dragging');
    return;
  }
  const card = e.target.closest('.category-card[data-cat-id]');
  if (card && card.dataset.catId !== '_uncategorized') {
    e.dataTransfer.setData('text/x-category-id', card.dataset.catId);
    e.dataTransfer.effectAllowed = 'move';
    card.classList.add('dragging');
    return;
  }
  const pill = e.target.closest('.cat-pill[data-cat-id]');
  if (pill) {
    e.dataTransfer.setData('text/x-category-id', pill.dataset.catId);
    e.dataTransfer.effectAllowed = 'move';
    pill.classList.add('dragging');
  }
});

document.addEventListener('dragend', () => {
  document.querySelectorAll('.bookmark-row.dragging, .cat-pill.dragging, .category-card.dragging')
    .forEach(el => el.classList.remove('dragging'));
  document.querySelectorAll('.cat-pill.drop-active, .category-card.drop-active, .stack-area.drag-over')
    .forEach(el => el.classList.remove('drop-active', 'drag-over'));
});

document.addEventListener('dragover', (e) => {
  // Allow dropping bookmarks onto stack area
  const stackArea = e.target.closest('.stack-area');
  if (stackArea && e.dataTransfer.types.includes('text/plain')) {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    stackArea.classList.add('drag-over');
    return;
  }

  if (e.dataTransfer.types.includes('text/x-category-id')) {
    const catTarget = e.target.closest('.cat-pill[data-cat-id], .category-card[data-cat-id]');
    if (!catTarget) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    catTarget.classList.add('drop-active');
    return;
  }
  const target = e.target.closest('.cat-pill[data-cat-id], .category-card[data-cat-id]');
  if (!target) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  target.classList.add('drop-active');
});

document.addEventListener('dragleave', (e) => {
  const stackArea = e.target.closest('.stack-area');
  if (stackArea) {
    if (e.relatedTarget && stackArea.contains(e.relatedTarget)) return;
    stackArea.classList.remove('drag-over');
    return;
  }
  const target = e.target.closest('.cat-pill[data-cat-id], .category-card[data-cat-id]');
  if (!target) return;
  if (e.relatedTarget && target.contains(e.relatedTarget)) return;
  target.classList.remove('drop-active');
});

document.addEventListener('drop', (e) => {
  // Drop onto stack area
  const stackArea = e.target.closest('.stack-area');
  if (stackArea) {
    e.preventDefault();
    stackArea.classList.remove('drag-over');
    const bmId = e.dataTransfer.getData('text/plain');
    if (bmId) {
      addToStack(bmId);
    }
    return;
  }

  const target = e.target.closest('.cat-pill[data-cat-id], .category-card[data-cat-id]');
  if (!target) return;
  e.preventDefault();
  const catId = target.dataset.catId;
  target.classList.remove('drop-active');

  // Category reorder (dragging a category card/pill)
  const draggedCatId = e.dataTransfer.getData('text/x-category-id');
  if (draggedCatId) {
    if (draggedCatId === catId) return;
    const fromIdx = categories.findIndex(c => c.id === draggedCatId);
    const toIdx = categories.findIndex(c => c.id === catId);
    if (fromIdx !== -1 && toIdx !== -1) {
      const [moved] = categories.splice(fromIdx, 1);
      const adjustedTo = fromIdx < toIdx ? toIdx - 1 : toIdx;
      categories.splice(adjustedTo, 0, moved);
      saveCategories();
      renderCatBar();
      renderCurrentView();
      showToast('分类顺序已更新');
    }
    return;
  }

  // Bookmark assignment to category
  const bmId = e.dataTransfer.getData('text/plain');
  if (!bmId || !catId) return;
  if (catId === '_uncategorized') {
    unassignBookmark(bmId);
    showToast('已移出分类');
  } else {
    assignBookmark(bmId, catId);
    const cat = categories.find(c => c.id === catId);
    showToast(`已归类到 ${cat ? cat.name : '分类'}`);
  }
});

// ---- Double-click to rename category ----
document.addEventListener('dblclick', async (e) => {
  const card = e.target.closest('.category-card[data-cat-id]');
  if (card && card.dataset.catId !== '_uncategorized') {
    const catId = card.dataset.catId;
    const cat = categories.find(c => c.id === catId);
    if (!cat) return;
    const newName = prompt('重命名分类：', cat.name);
    if (newName && newName.trim() && newName.trim() !== cat.name) {
      cat.name = newName.trim();
      await saveCategories();
      renderCatBar();
      renderCurrentView();
    }
    return;
  }

  const pill = e.target.closest('.cat-pill[data-cat-id]');
  if (!pill) return;
  if (e.target.closest('.cat-pill-remove')) return;
  const catId = pill.dataset.catId;
  const cat = categories.find(c => c.id === catId);
  if (!cat) return;
  const newName = prompt('重命名分类：', cat.name);
  if (newName && newName.trim() && newName.trim() !== cat.name) {
    cat.name = newName.trim();
    await saveCategories();
    renderCatBar();
    renderCurrentView();
  }
});

// ---- Close category dropdown on outside click ----
document.addEventListener('click', (e) => {
  const dropdown = document.querySelector('.cat-dropdown-menu');
  if (!dropdown) return;
  if (dropdown.contains(e.target)) return;
  if (e.target.closest('[data-action="categorize"]')) return;
  dropdown.remove();
});

// ---- Category add button ----
document.addEventListener('click', async (e) => {
  if (e.target.id === 'catAddBtn' || e.target.closest('#catAddBtn')) {
    const name = prompt('新建分类名称：');
    if (name) await addCategory(name);
  }
});

// ---- Modal close button ----
document.getElementById('modalCloseBtn')?.addEventListener('click', () => {
  document.getElementById('editModal').style.display = 'none';
});

// Modal overlay click to close
document.getElementById('editModal')?.addEventListener('click', (e) => {
  if (e.target === e.currentTarget) {
    document.getElementById('editModal').style.display = 'none';
  }
});

// ---- Toolbar button click handlers ----
document.querySelectorAll('.toolbar-btn[data-view]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.toolbar-btn[data-view]').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    currentView = btn.dataset.view;
    renderCurrentView();
  });
});

document.getElementById('findDupesBtn')?.addEventListener('click', renderDuplicates);
document.getElementById('closeDupesBtn')?.addEventListener('click', () => {
  document.getElementById('duplicatesPanel').style.display = 'none';
});
document.getElementById('removeAllDupesBtn')?.addEventListener('click', async () => {
  let total = 0;
  for (const group of dedupResults) {
    const toRemove = group.bookmarks.slice(1);
    for (const bm of toRemove) {
      try { await chrome.bookmarks.remove(bm.id); total++; } catch {}
    }
  }
  showToast(`已删除 ${total} 个重复书签`);
  document.getElementById('duplicatesPanel').style.display = 'none';
  await refreshDashboard();
});
document.getElementById('modalSaveBtn')?.addEventListener('click', async () => {
  const id = document.getElementById('editId').value;
  const name = document.getElementById('editName').value.trim();
  const url = document.getElementById('editUrl').value.trim();
  if (!name || !url) { showToast('名称和网址不能为空'); return; }
  try {
    await chrome.bookmarks.update(id, { title: name, url });
    showToast('书签已更新');
    document.getElementById('editModal').style.display = 'none';
    await refreshDashboard();
  } catch (err) { showToast('保存失败：' + err.message); }
});
document.getElementById('modalDeleteBtn')?.addEventListener('click', async () => {
  const id = document.getElementById('editId').value;
  const title = document.getElementById('editName').value || '该书签';
  if (!confirm(`确认删除 "${title}"？`)) return;
  try {
    await chrome.bookmarks.remove(id);
    showToast('书签已删除');
    document.getElementById('editModal').style.display = 'none';
    await refreshDashboard();
  } catch (err) { showToast('删除失败：' + err.message); }
});

// ---- Stack clear button ----
document.getElementById('stackClearBtn')?.addEventListener('click', clearStack);

// ---- Stack horizontal scroll with mouse wheel ----
document.getElementById('stackTrackWrapper')?.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
    e.preventDefault();
    e.currentTarget.scrollLeft += e.deltaY;
  }
}, { passive: false });


/* ---- Initialize ---- */

async function init() {
  // Greeting and date
  document.getElementById('greeting').textContent = getGreeting();
  document.getElementById('dateDisplay').textContent = getDateDisplay();

  // Load and render
  await loadBookmarks();
  await loadCategories();
  await loadClickCounts();
  await loadStackedBookmarks();
  renderCatBar();
  // Default to category view
  currentView = 'category';
  document.querySelectorAll('.toolbar-btn[data-view]').forEach(b => b.classList.remove('active'));
  document.querySelector('.toolbar-btn[data-view="category"]')?.classList.add('active');
  renderCurrentView();
}

init();
