/**
 * ArrayRenderer – DOM based renderer for every linear visualization.
 *
 * State contract (every field optional except values):
 * {
 *   mode:      'bars' | 'cells' | 'linked' | 'stack' | 'queue'   (default 'bars')
 *   values:    (number|string)[]
 *   labels:    string[]            text under each cell (cells/linked/stack/queue)
 *   pointers:  { name: index }     small chips under the element (index -1 = hidden)
 *   compare:   number[]            amber
 *   swap:      number[]            red
 *   highlight: number[]            primary colour
 *   done:      number[]            green
 *   found:     number[]            green + glow
 *   pivot:     number              purple bar (bars mode)
 *   range:     [lo, hi]            bars outside the range are dimmed
 *   dim:       number[]            explicit dimmed indices
 *   aux:       { label, values, highlight:number[] }   secondary row (e.g. merge buffers)
 *   caption:   string
 * }
 */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i += 1) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

function groupPointers(pointers, n) {
  const groups = {};
  Object.keys(pointers || {}).forEach((name) => {
    const idx = pointers[name];
    if (Number.isInteger(idx) && idx >= 0 && idx < n) {
      if (!groups[idx]) groups[idx] = [];
      groups[idx].push(name);
    }
  });
  return groups;
}

function chips(names) {
  return (names || []).map((nm) => `<span class="ptr c${hash(nm) % 6}">${esc(nm)}</span>`).join('');
}

function auxHtml(aux) {
  if (!aux || !Array.isArray(aux.values)) return '';
  const hl = new Set(aux.highlight || []);
  const cells = aux.values.map((v, i) => `<span class="aux-cell${hl.has(i) ? ' hl' : ''}">${esc(v)}</span>`).join('');
  return `<div class="aux-row"><span class="aux-label">${esc(aux.label || 'Buffer')}</span><div class="aux-cells">${cells}</div></div>`;
}

export class ArrayRenderer {
  constructor(container) {
    this.container = container;
    this.container.innerHTML = '';
    this.root = document.createElement('div');
    this.root.className = 'arr-root';
    this.container.appendChild(this.root);
    this.built = null;
    this.barCols = [];
  }

  /** Animation duration hint (ms) – bars use CSS transitions, so nothing to do. */
  setSpeed() {}

  destroy() {
    this.container.innerHTML = '';
  }

  render(state) {
    const s = state || {};
    const mode = s.mode || 'bars';
    this.root.className = `arr-root ${mode}`;
    if (mode === 'bars') this.renderBars(s);
    else this.renderCells(s, mode);
  }

  /* ---------------- bars (sorting / searching) ---------------- */
  renderBars(s) {
    const vals = (s.values || []).map(Number);
    const n = vals.length;
    if (n === 0) {
      this.root.innerHTML = '<div class="arr-empty">Nothing to show – enter some numbers.</div>';
      this.built = null;
      this.barCols = [];
      return;
    }
    if (this.built !== 'bars' || this.barCols.length !== n) {
      this.root.innerHTML = '<div class="bars"></div><div class="aux-wrap"></div><div class="arr-caption"></div>';
      this.barsEl = this.root.querySelector('.bars');
      this.auxEl = this.root.querySelector('.aux-wrap');
      this.capEl = this.root.querySelector('.arr-caption');
      this.barsEl.innerHTML = vals
        .map((_, i) => `<div class="bar-col"><div class="bar-val"></div><div class="bar"></div><div class="bar-idx">${i}</div><div class="bar-ptrs"></div></div>`)
        .join('');
      this.barCols = Array.from(this.barsEl.children).map((el) => ({ val: el.children[0], bar: el.children[1], ptrs: el.children[3] }));
      this.built = 'bars';
    }
    this.barsEl.classList.toggle('dense', n > 20);

    const lo = Math.min(...vals);
    const hi = Math.max(...vals);
    const compare = new Set(s.compare || []);
    const swap = new Set(s.swap || []);
    const done = new Set(s.done || []);
    const found = new Set(s.found || []);
    const active = new Set(s.highlight || []);
    const dim = new Set(s.dim || []);
    const range = Array.isArray(s.range) ? s.range : null;
    const groups = groupPointers(s.pointers, n);

    this.barCols.forEach((c, i) => {
      const pct = hi === lo ? 55 : 10 + 90 * ((vals[i] - lo) / (hi - lo));
      c.bar.style.height = `${(pct * 2).toFixed(1)}px`;
      c.val.textContent = vals[i];
      let cls = 'bar';
      if (found.has(i)) cls += ' found';
      else if (done.has(i)) cls += ' done';
      if (swap.has(i)) cls += ' swap';
      else if (compare.has(i)) cls += ' compare';
      if (s.pivot === i) cls += ' pivot';
      if (active.has(i)) cls += ' active';
      if (dim.has(i) || (range && (i < range[0] || i > range[1]) && !done.has(i))) cls += ' dim';
      c.bar.className = cls;
      c.ptrs.innerHTML = chips(groups[i]);
    });

    this.auxEl.innerHTML = auxHtml(s.aux);
    this.capEl.textContent = s.caption || '';
  }

  /* ---------------- cells (array, linked list, stack, queue, generated topics) ---------------- */
  renderCells(s, mode) {
    const vals = s.values || [];
    const n = vals.length;
    const labels = Array.isArray(s.labels) ? s.labels : null;
    const groups = groupPointers(s.pointers, n);
    const hl = new Set(s.highlight || []);
    const cmp = new Set(s.compare || []);
    const sw = new Set(s.swap || []);
    const done = new Set(s.done || []);
    const found = new Set(s.found || []);
    const dim = new Set(s.dim || []);

    let html = '';
    if (n === 0) {
      const msg = { stack: 'Stack is empty', queue: 'Queue is empty', linked: 'List is empty (head → null)' }[mode] || 'Empty';
      html += `<div class="arr-empty">${msg}</div>`;
    } else {
      html += '<div class="cells">';
      html += vals
        .map((v, i) => {
          let cls = 'cell';
          if (found.has(i)) cls += ' found';
          else if (done.has(i)) cls += ' done';
          if (sw.has(i)) cls += ' swap';
          else if (cmp.has(i)) cls += ' compare';
          if (hl.has(i)) cls += ' active';
          if (dim.has(i)) cls += ' dim';
          return `<div class="cell-wrap"><div class="${cls}">${esc(v)}</div><div class="cell-idx">${i}</div>`
            + (labels ? `<div class="cell-label">${esc(labels[i] == null ? '' : labels[i])}</div>` : '')
            + `<div class="cell-ptrs">${chips(groups[i])}</div></div>`;
        })
        .join('');
      if (mode === 'linked') html += '<div class="cell-wrap null"><div class="cell nullcell">null</div></div>';
      html += '</div>';
    }
    html += auxHtml(s.aux);
    html += `<div class="arr-caption">${esc(s.caption || '')}</div>`;
    this.root.innerHTML = html;
    this.built = 'cells';
    this.barCols = [];
  }
}
