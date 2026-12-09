/**
 * Tree algorithms. Entry contract is documented at the top of sorting.js.
 *
 *  - Trees:           Binary Search Tree, AVL Tree, B-Tree, Min Heap
 *  - Tree Traversal:  Inorder, Preorder, Postorder
 *
 * Renderer states follow treeRenderer.js:
 *   binary trees -> { tree, highlight, marked, visited, path, strip, caption }
 *   B-Tree       -> { btree, strip, caption }
 */

import { compileJava, Recorder, parseNumbers, randomUniqueList } from './sorting.js';
import { parseOps } from './searchingAndLinear.js';

const range = (from, to) => { const r = []; for (let i = from; i < to; i += 1) r.push(i); return r; };
const parseKeys = (str, max = 15) => parseNumbers(str, { min: 1, max, lo: -99, hi: 999 });

/* ===================================================================== */
/* Binary Search Tree                                                    */
/* ===================================================================== */

const BSTJ = compileJava(String.raw`
class Node {
    int key;
    Node left, right;
    Node(int key) { this.key = key; }
}

class BST { /*@intro*/
    Node root;

    void insert(int key) {
        root = insert(root, key); /*@insert*/
    }

    private Node insert(Node node, int key) {
        if (node == null) return new Node(key); /*@insNull*/
        if (key < node.key) node.left = insert(node.left, key); /*@insLeft*/
        else if (key > node.key) node.right = insert(node.right, key); /*@insRight*/
        return node; /*@insRet*/
    }

    boolean search(int key) {
        Node curr = root; /*@seStart*/
        while (curr != null) { /*@seLoop*/
            if (key == curr.key) return true; /*@seEq*/
            curr = key < curr.key ? curr.left : curr.right; /*@seMove*/
        }
        return false; /*@seMiss*/
    }

    void delete(int key) {
        root = delete(root, key); /*@delete*/
    }

    private Node delete(Node node, int key) {
        if (node == null) return null; /*@delNull*/
        if (key < node.key) node.left = delete(node.left, key); /*@delLeft*/
        else if (key > node.key) node.right = delete(node.right, key); /*@delRight*/
        else { /*@delFound*/
            if (node.left == null) return node.right; /*@delNoLeft*/
            if (node.right == null) return node.left; /*@delNoRight*/
            Node succ = node.right; /*@delSuccStart*/
            while (succ.left != null) succ = succ.left; /*@delSuccWalk*/
            node.key = succ.key; /*@delCopy*/
            node.right = delete(node.right, succ.key); /*@delRemoveSucc*/
        }
        return node; /*@delRet*/
    }
}
`);

const BST_SPECS = {
  insert: { n: 1, ex: 'insert 65' },
  search: { n: 1, ex: 'search 60' },
  delete: { n: 1, ex: 'delete 30' }
};

function bstHeight(n) { return n ? 1 + Math.max(bstHeight(n.left), bstHeight(n.right)) : 0; }

