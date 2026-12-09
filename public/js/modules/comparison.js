/**
 * Module 2 – Side-by-Side Algorithm Comparison.
 *
 * Two algorithms run on the exact same input. A single master Player ticks both sides in lock-step
 * (tick t shows step t of each algorithm; the faster one simply finishes earlier and holds its final state).
 *
 * mount(ctx) -> { show(param), hide() }
 * ctx comes from app.js: { Player, createRenderer, registry, views, api, toast, progress, setTutorContext }
 */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

const rnd = (n, max = 99) => Array.from({ length: n }, () => 1 + Math.floor(Math.random() * max));
const asc = (arr) => arr.slice().sort((a, b) => a - b);

const PRESETS = {
  sorting: [
    { label: '🎲 Random', make: () => rnd(12).join(', ') },
    { label: 'Already sorted', make: () => asc(rnd(12)).join(', ') },
    { label: 'Reverse sorted', make: () => asc(rnd(12)).reverse().join(', ') },
    {
      label: 'Nearly sorted',
      make: () => {
        const a = asc(rnd(12));
        [a[2], a[3]] = [a[3], a[2]];
        [a[8], a[9]] = [a[9], a[8]];
        return a.join(', ');
      }
    },
    { label: 'Few unique values', make: () => Array.from({ length: 12 }, () => [3, 7, 9][Math.floor(Math.random() * 3)]).join(', ') }
  ],
  traversal: [
    { label: 'Balanced tree', make: () => '50, 30, 70, 20, 40, 60, 80' },
    { label: 'Skewed (sorted keys)', make: () => '10, 20, 30, 40, 50, 60' },
    { label: 'Zig-zag', make: () => '10, 90, 20, 80, 30, 70' }
  ]
};

const DEFAULT_INPUT = {
  sorting: '64, 34, 25, 12, 22, 11, 90, 5, 47, 18',
  traversal: '50, 30, 70, 20, 40, 60, 80'
};

