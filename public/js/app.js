/**
 * AlgoVista Main Application Controller
 * Wires all 8 modules, universal renderers, playback engine, Java line highlighter,
 * localStorage progress tracking, and hash-based SPA navigation.
 */

import * as sortingMod from './algorithms/sorting.js';
import * as searchLinearMod from './algorithms/searchingAndLinear.js';
import * as treesMod from './algorithms/trees.js';
import * as graphsMod from './algorithms/graphs.js';

import { ArrayRenderer } from './renderers/arrayRenderer.js';
import { TreeRenderer } from './renderers/treeRenderer.js';
import { GraphRenderer } from './renderers/graphRenderer.js';

import { mount as mountComparison } from './modules/comparison.js';
import { mount as mountAiTutor } from './modules/aiTutor.js';
import { mount as mountTopicGenerator } from './modules/topicGenerator.js';
import { mount as mountPracticeArena } from './modules/practiceArena.js';
import { mountDashboard, mountRoadmap } from './modules/dashboardAndRoadmap.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

/* ===================================================================== */
/* Algorithm Registry (auto-collects all exported algorithm arrays)      */
/* ===================================================================== */

function collectAlgorithms(...modules) {
  const list = [];
  for (const mod of modules) {
    for (const val of Object.values(mod)) {
      if (Array.isArray(val)) list.push(...val);
    }
  }
  return list;
}

const allAlgorithms = collectAlgorithms(sortingMod, searchLinearMod, treesMod, graphsMod);
const byId = new Map(allAlgorithms.map((a) => [a.id, a]));
const categories = [...new Set(allAlgorithms.map((a) => a.category))];
const registry = { all: allAlgorithms, byId, categories };

/* ===================================================================== */
/* Shared Playback Engine & Java Code Viewer                             */
/* ===================================================================== */

class Player {
  constructor() {
    this.steps = [];
    this.index = 0;
    this.playing = false;
    this.speed = 5;
    this.timer = null;
    this.onChange = null;
    this.onPlayState = null;
  }

  get total() { return this.steps.length; }
  get delay() { return Math.max(90, Math.round(1350 / this.speed)); }

  setSpeed(s) {
    this.speed = Math.max(1, Math.min(10, Number(s) || 5));
    if (this.playing) {
      clearInterval(this.timer);
      this.timer = setInterval(() => this.tick(), this.delay);
    }
  }

  setSteps(steps) {
    this.pause();
    this.steps = Array.isArray(steps) ? steps : [];
    this.index = 0;
    this.emit();
  }

  goTo(i) {
    if (!this.steps.length) return;
    this.index = Math.max(0, Math.min(this.steps.length - 1, i));
    this.emit();
  }

  tick() {
    if (this.index < this.steps.length - 1) {
      this.goTo(this.index + 1);
    } else {
      this.pause();
    }
  }

  play() {
    if (this.playing || !this.steps.length) return;
    if (this.index >= this.steps.length - 1) this.index = 0;
    this.playing = true;
    if (this.onPlayState) this.onPlayState(true);
    this.emit();
    this.timer = setInterval(() => this.tick(), this.delay);
  }

  pause() {
    if (!this.playing && !this.timer) return;
    this.playing = false;
    clearInterval(this.timer);
    this.timer = null;
    if (this.onPlayState) this.onPlayState(false);
  }

  toggle() { if (this.playing) this.pause(); else this.play(); }

  reset() {
    this.pause();
    this.goTo(0);
  }

  emit() {
    if (this.onChange) this.onChange(this.index, this.steps[this.index]);
  }
}

class CodeViewer {
  constructor(container) {
    this.container = container;
    this.lines = [];
    this.activeLine = null;
  }

  setCode(code) {
    this.lines = String(code || '').split('\n');
    this.activeLine = null;
    this.container.innerHTML = this.lines
      .map((line, idx) => `<div class="code-line" data-line="${idx + 1}"><span class="ln">${idx + 1}</span><span class="src">${esc(line) || ' '}</span></div>`)
      .join('');
  }

