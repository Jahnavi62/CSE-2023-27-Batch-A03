/**
 * Module 4 – Dynamic AI Topic Generator.
 *
 * SAFETY MODEL: the AI never returns code that we run. /api/generate-topic returns DATA that follows a strict
 * JSON schema (explanation, Java source shown as text, and step-by-step visual states). validateTopic() below
 * re-validates that data on the client (types, sizes, ranges, references) before the universal renderers draw it.
 * Nothing is ever eval()'d and every string is HTML-escaped when displayed.
 *
 * Pre-built presets (Red-Black Tree, Segment Tree) are generated locally by real simulations and pass through
 * the very same validator, so they work instantly and offline.
 *
 * mount(ctx) -> { show(param), hide() }
 */

import { compileJava, parseNumbers } from '../algorithms/sorting.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

/* ===================================================================== */
/* Schema validator (mirrors the server-side one)                        */
/* ===================================================================== */

const LIMITS = { steps: 200, arrayCells: 30, treeNodes: 63, treeDepth: 7, graphNodes: 12, graphEdges: 30, code: 12000 };

const cleanText = (v, max) => (typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\u0000/g, '').trim().slice(0, max) : '');
function reqText(v, max, field) {
  const s = cleanText(v, max);
  if (!s) throw new Error(`${field} must be a non-empty string`);
  return s;
}
function reqInt(v, min, max, field) {
  if (!Number.isInteger(v) || v < min || v > max) throw new Error(`${field} must be an integer in ${min}..${max}`);
  return v;
}
function intList(v, min, max, maxLen, field) {
  if (v == null) return [];
  if (!Array.isArray(v) || v.length > maxLen) throw new Error(`${field} must be an array of at most ${maxLen} integers`);
  return v.map((x, i) => reqInt(x, min, max, `${field}[${i}]`));
}
const labelList = (v, max = 40) => (Array.isArray(v) ? v.slice(0, 40).map((x) => cleanText(String(x), 24)).filter(Boolean).slice(0, max) : []);

function validateArrayState(s, field) {
  if (!s || typeof s !== 'object') throw new Error(`${field} must be an object`);
  if (!Array.isArray(s.values) || s.values.length < 1 || s.values.length > LIMITS.arrayCells) throw new Error(`${field}.values must have 1..${LIMITS.arrayCells} items`);
  const n = s.values.length;
  const out = {
    mode: 'cells',
    values: s.values.map((v, i) => {
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string') return cleanText(v, 12);
      throw new Error(`${field}.values[${i}] must be a number or short string`);
    })
  };
  if (s.labels != null) {
    if (!Array.isArray(s.labels) || s.labels.length !== n) throw new Error(`${field}.labels must match values length`);
    out.labels = s.labels.map((l) => cleanText(String(l), 12));
  }
  if (s.pointers != null) {
    if (typeof s.pointers !== 'object' || Array.isArray(s.pointers)) throw new Error(`${field}.pointers must be an object`);
    const keys = Object.keys(s.pointers);
    if (keys.length > 6) throw new Error(`${field}.pointers allows at most 6 pointers`);
    out.pointers = {};
    keys.forEach((k) => { out.pointers[cleanText(k, 8) || 'p'] = reqInt(s.pointers[k], -1, n - 1, `${field}.pointers.${k}`); });
  }
  out.highlight = intList(s.highlight, 0, n - 1, n, `${field}.highlight`);
  out.done = intList(s.done, 0, n - 1, n, `${field}.done`);
  out.compare = intList(s.compare, 0, n - 1, n, `${field}.compare`);
  out.caption = cleanText(s.caption, 200);
  return out;
}

function validateTreeNode(node, depth, counter, field) {
  if (node == null) return null;
  if (typeof node !== 'object' || Array.isArray(node)) throw new Error(`${field} must be an object or null`);
  if (depth > LIMITS.treeDepth) throw new Error('tree is too deep');
  counter.n += 1;
  if (counter.n > LIMITS.treeNodes) throw new Error('tree has too many nodes');
  const out = { label: reqText(String(node.label == null ? '' : node.label), 24, `${field}.label`) };
  if (node.id != null && cleanText(String(node.id), 24)) out.id = cleanText(String(node.id), 24);
  out.color = ['red', 'black', 'default'].includes(node.color) ? node.color : 'default';
  const meta = cleanText(node.meta == null ? '' : String(node.meta), 20);
  if (meta) out.meta = meta;
  out.left = validateTreeNode(node.left, depth + 1, counter, `${field}.left`);
  out.right = validateTreeNode(node.right, depth + 1, counter, `${field}.right`);
  return out;
}

function validateTreeState(s, field) {
  if (!s || typeof s !== 'object') throw new Error(`${field} must be an object`);
  return {
    tree: validateTreeNode(s.tree, 1, { n: 0 }, `${field}.tree`),
    highlight: labelList(s.highlight),
    marked: labelList(s.marked),
    visited: labelList(s.visited),
    caption: cleanText(s.caption, 200)
  };
}