export function mount(ctx) {
  const root = ctx.views.compare;
  root.innerHTML = `
    <div class="view-header">
      <div>
        <h1>⚔️ Side-by-Side Comparison</h1>
        <p class="muted">Pick two algorithms, give them the same input and watch them race step by step. The counters, the Big-O table and the AI summary show which one does less work on <em>your</em> data.</p>
      </div>
    </div>

    <div class="card cmp-selectors">
      <div class="field"><label for="cmp-mode">Compare</label>
        <select id="cmp-mode" class="select">
          <option value="sorting">Sorting algorithms</option>
          <option value="traversal">Tree traversals</option>
        </select></div>
      <div class="field"><label for="cmp-a">Algorithm A</label><select id="cmp-a" class="select"></select></div>
      <div class="field"><label for="cmp-b">Algorithm B</label><select id="cmp-b" class="select"></select></div>
      <div class="field field-grow"><label for="cmp-input" id="cmp-input-label">Same input for both</label>
        <input id="cmp-input" class="input" type="text" autocomplete="off" spellcheck="false"></div>
      <div class="field field-actions">
        <button id="cmp-run" class="btn btn-primary">Run comparison</button>
      </div>
      <div class="preset-row"><span class="preset-label">Try an input shape:</span><span id="cmp-presets" class="preset-chips"></span></div>
    </div>

    <div class="card controls-card">
      <div class="controls" role="group" aria-label="Synchronized playback controls">
        <button id="cmp-reset" class="btn btn-ghost">⏮ Reset</button>
        <button id="cmp-prev" class="btn btn-ghost">◀ Step</button>
        <button id="cmp-play" class="btn btn-primary">▶ Play both</button>
        <button id="cmp-next" class="btn btn-ghost">Step ▶</button>
        <div class="speed">
          <label for="cmp-speed">Speed</label>
          <input id="cmp-speed" type="range" min="1" max="10" value="6">
          <span id="cmp-speed-label" class="muted">6×</span>
        </div>
      </div>
      <div class="scrub">
        <input id="cmp-progress" type="range" min="0" max="0" value="0" aria-label="Shared progress">
        <span id="cmp-tick" class="muted">Step 0 / 0</span>
      </div>
    </div>

    <div class="cmp-grid">
      ${['a', 'b'].map((k) => `
      <div class="card cmp-col" id="cmp-col-${k}">
        <div class="cmp-col-head"><h3 data-name>—</h3><span class="badge" data-status>—</span></div>
        <div class="stage" data-stage></div>
        <div class="cmp-stats">
          <div class="stat-tile" data-tile="comparisons"><div class="stat-value" data-comparisons>0</div><div class="stat-label">Comparisons</div></div>
          <div class="stat-tile" data-tile="operations"><div class="stat-value" data-operations>0</div><div class="stat-label">Swaps / Ops</div></div>
          <div class="stat-tile" data-tile="steps"><div class="stat-value" data-steps>0</div><div class="stat-label">Step</div></div>
        </div>
        <div class="explain-box cmp-explain" data-explain>Press Run comparison.</div>
      </div>`).join('')}
    </div>

    <div class="card">
      <div class="card-title"><span>📐 Big-O comparison &amp; results of this run</span></div>
      <div style="overflow-x:auto"><table class="table" id="cmp-table"></table></div>
    </div>

    <div class="card">
      <div class="card-title"><span>🤖 AI summary for this exact input</span>
        <button id="cmp-ai-refresh" class="btn btn-ghost btn-sm">Re-analyze</button></div>
      <div id="cmp-summary" class="cmp-summary muted">Run a comparison to get an explanation of which algorithm performed better.</div>
    </div>
  `;

  const $ = (sel) => root.querySelector(sel);
  const modeSel = $('#cmp-mode');
  const selA = $('#cmp-a');
  const selB = $('#cmp-b');
  const inputEl = $('#cmp-input');
  const presetsEl = $('#cmp-presets');
  const playBtn = $('#cmp-play');
  const progress = $('#cmp-progress');
  const tickLabel = $('#cmp-tick');
  const speedEl = $('#cmp-speed');
  const speedLabel = $('#cmp-speed-label');
  const tableEl = $('#cmp-table');
  const summaryEl = $('#cmp-summary');

  const sides = {
    a: { key: 'a', col: $('#cmp-col-a'), entry: null, steps: null, renderer: null, parsed: null },
    b: { key: 'b', col: $('#cmp-col-b'), entry: null, steps: null, renderer: null, parsed: null }
  };
  Object.values(sides).forEach((s) => {
    s.els = {
      name: s.col.querySelector('[data-name]'),
      status: s.col.querySelector('[data-status]'),
      stage: s.col.querySelector('[data-stage]'),
      comparisons: s.col.querySelector('[data-comparisons]'),
      operations: s.col.querySelector('[data-operations]'),
      steps: s.col.querySelector('[data-steps]'),
      explain: s.col.querySelector('[data-explain]'),
      tiles: s.col.querySelectorAll('.stat-tile')
    };
  });

  const player = new ctx.Player();
  player.setSpeed(Number(speedEl.value));
  let ran = false;
  let inputNumbers = [];

  /* ---------- selectors ---------- */
  function algorithmsForMode(mode) {
    return mode === 'sorting' ? ctx.registry.all.filter((a) => a.category === 'Sorting') : ctx.registry.all.filter((a) => a.category === 'Tree Traversal');
  }

  function fillSelectors(keepSelection) {
    const mode = modeSel.value;
    const list = algorithmsForMode(mode);
    const prevA = selA.value;
    const prevB = selB.value;
    const options = list.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
    selA.innerHTML = options;
    selB.innerHTML = options;
    if (keepSelection && list.some((a) => a.id === prevA)) selA.value = prevA;
    else selA.value = list[0].id;
    if (keepSelection && list.some((a) => a.id === prevB)) selB.value = prevB;
    else selB.value = list[Math.min(1, list.length - 1)].id;
    if (!keepSelection && mode === 'sorting') { selA.value = 'bubble'; selB.value = 'quick'; }
    if (!keepSelection && mode === 'traversal') { selA.value = 'inorder'; selB.value = 'postorder'; }
    $('#cmp-input-label').textContent = mode === 'sorting' ? 'Same array for both (whole numbers, comma-separated)' : 'Keys inserted into a BST, then traversed by both';
    inputEl.value = DEFAULT_INPUT[mode];
    presetsEl.innerHTML = PRESETS[mode].map((p, i) => `<button class="chip" data-preset="${i}">${esc(p.label)}</button>`).join(' ');
  }

  /* ---------- rendering ---------- */
  function totalWork(step) { return step ? step.comparisons + step.operations : 0; }

  function renderTick(t) {
    const maxLen = player.total;
    ['a', 'b'].forEach((k) => {
      const s = sides[k];
      if (!s.steps) return;
      const i = Math.min(t, s.steps.length - 1);
      const step = s.steps[i];
      if (s.renderer.setSpeed) s.renderer.setSpeed(player.delay);
      s.renderer.render(step.state);
      s.els.comparisons.textContent = step.comparisons;
      s.els.operations.textContent = step.operations;
      s.els.steps.textContent = `${i + 1}/${s.steps.length}`;
      s.els.explain.textContent = step.explanation;
      const finished = t >= s.steps.length - 1;
      s.els.status.textContent = finished ? `✔ finished (${s.steps.length} steps)` : 'running…';
      s.els.status.style.color = finished ? 'var(--ok)' : '';
    });
    // Winner highlight once BOTH have finished
    const bothDone = sides.a.steps && sides.b.steps && t >= maxLen - 1;
    Object.values(sides).forEach((s) => s.els.tiles.forEach((tile) => tile.classList.remove('win')));
    if (bothDone) {
      const fa = sides.a.steps[sides.a.steps.length - 1];
      const fb = sides.b.steps[sides.b.steps.length - 1];
      const mark = (metric, idx) => {
        const va = metric === 'steps' ? sides.a.steps.length : fa[metric];
        const vb = metric === 'steps' ? sides.b.steps.length : fb[metric];
        if (va < vb) sides.a.els.tiles[idx].classList.add('win');
        else if (vb < va) sides.b.els.tiles[idx].classList.add('win');
      };
      mark('comparisons', 0);
      mark('operations', 1);
    }
    progress.max = String(Math.max(0, maxLen - 1));
    progress.value = String(t);
    tickLabel.textContent = `Step ${t + 1} / ${maxLen}`;
  }

  function buildTable() {
    const a = sides.a;
    const b = sides.b;
    if (!a.entry || !b.entry) { tableEl.innerHTML = ''; return; }
    const ca = a.entry.complexity;
    const cb = b.entry.complexity;
    const fa = a.steps[a.steps.length - 1];
    const fb = b.steps[b.steps.length - 1];
    const lower = (x, y) => (x < y ? ' class="cmp-winner"' : '');
    const row = (label, va, vb) => `<tr><th>${label}</th><td>${esc(va)}</td><td>${esc(vb)}</td></tr>`;
    const runRow = (label, va, vb) => `<tr><th>${label}</th><td${lower(va, vb)}>${va}</td><td${lower(vb, va)}>${vb}</td></tr>`;
    tableEl.innerHTML = `
      <thead><tr><th></th><th>${esc(a.entry.name)}</th><th>${esc(b.entry.name)}</th></tr></thead>
      <tbody>
        ${row('Best case', ca.best, cb.best)}
        ${row('Average case', ca.average, cb.average)}
        ${row('Worst case', ca.worst, cb.worst)}
        ${row('Extra space', ca.space, cb.space)}
        <tr><th colspan="3" style="padding-top:1rem">Measured on your input (${inputNumbers.length} values)</th></tr>
        ${runRow('Animation steps', a.steps.length, b.steps.length)}
        ${runRow('Comparisons', fa.comparisons, fb.comparisons)}
        ${runRow(a.entry.category === 'Sorting' ? 'Swaps / moves' : 'Visits', fa.operations, fb.operations)}
        ${runRow('Total work (comparisons + ops)', totalWork(fa), totalWork(fb))}
      </tbody>`;
  }

  /* ---------- AI summary ---------- */
  let summaryToken = 0;
  async function analyze() {
    if (!ran) return;
    const token = ++summaryToken;
    const a = sides.a;
    const b = sides.b;
    const fa = a.steps[a.steps.length - 1];
    const fb = b.steps[b.steps.length - 1];
    summaryEl.classList.add('muted');
    summaryEl.innerHTML = '<span class="gen-spinner"></span>Analyzing this run…';
    const payload = (s, f) => ({
      name: s.entry.name,
      comparisons: f.comparisons,
      operations: f.operations,
      steps: s.steps.length,
      time: s.entry.complexity.average,
      space: s.entry.complexity.space
    });
    try {
      const res = await ctx.api('/api/compare-analysis', { a: payload(a, fa), b: payload(b, fb), input: inputNumbers });
      if (token !== summaryToken) return;
      summaryEl.classList.remove('muted');
      summaryEl.textContent = res.summary;
    } catch (err) {
      if (token !== summaryToken) return;
      summaryEl.classList.remove('muted');
      const wa = totalWork(fa);
      const wb = totalWork(fb);
      summaryEl.textContent = wa === wb
        ? `${a.entry.name} and ${b.entry.name} did the same amount of work (${wa} operations) on this input. (AI summary unavailable: ${err.message})`
        : `${wa < wb ? a.entry.name : b.entry.name} did less work on this input: ${Math.min(wa, wb)} versus ${Math.max(wa, wb)} basic operations. (AI summary unavailable: ${err.message})`;
    }
  }

  /* ---------- run ---------- */
  function run() {
    const entryA = ctx.registry.byId.get(selA.value);
    const entryB = ctx.registry.byId.get(selB.value);
    let resA;
    let resB;
    try {
      resA = entryA.build(inputEl.value);
      resB = entryB.build(inputEl.value);
    } catch (err) {
      ctx.toast(err.message, 'error');
      return;
    }
    ran = true;
    inputNumbers = resA.data || [];
    [[sides.a, entryA, resA], [sides.b, entryB, resB]].forEach(([s, entry, res]) => {
      if (s.renderer && s.renderer.destroy) s.renderer.destroy();
      s.entry = entry;
      s.steps = res.steps;
      s.els.name.textContent = `${s.key.toUpperCase()}: ${entry.name}`;
      s.renderer = ctx.createRenderer(entry.kind, s.els.stage);
    });
    const maxLen = Math.max(sides.a.steps.length, sides.b.steps.length);
    player.setSteps(Array.from({ length: maxLen }, (_, i) => i));
    buildTable();
    ctx.progress.recordTopic(entryA.id, entryA.name, entryA.category);
    ctx.progress.recordTopic(entryB.id, entryB.name, entryB.category);
    ctx.progress.recordActivity(`Compared ${entryA.name} vs ${entryB.name}`);
    analyze();
  }

  /* ---------- wiring ---------- */
  player.onChange = (i) => renderTick(i);
  player.onPlayState = (playing) => { playBtn.textContent = playing ? '⏸ Pause' : '▶ Play both'; };

  modeSel.addEventListener('change', () => { fillSelectors(false); ran = false; });
  presetsEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-preset]');
    if (!btn) return;
    inputEl.value = PRESETS[modeSel.value][Number(btn.dataset.preset)].make();
    run();
  });
  $('#cmp-run').addEventListener('click', run);
  inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
  selA.addEventListener('change', run);
  selB.addEventListener('change', run);
  $('#cmp-reset').addEventListener('click', () => player.reset());
  $('#cmp-prev').addEventListener('click', () => { player.pause(); player.goTo(player.index - 1); });
  $('#cmp-next').addEventListener('click', () => { player.pause(); player.goTo(player.index + 1); });
  playBtn.addEventListener('click', () => { if (ran) player.toggle(); else run(); });
  progress.addEventListener('input', () => { player.pause(); player.goTo(Number(progress.value)); });
  speedEl.addEventListener('input', () => {
    player.setSpeed(Number(speedEl.value));
    speedLabel.textContent = `${speedEl.value}×`;
  });
  $('#cmp-ai-refresh').addEventListener('click', analyze);

  fillSelectors(false);

  function tutorContext() {
    const a = sides.a;
    const b = sides.b;
    if (!ran || !a.steps || !b.steps) {
      return { view: 'Comparison', topic: 'Algorithm comparison', explanation: 'No comparison has been run yet.' };
    }
    const t = player.index;
    const sa = a.steps[Math.min(t, a.steps.length - 1)];
    const sb = b.steps[Math.min(t, b.steps.length - 1)];
    return {
      view: 'Comparison',
      topic: `${a.entry.name} vs ${b.entry.name}`,
      stepIndex: t,
      totalSteps: player.total,
      explanation: `${a.entry.name}: ${sa.explanation} || ${b.entry.name}: ${sb.explanation}`.slice(0, 480),
      comparisons: `${sa.comparisons} vs ${sb.comparisons}`,
      operations: `${sa.operations} vs ${sb.operations}`,
      timeComplexity: `${a.entry.complexity.average} vs ${b.entry.complexity.average}`,
      spaceComplexity: `${a.entry.complexity.space} vs ${b.entry.complexity.space}`,
      dataSnapshot: `input: [${inputNumbers.join(', ')}]`.slice(0, 380)
    };
  }

  return {
    show(param) {
      ctx.setTutorContext(tutorContext);
      if (param === 'traversal' && modeSel.value !== 'traversal') { modeSel.value = 'traversal'; fillSelectors(false); ran = false; }
      if (!ran) run();
      else renderTick(player.index);
    },
    hide() { player.pause(); }
  };
}