function bstSteps(keys, ops) {
  const rec = new Recorder();
  const { L } = BSTJ;
  let root = null;
  let idc = 0;
  const mk = (key) => ({ id: `n${idc++}`, key, left: null, right: null });
  const toNode = (n) => (n ? { id: n.id, label: String(n.key), left: toNode(n.left), right: toNode(n.right) } : null);
  const S = (o = {}) => Object.assign({ tree: toNode(root), highlight: [], marked: [], visited: [], path: [] }, o);

  rec.add(L.intro, 'A Binary Search Tree (BST) keeps smaller keys in the left subtree and larger keys in the right subtree of every node. That rule lets us discard about half of the tree at each step.', S());

  function insert(key) {
    rec.add(L.insert, `insert(${key}): start at the root and walk down – left for smaller keys, right for larger keys.`, S());
    if (!root) {
      root = mk(key);
      rec.op();
      rec.add(L.insNull, `The tree is empty, so ${key} becomes the root.`, S({ highlight: [root.id] }));
      return;
    }
    let node = root;
    const path = [];
    for (;;) {
      path.push(node.id);
      rec.cmp();
      if (key === node.key) {
        rec.add(L.insRet, `${key} already exists in the tree. A BST stores unique keys, so the duplicate is ignored.`, S({ highlight: [node.id], path: path.slice() }));
        return;
      }
      if (key < node.key) {
        rec.add(L.insLeft, `${key} < ${node.key}, so go to the left child.`, S({ highlight: [node.id], path: path.slice() }));
        if (!node.left) {
          const nn = mk(key);
          node.left = nn;
          rec.op();
          rec.add(L.insNull, `The left child is null – this is the spot. Create the new node ${key} here.`, S({ highlight: [nn.id], path: path.concat(nn.id) }));
          return;
        }
        node = node.left;
      } else {
        rec.cmp();
        rec.add(L.insRight, `${key} > ${node.key}, so go to the right child.`, S({ highlight: [node.id], path: path.slice() }));
        if (!node.right) {
          const nn = mk(key);
          node.right = nn;
          rec.op();
          rec.add(L.insNull, `The right child is null – this is the spot. Create the new node ${key} here.`, S({ highlight: [nn.id], path: path.concat(nn.id) }));
          return;
        }
        node = node.right;
      }
    }
  }

  function search(key) {
    rec.add(L.seStart, `search(${key}): start at the root.`, S());
    let node = root;
    const path = [];
    while (node) {
      path.push(node.id);
      rec.cmp();
      if (key === node.key) {
        rec.add(L.seEq, `${key} == ${node.key}: found it after visiting ${path.length} node${path.length > 1 ? 's' : ''}!`, S({ visited: [node.id], path: path.slice() }));
        return;
      }
      rec.add(L.seEq, `${key} ≠ ${node.key}.`, S({ highlight: [node.id], path: path.slice() }));
      rec.cmp();
      const goLeft = key < node.key;
      rec.add(L.seMove, `${key} ${goLeft ? '<' : '>'} ${node.key}, so continue in the ${goLeft ? 'left' : 'right'} subtree.`, S({ highlight: [node.id], path: path.slice() }));
      node = goLeft ? node.left : node.right;
    }
    rec.add(L.seMiss, `Reached a null child: ${key} is not in the tree.`, S({ path }));
  }

  function remove(key) {
    rec.add(L.delete, `delete(${key}): first find the node, then remove it. The method depends on how many children it has.`, S());
    let parent = null;
    let side = null;
    let node = root;
    const path = [];
    while (node && node.key !== key) {
      path.push(node.id);
      rec.cmp();
      if (key < node.key) {
        rec.add(L.delLeft, `${key} < ${node.key}: look in the left subtree.`, S({ highlight: [node.id], path: path.slice() }));
        parent = node; side = 'left'; node = node.left;
      } else {
        rec.cmp();
        rec.add(L.delRight, `${key} > ${node.key}: look in the right subtree.`, S({ highlight: [node.id], path: path.slice() }));
        parent = node; side = 'right'; node = node.right;
      }
    }
    if (!node) {
      rec.add(L.delNull, `Reached null: ${key} is not in the tree, so there is nothing to delete.`, S({ path }));
      return;
    }
    path.push(node.id);
    rec.cmp();
    rec.add(L.delFound, `Found ${key}.`, S({ highlight: [node.id], path: path.slice() }));
    const setChild = (sub) => { if (!parent) root = sub; else parent[side] = sub; };

    if (!node.left) {
      rec.add(L.delNoLeft, node.right ? `${key} has no left child: replace it with its right subtree.` : `${key} is a leaf (no children): it can simply be removed.`, S({ marked: [node.id], path: path.slice() }));
      setChild(node.right);
      rec.op();
      rec.add(L.delRet, `Removed ${key}.`, S({ highlight: node.right ? [node.right.id] : (parent ? [parent.id] : []) }));
      return;
    }
    if (!node.right) {
      rec.add(L.delNoRight, `${key} has no right child: replace it with its left subtree.`, S({ marked: [node.id], path: path.slice() }));
      setChild(node.left);
      rec.op();
      rec.add(L.delRet, `Removed ${key}.`, S({ highlight: [node.left.id] }));
      return;
    }
    rec.add(L.delSuccStart, `${key} has two children. Replace it with its inorder successor: the smallest key in its right subtree. Start at its right child ${node.right.key}.`, S({ marked: [node.id], highlight: [node.right.id], path: path.slice() }));
    let succ = node.right;
    let succParent = node;
    const walk = path.concat(succ.id);
    while (succ.left) {
      rec.cmp();
      rec.add(L.delSuccWalk, `${succ.key} has a left child, so keep going left to find a smaller key.`, S({ marked: [node.id], highlight: [succ.id], path: walk.slice() }));
      succParent = succ;
      succ = succ.left;
      walk.push(succ.id);
    }
    rec.add(L.delSuccWalk, `${succ.key} has no left child, so it is the smallest key of the right subtree: the successor.`, S({ marked: [node.id], highlight: [succ.id], path: walk.slice() }));
    node.key = succ.key;
    rec.op();
    rec.add(L.delCopy, `Copy the successor key ${succ.key} into the node that held ${key}. The key now appears twice – the old copy is removed next.`, S({ marked: [succ.id], highlight: [node.id], path: path.slice() }));
    if (succParent === node) node.right = succ.right; else succParent.left = succ.right;
    rec.op();
    rec.add(L.delRemoveSucc, `Remove the successor's original node (it has at most a right child, which takes its place).`, S({ highlight: [node.id] }));
  }

  keys.forEach(insert);
  ops.forEach(({ name, args }) => {
    if (name === 'insert') insert(args[0]);
    else if (name === 'search') search(args[0]);
    else remove(args[0]);
  });

  const inorder = [];
  (function walk(n) { if (n) { walk(n.left); inorder.push(n.key); walk(n.right); } })(root);
  rec.add(L.intro, `Done. The tree has height ${bstHeight(root)}. Reading it in order (left, node, right) gives the keys sorted: that is the BST property in action.`, S({ strip: { label: 'Inorder', values: inorder } }));
  return rec.steps;
}

/* ===================================================================== */
/* AVL Tree                                                              */
/* ===================================================================== */

const AVLJ = compileJava(String.raw`
class AVLNode {
    int key, height = 1;
    AVLNode left, right;
    AVLNode(int key) { this.key = key; }
}

class AVLTree { /*@intro*/
    AVLNode root;

    int height(AVLNode n) { return n == null ? 0 : n.height; }
    int balance(AVLNode n) { return n == null ? 0 : height(n.left) - height(n.right); }
    void update(AVLNode n) { n.height = 1 + Math.max(height(n.left), height(n.right)); }

    AVLNode rotateRight(AVLNode y) {
        AVLNode x = y.left; /*@rrStart*/
        y.left = x.right; /*@rrMove*/
        x.right = y; /*@rrLift*/
        update(y); update(x); /*@rrUpdate*/
        return x;
    }

    AVLNode rotateLeft(AVLNode x) {
        AVLNode y = x.right; /*@rlStart*/
        x.right = y.left; /*@rlMove*/
        y.left = x; /*@rlLift*/
        update(x); update(y); /*@rlUpdate*/
        return y;
    }

    void insert(int key) {
        root = insert(root, key); /*@insert*/
    }

    AVLNode insert(AVLNode node, int key) {
        if (node == null) return new AVLNode(key); /*@insNull*/
        if (key < node.key) node.left = insert(node.left, key); /*@insLeft*/
        else if (key > node.key) node.right = insert(node.right, key); /*@insRight*/
        else return node; // duplicate /*@insDup*/

        update(node);
        int bf = balance(node); /*@bf*/

        if (bf > 1 && key < node.left.key) return rotateRight(node); /*@LL*/
        if (bf < -1 && key > node.right.key) return rotateLeft(node); /*@RR*/
        if (bf > 1 && key > node.left.key) { /*@LR*/
            node.left = rotateLeft(node.left); /*@LRfirst*/
            return rotateRight(node); /*@LRsecond*/
        }
        if (bf < -1 && key < node.right.key) { /*@RL*/
            node.right = rotateRight(node.right); /*@RLfirst*/
            return rotateLeft(node); /*@RLsecond*/
        }
        return node; /*@ok*/
    }
}
`);