function validateGraphDef(g) {
  if (!g || typeof g !== 'object') throw new Error('visual.graph is required for graph topics');
  if (!Array.isArray(g.nodes) || g.nodes.length < 2 || g.nodes.length > LIMITS.graphNodes) throw new Error(`visual.graph.nodes must have 2..${LIMITS.graphNodes} items`);
  const ids = new Set();
  const nodes = g.nodes.map((n, i) => {
    const id = reqText(String(n && n.id != null ? n.id : ''), 8, `graph.nodes[${i}].id`);
    if (ids.has(id)) throw new Error(`duplicate graph node id ${id}`);
    ids.add(id);
    const x = Number(n.x);
    const y = Number(n.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) throw new Error(`graph.nodes[${i}] x/y must be percentages 0..100`);
    return { id, x, y };
  });
  if (!Array.isArray(g.edges) || g.edges.length > LIMITS.graphEdges) throw new Error(`visual.graph.edges must be an array of at most ${LIMITS.graphEdges}`);
  const edges = g.edges.map((e, i) => {
    const from = String(e && e.from != null ? e.from : '');
    const to = String(e && e.to != null ? e.to : '');
    if (!ids.has(from) || !ids.has(to)) throw new Error(`graph.edges[${i}] references an unknown node`);
    const edge = { from, to };
    if (e.weight != null) {
      const w = Number(e.weight);
      if (!Number.isFinite(w)) throw new Error(`graph.edges[${i}].weight must be a number`);
      edge.weight = w;
    }
    return edge;
  });
  return { nodes, edges, directed: Boolean(g.directed) };
}

function validateGraphState(s, ids, field) {
  if (!s || typeof s !== 'object') throw new Error(`${field} must be an object`);
  const idList = (arr) => (Array.isArray(arr) ? arr.map(String).filter((x) => ids.has(x)).slice(0, LIMITS.graphNodes) : []);
  const out = { visited: idList(s.visited), current: s.current != null && ids.has(String(s.current)) ? String(s.current) : null, caption: cleanText(s.caption, 200) };
  out.activeEdges = (Array.isArray(s.activeEdges) ? s.activeEdges : [])
    .slice(0, LIMITS.graphEdges)
    .filter((p) => Array.isArray(p) && p.length === 2 && ids.has(String(p[0])) && ids.has(String(p[1])))
    .map((p) => [String(p[0]), String(p[1])]);
  out.labels = {};
  if (s.labels && typeof s.labels === 'object' && !Array.isArray(s.labels)) {
    Object.keys(s.labels).slice(0, LIMITS.graphNodes).forEach((k) => { if (ids.has(k)) out.labels[k] = cleanText(String(s.labels[k]), 12); });
  }
  return out;
}

export function validateTopic(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('topic must be a JSON object');
  const out = {
    title: reqText(raw.title, 80, 'title'),
    category: cleanText(raw.category, 40) || 'Advanced',
    overview: reqText(raw.overview, 2000, 'overview'),
    keyPoints: (Array.isArray(raw.keyPoints) ? raw.keyPoints : []).slice(0, 8).map((k) => cleanText(String(k), 200)).filter(Boolean),
    complexity: {
      time: cleanText(raw.complexity && raw.complexity.time, 80) || 'See overview',
      space: cleanText(raw.complexity && raw.complexity.space, 80) || 'See overview'
    }
  };
  if (typeof raw.javaCode !== 'string' || !raw.javaCode.trim()) throw new Error('javaCode must be a non-empty string');
  out.javaCode = raw.javaCode.replace(/\r\n/g, '\n').replace(/\u0000/g, '').slice(0, LIMITS.code);
  const lineCount = out.javaCode.split('\n').length;

  const v = raw.visual;
  if (!v || typeof v !== 'object') throw new Error('visual is required');
  if (!['array', 'tree', 'graph'].includes(v.type)) throw new Error('visual.type must be "array", "tree" or "graph"');
  if (!Array.isArray(v.steps) || v.steps.length < 1 || v.steps.length > LIMITS.steps) throw new Error(`visual.steps must have 1..${LIMITS.steps} items`);
  out.visual = { type: v.type };
  let ids = null;
  if (v.type === 'graph') {
    out.visual.graph = validateGraphDef(v.graph);
    ids = new Set(out.visual.graph.nodes.map((n) => n.id));
  }
  out.visual.steps = v.steps.map((step, i) => {
    const f = `steps[${i}]`;
    if (!step || typeof step !== 'object') throw new Error(`${f} must be an object`);
    const base = { explanation: reqText(step.explanation, 400, `${f}.explanation`), codeLine: reqInt(step.codeLine, 1, lineCount, `${f}.codeLine`) };
    if (v.type === 'array') base.state = validateArrayState(step.state, `${f}.state`);
    else if (v.type === 'tree') base.state = validateTreeState(step.state, `${f}.state`);
    else base.state = validateGraphState(step.state, ids, `${f}.state`);
    return base;
  });
  return out;
}

/* ===================================================================== */
/* Preset 1: Red-Black Tree (real insertion simulation)                  */
/* ===================================================================== */