  setLine(lineNum) {
    if (this.activeLine) {
      const prev = this.container.querySelector(`[data-line="${this.activeLine}"]`);
      if (prev) prev.classList.remove('active');
    }
    this.activeLine = lineNum;
    if (!lineNum) return;
    const el = this.container.querySelector(`[data-line="${lineNum}"]`);
    if (el) {
      el.classList.add('active');
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }

  getLineText(lineNum) {
    if (!lineNum || lineNum < 1 || lineNum > this.lines.length) return '';
    return this.lines[lineNum - 1];
  }
}

function createRenderer(kind, container) {
  if (kind === 'tree') return new TreeRenderer(container);
  if (kind === 'graph') return new GraphRenderer(container);
  return new ArrayRenderer(container);
}

/* ===================================================================== */
/* API, Toast & Progress Store                                           */
/* ===================================================================== */

async function api(url, body) {
  const opts = body !== undefined
    ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }
    : { method: 'GET' };
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

function toast(msg, type = 'info') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

const STORAGE_KEY = 'algovista.progress.v1';
const progress = {
  get() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { topics: {}, solvedProblems: [], tutorQuestions: 0, activity: [] };
    } catch {
      return { topics: {}, solvedProblems: [], tutorQuestions: 0, activity: [] };
    }
  },
  save(data) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch {}
  },
  recordTopic(id, name, category) {
    const s = this.get();
    s.topics[id] = { name, category, at: Date.now() };
    this.save(s);
  },
  recordSolved(id, title) {
    const s = this.get();
    if (!s.solvedProblems.includes(id)) s.solvedProblems.push(id);
    this.save(s);
    this.recordActivity(`Solved practice problem: ${title}`);
  },
  recordTutorQuestion() {
    const s = this.get();
    s.tutorQuestions = (s.tutorQuestions || 0) + 1;
    this.save(s);
  },
  recordActivity(text) {
    const s = this.get();
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    s.activity = [{ text, time }, ...(s.activity || [])].slice(0, 20);
    this.save(s);
  },
  reset() {
    this.save({ topics: {}, solvedProblems: [], tutorQuestions: 0, activity: [] });
  }
};

/* ===================================================================== */
/* Module 1 – Interactive Visualizer Controller                          */
/* ===================================================================== */