function avlSteps(keys) {
  const rec = new Recorder();
  const { L } = AVLJ;
  let root = null;
  const H = (n) => (n ? n.height : 0);
  const upd = (n) => { n.height = 1 + Math.max(H(n.left), H(n.right)); };
  const bfOf = (n) => H(n.left) - H(n.right);
  const fmt = (b) => (b > 0 ? `+${b}` : String(b));
  const id = (n) => String(n.key);
  const toNode = (n) => (n ? { id: id(n), label: String(n.key), meta: fmt(n.bf), left: toNode(n.left), right: toNode(n.right) } : null);
  const CAPTION = 'The small number beside each node is its balance factor: height(left) − height(right). Allowed values: −1, 0, +1.';
  const S = (o = {}) => Object.assign({ tree: toNode(root), highlight: [], marked: [], path: [], caption: CAPTION }, o);
  let dup = false;
  let rotations = 0;

  function rotateRight(y, attach) {
    const x = y.left;
    const t2 = x.right;
    rec.add(L.rrStart, `Right rotation around ${y.key}: its left child ${x.key} is going to become the root of this subtree.`, S({ marked: [id(y)], highlight: [id(x)] }));
    rec.add(L.rrMove, t2 ? `${x.key}'s right subtree (rooted at ${t2.key}) is handed to ${y.key} as its new LEFT subtree. It fits, because all its keys lie between ${x.key} and ${y.key}.` : `${x.key} has no right subtree, so ${y.key}.left simply becomes null.`, S({ marked: [id(y)], highlight: t2 ? [id(t2)] : [id(x)] }));
    y.left = t2;
    x.right = y;
    attach(x);
    rotations += 1;
    rec.op();
    rec.add(L.rrLift, `${x.key} moves UP and ${y.key} becomes its right child – that is the rotation.`, S({ highlight: [id(x), id(y)] }));
    upd(y); upd(x);
    y.bf = bfOf(y); x.bf = bfOf(x);
    rec.add(L.rrUpdate, `Recompute heights and balance factors: ${y.key} is now ${fmt(y.bf)} and ${x.key} is ${fmt(x.bf)}.`, S({ highlight: [id(x), id(y)] }));
    return x;
  }

  function rotateLeft(x, attach) {
    const y = x.right;
    const t2 = y.left;
    rec.add(L.rlStart, `Left rotation around ${x.key}: its right child ${y.key} is going to become the root of this subtree.`, S({ marked: [id(x)], highlight: [id(y)] }));
    rec.add(L.rlMove, t2 ? `${y.key}'s left subtree (rooted at ${t2.key}) is handed to ${x.key} as its new RIGHT subtree. It fits, because all its keys lie between ${x.key} and ${y.key}.` : `${y.key} has no left subtree, so ${x.key}.right simply becomes null.`, S({ marked: [id(x)], highlight: t2 ? [id(t2)] : [id(y)] }));
    x.right = t2;
    y.left = x;
    attach(y);
    rotations += 1;
    rec.op();
    rec.add(L.rlLift, `${y.key} moves UP and ${x.key} becomes its left child – that is the rotation.`, S({ highlight: [id(y), id(x)] }));
    upd(x); upd(y);
    x.bf = bfOf(x); y.bf = bfOf(y);
    rec.add(L.rlUpdate, `Recompute heights and balance factors: ${x.key} is now ${fmt(x.bf)} and ${y.key} is ${fmt(y.bf)}.`, S({ highlight: [id(y), id(x)] }));
    return y;
  }

  function ins(node, key, attach, path) {
    if (!node) {
      const nn = { key, height: 1, bf: 0, left: null, right: null };
      attach(nn);
      rec.op();
      rec.add(L.insNull, `Found an empty spot: create a new leaf node ${key}.`, S({ highlight: [String(key)], path: path.concat(String(key)) }));
      return nn;
    }
    const here = path.concat(id(node));
    rec.cmp();
    if (key === node.key) {
      dup = true;
      rec.add(L.insDup, `${key} is already in the tree, so the duplicate is ignored.`, S({ highlight: [id(node)], path: here }));
      return node;
    }
    if (key < node.key) {
      rec.add(L.insLeft, `${key} < ${node.key}: go left.`, S({ highlight: [id(node)], path: here }));
      node.left = ins(node.left, key, (s) => { node.left = s; }, here);
    } else {
      rec.cmp();
      rec.add(L.insRight, `${key} > ${node.key}: go right.`, S({ highlight: [id(node)], path: here }));
      node.right = ins(node.right, key, (s) => { node.right = s; }, here);
    }
    if (dup) return node;

    upd(node);
    node.bf = bfOf(node);
    const bf = node.bf;
    const bad = Math.abs(bf) > 1;
    rec.add(L.bf, `Back at ${node.key}: height = ${node.height}, balance factor = ${H(node.left)} − ${H(node.right)} = ${bf}. ${bad ? 'Unbalanced! |bf| > 1, so we must rotate.' : 'Balanced ✓'}`, S({ highlight: bad ? [] : [id(node)], marked: bad ? [id(node)] : [], path: here }));

    if (bf > 1 && key < node.left.key) {
      rec.add(L.LL, `LEFT-LEFT (LL) case: the new key ${key} went into the left subtree of the left child ${node.left.key}. One RIGHT rotation fixes it.`, S({ marked: [id(node)], highlight: [id(node.left)], path: here }));
      const r = rotateRight(node, attach);
      rec.add(L.LL, `LL fixed: ${r.key} is the subtree root again and the subtree is balanced.`, S({ highlight: [id(r)] }));
      return r;
    }
    if (bf < -1 && key > node.right.key) {
      rec.add(L.RR, `RIGHT-RIGHT (RR) case: the new key ${key} went into the right subtree of the right child ${node.right.key}. One LEFT rotation fixes it.`, S({ marked: [id(node)], highlight: [id(node.right)], path: here }));
      const r = rotateLeft(node, attach);
      rec.add(L.RR, `RR fixed: ${r.key} is the subtree root again and the subtree is balanced.`, S({ highlight: [id(r)] }));
      return r;
    }
    if (bf > 1 && key > node.left.key) {
      rec.add(L.LR, `LEFT-RIGHT (LR) case: the new key ${key} went into the RIGHT subtree of the LEFT child ${node.left.key} – a zig-zag. It needs two rotations.`, S({ marked: [id(node)], highlight: [id(node.left)], path: here }));
      rec.add(L.LRfirst, `Step 1 of 2: rotate the left child ${node.left.key} to the LEFT. This straightens the zig-zag into a Left-Left line.`, S({ marked: [id(node)], highlight: [id(node.left)] }));
      node.left = rotateLeft(node.left, (s) => { node.left = s; });
      rec.add(L.LRsecond, `Step 2 of 2: now rotate ${node.key} to the RIGHT.`, S({ marked: [id(node)], highlight: [id(node.left)] }));
      const r = rotateRight(node, attach);
      rec.add(L.LR, `LR fixed: ${r.key} is the subtree root again and the subtree is balanced.`, S({ highlight: [id(r)] }));
      return r;
    }
    if (bf < -1 && key < node.right.key) {
      rec.add(L.RL, `RIGHT-LEFT (RL) case: the new key ${key} went into the LEFT subtree of the RIGHT child ${node.right.key} – a zig-zag. It needs two rotations.`, S({ marked: [id(node)], highlight: [id(node.right)], path: here }));
      rec.add(L.RLfirst, `Step 1 of 2: rotate the right child ${node.right.key} to the RIGHT. This straightens the zig-zag into a Right-Right line.`, S({ marked: [id(node)], highlight: [id(node.right)] }));
      node.right = rotateRight(node.right, (s) => { node.right = s; });
      rec.add(L.RLsecond, `Step 2 of 2: now rotate ${node.key} to the LEFT.`, S({ marked: [id(node)], highlight: [id(node.right)] }));
      const r = rotateLeft(node, attach);
      rec.add(L.RL, `RL fixed: ${r.key} is the subtree root again and the subtree is balanced.`, S({ highlight: [id(r)] }));
      return r;
    }
    return node;
  }

  rec.add(L.intro, 'An AVL tree is a BST that stays balanced: after every insertion each node\'s balance factor must be −1, 0 or +1. When it is not, rotations (LL, RR, LR, RL) restore balance, so the height stays O(log n).', S());

  // For comparison: how tall would a plain BST be with this insertion order?
  let plain = null;
  keys.forEach((k) => {
    const nn = { key: k, left: null, right: null };
    if (!plain) { plain = nn; return; }
    let c = plain;
    for (;;) {
      if (k === c.key) return;
      const dir = k < c.key ? 'left' : 'right';
      if (!c[dir]) { c[dir] = nn; return; }
      c = c[dir];
    }
  });

  keys.forEach((key) => {
    dup = false;
    rec.add(L.insert, `insert(${key}): walk down like in a normal BST, then fix the balance on the way back up.`, S());
    root = ins(root, key, (s) => { root = s; }, []);
  });

  rec.add(L.intro, `Done. The AVL tree has height ${H(root)}; a plain BST built from the same keys in the same order would have height ${bstHeight(plain)}. Single rotations performed: ${rotations} (a double LR/RL rotation counts as two).`, S({ highlight: [] }));
  return rec.steps;
}