const RB_JAVA = compileJava(String.raw`
class RBNode {
    int key;
    boolean red = true;
    RBNode left, right, parent;
    RBNode(int key) { this.key = key; }
}

class RedBlackTree { /*@intro*/
    RBNode root;

    void insert(int key) {
        RBNode node = new RBNode(key); /*@create*/
        bstInsert(node);
        fixInsert(node);
    }

    void bstInsert(RBNode node) {
        RBNode parent = null, curr = root;
        while (curr != null) {
            parent = curr;
            curr = node.key < curr.key ? curr.left : curr.right; /*@descend*/
        }
        node.parent = parent;
        if (parent == null) root = node;
        else if (node.key < parent.key) parent.left = node;
        else parent.right = node; /*@attach*/
    }

    void fixInsert(RBNode z) {
        while (z != root && z.parent.red) { /*@while*/
            RBNode parent = z.parent, grand = parent.parent;
            RBNode uncle = (parent == grand.left) ? grand.right : grand.left; /*@uncle*/
            if (uncle != null && uncle.red) { /*@case1*/
                parent.red = false;
                uncle.red = false; /*@recolor1*/
                grand.red = true;
                z = grand; /*@moveUp*/
            } else {
                if (parent == grand.left) { /*@sideL*/
                    if (z == parent.right) { /*@triL*/
                        rotateLeft(parent); /*@rotL1*/
                        z = parent;
                        parent = z.parent;
                    }
                    parent.red = false; /*@recolorL*/
                    grand.red = true;
                    rotateRight(grand); /*@rotR1*/
                } else {
                    if (z == parent.left) { /*@triR*/
                        rotateRight(parent); /*@rotR2*/
                        z = parent;
                        parent = z.parent;
                    }
                    parent.red = false; /*@recolorR*/
                    grand.red = true;
                    rotateLeft(grand); /*@rotL2*/
                }
                break; /*@break*/
            }
        }
        root.red = false; /*@rootBlack*/
    }

    void rotateLeft(RBNode x) {
        RBNode y = x.right;
        x.right = y.left;
        if (y.left != null) y.left.parent = x;
        y.parent = x.parent;
        if (x.parent == null) root = y;
        else if (x == x.parent.left) x.parent.left = y;
        else x.parent.right = y;
        y.left = x;
        x.parent = y;
    }

    void rotateRight(RBNode y) {
        RBNode x = y.left;
        y.left = x.right;
        if (x.right != null) x.right.parent = y;
        x.parent = y.parent;
        if (y.parent == null) root = x;
        else if (y == y.parent.left) y.parent.left = x;
        else y.parent.right = x;
        x.right = y;
        y.parent = x;
    }
}
`);

const RB_CAPTION = 'Rules: the root is black · a red node never has a red child · every path from the root to a missing child has the same number of black nodes.';

