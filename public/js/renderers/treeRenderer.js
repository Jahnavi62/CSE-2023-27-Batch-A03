/**
 * TreeRenderer – SVG renderer with animated node movement (rotations, splits).
 *
 * Binary tree state:
 * {
 *   tree:      node | null          node = { id?, label, color?: 'red'|'black'|'default', meta?, left?, right? }
 *   highlight: string[]             node ids (or labels when no id) drawn with the primary glow
 *   marked:    string[]             nodes drawn with a red outline (e.g. the unbalanced node)
 *   visited:   string[]             nodes drawn green (traversals)
 *   path:      string[]             consecutive ids whose connecting edges are highlighted
 *   strip:     { label, values:[], highlight?:number[], done?:number[], note? }   row below the tree
 *   caption:   string
 * }
 *
 * B-Tree state (multi-key nodes):
 * {
 *   btree:     bnode | null         bnode = { id, keys:[..], children?:[bnode], state?: 'hl'|'mk'|'vis', hlKeys?:[..] }
 *   highlight / marked / visited / strip / caption as above (matched against bnode.id)
 * }
 *
 * Node keys are `node.id` when present, otherwise `String(node.label)`. A node keeps its key across
 * steps, so the renderer glides it from its old position to its new one (rotations look smooth).
 */

const NODE_H = 34;
const DY = 76;
const KEY_W = 34;
const B_GAP = 18;
const PAD = 24;

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);
const nodeWidth = (label) => Math.max(40, String(label).length * 9 + 18);
const rawKey = (node) => String(node.id != null ? node.id : node.label);

function layoutBinary(root) {
  const out = { kind: 'binary', nodes: [], edges: [], width: 0, height: 0 };
  if (!root) return out;

  let maxW = 40;
  (function measure(n) {
    if (!n) return;
    maxW = Math.max(maxW, nodeWidth(n.label));
    measure(n.left);
    measure(n.right);
  })(root);
  const slot = maxW + 14;

  let counter = 0;
  let maxDepth = 0;
  const seen = new Map();

  function walk(n, depth) {
    if (!n) return null;
    const left = walk(n.left, depth + 1);
    const raw = rawKey(n);
    const dup = seen.get(raw) || 0;
    seen.set(raw, dup + 1);
    const me = {
      key: dup ? `${raw}#${dup}` : raw,
      raw,
      label: String(n.label),
      meta: n.meta != null ? String(n.meta) : '',
      color: n.color || 'default',
      x: counter * slot + slot / 2,
      y: depth * DY + NODE_H / 2 + 14,
      w: nodeWidth(n.label),
      h: NODE_H
    };
    counter += 1;
    maxDepth = Math.max(maxDepth, depth);
    out.nodes.push(me);
    const right = walk(n.right, depth + 1);
    if (left) out.edges.push({ from: me.key, to: left.key });
    if (right) out.edges.push({ from: me.key, to: right.key });
    return me;
  }

  walk(root, 0);
  out.width = counter * slot;
  out.height = (maxDepth + 1) * DY;
  return out;
}

function layoutBTree(root) {
  const out = { kind: 'btree', nodes: [], edges: [], width: 0, height: 0 };
  if (!root) return out;
  let maxDepth = 0;
  let auto = 0;

  const measure = (n) => {
    const kids = (n.children || []).map(measure);
    const own = Math.max((n.keys || []).length * KEY_W + 10, 46);
    const kidsW = kids.reduce((a, k) => a + k.tw, 0) + B_GAP * Math.max(0, kids.length - 1);
    return { n, kids, own, kidsW, tw: Math.max(own, kidsW) };
  };

  const place = (m, left, depth) => {
    const cx = left + m.tw / 2;
    let kx = left + (m.tw - m.kidsW) / 2;
    const kidNodes = m.kids.map((k) => {
      const placed = place(k, kx, depth + 1);
      kx += k.tw + B_GAP;
      return placed;
    });
    maxDepth = Math.max(maxDepth, depth);
    const key = m.n.id != null ? String(m.n.id) : `b${auto++}`;
    const me = {
      key,
      raw: key,
      keys: (m.n.keys || []).map(String),
      x: cx,
      y: depth * DY + NODE_H / 2 + 14,
      w: m.own,
      h: NODE_H,
      flag: m.n.state || '',
      hlKeys: new Set((m.n.hlKeys || []).map(String))
    };
    out.nodes.push(me);
    kidNodes.forEach((k, i) => out.edges.push({ from: me.key, to: k.key, i }));
    return me;
  };

  const m = measure(root);
  place(m, 0, 0);
  out.width = m.tw;
  out.height = (maxDepth + 1) * DY;
  return out;
}