/* ===================================================================== */
/* B-Tree (max 3 keys per node, i.e. order 4 / "2-3-4 tree")             */
/* ===================================================================== */

const BTREEJ = compileJava(String.raw`
import java.util.ArrayList;
import java.util.List;

class BTree { /*@intro*/
    static final int MAX_KEYS = 3;

    static class Node {
        List<Integer> keys = new ArrayList<>();
        List<Node> children = new ArrayList<>();
        boolean isLeaf() { return children.isEmpty(); }
    }

    static class Split {
        int median;
        Node right;
        Split(int median, Node right) { this.median = median; this.right = right; }
    }

    Node root = new Node();

    void insert(int key) {
        Split s = insert(root, key); /*@insert*/
        if (s != null) { /*@rootSplit*/
            Node newRoot = new Node();
            newRoot.keys.add(s.median);
            newRoot.children.add(root);
            newRoot.children.add(s.right);
            root = newRoot; /*@newRoot*/
        }
    }

    // Returns null, or the median key and new right sibling when this node had to split.
    private Split insert(Node node, int key) {
        int i = 0;
        while (i < node.keys.size() && key > node.keys.get(i)) i++; /*@find*/
        if (i < node.keys.size() && node.keys.get(i) == key) return null; /*@dup*/

        if (node.isLeaf()) {
            node.keys.add(i, key); /*@leafAdd*/
        } else {
            Split s = insert(node.children.get(i), key); /*@descend*/
            if (s != null) {
                node.keys.add(i, s.median); /*@absorb*/
                node.children.add(i + 1, s.right);
            }
        }
        if (node.keys.size() > MAX_KEYS) return split(node); /*@overflow*/
        return null;
    }

    private Split split(Node node) {
        int mid = node.keys.size() / 2; /*@splitMid*/
        Split s = new Split(node.keys.get(mid), new Node());
        s.right.keys.addAll(node.keys.subList(mid + 1, node.keys.size())); /*@splitRight*/
        node.keys.subList(mid, node.keys.size()).clear(); /*@splitLeft*/
        if (!node.isLeaf()) {
            s.right.children.addAll(node.children.subList(mid + 1, node.children.size()));
            node.children.subList(mid + 1, node.children.size()).clear();
        }
        return s; /*@splitRet*/
    }
}
`);