export function buildRedBlackTopic(keys) {
  const { code, L } = RB_JAVA;
  const steps = [];
  let root = null;
  const kk = (n) => String(n.key);
  const toTree = (n) => (n ? { label: String(n.key), color: n.red ? 'red' : 'black', left: toTree(n.left), right: toTree(n.right) } : null);
  const add = (line, explanation, o = {}) => steps.push({ explanation, codeLine: line, state: Object.assign({ tree: toTree(root), highlight: [], caption: RB_CAPTION }, o) });
  const find = (key) => { let c = root; while (c && c.key !== key) c = key < c.key ? c.left : c.right; return c; };

  function rotL(x) {
    const y = x.right;
    x.right = y.left;
    if (y.left) y.left.parent = x;
    y.parent = x.parent;
    if (!x.parent) root = y; else if (x === x.parent.left) x.parent.left = y; else x.parent.right = y;
    y.left = x;
    x.parent = y;
  }
  function rotR(y) {
    const x = y.left;
    y.left = x.right;
    if (x.right) x.right.parent = y;
    x.parent = y.parent;
    if (!y.parent) root = x; else if (y === y.parent.left) y.parent.left = x; else y.parent.right = x;
    x.right = y;
    y.parent = x;
  }

  add(L.intro, 'A Red-Black Tree is a self-balancing BST. Every node is red or black, and a few simple colour rules guarantee that the longest path is at most twice the shortest, so search, insert and delete stay O(log n). Instead of strict height checks (like AVL) it fixes violations with cheap recolourings and at most two rotations.');

  keys.forEach((key) => {
    if (find(key)) {
      add(L.create, `${key} is already in the tree, so it is skipped.`, { highlight: [String(key)] });
      return;
    }
    add(L.create, `insert(${key}): create a new node. New nodes are always RED, because adding a red node never changes the number of black nodes on any path.`);
    const z = { key, red: true, left: null, right: null, parent: null };
    let parent = null;
    let curr = root;
    while (curr) {
      parent = curr;
      const goLeft = key < curr.key;
      add(L.descend, `${key} ${goLeft ? '<' : '>'} ${curr.key}, so go ${goLeft ? 'left' : 'right'}.`, { highlight: [kk(curr)] });
      curr = goLeft ? curr.left : curr.right;
    }
    z.parent = parent;
    if (!parent) root = z; else if (key < parent.key) parent.left = z; else parent.right = z;
    add(L.attach, parent ? `Attach ${key} as the ${key < parent.key ? 'left' : 'right'} child of ${parent.key}.` : `The tree was empty, so ${key} becomes the root.`, { highlight: [kk(z)] });

    let n = z;
    while (n !== root && n.parent.red) {
      const p = n.parent;
      const g = p.parent;
      add(L.while, `Problem: ${n.key} and its parent ${p.key} are both RED. A red node may not have a red child, so this must be fixed.`, { highlight: [kk(n), kk(p)] });
      const uncle = p === g.left ? g.right : g.left;
      add(L.uncle, uncle ? `The uncle (the parent's sibling) is ${uncle.key}, and it is ${uncle.red ? 'RED' : 'BLACK'}.` : 'The uncle does not exist. A missing node counts as BLACK.', { highlight: [kk(n), kk(p), kk(g)].concat(uncle ? [kk(uncle)] : []) });
      if (uncle && uncle.red) {
        add(L.case1, `CASE 1 – the uncle is RED: just recolour, no rotation. Parent ${p.key} and uncle ${uncle.key} turn BLACK and grandparent ${g.key} turns RED.`, { highlight: [kk(p), kk(uncle), kk(g)] });
        p.red = false; uncle.red = false; g.red = true;
        add(L.recolor1, `Recoloured. Every path still has the same number of black nodes, and the red-red clash below is gone.`, { highlight: [kk(p), kk(uncle), kk(g)] });
        n = g;
        add(L.moveUp, `${g.key} is red now, so it could clash with ITS parent. Move up to ${g.key} and check again.`, { highlight: [kk(n)] });
      } else {
        let par = p;
        if (p === g.left) {
          add(L.sideL, `CASE 2/3 – the uncle is BLACK, so rotations are needed. The parent ${p.key} is a LEFT child.`, { highlight: [kk(n), kk(p), kk(g)] });
          if (n === p.right) {
            add(L.triL, `${n.key} is a RIGHT child, so the three nodes form a triangle (zig-zag). First rotate the parent LEFT to turn it into a straight line.`, { highlight: [kk(n), kk(p)] });
            rotL(p);
            add(L.rotL1, `Rotated ${p.key} left: ${n.key} moved up and ${p.key} became its left child.`, { highlight: [kk(n), kk(p)] });
            const old = n;
            n = p;
            par = old;
          } else {
            add(L.triL, `${n.key} is a LEFT child, so the nodes already form a straight line – no first rotation needed.`, { highlight: [kk(n), kk(p)] });
          }
          par.red = false; g.red = true;
          add(L.recolorL, `Recolour: ${par.key} becomes BLACK and the grandparent ${g.key} becomes RED.`, { highlight: [kk(par), kk(g)] });
          rotR(g);
          add(L.rotR1, `Rotate the grandparent ${g.key} RIGHT. ${par.key} is now the top of this subtree: black on top, red children – the problem is solved.`, { highlight: [kk(par), kk(g)] });
        } else {
          add(L.sideL, `CASE 2/3 – the uncle is BLACK, so rotations are needed. The parent ${p.key} is a RIGHT child (mirror image).`, { highlight: [kk(n), kk(p), kk(g)] });
          if (n === p.left) {
            add(L.triR, `${n.key} is a LEFT child, so the three nodes form a triangle (zig-zag). First rotate the parent RIGHT to turn it into a straight line.`, { highlight: [kk(n), kk(p)] });
            rotR(p);
            add(L.rotR2, `Rotated ${p.key} right: ${n.key} moved up and ${p.key} became its right child.`, { highlight: [kk(n), kk(p)] });
            const old = n;
            n = p;
            par = old;
          } else {
            add(L.triR, `${n.key} is a RIGHT child, so the nodes already form a straight line – no first rotation needed.`, { highlight: [kk(n), kk(p)] });
          }
          par.red = false; g.red = true;
          add(L.recolorR, `Recolour: ${par.key} becomes BLACK and the grandparent ${g.key} becomes RED.`, { highlight: [kk(par), kk(g)] });
          rotL(g);
          add(L.rotL2, `Rotate the grandparent ${g.key} LEFT. ${par.key} is now the top of this subtree: black on top, red children – the problem is solved.`, { highlight: [kk(par), kk(g)] });
        }
        add(L.break, 'Case 2/3 always repairs the tree completely, so the loop stops here.', { highlight: [kk(par)] });
        break;
      }
    }
    const wasRed = root.red;
    root.red = false;
    add(L.rootBlack, wasRed ? `The root ${root.key} was red; the root must always be BLACK, so recolour it. (This is the only way the black height of the whole tree grows.)` : `The root ${root.key} is black. Insertion of ${key} is complete.`, { highlight: [kk(root)] });
  });

  add(L.intro, `Done. Reading the tree: black nodes are dark, red nodes are red. Every root-to-leaf path contains the same number of black nodes, so the tree is balanced enough for O(log n) operations.`);

  return {
    title: 'Red-Black Tree',
    category: 'Self-balancing trees',
    overview: 'A Red-Black Tree is a binary search tree in which every node is coloured red or black. Five simple rules (the root is black; red nodes have only black children; every path to a missing child has the same number of black nodes) force the tree to stay balanced: the longest path can never be more than twice the shortest. After inserting a node as RED, the tree is repaired by looking at the uncle: a red uncle only needs recolouring, a black uncle needs one or two rotations. Java\'s TreeMap and C++\'s std::map are built on Red-Black Trees.',
    keyPoints: [
      'New nodes start RED; the root is always repainted BLACK at the end.',
      'Red uncle → recolour parent, uncle and grandparent, then continue upward.',
      'Black uncle → at most two rotations (zig-zag needs a first rotation to straighten it).',
      'Fewer rotations than an AVL tree on insert, at the price of a slightly taller tree.',
      'Search, insert and delete are all O(log n).'
    ],
    complexity: { time: 'O(log n) search / insert / delete', space: 'O(n)' },
    javaCode: code,
    visual: { type: 'tree', steps }
  };
}