function mountVisualizer(ctx) {
  const catSel = document.getElementById('viz-category');
  const algoSel = document.getElementById('viz-algorithm');
  const inputEl = document.getElementById('viz-input');
  const inputLabel = document.getElementById('viz-input-label');
  const extraWrap = document.getElementById('viz-extra-wrap');
  const extraEl = document.getElementById('viz-extra');
  const extraLabel = document.getElementById('viz-extra-label');
  const stageEl = document.getElementById('viz-stage');
  const playBtn = document.getElementById('btn-play');
  const progressEl = document.getElementById('viz-progress');
  const countEl = document.getElementById('viz-step-count');
  const speedEl = document.getElementById('viz-speed');
  const speedLabel = document.getElementById('viz-speed-label');
  const explainEl = document.getElementById('viz-explanation');
  const cmpEl = document.getElementById('stat-comparisons');
  const opsEl = document.getElementById('stat-operations');
  const stepEl = document.getElementById('stat-step');

  const player = new Player();
  const viewer = new CodeViewer(document.getElementById('viz-code'));
  let renderer = null;
  let currentAlgo = null;

  catSel.innerHTML = categories.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');

  function populateAlgorithms(category, selectId) {
    const list = allAlgorithms.filter((a) => a.category === category);
    algoSel.innerHTML = list.map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
    algoSel.value = selectId && list.some((a) => a.id === selectId) ? selectId : list[0].id;
  }

  function selectAlgorithm(id, autoRun = true) {
    const entry = byId.get(id) || allAlgorithms[0];
    if (!entry) return;
    currentAlgo = entry;
    catSel.value = entry.category;
    populateAlgorithms(entry.category, entry.id);

    document.getElementById('viz-title').textContent = entry.name;
    document.getElementById('viz-desc').textContent = entry.description;
    document.getElementById('badge-category').textContent = entry.category;
    document.getElementById('badge-time').textContent = `Time: ${entry.complexity.average}`;
    document.getElementById('badge-space').textContent = `Space: ${entry.complexity.space}`;

    inputLabel.textContent = entry.input.label;
    inputEl.placeholder = entry.input.placeholder || '';
    inputEl.value = entry.input.default;

    if (entry.extra) {
      extraWrap.hidden = false;
      extraLabel.textContent = entry.extra.label;
      extraEl.placeholder = entry.extra.placeholder || '';
      extraEl.value = entry.extra.default || '';
    } else {
      extraWrap.hidden = true;
      extraEl.value = '';
    }

    viewer.setCode(entry.java);
    if (autoRun) buildAndRun();
  }

  function buildAndRun() {
    if (!currentAlgo) return;
    let res;
    try {
      res = currentAlgo.build(inputEl.value, extraEl.value);
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    if (renderer && renderer.destroy) renderer.destroy();
    renderer = createRenderer(currentAlgo.kind, stageEl);
    if (currentAlgo.kind === 'graph' && res.graph) renderer.setGraph(res.graph);
    player.setSpeed(Number(speedEl.value));
    player.setSteps(res.steps);
    progress.recordTopic(currentAlgo.id, currentAlgo.name, currentAlgo.category);
    progress.recordActivity(`Visualized ${currentAlgo.name}`);
  }

  player.onChange = (i, step) => {
    if (!step) return;
    if (renderer && renderer.setSpeed) renderer.setSpeed(player.delay);
    if (renderer) renderer.render(step.state);
    viewer.setLine(step.line);
    explainEl.textContent = step.explanation;
    cmpEl.textContent = step.comparisons ?? 0;
    opsEl.textContent = step.operations ?? 0;
    stepEl.textContent = `${i + 1}/${player.total}`;
    progressEl.max = String(Math.max(0, player.total - 1));
    progressEl.value = String(i);
    countEl.textContent = `Step ${i + 1} / ${player.total}`;
  };

  player.onPlayState = (p) => { playBtn.textContent = p ? '⏸ Pause' : '▶ Play'; };

  catSel.addEventListener('change', () => {
    populateAlgorithms(catSel.value);
    selectAlgorithm(algoSel.value, true);
  });
  algoSel.addEventListener('change', () => selectAlgorithm(algoSel.value, true));
  document.getElementById('viz-apply').addEventListener('click', buildAndRun);
  inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') buildAndRun(); });
  extraEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') buildAndRun(); });
  document.getElementById('viz-random').addEventListener('click', () => {
    if (currentAlgo && currentAlgo.input.random) {
      inputEl.value = currentAlgo.input.random();
      buildAndRun();
    }
  });

  document.getElementById('btn-reset').addEventListener('click', () => player.reset());
  document.getElementById('btn-prev').addEventListener('click', () => { player.pause(); player.goTo(player.index - 1); });
  document.getElementById('btn-next').addEventListener('click', () => { player.pause(); player.goTo(player.index + 1); });
  playBtn.addEventListener('click', () => player.toggle());
  progressEl.addEventListener('input', () => { player.pause(); player.goTo(Number(progressEl.value)); });
  speedEl.addEventListener('input', () => {
    player.setSpeed(Number(speedEl.value));
    speedLabel.textContent = `${speedEl.value}×`;
  });

  document.getElementById('viz-ask-tutor').addEventListener('click', () => ctx.tutor.ask('Explain this step and the highlighted Java line'));
  document.getElementById('viz-copy-code').addEventListener('click', () => {
    if (currentAlgo && navigator.clipboard) {
      navigator.clipboard.writeText(currentAlgo.java).then(() => toast('Java code copied', 'success'));
    }
  });

  function tutorContext() {
    if (!currentAlgo || !player.steps.length) return { view: 'Visualizer', topic: 'DSA Visualizer' };
    const i = player.index;
    const step = player.steps[i];
    return {
      view: 'Visualizer',
      topic: currentAlgo.name,
      stepIndex: i,
      totalSteps: player.total,
      explanation: step.explanation,
      codeLine: step.line,
      codeText: viewer.getLineText(step.line),
      comparisons: step.comparisons,
      operations: step.operations,
      timeComplexity: currentAlgo.complexity.average,
      spaceComplexity: currentAlgo.complexity.space,
      dataSnapshot: `Input: ${inputEl.value}${extraEl.value ? ` | Extra: ${extraEl.value}` : ''}`
    };
  }

  return {
    show(param) {
      ctx.setTutorContext(tutorContext);
      if (param && byId.has(param)) selectAlgorithm(param, true);
      else if (!currentAlgo) selectAlgorithm('bubble', true);
    },
    hide() { player.pause(); },
    player
  };
}

/* ===================================================================== */
/* Bootstrap & Router                                                    */
/* ===================================================================== */

const views = {
  dashboard: document.getElementById('view-dashboard'),
  roadmap: document.getElementById('view-roadmap'),
  visualizer: document.getElementById('view-visualizer'),
  compare: document.getElementById('view-compare'),
  generator: document.getElementById('view-generator'),
  practice: document.getElementById('view-practice')
};

const TITLES = {
  dashboard: 'Dashboard',
  roadmap: 'Roadmap',
  visualizer: 'Visualizer',
  compare: 'Side-by-Side Comparison',
  generator: 'AI Topic Generator',
  practice: 'Practice Arena'
};

let activeTutorContextFn = () => ({ view: 'Dashboard', topic: 'AlgoVista' });

const ctx = {
  views,
  registry,
  Player,
  CodeViewer,
  createRenderer,
  api,
  toast,
  progress,
  health: { ai: false },
  getTutorContext: () => activeTutorContextFn(),
  setTutorContext: (fn) => { activeTutorContextFn = fn; },
  tutor: null
};

ctx.tutor = mountAiTutor(ctx);

const controllers = {
  dashboard: mountDashboard(ctx),
  roadmap: mountRoadmap(ctx),
  visualizer: mountVisualizer(ctx),
  compare: mountComparison(ctx),
  generator: mountTopicGenerator(ctx),
  practice: mountPracticeArena(ctx)
};

let activeView = null;

function route() {
  const raw = (location.hash || '#dashboard').replace(/^#/, '');
  const [nameRaw, ...rest] = raw.split('/');
  const name = views[nameRaw] ? nameRaw : 'dashboard';
  const param = rest.join('/');

  if (activeView && activeView !== name && controllers[activeView]) {
    controllers[activeView].hide();
  }
  Object.entries(views).forEach(([k, el]) => { el.hidden = k !== name; });
  document.querySelectorAll('.nav-item').forEach((a) => {
    a.classList.toggle('active', a.dataset.view === name);
  });
  document.getElementById('topbar-title').textContent = TITLES[name] || 'AlgoVista';
  activeView = name;
  controllers[name].show(param);

  // Close mobile sidebar if open
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('scrim').classList.remove('show');
}

window.addEventListener('hashchange', route);

// Theme toggle
document.getElementById('theme-toggle').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('algovista.theme', next); } catch {}
});