function btreeSteps(keys) {
  const rec = new Recorder();
  const { L } = BTREEJ;
  const MAX = 3;
  let idc = 0;
  const mk = () => ({ id: `b${idc++}`, keys: [], children: [] });
  let root = mk();

  const S = (flags = {}, hlKeys = {}, extra = {}) => {
    const ser = (n) => ({ id: n.id, keys: n.keys.slice(), children: n.children.map(ser), state: flags[n.id] || '', hlKeys: hlKeys[n.id] || [] });
    return Object.assign({ btree: ser(root), caption: 'B-Tree of order 4: every node holds at most 3 keys; all leaves are on the same level.' }, extra);
  };

  // Computes the split without touching the tree; apply() performs it when the parent absorbs it.
  function planSplit(node) {
    const mid = Math.floor(node.keys.length / 2);
    const median = node.keys[mid];
    const right = mk();
    right.keys = node.keys.slice(mid + 1);
    right.children = node.children.slice(mid + 1);
    const leftKeys = node.keys.slice(0, mid);
    const leftChildren = node.children.slice(0, mid + 1);
    return { median, right, leftKeys, node, mid, apply() { node.keys = leftKeys; node.children = leftChildren; } };
  }

  function split(node) {
    const plan = planSplit(node);
    const { median, right, leftKeys } = plan;
    rec.add(L.splitMid, `Split the overfull node [${node.keys.join(', ')}] at its middle key ${median} (index ${plan.mid}). The median will move UP one level.`, S({ [node.id]: 'mk' }, { [node.id]: [String(median)] }));
    rec.add(L.splitRight, `Keys right of the median, [${right.keys.join(', ') || '–'}], move into a brand-new right sibling node.`, S({ [node.id]: 'mk' }, { [node.id]: right.keys.map(String) }, { strip: { label: 'New right node', values: right.keys } }));
    rec.add(L.splitLeft, `The original node keeps only the keys left of the median: [${leftKeys.join(', ') || '–'}].`, S({ [node.id]: 'mk' }, { [node.id]: leftKeys.map(String) }, { strip: { label: 'Left node keeps', values: leftKeys, note: `median ${median} goes up` } }));
    rec.op();
    rec.add(L.splitRet, `Return the median ${median} and the new right node to the parent so it can absorb them.`, S({ [node.id]: 'mk' }, {}, { strip: { label: 'Moving up', values: [median], note: `new right sibling: [${right.keys.join(', ') || '–'}]` } }));
    return plan;
  }

  function ins(node, key) {
    let i = 0;
    while (i < node.keys.length) {
      rec.cmp();
      if (key > node.keys[i]) i += 1; else break;
    }
    rec.add(L.find, node.keys.length
      ? `In node [${node.keys.join(', ')}]: the first key that is not smaller than ${key} sits at position ${i}${i === node.keys.length ? ' (past the end – every key is smaller)' : ''}.`
      : 'The root is empty.', S({ [node.id]: 'hl' }));
    if (i < node.keys.length) rec.cmp();
    if (i < node.keys.length && node.keys[i] === key) {
      rec.add(L.dup, `${key} is already stored in this node, so the duplicate is ignored.`, S({ [node.id]: 'hl' }, { [node.id]: [String(key)] }));
      return null;
    }
    if (node.children.length === 0) {
      node.keys.splice(i, 0, key);
      rec.op();
      const over = node.keys.length > MAX;
      rec.add(L.leafAdd, `This is a leaf, so insert ${key} here at position ${i}, keeping the keys sorted.${over ? ` The node now has ${node.keys.length} keys – more than the maximum ${MAX}!` : ''}`, S({ [node.id]: over ? 'mk' : 'hl' }, { [node.id]: [String(key)] }));
    } else {
      rec.add(L.descend, `Not a leaf: ${key} belongs in the subtree between the keys around position ${i}, so go down into child ${i}.`, S({ [node.id]: 'hl', [node.children[i].id]: 'vis' }));
      const s = ins(node.children[i], key);
      if (s) {
        s.apply();
        node.keys.splice(i, 0, s.median);
        node.children.splice(i + 1, 0, s.right);
        rec.op();
        const over = node.keys.length > MAX;
        rec.add(L.absorb, `The child split: median ${s.median} moves up into this node and the new right sibling becomes the next child.${over ? ` This node now has ${node.keys.length} keys – too many!` : ''}`, S({ [node.id]: over ? 'mk' : 'hl' }, { [node.id]: [String(s.median)] }));
      }
    }
    if (node.keys.length > MAX) {
      rec.cmp();
      rec.add(L.overflow, `[${node.keys.join(', ')}] has ${node.keys.length} keys, which exceeds the limit of ${MAX}. This node must split.`, S({ [node.id]: 'mk' }));
      return split(node);
    }
    return null;
  }

  rec.add(L.intro, 'A B-Tree keeps many sorted keys in each node and stays perfectly balanced: all leaves are at the same depth. When a node gets too full it SPLITS, pushing its middle key up. Databases and file systems use B-Trees because they need very few disk reads.', S());

  keys.forEach((key) => {
    rec.add(L.insert, `insert(${key}): descend from the root to the correct leaf.`, S({ [root.id]: 'hl' }));
    const s = ins(root, key);
    if (s) {
      rec.add(L.rootSplit, `The root itself split, so the tree needs a new root above it – this is the only way a B-Tree grows taller.`, S({ [root.id]: 'mk' }, {}, { strip: { label: 'Moving up', values: [s.median], note: `new right sibling: [${s.right.keys.join(', ') || '–'}]` } }));
      s.apply();
      const nr = mk();
      nr.keys = [s.median];
      nr.children = [root, s.right];
      root = nr;
      rec.op();
      rec.add(L.newRoot, `New root [${s.median}] created. The tree is now one level taller, and still perfectly balanced.`, S({ [root.id]: 'hl' }, { [root.id]: [String(s.median)] }));
    }
  });

  let height = 1;
  for (let n = root; n.children.length; n = n.children[0]) height += 1;
  rec.add(L.intro, `Done. The B-Tree has height ${height}, and every leaf sits at that same depth.`, S());
  return rec.steps;
}