/* ===================================================================== */
/* Preset 2: Segment Tree (range-sum build, query and point update)      */
/* ===================================================================== */

const SEG_JAVA = compileJava(String.raw`
class SegmentTree { /*@ctor*/
    int[] tree;
    int n;

    SegmentTree(int[] arr) {
        n = arr.length;
        tree = new int[4 * n];
        build(arr, 1, 0, n - 1);
    }

    void build(int[] arr, int node, int l, int r) {
        if (l == r) { tree[node] = arr[l]; return; } /*@leaf*/
        int mid = (l + r) / 2; /*@mid*/
        build(arr, 2 * node, l, mid);
        build(arr, 2 * node + 1, mid + 1, r);
        tree[node] = tree[2 * node] + tree[2 * node + 1]; /*@combine*/
    }

    int query(int ql, int qr) {
        return query(1, 0, n - 1, ql, qr); /*@qEntry*/
    }

    private int query(int node, int l, int r, int ql, int qr) {
        if (qr < l || r < ql) return 0; /*@qOut*/
        if (ql <= l && r <= qr) return tree[node]; /*@qIn*/
        int mid = (l + r) / 2;
        return query(2 * node, l, mid, ql, qr)
             + query(2 * node + 1, mid + 1, r, ql, qr); /*@qSplit*/
    }

    void update(int idx, int val) {
        update(1, 0, n - 1, idx, val); /*@uEntry*/
    }

    private void update(int node, int l, int r, int idx, int val) {
        if (l == r) { tree[node] = val; return; } /*@uLeaf*/
        int mid = (l + r) / 2;
        if (idx <= mid) update(2 * node, l, mid, idx, val); /*@uLeft*/
        else update(2 * node + 1, mid + 1, r, idx, val); /*@uRight*/
        tree[node] = tree[2 * node] + tree[2 * node + 1]; /*@uCombine*/
    }
}
`);