// Mobile menu drawer
document.getElementById('menu-toggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
  document.getElementById('scrim').classList.toggle('show');
});
document.getElementById('scrim').addEventListener('click', () => {
  document.getElementById('sidebar').classList.remove('open');
  document.getElementById('scrim').classList.remove('show');
});

// Keyboard shortcuts in Visualizer
document.addEventListener('keydown', (e) => {
  if (activeView !== 'visualizer') return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) return;
  const p = controllers.visualizer.player;
  if (e.code === 'Space') { e.preventDefault(); p.toggle(); }
  else if (e.key === 'ArrowRight') { p.pause(); p.goTo(p.index + 1); }
  else if (e.key === 'ArrowLeft') { p.pause(); p.goTo(p.index - 1); }
  else if (e.key === 'r' || e.key === 'R') { p.reset(); }
});

// Check backend health badge
api('/api/health')
  .then((h) => {
    ctx.health = h;
    const badge = document.getElementById('ai-status');
    badge.textContent = h.ai ? '● AI Live (Claude)' : '● Offline Demo Mode';
    badge.classList.toggle('live', Boolean(h.ai));
    badge.classList.toggle('mock', !h.ai);
    if (ctx.tutor && ctx.tutor.refreshMode) ctx.tutor.refreshMode();
  })
  .catch(() => {
    const badge = document.getElementById('ai-status');
    badge.textContent = '● Server Offline';
    badge.classList.remove('live');
    badge.classList.add('mock');
  });

route();