/* ===================================================================== */
/* Min Heap                                                              */
/* ===================================================================== */

const HEAPJ = compileJava(String.raw`
class MinHeap { /*@intro*/
    private int[] heap = new int[32];
    private int size = 0;

    void insert(int value) {
        heap[size] = value; /*@insPlace*/
        int i = size++;
        while (i > 0 && heap[(i - 1) / 2] > heap[i]) { /*@insCmp*/
            swap((i - 1) / 2, i); /*@insSwap*/
            i = (i - 1) / 2;
        }
    }

    int extractMin() {
        int min = heap[0]; /*@exMin*/
        heap[0] = heap[--size]; /*@exMove*/
        int i = 0; /*@exStart*/
        while (true) {
            int l = 2 * i + 1, r = 2 * i + 2, smallest = i; /*@exChildren*/
            if (l < size && heap[l] < heap[smallest]) smallest = l; /*@exCmpL*/
            if (r < size && heap[r] < heap[smallest]) smallest = r; /*@exCmpR*/
            if (smallest == i) break; /*@exDone*/
            swap(i, smallest); /*@exSwap*/
            i = smallest;
        }
        return min; /*@exRet*/
    }

    private void swap(int a, int b) {
        int t = heap[a];
        heap[a] = heap[b];
        heap[b] = t;
    }
}
`);

const HEAP_SPECS = {
  insert: { n: 1, ex: 'insert 2' },
  extract: { n: 0, ex: 'extractMin' }
};
const HEAP_ALIASES = { extractmin: 'extract', 'extract-min': 'extract', pop: 'extract', remove: 'extract', add: 'insert', push: 'insert' };

function heapSteps(init, ops) {
  const rec = new Recorder();
  const { L } = HEAPJ;
  let items = [];
  let idc = 0;
  const tree = (i) => (i < items.length ? { id: `h${items[i].id}`, label: String(items[i].v), left: tree(2 * i + 1), right: tree(2 * i + 2) } : null);
  const S = (o = {}) => {
    const { hl = [], mk = [], note } = o;
    return {
      tree: tree(0),
      highlight: hl.map((i) => `h${items[i].id}`),
      marked: mk.map((i) => `h${items[i].id}`),
      strip: { label: 'Array', values: items.map((x) => x.v), highlight: hl, note },
      caption: 'Parent of index i is (i−1)/2; children are 2i+1 and 2i+2. Every parent ≤ its children, so the minimum is always at the root.'
    };
  };
  const swap = (a, b) => { const t = items[a]; items[a] = items[b]; items[b] = t; };

  function insert(v) {
    const idx = items.length;
    if (idx >= 31) { rec.add(L.insPlace, `The demo heap is limited to 31 values, so insert(${v}) is skipped.`, S()); return; }
    items.push({ id: idc++, v });
    rec.op();
    rec.add(L.insPlace, `insert(${v}): put it in the first free array slot, index ${idx} – the next free spot in the bottom row of the tree.`, S({ hl: [idx] }));
    let i = idx;
    while (i > 0) {
      const p = Math.floor((i - 1) / 2);
      rec.cmp();
      if (items[p].v > items[i].v) {
        rec.add(L.insCmp, `Parent ${items[p].v} > child ${items[i].v}: the min-heap rule is broken.`, S({ hl: [i], mk: [p] }));
        swap(p, i);
        rec.op();
        rec.add(L.insSwap, `Swap them: ${items[p].v} bubbles up one level (index ${i} → ${p}).`, S({ hl: [p], mk: [i] }));
        i = p;
      } else {
        rec.add(L.insCmp, `Parent ${items[p].v} ≤ child ${items[i].v}: the heap rule holds, so ${items[i].v} stays here.`, S({ hl: [i], mk: [p] }));
        return;
      }
    }
    rec.add(L.insCmp, `${items[0].v} reached the root, so it cannot move up any further.`, S({ hl: [0] }));
  }

  function extract() {
    if (items.length === 0) { rec.add(L.exMin, 'extractMin(): the heap is empty, so there is nothing to remove.', S()); return; }
    const min = items[0];
    rec.add(L.exMin, `extractMin(): the smallest value is always the root: ${min.v}. Remember it.`, S({ hl: [0] }));
    const last = items.pop();
    rec.op();
    if (items.length === 0) {
      rec.add(L.exMove, `${min.v} was the only element, so the heap is now empty.`, S());
      rec.add(L.exRet, `Return ${min.v}.`, S());
      return;
    }
    items[0] = last;
    rec.add(L.exMove, `Move the LAST element (${last.v}) to the root so the tree stays complete. It probably violates the heap rule now.`, S({ hl: [0] }));
    rec.add(L.exStart, `Sift ${last.v} down: start at index 0.`, S({ hl: [0] }));
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = 2 * i + 2;
      let smallest = i;
      rec.add(L.exChildren, l < items.length ? `Look at the children of index ${i}: ${items[l].v}${r < items.length ? ` and ${items[r].v}` : ''}.` : `Index ${i} has no children, so it is a leaf.`, S({ hl: [i], mk: [l, r].filter((x) => x < items.length) }));
      if (l < items.length) {
        rec.cmp();
        const lt = items[l].v < items[smallest].v;
        rec.add(L.exCmpL, `Left child ${items[l].v} < ${items[smallest].v}? ${lt ? 'Yes – it becomes the smallest candidate.' : 'No.'}`, S({ hl: [i], mk: [l] }));
        if (lt) smallest = l;
      }
      if (r < items.length) {
        rec.cmp();
        const lt = items[r].v < items[smallest].v;
        rec.add(L.exCmpR, `Right child ${items[r].v} < ${items[smallest].v}? ${lt ? 'Yes – it becomes the smallest candidate.' : 'No.'}`, S({ hl: [i], mk: [r] }));
        if (lt) smallest = r;
      }
      if (smallest === i) {
        rec.add(L.exDone, `${items[i].v} is not larger than its children – the heap rule holds again. Done sifting.`, S({ hl: [i] }));
        break;
      }
      swap(i, smallest);
      rec.op();
      rec.add(L.exSwap, `Swap with the smaller child: ${items[i].v} moves up, ${items[smallest].v} keeps sinking (index ${i} → ${smallest}).`, S({ hl: [smallest], mk: [i] }));
      i = smallest;
    }
    rec.add(L.exRet, `Return the removed minimum ${min.v}.`, S({ hl: [0] }));
  }

  rec.add(L.intro, 'A Min Heap is a complete binary tree stored in an array where every parent is ≤ its children, so the smallest element is always at the root. insert bubbles a value UP; extractMin sifts a value DOWN. Both take O(log n).', S());
  init.forEach(insert);
  ops.forEach(({ name, args }) => { if (name === 'insert') insert(args[0]); else extract(); });
  rec.add(L.intro, `Done. The heap holds ${items.length} value${items.length === 1 ? '' : 's'}${items.length ? `; the minimum is ${items[0].v}` : ''}.`, S());
  return rec.steps;
}