export function buildSegmentTreeTopic(arr) {
  const { code, L } = SEG_JAVA;
  const n = arr.length;
  const a = arr.slice();
  const sums = new Map();
  const steps = [];
  const idOf = (l, r) => `${l}-${r}`;

  function shape(l, r) {
    const node = { id: idOf(l, r), l, r, left: null, right: null };
    if (l < r) {
      const m = (l + r) >> 1;
      node.left = shape(l, m);
      node.right = shape(m + 1, r);
    }
    return node;
  }
  const rootShape = shape(0, n - 1);
  const toTree = (nd) => (nd ? { id: nd.id, label: `[${nd.l}-${nd.r}]=${sums.has(nd.id) ? sums.get(nd.id) : '?'}`, left: toTree(nd.left), right: toTree(nd.right) } : null);
  const add = (line, explanation, o = {}) => steps.push({ explanation, codeLine: line, state: Object.assign({ tree: toTree(rootShape), highlight: [], marked: [], visited: [], caption: `Array: [${a.join(', ')}]  ·  each node shows [range]=sum` }, o) });

  add(L.ctor, `A Segment Tree answers range questions (here: range SUMS) quickly. Each node stores the sum of one index range of the array [${a.join(', ')}]: the root covers everything, and each child covers one half of its parent's range. Question marks mean "not computed yet". We will build the tree, run a range query, update one value, and query again.`);

  function build(nd) {
    if (nd.l === nd.r) {
      sums.set(nd.id, a[nd.l]);
      add(L.leaf, `Leaf [${nd.l}] covers a single element, so it stores the array value ${a[nd.l]}.`, { highlight: [nd.id] });
      return;
    }
    const mid = (nd.l + nd.r) >> 1;
    add(L.mid, `Node [${nd.l}-${nd.r}] covers indexes ${nd.l}..${nd.r}. Split at mid = ${mid}: build the left child [${nd.l}-${mid}] first, then the right child [${mid + 1}-${nd.r}].`, { highlight: [nd.id] });
    build(nd.left);
    build(nd.right);
    const s = sums.get(nd.left.id) + sums.get(nd.right.id);
    sums.set(nd.id, s);
    add(L.combine, `Both children are ready, so [${nd.l}-${nd.r}] stores ${sums.get(nd.left.id)} + ${sums.get(nd.right.id)} = ${s}, the sum of its whole range.`, { highlight: [nd.id, nd.left.id, nd.right.id] });
  }
  build(rootShape);

  function runQuery(ql, qr) {
    const acc = { total: 0, used: [], out: [] };
    add(L.qEntry, `query(${ql}, ${qr}): find the sum of arr[${ql}..${qr}]. We start at the root and only descend where the ranges partly overlap.`);
    const state = (extra) => Object.assign({ visited: acc.used.slice(), marked: acc.out.slice(), caption: `Query [${ql}-${qr}] · running total: ${acc.total}  ·  green = used, red outline = outside the query` }, extra);
    (function visit(nd) {
      if (qr < nd.l || nd.r < ql) {
        acc.out.push(nd.id);
        add(L.qOut, `[${nd.l}-${nd.r}] does not overlap the query [${ql}-${qr}] at all, so it contributes 0.`, state({ highlight: [nd.id] }));
        return;
      }
      if (ql <= nd.l && nd.r <= qr) {
        acc.used.push(nd.id);
        acc.total += sums.get(nd.id);
        add(L.qIn, `[${nd.l}-${nd.r}] lies completely inside the query, so use its stored sum ${sums.get(nd.id)} immediately – no need to look at its children.`, state({ highlight: [nd.id] }));
        return;
      }
      add(L.qSplit, `[${nd.l}-${nd.r}] only partly overlaps the query, so ask both children and add their answers.`, state({ highlight: [nd.id] }));
      visit(nd.left);
      visit(nd.right);
    })(rootShape);
    const direct = a.slice(ql, qr + 1);
    add(L.qEntry, `Result: ${acc.total}. Check: ${direct.join(' + ')} = ${direct.reduce((x, y) => x + y, 0)}. We combined only ${acc.used.length} node${acc.used.length === 1 ? '' : 's'} instead of adding ${qr - ql + 1} elements one by one.`, state({ highlight: acc.used.slice() }));
  }

  function runUpdate(idx, val) {
    add(L.uEntry, `update(${idx}, ${val}): change arr[${idx}] from ${a[idx]} to ${val}. Only the nodes whose range contains index ${idx} need to change: one path from the root to a leaf.`);
    (function visit(nd) {
      if (nd.l === nd.r) {
        a[idx] = val;
        sums.set(nd.id, val);
        add(L.uLeaf, `Reached the leaf for index ${idx}: store the new value ${val}.`, { highlight: [nd.id] });
        return;
      }
      const mid = (nd.l + nd.r) >> 1;
      const left = idx <= mid;
      add(left ? L.uLeft : L.uRight, `[${nd.l}-${nd.r}] contains index ${idx}; since ${idx} ${left ? '≤' : '>'} mid (${mid}) go ${left ? 'left' : 'right'}.`, { highlight: [nd.id] });
      visit(left ? nd.left : nd.right);
      const s = sums.get(nd.left.id) + sums.get(nd.right.id);
      sums.set(nd.id, s);
      add(L.uCombine, `On the way back up, recompute [${nd.l}-${nd.r}] = ${sums.get(nd.left.id)} + ${sums.get(nd.right.id)} = ${s}.`, { highlight: [nd.id] });
    })(rootShape);
  }

  const q1 = n >= 4 ? [1, n - 2] : [0, n - 1];
  runQuery(q1[0], q1[1]);
  const idx = Math.floor(n / 2);
  runUpdate(idx, a[idx] + 10);
  runQuery(0, n - 1);

  return {
    title: 'Segment Tree (range sum)',
    category: 'Advanced data structures',
    overview: 'A Segment Tree is a binary tree built over an array where every node stores an aggregate (here: the sum) of one contiguous range. The root covers the whole array and every node splits its range in two halves. A range query never visits more than about 2·log n nodes because ranges that lie completely inside the query are answered in one step from the stored value. A point update only touches the single root-to-leaf path that contains the changed index. That makes both operations O(log n), compared with O(n) for scanning the array. Segment trees are used for range-minimum, range-sum and many competitive-programming problems.',
    keyPoints: [
      'Each node stores the aggregate of a range; leaves store single array elements.',
      'Build is O(n): every node is computed once from its two children.',
      'Query: disjoint range → 0, fully-inside range → stored value, partial overlap → recurse into both children.',
      'Point update changes one leaf and recomputes its ancestors on the way back: O(log n).',
      'Works for any associative operation: sum, min, max, gcd, ...'
    ],
    complexity: { time: 'Build O(n) · query O(log n) · update O(log n)', space: 'O(n)' },
    javaCode: code,
    visual: { type: 'tree', steps }
  };
}

/* ===================================================================== */
/* Preset registry                                                       */
/* ===================================================================== */

const PRESETS = {
  'red-black-tree': {
    label: 'Red-Black Tree',
    inputLabel: 'Keys to insert (whole numbers, up to 10)',
    inputDefault: '10, 20, 30, 15, 25, 5, 1',
    build(str) {
      const keys = parseNumbers(str, { min: 1, max: 10, lo: -99, hi: 999 });
      return buildRedBlackTopic(keys);
    }
  },
  'segment-tree': {
    label: 'Segment Tree',
    inputLabel: 'Array (2 to 8 whole numbers)',
    inputDefault: '2, 5, 1, 4, 9, 3',
    build(str) {
      const arr = parseNumbers(str, { min: 2, max: 8, lo: -99, hi: 999 });
      return buildSegmentTreeTopic(arr);
    }
  }
};

function matchPreset(topic) {
  const t = String(topic || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\b(red ?black|rb ?tree|rbt)\b/.test(t)) return 'red-black-tree';
  if (/\bsegment tree\b/.test(t) || t === 'segtree') return 'segment-tree';
  return null;
}

const SUGGESTIONS = ['Red-Black Tree', 'Segment Tree', 'KMP Algorithm', 'Trie', 'Union-Find', 'Knapsack Problem', 'Floyd-Warshall', 'Topological Sort'];

/* ===================================================================== */
/* UI                                                                    */
/* ===================================================================== */

