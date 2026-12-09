/**
 * GraphRenderer – SVG node / weighted-edge visualizer.
 *
 * Graph definition (set once with setGraph, or passed as state.graph):
 *   { nodes: [{ id, x, y }],            x, y are percentages 0..100 of the drawing area
 *     edges: [{ from, to, weight? }],
 *     directed?: boolean }
 *
 * State:
 * {
 *   current:     id | null             node being processed (primary glow)
 *   queued:      id[]                  discovered but not yet processed (amber)
 *   visited:     id[]                  processed (green outline)
 *   done:        id[]                  finalized (solid green, e.g. Dijkstra settled nodes)
 *   activeEdges: [from, to][]          edges being examined (amber)
 *   treeEdges:   [from, to][]          edges kept in the traversal / shortest-path tree (green)
 *   labels:      { id: text }          small text under a node (e.g. distance)
 *   structure:   { title, items:[], highlight?:number[], note? }   queue / stack / PQ strip
 *   caption:     string
 * }
 */

const W = 640;
const H = 380;
const PX = 36;
const PY = 30;
const R = 21;

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

export class GraphRenderer {
  constructor(container) {
    this.container = container;
    this.container.innerHTML = '';
    this.root = document.createElement('div');
    this.root.className = 'graph-root';
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.svg.setAttribute('class', 'graph-svg');
    this.svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    this.svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    this.stripEl = document.createElement('div');
    this.stripEl.className = 'graph-strip';
    this.capEl = document.createElement('div');
    this.capEl.className = 'graph-caption';
    this.root.append(this.svg, this.stripEl, this.capEl);
    this.container.appendChild(this.root);
    this.graph = { nodes: [], edges: [], directed: false };
  }

  setSpeed() {}

  destroy() {
    this.container.innerHTML = '';
  }

  setGraph(graph) {
    this.graph = {
      nodes: (graph && graph.nodes) || [],
      edges: (graph && graph.edges) || [],
      directed: Boolean(graph && graph.directed)
    };
  }

  render(state) {
    const s = state || {};
    if (s.graph) this.setGraph(s.graph);
    const g = this.graph;
    const directed = g.directed;

    const pos = new Map();
    g.nodes.forEach((n) => {
      pos.set(String(n.id), {
        x: PX + (Number(n.x) / 100) * (W - 2 * PX),
        y: PY + (Number(n.y) / 100) * (H - 2 * PY)
      });
    });

    const edgeKey = (a, b) => (directed ? `${a}>${b}` : [String(a), String(b)].sort().join('|'));
    const active = new Set((s.activeEdges || []).map((p) => edgeKey(p[0], p[1])));
    const tree = new Set((s.treeEdges || []).map((p) => edgeKey(p[0], p[1])));
    const queued = new Set((s.queued || []).map(String));
    const visited = new Set((s.visited || []).map(String));
    const done = new Set((s.done || []).map(String));
    const current = s.current != null ? String(s.current) : null;
    const labels = s.labels || {};

    let out = '';
    if (directed) {
      out += '<defs><marker id="g-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path class="g-arrow" d="M0 0L10 5L0 10z"/></marker></defs>';
    }

    g.edges.forEach((e) => {
      const a = pos.get(String(e.from));
      const b = pos.get(String(e.to));
      if (!a || !b) return;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len;
      const uy = dy / len;
      const x1 = a.x + ux * R;
      const y1 = a.y + uy * R;
      const x2 = b.x - ux * (R + (directed ? 3 : 0));
      const y2 = b.y - uy * (R + (directed ? 3 : 0));
      const k = edgeKey(e.from, e.to);
      let cls = 'g-edge';
      if (tree.has(k)) cls += ' tree';
      if (active.has(k)) cls += ' active';
      out += `<line class="${cls}" x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"${directed ? ' marker-end="url(#g-arrow)"' : ''}/>`;
      if (e.weight != null) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const label = esc(e.weight);
        const bw = String(e.weight).length * 8 + 10;
        out += `<rect class="g-weight-bg" x="${(mx - bw / 2).toFixed(1)}" y="${(my - 10).toFixed(1)}" width="${bw}" height="20" rx="6"/>`
          + `<text class="g-weight" x="${mx.toFixed(1)}" y="${(my + 1).toFixed(1)}">${label}</text>`;
      }
    });

    g.nodes.forEach((n) => {
      const id = String(n.id);
      const p = pos.get(id);
      let cls = 'g-node';
      if (queued.has(id)) cls += ' queued';
      if (visited.has(id)) cls += ' visited';
      if (done.has(id)) cls += ' done';
      if (current === id) cls += ' current';
      out += `<g class="${cls}" transform="translate(${p.x.toFixed(1)},${p.y.toFixed(1)})"><circle r="${R}"/><text class="g-id" x="0" y="1">${esc(id)}</text>`
        + (labels[id] != null && labels[id] !== '' ? `<text class="g-label" x="0" y="${R + 15}">${esc(labels[id])}</text>` : '')
        + '</g>';
    });

    this.svg.innerHTML = out;
    this.renderStrip(s.structure);
    this.capEl.textContent = s.caption || '';
  }

  renderStrip(structure) {
    if (!structure || !Array.isArray(structure.items)) {
      this.stripEl.innerHTML = '';
      return;
    }
    const hl = new Set(structure.highlight || []);
    const cells = structure.items.length
      ? structure.items.map((v, i) => `<span class="strip-cell${hl.has(i) ? ' hl' : ''}">${esc(v)}</span>`).join('')
      : '<span class="strip-note">(empty)</span>';
    this.stripEl.innerHTML = `<span class="strip-label">${esc(structure.title || '')}</span>${cells}${structure.note ? `<span class="strip-note">${esc(structure.note)}</span>` : ''}`;
  }
}