/* ===================================================================== */
/* Traversals                                                            */
/* ===================================================================== */

const NODE_CLASS = `class Node {
    int val;
    Node left, right;
    Node(int val) { this.val = val; }
}
`;

const INORDER = compileJava(`${NODE_CLASS}
static void inorder(Node node) {
    if (node == null) return; /*@base*/
    inorder(node.left); /*@left*/
    System.out.print(node.val + " "); /*@visit*/
    inorder(node.right); /*@right*/
} /*@end*/
`);

const PREORDER = compileJava(`${NODE_CLASS}
static void preorder(Node node) {
    if (node == null) return; /*@base*/
    System.out.print(node.val + " "); /*@visit*/
    preorder(node.left); /*@left*/
    preorder(node.right); /*@right*/
} /*@end*/
`);

const POSTORDER = compileJava(`${NODE_CLASS}
static void postorder(Node node) {
    if (node == null) return; /*@base*/
    postorder(node.left); /*@left*/
    postorder(node.right); /*@right*/
    System.out.print(node.val + " "); /*@visit*/
} /*@end*/
`);

const TRAVERSAL_INFO = {
  in: { java: INORDER, name: 'inorder', title: 'Inorder', rule: 'left subtree → node → right subtree', use: 'On a BST this visits the keys in sorted order.' },
  pre: { java: PREORDER, name: 'preorder', title: 'Preorder', rule: 'node → left subtree → right subtree', use: 'The root always comes first – handy for copying or serializing a tree.' },
  post: { java: POSTORDER, name: 'postorder', title: 'Postorder', rule: 'left subtree → right subtree → node', use: 'Children are always visited before their parent – handy for deleting a tree or evaluating expressions.' }
};

function buildPlainBst(keys) {
  let root = null;
  keys.forEach((k) => {
    const nn = { key: k, left: null, right: null };
    if (!root) { root = nn; return; }
    let c = root;
    for (;;) {
      if (k === c.key) return;
      const dir = k < c.key ? 'left' : 'right';
      if (!c[dir]) { c[dir] = nn; return; }
      c = c[dir];
    }
  });
  return root;
}

function traversalSteps(keys, kind) {
  const info = TRAVERSAL_INFO[kind];
  const { L } = info.java;
  const rec = new Recorder();
  const root = buildPlainBst(keys);
  const toNode = (n) => (n ? { id: String(n.key), label: String(n.key), left: toNode(n.left), right: toNode(n.right) } : null);
  const treeObj = toNode(root);
  const out = [];
  const visited = [];
  const S = (o = {}) => Object.assign({ tree: treeObj, highlight: [], visited: visited.slice(), path: [], strip: { label: 'Output', values: out.slice() } }, o);

  rec.add(L.base, `${info.title} traversal visits every node exactly once in the order: ${info.rule}. ${info.use} The tree below is the BST built from your keys.`, S());

  function walk(n, stack) {
    rec.cmp();
    if (!n) {
      rec.add(L.base, 'The node is null – there is nothing to visit here, so return to the caller.', S({ path: stack.slice(), highlight: stack.length ? [stack[stack.length - 1]] : [] }));
      return;
    }
    const id = String(n.key);
    const here = stack.concat(id);
    const goLeft = () => {
      rec.add(L.left, `At ${n.key}: recurse into its left subtree${n.left ? ` (root ${n.left.key})` : ' (empty)'}.`, S({ highlight: [id], path: here.slice() }));
      walk(n.left, here);
    };
    const goRight = () => {
      rec.add(L.right, `At ${n.key}: recurse into its right subtree${n.right ? ` (root ${n.right.key})` : ' (empty)'}.`, S({ highlight: [id], path: here.slice() }));
      walk(n.right, here);
    };
    const visit = () => {
      out.push(n.key);
      visited.push(id);
      rec.op();
      rec.add(L.visit, `VISIT ${n.key}: print it. Output so far: ${out.join(' ')}`, S({ highlight: [id], path: here.slice() }));
    };
    if (kind === 'in') { goLeft(); visit(); goRight(); }
    else if (kind === 'pre') { visit(); goLeft(); goRight(); }
    else { goLeft(); goRight(); visit(); }
  }

  walk(root, []);
  rec.add(L.end, `${info.title} traversal finished: ${out.join(' ')}. It made ${rec.comparisons} null checks and ${rec.operations} visits.`, S());
  return rec.steps;
}