export function mount(ctx) {
  const root = ctx.views.generator;
  root.innerHTML = `
    <div class="view-header">
      <div>
        <h1>✨ AI Topic Generator</h1>
        <p class="muted">Type any data structure or algorithm that is not in the sidebar. AlgoVista builds a complete lesson: overview, Java code and a step-by-step animation – rendered safely from validated JSON, never from AI-written code.</p>
      </div>
    </div>
    <div class="card">
      <form class="gen-form" id="gen-form" autocomplete="off">
        <input class="input" id="gen-input" type="text" maxlength="80" placeholder="e.g. Red-Black Tree, Segment Tree, KMP Algorithm…" aria-label="Topic to generate">
        <button class="btn btn-primary" type="submit" id="gen-submit">Generate lesson</button>
      </form>
      <div class="gen-presets"><span class="muted">Try:</span>${SUGGESTIONS.map((s) => `<button class="chip" data-topic="${esc(s)}">${esc(s)}</button>`).join('')}</div>
      <div class="muted" style="margin-top:.6rem;font-size:.82rem">⚡ Red-Black Tree, Segment Tree and KMP work instantly, even without an API key. Every other topic needs <code>ANTHROPIC_API_KEY</code> in <code>.env</code> for a real lesson.</div>
    </div>
    <div id="gen-status"></div>
    <div id="gen-output"></div>
  `;

  const form = root.querySelector('#gen-form');
  const inputEl = root.querySelector('#gen-input');
  const submitBtn = root.querySelector('#gen-submit');
  const statusEl = root.querySelector('#gen-status');
  const outEl = root.querySelector('#gen-output');

  const player = new ctx.Player();
  let page = null; // { topic, renderer, viewer, els, source, presetId }
  let busy = false;
  let started = false;

  /* ---------- page rendering ---------- */
  function renderTopic(topic, source, presetId) {
    player.pause();
    if (page && page.renderer && page.renderer.destroy) page.renderer.destroy();
    const preset = presetId ? PRESETS[presetId] : null;
    const sourceLabel = { claude: 'Generated by Claude', preset: 'Built-in preset', mock: 'Offline demo' }[source] || 'Generated';

    outEl.innerHTML = `
      <div class="card gen-page">
        <h1>${esc(topic.title)}</h1>
        <div class="gen-meta">
          <span class="badge badge-cat">${esc(topic.category)}</span>
          <span class="badge badge-time">Time: ${esc(topic.complexity.time)}</span>
          <span class="badge badge-space">Space: ${esc(topic.complexity.space)}</span>
          <span class="badge">${esc(sourceLabel)}</span>
        </div>
        <p>${esc(topic.overview)}</p>
        ${topic.keyPoints.length ? `<h3>Key points</h3><ul class="gen-keypoints">${topic.keyPoints.map((k) => `<li>${esc(k)}</li>`).join('')}</ul>` : ''}
        ${preset ? `<div class="toolbar" style="margin-top:1rem">
          <div class="field field-grow"><label for="gen-custom">${esc(preset.inputLabel)}</label><input id="gen-custom" class="input" type="text" value="${esc(preset.lastInput || preset.inputDefault)}" spellcheck="false"></div>
          <div class="field field-actions"><button class="btn btn-primary" id="gen-rebuild">Rebuild</button></div></div>` : ''}
      </div>

      <div class="viz-grid">
        <div class="viz-main">
          <div class="card stage-card"><div class="stage" data-stage aria-live="polite"></div></div>
          <div class="card controls-card">
            <div class="controls" role="group" aria-label="Playback controls">
              <button class="btn btn-ghost" data-ctl="reset">⏮ Reset</button>
              <button class="btn btn-ghost" data-ctl="prev">◀ Step</button>
              <button class="btn btn-primary" data-ctl="play">▶ Play</button>
              <button class="btn btn-ghost" data-ctl="next">Step ▶</button>
              <div class="speed"><label>Speed</label><input type="range" min="1" max="10" value="4" data-ctl="speed"><span class="muted" data-ctl="speedLabel">4×</span></div>
            </div>
            <div class="scrub"><input type="range" min="0" max="0" value="0" data-ctl="scrub" aria-label="Progress"><span class="muted" data-ctl="count">Step 0 / 0</span></div>
          </div>
          <div class="card telemetry">
            <div class="explain-box" data-explain></div>
            <div class="telemetry-actions"><button class="btn btn-ghost btn-sm" data-ctl="ask">🤖 Ask the tutor about this step</button></div>
          </div>
        </div>
        <div class="viz-side">
          <div class="card code-card">
            <div class="card-title"><span>☕ Java implementation</span><button class="btn btn-ghost btn-sm" data-ctl="copy">Copy</button></div>
            <div class="code-viewer" data-code tabindex="0"></div>
          </div>
        </div>
      </div>`;

    const q = (sel) => outEl.querySelector(sel);
    const els = {
      stage: q('[data-stage]'),
      explain: q('[data-explain]'),
      play: q('[data-ctl="play"]'),
      scrub: q('[data-ctl="scrub"]'),
      count: q('[data-ctl="count"]'),
      speed: q('[data-ctl="speed"]'),
      speedLabel: q('[data-ctl="speedLabel"]'),
      code: q('[data-code]')
    };
    const type = topic.visual.type;
    const renderer = ctx.createRenderer(type, els.stage);
    if (type === 'graph') renderer.setGraph(topic.visual.graph);
    const viewer = new ctx.CodeViewer(els.code);
    viewer.setCode(topic.javaCode);
    page = { topic, renderer, viewer, els, source, presetId };

    player.onChange = (i, step) => {
      if (!step) return;
      if (renderer.setSpeed) renderer.setSpeed(player.delay);
      renderer.render(step.state);
      els.explain.textContent = step.explanation;
      viewer.setLine(step.codeLine);
      els.scrub.max = String(Math.max(0, player.total - 1));
      els.scrub.value = String(i);
      els.count.textContent = `Step ${i + 1} / ${player.total}`;
    };
    player.onPlayState = (p) => { els.play.textContent = p ? '⏸ Pause' : '▶ Play'; };
    player.setSpeed(Number(els.speed.value));
    player.setSteps(topic.visual.steps);

    q('[data-ctl="reset"]').addEventListener('click', () => player.reset());
    q('[data-ctl="prev"]').addEventListener('click', () => { player.pause(); player.goTo(player.index - 1); });
    q('[data-ctl="next"]').addEventListener('click', () => { player.pause(); player.goTo(player.index + 1); });
    els.play.addEventListener('click', () => player.toggle());
    els.scrub.addEventListener('input', () => { player.pause(); player.goTo(Number(els.scrub.value)); });
    els.speed.addEventListener('input', () => { player.setSpeed(Number(els.speed.value)); els.speedLabel.textContent = `${els.speed.value}×`; });
    q('[data-ctl="ask"]').addEventListener('click', () => ctx.tutor.ask('Explain this step'));
    q('[data-ctl="copy"]').addEventListener('click', () => {
      if (navigator.clipboard) navigator.clipboard.writeText(topic.javaCode).then(() => ctx.toast('Java code copied', 'success'), () => ctx.toast('Could not copy', 'error'));
    });
    if (preset) {
      const custom = q('#gen-custom');
      const rebuild = () => runPreset(presetId, custom.value);
      q('#gen-rebuild').addEventListener('click', rebuild);
      custom.addEventListener('keydown', (e) => { if (e.key === 'Enter') rebuild(); });
    }

    const slug = topic.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    ctx.progress.recordTopic(`gen:${slug}`, topic.title, 'AI Generated');
    ctx.progress.recordActivity(`Generated lesson: ${topic.title}`);
  }

  function runPreset(presetId, inputStr) {
    const preset = PRESETS[presetId];
    try {
      const topic = validateTopic(preset.build(inputStr == null ? preset.inputDefault : inputStr));
      preset.lastInput = inputStr == null ? preset.inputDefault : inputStr;
      statusEl.innerHTML = '';
      renderTopic(topic, 'preset', presetId);
    } catch (err) {
      ctx.toast(err.message, 'error');
    }
  }

  /* ---------- generate ---------- */
  async function generate(name) {
    const topicName = String(name || '').trim();
    if (!topicName) { ctx.toast('Type a topic first, for example "Red-Black Tree".', 'error'); return; }
    if (busy) return;
    inputEl.value = topicName;

    const presetId = matchPreset(topicName);
    if (presetId) { runPreset(presetId, null); return; }

    busy = true;
    submitBtn.disabled = true;
    statusEl.innerHTML = `<div class="alert"><span class="gen-spinner"></span>Building a lesson for <b>${esc(topicName)}</b>… this can take 10–30 seconds with live AI.</div>`;
    try {
      const res = await ctx.api('/api/generate-topic', { topic: topicName });
      if (res.source === 'preset' && PRESETS[res.presetId]) {
        runPreset(res.presetId, null);
        return;
      }
      const topic = validateTopic(res.topic);
      statusEl.innerHTML = res.notice ? `<div class="alert warn">${esc(res.notice)} Add <code>ANTHROPIC_API_KEY</code> to <code>.env</code> and restart the server for real topic-specific lessons.</div>` : '';
      renderTopic(topic, res.source === 'claude' ? 'claude' : 'mock', null);
    } catch (err) {
      statusEl.innerHTML = `<div class="alert danger">Could not generate "${esc(topicName)}": ${esc(err.message)}. Presets (Red-Black Tree, Segment Tree) still work offline.</div>`;
    } finally {
      busy = false;
      submitBtn.disabled = false;
    }
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); generate(inputEl.value); });
  root.querySelector('.gen-presets').addEventListener('click', (e) => {
    const b = e.target.closest('[data-topic]');
    if (b) generate(b.dataset.topic);
  });

  function tutorContext() {
    if (!page) return { view: 'AI Topic Generator', topic: 'AI Topic Generator', explanation: 'No lesson generated yet.' };
    const i = player.index;
    const step = page.topic.visual.steps[i];
    return {
      view: 'AI Topic Generator',
      topic: page.topic.title,
      stepIndex: i,
      totalSteps: player.total,
      explanation: step ? step.explanation : '',
      codeLine: step ? step.codeLine : null,
      codeText: step ? page.viewer.getLineText(step.codeLine) : '',
      timeComplexity: page.topic.complexity.time,
      spaceComplexity: page.topic.complexity.space,
      dataSnapshot: page.topic.overview.slice(0, 380)
    };
  }

  return {
    show(param) {
      ctx.setTutorContext(tutorContext);
      if (param) {
        const text = decodeURIComponent(param).replace(/-/g, ' ');
        if (!page || page.topic.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() !== text.toLowerCase()) generate(text);
      } else if (!started) {
        started = true;
        inputEl.focus();
      }
    },
    hide() { player.pause(); }
  };
}