export class TreeRenderer {
  constructor(container) {
    this.container = container;
    this.container.innerHTML = '';
    this.root = document.createElement('div');
    this.root.className = 'tree-root';
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'tree-svg');
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMin meet');
    this.stripEl = document.createElement('div');
    this.stripEl.className = 'tree-strip';
    this.capEl = document.createElement('div');
    this.capEl.className = 'tree-caption';
    this.root.append(this.svg, this.stripEl, this.capEl);
    this.container.appendChild(this.root);

    this.pos = new Map();
    this.model = null;
    this.raf = null;
    this.duration = 450;
    this.hl = new Set();
    this.mk = new Set();
    this.vis = new Set();
    this.pathEdges = new Set();
    this.viewW = 520;
  }

  /** Called by the player with the current delay between steps (ms). */
  setSpeed(delayMs) {
    this.duration = Math.max(0, Math.min(500, Math.round(delayMs * 0.7)));
  }

  destroy() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.container.innerHTML = '';
  }

  render(state) {
    const s = state || {};
    if (this.raf) {
      cancelAnimationFrame(this.raf);
      this.raf = null;
      // Interrupted mid-glide: continue from where the nodes currently are.
      if (this.model) this.pos = new Map(this.model.nodes.map((n) => [n.key, { x: n.cx, y: n.cy }]));
    }

    const model = s.btree !== undefined && s.btree !== null && !s.tree ? layoutBTree(s.btree) : layoutBinary(s.tree);
    const W = Math.max(model.width + PAD * 2, 520);
    const H = Math.max(model.height + 26, 110);
    const offset = (W - model.width) / 2;
    model.nodes.forEach((n) => { n.x += offset; });
    this.viewW = W;
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    const cw = this.container.clientWidth || 720;
    this.svg.style.height = `${Math.ceil(H * Math.min(1, cw / W))}px`;

    this.hl = new Set((s.highlight || []).map(String));
    this.mk = new Set((s.marked || []).map(String));
    this.vis = new Set((s.visited || []).map(String));
    this.pathEdges = new Set();
    const path = (s.path || []).map(String);
    for (let i = 0; i + 1 < path.length; i += 1) this.pathEdges.add(`${path[i]}>${path[i + 1]}`);

    this.renderStrip(s.strip);
    this.capEl.textContent = s.caption || '';

    this.model = model;
    model.nodes.forEach((n) => {
      const p = this.pos.get(n.key);
      n.fx = p ? p.x : n.x;
      n.fy = p ? p.y : n.y;
      n.cx = n.fx;
      n.cy = n.fy;
    });

    const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const dur = reduced ? 0 : this.duration;
    const start = performance.now();
    const frame = (now) => {
      const t = dur === 0 ? 1 : Math.min(1, (now - start) / dur);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      model.nodes.forEach((n) => {
        n.cx = n.fx + (n.x - n.fx) * e;
        n.cy = n.fy + (n.y - n.fy) * e;
      });
      this.draw(model);
      if (t < 1) {
        this.raf = requestAnimationFrame(frame);
      } else {
        this.raf = null;
        this.pos = new Map(model.nodes.map((n) => [n.key, { x: n.x, y: n.y }]));
      }
    };
    frame(start);
  }

  renderStrip(strip) {
    if (!strip || !Array.isArray(strip.values)) {
      this.stripEl.innerHTML = '';
      return;
    }
    const hl = new Set(strip.highlight || []);
    const done = new Set(strip.done || []);
    const cells = strip.values.length
      ? strip.values.map((v, i) => `<span class="strip-cell${hl.has(i) ? ' hl' : ''}${done.has(i) ? ' done' : ''}">${esc(v)}</span>`).join('')
      : '<span class="strip-note">(empty)</span>';
    this.stripEl.innerHTML = `<span class="strip-label">${esc(strip.label || '')}</span>${cells}${strip.note ? `<span class="strip-note">${esc(strip.note)}</span>` : ''}`;
  }

  draw(model) {
    const byKey = new Map(model.nodes.map((n) => [n.key, n]));
    let out = '';

    if (model.nodes.length === 0) {
      this.svg.innerHTML = `<text class="tree-empty" x="${this.viewW / 2}" y="60">Empty tree – nothing inserted yet</text>`;
      return;
    }

    model.edges.forEach((e) => {
      const a = byKey.get(e.from);
      const b = byKey.get(e.to);
      if (!a || !b) return;
      let x1 = a.cx;
      if (model.kind === 'btree') {
        x1 = a.cx - a.w / 2 + 5 + e.i * KEY_W;
        x1 = Math.min(Math.max(x1, a.cx - a.w / 2 + 2), a.cx + a.w / 2 - 2);
      }
      const hlEdge = this.pathEdges.has(`${a.raw}>${b.raw}`);
      out += `<line class="t-edge${hlEdge ? ' hl' : ''}" x1="${x1.toFixed(1)}" y1="${(a.cy + a.h / 2).toFixed(1)}" x2="${b.cx.toFixed(1)}" y2="${(b.cy - b.h / 2).toFixed(1)}"/>`;
    });

    model.nodes.forEach((n) => {
      let cls = 't-node';
      if (model.kind === 'binary' && n.color && n.color !== 'default') cls += ` ${n.color}`;
      if (this.hl.has(n.raw) || n.flag === 'hl') cls += ' hl';
      if (this.mk.has(n.raw) || n.flag === 'mk') cls += ' mk';
      if (this.vis.has(n.raw) || n.flag === 'vis') cls += ' vis';
      const tx = `translate(${n.cx.toFixed(1)},${n.cy.toFixed(1)})`;

      if (model.kind === 'btree') {
        let g = `<g class="${cls}" transform="${tx}"><rect class="t-box" x="${-n.w / 2}" y="${-n.h / 2}" width="${n.w}" height="${n.h}" rx="8"/>`;
        n.keys.forEach((k, i) => {
          const x = -n.w / 2 + 5 + i * KEY_W;
          g += `<rect class="t-keycell${n.hlKeys.has(k) ? ' t-key-hl' : ''}" x="${x}" y="${-n.h / 2 + 4}" width="${KEY_W}" height="${n.h - 8}" rx="4"/>`;
          g += `<text class="t-label" x="${x + KEY_W / 2}" y="1">${esc(k)}</text>`;
        });
        out += `${g}</g>`;
      } else {
        out += `<g class="${cls}" transform="${tx}"><rect class="t-box" x="${-n.w / 2}" y="${-n.h / 2}" width="${n.w}" height="${n.h}" rx="${n.w > 46 ? 10 : 17}"/>`
          + `<text class="t-label" x="0" y="1">${esc(n.label)}</text>`
          + (n.meta ? `<text class="t-meta" x="${n.w / 2 + 2}" y="${-n.h / 2 + 7}">${esc(n.meta)}</text>` : '')
          + '</g>';
      }
    });

    this.svg.innerHTML = out;
  }
}