/* ===================================================================== */
/* Registry                                                              */
/* ===================================================================== */

export const treeAlgorithms = [
  {
    id: 'bst',
    name: 'Binary Search Tree',
    category: 'Trees',
    kind: 'tree',
    complexity: { best: 'O(log n)', average: 'O(log n)', worst: 'O(n)', space: 'O(n)' },
    description: 'Smaller keys go left, larger keys go right. Insert, search and delete (all three delete cases).',
    java: BSTJ.code,
    input: { label: 'Keys to insert (in order)', placeholder: 'e.g. 50, 30, 70, 20, 40, 60, 80', default: '50, 30, 70, 20, 40, 60, 80', random: () => randomUniqueList(8), presets: [{ label: 'Balanced', value: '50, 30, 70, 20, 40, 60, 80' }, { label: 'Skewed (worst case)', value: '10, 20, 30, 40, 50, 60' }] },
    extra: { label: 'Then run', placeholder: 'e.g. search 60, delete 30, insert 65', default: 'search 60, delete 30, delete 50' },
    build(inputStr, extraStr) {
      const keys = parseKeys(inputStr);
      const ops = String(extraStr || '').trim() ? parseOps(extraStr, BST_SPECS) : [];
      return { steps: bstSteps(keys, ops), data: keys };
    }
  },
  {
    id: 'avl',
    name: 'AVL Tree',
    category: 'Trees',
    kind: 'tree',
    complexity: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)', space: 'O(n)' },
    description: 'A self-balancing BST. Balance factors are shown beside each node; LL, RR, LR and RL rotations restore balance.',
    java: AVLJ.code,
    input: {
      label: 'Keys to insert (in order)',
      placeholder: 'e.g. 10, 20, 30, 40, 50, 25',
      default: '10, 20, 30, 40, 50, 25',
      random: () => randomUniqueList(8),
      presets: [
        { label: 'LL case', value: '30, 20, 10' },
        { label: 'RR case', value: '10, 20, 30' },
        { label: 'LR case', value: '30, 10, 20' },
        { label: 'RL case', value: '10, 30, 20' },
        { label: 'All four', value: '50, 20, 70, 10, 30, 5, 3, 80, 90, 25, 27' }
      ]
    },
    build(inputStr) {
      const keys = parseKeys(inputStr, 14);
      return { steps: avlSteps(keys), data: keys };
    }
  },
  {
    id: 'btree',
    name: 'B-Tree',
    category: 'Trees',
    kind: 'tree',
    complexity: { best: 'O(log n)', average: 'O(log n)', worst: 'O(log n)', space: 'O(n)' },
    description: 'Multi-key nodes (max 3). Overfull nodes split and push their median key up, keeping all leaves at one depth.',
    java: BTREEJ.code,
    input: { label: 'Keys to insert (in order)', placeholder: 'e.g. 10, 20, 5, 6, 12, 30, 7, 17', default: '10, 20, 5, 6, 12, 30, 7, 17', random: () => randomUniqueList(10) },
    build(inputStr) {
      const keys = parseKeys(inputStr, 16);
      return { steps: btreeSteps(keys), data: keys };
    }
  },
  {
    id: 'min-heap',
    name: 'Min Heap',
    category: 'Trees',
    kind: 'tree',
    complexity: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)', space: 'O(n)' },
    description: 'A complete binary tree stored in an array where every parent ≤ its children. Insert bubbles up, extractMin sifts down.',
    java: HEAPJ.code,
    input: { label: 'Values to insert (in order)', placeholder: 'e.g. 35, 20, 8, 15, 4', default: '35, 20, 8, 15, 4', random: () => randomUniqueList(7) },
    extra: { label: 'Then run', placeholder: 'e.g. insert 2, extractMin, extractMin', default: 'insert 2, extractMin, extractMin' },
    build(inputStr, extraStr) {
      const values = parseNumbers(inputStr, { min: 1, max: 15, lo: -99, hi: 999 });
      const ops = String(extraStr || '').trim() ? parseOps(extraStr, HEAP_SPECS, HEAP_ALIASES, 10) : [];
      return { steps: heapSteps(values, ops), data: values };
    }
  }
];

const travInput = {
  label: 'Keys (inserted into a BST in this order)',
  placeholder: 'e.g. 50, 30, 70, 20, 40, 60, 80',
  default: '50, 30, 70, 20, 40, 60, 80',
  random: () => randomUniqueList(8)
};

export const traversalAlgorithms = ['in', 'pre', 'post'].map((kind) => ({
  id: `${TRAVERSAL_INFO[kind].name}`,
  name: `${TRAVERSAL_INFO[kind].title} Traversal`,
  category: 'Tree Traversal',
  kind: 'tree',
  complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(h)' },
  description: `${TRAVERSAL_INFO[kind].rule}. ${TRAVERSAL_INFO[kind].use}`,
  java: TRAVERSAL_INFO[kind].java.code,
  input: travInput,
  build(inputStr) {
    const keys = parseKeys(inputStr, 15);
    return { steps: traversalSteps(keys, kind), data: keys };
  }
}));

export const getTreeAlgorithm = (id) => treeAlgorithms.concat(traversalAlgorithms).find((a) => a.id === id);
