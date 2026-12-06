(function () {
  'use strict';

  const STORAGE_KEY = 'infinite-canvas-v1';
  const viewport = document.getElementById('viewport');
  const grid = document.getElementById('grid');
  const world = document.getElementById('world');
  const itemsLayer = document.getElementById('items');
  const linksLayer = document.getElementById('links');
  const importFile = document.getElementById('importFile');
  const hint = document.getElementById('hint');
  const zoomReset = document.getElementById('zoomReset');

  const uid = () => Math.random().toString(36).slice(2, 10);
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  let view = { x: 0, y: 0, k: 1 };
  let items = [];
  let links = [];
  let selectedId = null;
  let editingId = null;
  let tool = 'select';
  let spaceDown = false;
  let gesture = null;
  let linkStart = null;
  let history = [];
  let historyIndex = -1;
  const itemEls = new Map();

  /* ---------- persistence & history ---------- */

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Array.isArray(data.items)) items = data.items;
      if (Array.isArray(data.links)) links = data.links;
      if (data.view && typeof data.view.k === 'number') view = data.view;
    } catch (err) {
      console.warn('读取本地画布失败', err);
    }
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ view, items, links }));
    } catch (err) {
      console.warn('保存本地画布失败', err);
    }
  }

  const snapshot = () => JSON.stringify({ items, links });

  function restore(snap) {
    const data = JSON.parse(snap);
    items = data.items;
    links = data.links;
    selectedId = null;
    editingId = null;
  }

  function commit() {
    const snap = snapshot();
    if (history[historyIndex] === snap) return;
    history = history.slice(0, historyIndex + 1);
    history.push(snap);
    if (history.length > 80) history.shift();
    historyIndex = history.length - 1;
    save();
    updateButtons();
  }

  function undo() {
    if (historyIndex <= 0) return;
    historyIndex -= 1;
    restore(history[historyIndex]);
    save();
    render();
    updateButtons();
  }

  function redo() {
    if (historyIndex >= history.length - 1) return;
    historyIndex += 1;
    restore(history[historyIndex]);
    save();
    render();
    updateButtons();
  }

  function updateButtons() {
    document.getElementById('undoBtn').disabled = historyIndex <= 0;
    document.getElementById('redoBtn').disabled = historyIndex >= history.length - 1;
  }

  /* ---------- rendering ---------- */

  function applyTransform() {
    world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.k + ')';
    grid.style.backgroundSize = (24 * view.k) + 'px ' + (24 * view.k) + 'px';
    grid.style.backgroundPosition = view.x + 'px ' + view.y + 'px';
    zoomReset.textContent = Math.round(view.k * 100) + '%';
  }

  function renderLinks() {
    linksLayer.textContent = '';
    links.forEach(function (link) {
      const a = items.find(function (i) { return i.id === link.from; });
      const b = items.find(function (i) { return i.id === link.to; });
      if (!a || !b) return;
      const ax = a.x + a.w / 2;
      const ay = a.y + a.h / 2;
      const bx = b.x + b.w / 2;
      const by = b.y + b.h / 2;
      const el = document.createElement('div');
      el.className = 'link';
      el.style.left = ax + 'px';
      el.style.top = ay + 'px';
      el.style.width = Math.hypot(bx - ax, by - ay) + 'px';
      el.style.transform = 'rotate(' + Math.atan2(by - ay, bx - ax) + 'rad)';
      linksLayer.appendChild(el);
    });
  }

  function syncDOM() {
    const seen = new Set();
    items.forEach(function (item) {
      seen.add(item.id);
      let el = itemEls.get(item.id);
      if (!el) {
        el = document.createElement('div');
        el.dataset.id = item.id;
        const text = document.createElement('div');
        text.className = 'item-text';
        text.addEventListener('blur', onTextBlur);
        el.appendChild(text);
        el.addEventListener('dblclick', onItemDblClick);
        itemsLayer.appendChild(el);
        itemEls.set(item.id, el);
      }
      el.className = 'item ' + item.type +
        (item.id === selectedId ? ' selected' : '') +
        (item.id === editingId ? ' editing' : '');
      el.style.left = item.x + 'px';
      el.style.top = item.y + 'px';
      el.style.width = item.w + 'px';
      el.style.height = item.h + 'px';
      const textEl = el.firstChild;
      if (document.activeElement !== textEl) textEl.textContent = item.text || '';
      textEl.contentEditable = item.id === editingId ? 'true' : 'false';
    });
    itemEls.forEach(function (el, id) {
      if (!seen.has(id)) {
        el.remove();
        itemEls.delete(id);
      }
    });
    renderLinks();
  }

  function fastUpdate(item) {
    const el = itemEls.get(item.id);
    if (el) {
      el.style.left = item.x + 'px';
      el.style.top = item.y + 'px';
      el.style.width = item.w + 'px';
      el.style.height = item.h + 'px';
    }
    renderLinks();
  }

  function render() {
    applyTransform();
    syncDOM();
  }

  /* ---------- editing ---------- */

  function startEdit(id) {
    const el = itemEls.get(id);
    if (!el) return;
    selectedId = id;
    editingId = id;
    syncDOM();
    const textEl = el.firstChild;
    textEl.focus();
    const range = document.createRange();
    range.selectNodeContents(textEl);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
  }

  function onItemDblClick(e) {
    e.stopPropagation();
    startEdit(e.currentTarget.dataset.id);
  }

  function onTextBlur(e) {
    const el = e.target.parentElement;
    const item = items.find(function (i) { return i.id === el.dataset.id; });
    if (item) item.text = e.target.innerText;
    editingId = null;
    commit();
    syncDOM();
  }

  function deleteSelected() {
    if (!selectedId) return;
    items = items.filter(function (i) { return i.id !== selectedId; });
    links = links.filter(function (l) { return l.from !== selectedId && l.to !== selectedId; });
    selectedId = null;
    commit();
    render();
  }

  /* ---------- tools ---------- */

  function setTool(next) {
    tool = next;
    linkStart = null;
    document.querySelectorAll('.tool[data-tool]').forEach(function (btn) {
      btn.classList.toggle('active', btn.dataset.tool === tool);
    });
    const cursors = {
      select: 'default', hand: 'grab', note: 'copy', rect: 'crosshair',
      ellipse: 'crosshair', text: 'text', link: 'crosshair'
    };
    viewport.style.cursor = cursors[tool] || 'default';
  }

  /* ---------- pointer interaction ---------- */

  function screenToWorld(cx, cy) {
    const r = viewport.getBoundingClientRect();
    return { x: (cx - r.left - view.x) / view.k, y: (cy - r.top - view.y) / view.k };
  }

  function onPointerDown(e) {
    if (e.button !== 0 && e.button !== 1) return;
    if (e.target.isContentEditable) return;

    const itemEl = e.target.closest('.item');
    const p = screenToWorld(e.clientX, e.clientY);

    if (e.button === 1 || tool === 'hand' || spaceDown) {
      gesture = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
      viewport.style.cursor = 'grabbing';
      e.preventDefault();
      return;
    }

    if (tool === 'select') {
      if (itemEl) {
        selectedId = itemEl.dataset.id;
        const item = items.find(function (i) { return i.id === selectedId; });
        gesture = {
          type: 'drag', id: selectedId,
          dx: p.x - item.x, dy: p.y - item.y, moved: false
        };
        syncDOM();
      } else {
        selectedId = null;
        syncDOM();
        gesture = { type: 'pan', sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
      }
      e.preventDefault();
      return;
    }

    if (tool === 'link') {
      if (itemEl) {
        const id = itemEl.dataset.id;
        if (!linkStart) {
          linkStart = id;
          flash('再点击一个元素完成连线');
        } else if (linkStart !== id) {
          const exists = links.some(function (l) {
            return (l.from === linkStart && l.to === id) || (l.from === id && l.to === linkStart);
          });
          if (!exists) {
            links.push({ id: uid(), from: linkStart, to: id });
            commit();
          }
          linkStart = null;
        }
      } else {
        linkStart = null;
      }
      syncDOM();
      e.preventDefault();
      return;
    }

    if (tool === 'note' || tool === 'text') {
      const isNote = tool === 'note';
      const item = {
        id: uid(), type: tool, x: p.x, y: p.y,
        w: isNote ? 180 : 220, h: isNote ? 140 : 44,
        text: isNote ? '新便签' : '输入文字'
      };
      items.push(item);
      commit();
      setTool('select');
      syncDOM();
      startEdit(item.id);
      e.preventDefault();
      return;
    }

    if (tool === 'rect' || tool === 'ellipse') {
      const item = { id: uid(), type: tool, x: p.x, y: p.y, w: 1, h: 1, text: '' };
      items.push(item);
      selectedId = item.id;
      gesture = { type: 'draw', id: item.id, sx: p.x, sy: p.y };
      syncDOM();
      e.preventDefault();
    }
  }

  function onPointerMove(e) {
    if (!gesture) return;
    if (gesture.type === 'pan') {
      view.x = gesture.vx + (e.clientX - gesture.sx);
      view.y = gesture.vy + (e.clientY - gesture.sy);
      applyTransform();
    } else if (gesture.type === 'drag') {
      const item = items.find(function (i) { return i.id === gesture.id; });
      if (!item) return;
      const p = screenToWorld(e.clientX, e.clientY);
      item.x = p.x - gesture.dx;
      item.y = p.y - gesture.dy;
      gesture.moved = true;
      fastUpdate(item);
    } else if (gesture.type === 'draw') {
      const item = items.find(function (i) { return i.id === gesture.id; });
      if (!item) return;
      const p = screenToWorld(e.clientX, e.clientY);
      item.x = Math.min(gesture.sx, p.x);
      item.y = Math.min(gesture.sy, p.y);
      item.w = Math.max(2, Math.abs(p.x - gesture.sx));
      item.h = Math.max(2, Math.abs(p.y - gesture.sy));
      fastUpdate(item);
    }
  }

  function onPointerUp() {
    if (!gesture) return;
    if (gesture.type === 'drag' && gesture.moved) commit();
    if (gesture.type === 'draw') {
      const item = items.find(function (i) { return i.id === gesture.id; });
      if (item && (item.w < 8 || item.h < 8)) {
        item.w = 160;
        item.h = 100;
      }
      setTool('select');
      commit();
      syncDOM();
    }
    gesture = null;
    setTool(tool);
  }

  viewport.addEventListener('wheel', function (e) {
    e.preventDefault();
    const r = viewport.getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    const wx = (px - view.x) / view.k;
    const wy = (py - view.y) / view.k;
    const factor = Math.exp(-e.deltaY * 0.0015);
    view.k = clamp(view.k * factor, 0.15, 4);
    view.x = px - wx * view.k;
    view.y = py - wy * view.k;
    applyTransform();
    save();
  }, { passive: false });

  /* ---------- keyboard ---------- */

  document.addEventListener('keydown', function (e) {
    if (e.target.isContentEditable) {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    if (e.code === 'Space') {
      spaceDown = true;
      viewport.style.cursor = 'grab';
      e.preventDefault();
      return;
    }
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === 'y') {
      e.preventDefault();
      redo();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      deleteSelected();
      return;
    }
    const map = { v: 'select', h: 'hand', n: 'note', r: 'rect', o: 'ellipse', t: 'text', l: 'link' };
    if (map[k] && !e.ctrlKey && !e.metaKey && !e.altKey) {
      setTool(map[k]);
      return;
    }
    if (e.key === 'Escape') {
      linkStart = null;
      selectedId = null;
      setTool('select');
      syncDOM();
    }
  });

  document.addEventListener('keyup', function (e) {
    if (e.code === 'Space') {
      spaceDown = false;
      setTool(tool);
    }
  });

  /* ---------- toolbar buttons ---------- */

  document.getElementById('toolbar').addEventListener('click', function (e) {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.tool) setTool(btn.dataset.tool);
    if (btn.id === 'undoBtn') undo();
    if (btn.id === 'redoBtn') redo();
    if (btn.id === 'deleteBtn') deleteSelected();
  });

  function zoomBy(factor) {
    const r = viewport.getBoundingClientRect();
    const px = r.width / 2;
    const py = r.height / 2;
    const wx = (px - view.x) / view.k;
    const wy = (py - view.y) / view.k;
    view.k = clamp(view.k * factor, 0.15, 4);
    view.x = px - wx * view.k;
    view.y = py - wy * view.k;
    applyTransform();
    save();
  }

  document.getElementById('zoomIn').addEventListener('click', function () { zoomBy(1.2); });
  document.getElementById('zoomOut').addEventListener('click', function () { zoomBy(1 / 1.2); });

  document.getElementById('zoomReset').addEventListener('click', function () {
    if (!items.length) {
      view = { x: 0, y: 0, k: 1 };
    } else {
      const minX = Math.min.apply(null, items.map(function (i) { return i.x; }));
      const minY = Math.min.apply(null, items.map(function (i) { return i.y; }));
      const maxX = Math.max.apply(null, items.map(function (i) { return i.x + i.w; }));
      const maxY = Math.max.apply(null, items.map(function (i) { return i.y + i.h; }));
      const r = viewport.getBoundingClientRect();
      const pad = 80;
      const k = clamp(Math.min(
        (r.width - pad * 2) / Math.max(1, maxX - minX),
        (r.height - pad * 2) / Math.max(1, maxY - minY)
      ), 0.15, 4);
      view.k = k;
      view.x = r.width / 2 - (minX + maxX) / 2 * k;
      view.y = r.height / 2 - (minY + maxY) / 2 * k;
    }
    applyTransform();
    save();
  });

  document.getElementById('exportBtn').addEventListener('click', function () {
    const blob = new Blob([JSON.stringify({ view: view, items: items, links: links }, null, 2)],
      { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'infinite-canvas.json';
    a.click();
    URL.revokeObjectURL(url);
    flash('已导出 JSON');
  });

  document.getElementById('importBtn').addEventListener('click', function () { importFile.click(); });

  importFile.addEventListener('change', function () {
    const file = importFile.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function () {
      try {
        const data = JSON.parse(reader.result);
        if (!Array.isArray(data.items) || !Array.isArray(data.links)) throw new Error('格式不正确');
        items = data.items;
        links = data.links;
        if (data.view && typeof data.view.k === 'number') view = data.view;
        selectedId = null;
        commit();
        render();
        flash('导入成功');
      } catch (err) {
        flash('导入失败：' + err.message);
      }
      importFile.value = '';
    };
    reader.readAsText(file);
  });

  let flashTimer = null;
  function flash(msg) {
    hint.textContent = msg;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(function () {
      hint.innerHTML = '滚轮缩放 · 空白处拖动平移 · 双击编辑文字 · 按 <b>V/H/N/R/O/T/L</b> 切换工具';
    }, 2200);
  }

  /* ---------- init ---------- */

  load();
  history = [snapshot()];
  historyIndex = 0;
  render();
  updateButtons();
  setTool('select');

  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
})();
