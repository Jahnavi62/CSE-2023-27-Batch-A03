/**
 * Searching algorithms (Linear Search, Binary Search) & Linear Data Structures
 * (Array, Singly Linked List, Stack, Queue) + shared `parseOps` helper used by trees.js.
 */

import { compileJava, Recorder, parseNumbers, randomList, randomUniqueList } from './sorting.js';

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Parses comma-separated operation commands like:
 *   "insert 65, search 60, delete 30" or "push 10, pop, peek"
 */
export function parseOps(str, specs, aliases = {}, maxOps = 12) {
  const parts = String(str == null ? '' : str).split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
  if (parts.length > maxOps) throw new Error(`Please enter at most ${maxOps} operations at a time.`);
  return parts.map((raw) => {
    const tokens = raw.split(/\s+/);
    const rawName = tokens[0].toLowerCase();
    const name = aliases[rawName] || rawName;
    const spec = specs[name];
    if (!spec) {
      const examples = Object.values(specs).map((s) => s.ex).join(', ');
      throw new Error(`Unknown command "${tokens[0]}". Try: ${examples}`);
    }
    const args = tokens.slice(1);
    if (args.length !== spec.n) {
      throw new Error(`Command "${tokens[0]}" needs ${spec.n} number${spec.n === 1 ? '' : 's'} (example: ${spec.ex}).`);
    }
    const nums = args.map((a) => {
      const v = Number(a);
      if (!Number.isInteger(v)) throw new Error(`Argument "${a}" in "${raw}" must be a whole number.`);
      return v;
    });
    return { name, args: nums };
  });
}

const bars = (values, o = {}) => Object.assign({
  mode: 'bars', values: values.slice(), compare: [], swap: [], done: [], highlight: [], found: [], dim: [], pointers: {}
}, o);

const cells = (mode, values, o = {}) => Object.assign({
  mode, values: values.slice(), compare: [], swap: [], done: [], highlight: [], found: [], pointers: {}
}, o);

/* ===================== Linear Search ===================== */

const LINEAR_SEARCH = compileJava(String.raw`
public static int linearSearch(int[] arr, int target) {
    for (int i = 0; i < arr.length; i++) { /*@loop*/
        if (arr[i] == target) { /*@cmp*/
            return i; /*@found*/
        }
    }
    return -1; /*@miss*/
} /*@end*/
`);

function linearSearchSteps(arr, target) {
  const rec = new Recorder();
  const { L } = LINEAR_SEARCH;
  const checked = [];
  rec.add(L.loop, `Linear Search checks each element from left to right until it finds ${target} or reaches the end.`, bars(arr));
  for (let i = 0; i < arr.length; i += 1) {
    rec.cmp();
    const match = arr[i] === target;
    rec.add(L.cmp, `Check index ${i}: is arr[${i}] = ${arr[i]} equal to target ${target}? ${match ? 'Yes!' : 'No.'}`, bars(arr, { compare: [i], dim: checked.slice(), pointers: { i } }));
    if (match) {
      rec.add(L.found, `Found ${target} at index ${i} after ${rec.comparisons} comparison${rec.comparisons === 1 ? '' : 's'}!`, bars(arr, { found: [i], dim: checked.slice(), pointers: { i } }));
      return rec.steps;
    }
    checked.push(i);
  }
  rec.add(L.miss, `${target} is not in the array. Checked all ${arr.length} elements and returning -1.`, bars(arr, { dim: checked }));
  return rec.steps;
}

/* ===================== Binary Search ===================== */

const BINARY_SEARCH = compileJava(String.raw`
public static int binarySearch(int[] arr, int target) {
    int low = 0, high = arr.length - 1; /*@init*/
    while (low <= high) { /*@while*/
        int mid = low + (high - low) / 2; /*@mid*/
        if (arr[mid] == target) return mid; /*@eq*/
        if (arr[mid] < target) low = mid + 1; /*@goRight*/
        else high = mid - 1; /*@goLeft*/
    }
    return -1; /*@miss*/
} /*@end*/
`);

function binarySearchSteps(rawArr, target) {
  const arr = rawArr.slice().sort((a, b) => a - b);
  const rec = new Recorder();
  const { L } = BINARY_SEARCH;
  rec.add(L.init, `Binary Search requires a sorted array. Sorted input: [${arr.join(', ')}]. Set low = 0 and high = ${arr.length - 1}.`, bars(arr, { pointers: { low: 0, high: arr.length - 1 } }));
  let low = 0;
  let high = arr.length - 1;
  while (low <= high) {
    const mid = Math.floor(low + (high - low) / 2);
    rec.add(L.mid, `Active range [${low}..${high}]. Middle index mid = ${mid} (value ${arr[mid]}).`, bars(arr, { range: [low, high], highlight: [mid], pointers: { low, mid, high } }));
    rec.cmp();
    if (arr[mid] === target) {
      rec.add(L.eq, `arr[${mid}] == ${target}: target found in ${rec.comparisons} comparison${rec.comparisons === 1 ? '' : 's'}!`, bars(arr, { range: [low, high], found: [mid], pointers: { mid } }));
      return rec.steps;
    }
    rec.cmp();
    if (arr[mid] < target) {
      rec.add(L.goRight, `${arr[mid]} < ${target}, so discard the left half [${low}..${mid}] and move low = ${mid + 1}.`, bars(arr, { range: [low, high], compare: [mid], pointers: { low, mid, high } }));
      low = mid + 1;
    } else {
      rec.add(L.goLeft, `${arr[mid]} > ${target}, so discard the right half [${mid}..${high}] and move high = ${mid - 1}.`, bars(arr, { range: [low, high], compare: [mid], pointers: { low, mid, high } }));
      high = mid - 1;
    }
  }
  rec.add(L.miss, `low (${low}) > high (${high}): search space is empty. ${target} is not in the array.`, bars(arr, { dim: arr.map((_, i) => i) }));
  return rec.steps;
}

/* ===================== Array Operations ===================== */

const ARRAY_JAVA = compileJava(String.raw`
// Fixed-capacity dynamic array operations
int[] insertAt(int[] arr, int idx, int val) {
    int[] next = new int[arr.length + 1]; /*@insAlloc*/
    for (int i = 0; i < idx; i++) next[i] = arr[i]; /*@insLeft*/
    next[idx] = val; /*@insPlace*/
    for (int i = idx; i < arr.length; i++) next[i + 1] = arr[i]; /*@insShift*/
    return next; /*@insRet*/
}

int[] deleteAt(int[] arr, int idx) {
    int[] next = new int[arr.length - 1]; /*@delAlloc*/
    for (int i = 0; i < idx; i++) next[i] = arr[i]; /*@delLeft*/
    for (int i = idx + 1; i < arr.length; i++) next[i - 1] = arr[i]; /*@delShift*/
    return next; /*@delRet*/
}
`);

function arraySteps(init, ops) {
  const rec = new Recorder();
  const { L } = ARRAY_JAVA;
  const a = init.slice();
  rec.add(L.insAlloc, 'Arrays store elements in contiguous memory: O(1) index lookup, O(n) insert/delete because elements must shift.', cells('cells', a));
  ops.forEach(({ name, args }) => {
    if (name === 'insert') {
      const [idx, val] = args;
      if (idx < 0 || idx > a.length) {
        rec.add(L.insAlloc, `Cannot insert at index ${idx} (valid range: 0..${a.length}).`, cells('cells', a));
        return;
      }
      rec.add(L.insShift, `Insert ${val} at index ${idx}: shift elements [${idx}..${a.length - 1}] right by one slot.`, cells('cells', a, { highlight: a.map((_, i) => i).filter((i) => i >= idx), pointers: { idx } }));
      a.splice(idx, 0, val);
      rec.op(a.length - idx);
      rec.add(L.insPlace, `Placed ${val} at index ${idx}.`, cells('cells', a, { found: [idx], pointers: { idx } }));
    } else if (name === 'delete') {
      const [idx] = args;
      if (idx < 0 || idx >= a.length) {
        rec.add(L.delAlloc, `Cannot delete index ${idx} (valid range: 0..${a.length - 1}).`, cells('cells', a));
        return;
      }
      rec.add(L.delShift, `Delete element ${a[idx]} at index ${idx} and shift remaining elements left.`, cells('cells', a, { swap: [idx], pointers: { idx } }));
      a.splice(idx, 1);
      rec.op(a.length - idx + 1);
      rec.add(L.delRet, `Deleted index ${idx}. Array now has ${a.length} elements.`, cells('cells', a));
    }
  });
  return rec.steps;
}

/* ===================== Singly Linked List ===================== */

const LIST_JAVA = compileJava(String.raw`
class Node { int val; Node next; Node(int v) { val = v; } }

void insertHead(int val) {
    Node nn = new Node(val); /*@headNew*/
    nn.next = head; /*@headLink*/
    head = nn; /*@headDone*/
}

void insertTail(int val) {
    Node nn = new Node(val); /*@tailNew*/
    if (head == null) { head = nn; return; }
    Node cur = head;
    while (cur.next != null) cur = cur.next; /*@tailWalk*/
    cur.next = nn; /*@tailDone*/
}

void deleteVal(int val) {
    if (head == null) return;
    if (head.val == val) { head = head.next; return; } /*@delHead*/
    Node cur = head;
    while (cur.next != null && cur.next.val != val) cur = cur.next; /*@delWalk*/
    if (cur.next != null) cur.next = cur.next.next; /*@delBypass*/
}
`);

function linkedListSteps(init, ops) {
  const rec = new Recorder();
  const { L } = LIST_JAVA;
  const list = init.slice();
  const ptrs = () => (list.length ? { head: 0, tail: list.length - 1 } : {});
  rec.add(L.headNew, 'A Singly Linked List chains nodes via next pointers. Inserting at head is O(1); reaching the tail or searching takes O(n).', cells('linked', list, { pointers: ptrs() }));

  ops.forEach(({ name, args }) => {
    const val = args[0];
    if (name === 'inserthead') {
      list.unshift(val);
      rec.op();
      rec.add(L.headDone, `insertHead(${val}): create node ${val}, point it to old head, and update head in O(1).`, cells('linked', list, { found: [0], pointers: ptrs() }));
    } else if (name === 'inserttail') {
      for (let i = 0; i < list.length; i += 1) {
        rec.cmp();
        rec.add(L.tailWalk, `Walk to tail: visiting node ${list[i]} (index ${i}).`, cells('linked', list, { compare: [i], pointers: { head: 0, cur: i } }));
      }
      list.push(val);
      rec.op();
      rec.add(L.tailDone, `insertTail(${val}): link last node to new node ${val}.`, cells('linked', list, { found: [list.length - 1], pointers: ptrs() }));
    } else if (name === 'delete') {
      const idx = list.indexOf(val);
      for (let i = 0; i <= (idx === -1 ? list.length - 1 : idx); i += 1) {
        rec.cmp();
        rec.add(L.delWalk, `Inspecting node ${list[i]} while looking for ${val}.`, cells('linked', list, { compare: [i], pointers: { head: 0, cur: i } }));
      }
      if (idx === -1) {
        rec.add(L.delBypass, `${val} was not found in the list.`, cells('linked', list, { pointers: ptrs() }));
      } else {
        list.splice(idx, 1);
        rec.op();
        rec.add(idx === 0 ? L.delHead : L.delBypass, `Removed ${val} by updating the next pointer.`, cells('linked', list, { pointers: ptrs() }));
      }
    }
  });
  return rec.steps;
}

/* ===================== Stack & Queue ===================== */

const STACK_JAVA = compileJava(String.raw`
class ArrayStack {
    int[] data = new int[32];
    int top = -1;

    void push(int val) {
        data[++top] = val; /*@push*/
    }

    int pop() {
        if (top < 0) throw new IllegalStateException("Empty"); /*@empty*/
        return data[top--]; /*@pop*/
    }

    int peek() {
        return data[top]; /*@peek*/
    }
}
`);

function stackSteps(init, ops) {
  const rec = new Recorder();
  const { L } = STACK_JAVA;
  const st = init.slice();
  const ptr = () => (st.length ? { top: st.length - 1 } : {});
  rec.add(L.push, 'Stack (LIFO – Last In, First Out): push, pop and peek all operate at the top in O(1) time.', cells('stack', st, { pointers: ptr() }));
  ops.forEach(({ name, args }) => {
    if (name === 'push') {
      st.push(args[0]);
      rec.op();
      rec.add(L.push, `push(${args[0]}): increment top to ${st.length - 1} and store ${args[0]}.`, cells('stack', st, { found: [st.length - 1], pointers: ptr() }));
    } else if (name === 'pop') {
      if (!st.length) {
        rec.add(L.empty, 'pop(): stack underflow — stack is already empty.', cells('stack', st));
        return;
      }
      const v = st.pop();
      rec.op();
      rec.add(L.pop, `pop(): removed ${v} from the top.`, cells('stack', st, { pointers: ptr() }));
    } else if (name === 'peek') {
      if (!st.length) {
        rec.add(L.empty, 'peek(): stack is empty.', cells('stack', st));
        return;
      }
      rec.cmp();
      rec.add(L.peek, `peek(): top element is ${st[st.length - 1]}.`, cells('stack', st, { highlight: [st.length - 1], pointers: ptr() }));
    }
  });
  return rec.steps;
}

const QUEUE_JAVA = compileJava(String.raw`
class ArrayQueue {
    LinkedList<Integer> q = new LinkedList<>();

    void enqueue(int val) {
        q.addLast(val); /*@enq*/
    }

    int dequeue() {
        if (q.isEmpty()) throw new IllegalStateException("Empty"); /*@empty*/
        return q.removeFirst(); /*@deq*/
    }

    int peek() {
        return q.getFirst(); /*@peek*/
    }
}
`);

function queueSteps(init, ops) {
  const rec = new Recorder();
  const { L } = QUEUE_JAVA;
  const q = init.slice();
  const ptr = () => (q.length ? { front: 0, rear: q.length - 1 } : {});
  rec.add(L.enq, 'Queue (FIFO – First In, First Out): elements enter at the rear (enqueue) and leave from the front (dequeue) in O(1).', cells('queue', q, { pointers: ptr() }));
  ops.forEach(({ name, args }) => {
    if (name === 'enqueue') {
      q.push(args[0]);
      rec.op();
      rec.add(L.enq, `enqueue(${args[0]}): add ${args[0]} at the rear (index ${q.length - 1}).`, cells('queue', q, { found: [q.length - 1], pointers: ptr() }));
    } else if (name === 'dequeue') {
      if (!q.length) {
        rec.add(L.empty, 'dequeue(): queue is empty.', cells('queue', q));
        return;
      }
      const v = q.shift();
      rec.op();
      rec.add(L.deq, `dequeue(): removed ${v} from the front.`, cells('queue', q, { pointers: ptr() }));
    } else if (name === 'peek') {
      if (!q.length) {
        rec.add(L.empty, 'peek(): queue is empty.', cells('queue', q));
        return;
      }
      rec.cmp();
      rec.add(L.peek, `peek(): front element is ${q[0]}.`, cells('queue', q, { highlight: [0], pointers: ptr() }));
    }
  });
  return rec.steps;
}

/* ===================== Registries ===================== */

export const searchingAlgorithms = [
  {
    id: 'linear-search',
    name: 'Linear Search',
    category: 'Searching',
    kind: 'array',
    complexity: { best: 'O(1)', average: 'O(n)', worst: 'O(n)', space: 'O(1)' },
    description: 'Checks elements sequentially from left to right until the target is found or the array ends.',
    java: LINEAR_SEARCH.code,
    input: { label: 'Array (comma-separated)', placeholder: 'e.g. 14, 7, 23, 42, 8, 19', default: '14, 7, 23, 42, 8, 19', random: () => randomList(8, 60) },
    extra: { label: 'Target value', placeholder: 'e.g. 42', default: '42' },
    build(inputStr, extraStr) {
      const arr = parseNumbers(inputStr, { min: 1, max: 30 });
      const [target] = parseNumbers(extraStr, { min: 1, max: 1 });
      return { steps: linearSearchSteps(arr, target), data: arr };
    }
  },
  {
    id: 'binary-search',
    name: 'Binary Search',
    category: 'Searching',
    kind: 'array',
    complexity: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)', space: 'O(1)' },
    description: 'Repeatedly halves a sorted search range by comparing the target with the middle element.',
    java: BINARY_SEARCH.code,
    input: { label: 'Sorted array (auto-sorted if needed)', placeholder: 'e.g. 4, 11, 18, 25, 34, 47, 64, 90', default: '4, 11, 18, 25, 34, 47, 64, 90', random: () => randomUniqueList(9, 95).split(', ').map(Number).sort((a, b) => a - b).join(', ') },
    extra: { label: 'Target value', placeholder: 'e.g. 47', default: '47' },
    build(inputStr, extraStr) {
      const arr = parseNumbers(inputStr, { min: 1, max: 30 });
      const [target] = parseNumbers(extraStr, { min: 1, max: 1 });
      return { steps: binarySearchSteps(arr, target), data: arr };
    }
  }
];

export const linearAlgorithms = [
  {
    id: 'array-ops',
    name: 'Array (Insert & Delete)',
    category: 'Linear Structures',
    kind: 'array',
    complexity: { best: 'O(1)', average: 'O(n)', worst: 'O(n)', space: 'O(n)' },
    description: 'Contiguous indexed memory: O(1) lookup, O(n) shifting on middle insert/delete.',
    java: ARRAY_JAVA.code,
    input: { label: 'Initial array', placeholder: 'e.g. 10, 20, 30, 40', default: '10, 20, 30, 40', random: () => randomList(5, 50) },
    extra: { label: 'Operations', placeholder: 'e.g. insert 2 25, delete 1', default: 'insert 2 25, delete 1' },
    build(inputStr, extraStr) {
      const arr = parseNumbers(inputStr, { min: 1, max: 16 });
      const ops = String(extraStr || '').trim() ? parseOps(extraStr, { insert: { n: 2, ex: 'insert 2 25' }, delete: { n: 1, ex: 'delete 1' } }) : [];
      return { steps: arraySteps(arr, ops), data: arr };
    }
  },
  {
    id: 'linked-list',
    name: 'Singly Linked List',
    category: 'Linear Structures',
    kind: 'array',
    complexity: { best: 'O(1)', average: 'O(n)', worst: 'O(n)', space: 'O(n)' },
    description: 'Nodes connected by next pointers: O(1) head insertion, O(n) traversal.',
    java: LIST_JAVA.code,
    input: { label: 'Initial nodes', placeholder: 'e.g. 10, 20, 30', default: '10, 20, 30', random: () => randomUniqueList(4, 50) },
    extra: { label: 'Operations', placeholder: 'e.g. insertHead 5, insertTail 40, delete 20', default: 'insertHead 5, insertTail 40, delete 20' },
    build(inputStr, extraStr) {
      const arr = parseNumbers(inputStr, { min: 0, max: 14 });
      const ops = String(extraStr || '').trim()
        ? parseOps(extraStr, { inserthead: { n: 1, ex: 'insertHead 5' }, inserttail: { n: 1, ex: 'insertTail 40' }, delete: { n: 1, ex: 'delete 20' } }, { add: 'inserttail', push: 'inserthead', remove: 'delete' })
        : [];
      return { steps: linkedListSteps(arr, ops), data: arr };
    }
  },
  {
    id: 'stack',
    name: 'Stack (LIFO)',
    category: 'Linear Structures',
    kind: 'array',
    complexity: { best: 'O(1)', average: 'O(1)', worst: 'O(1)', space: 'O(n)' },
    description: 'Last-In, First-Out structure supporting O(1) push, pop and peek.',
    java: STACK_JAVA.code,
    input: { label: 'Initial stack (bottom → top)', placeholder: 'e.g. 10, 20, 30', default: '10, 20, 30', random: () => randomList(4, 50) },
    extra: { label: 'Operations', placeholder: 'e.g. push 40, peek, pop, pop', default: 'push 40, peek, pop, pop' },
    build(inputStr, extraStr) {
      const arr = parseNumbers(inputStr, { min: 0, max: 14 });
      const ops = String(extraStr || '').trim()
        ? parseOps(extraStr, { push: { n: 1, ex: 'push 40' }, pop: { n: 0, ex: 'pop' }, peek: { n: 0, ex: 'peek' } }, { add: 'push', remove: 'pop', top: 'peek' })
        : [];
      return { steps: stackSteps(arr, ops), data: arr };
    }
  },
  {
    id: 'queue',
    name: 'Queue (FIFO)',
    category: 'Linear Structures',
    kind: 'array',
    complexity: { best: 'O(1)', average: 'O(1)', worst: 'O(1)', space: 'O(n)' },
    description: 'First-In, First-Out structure supporting O(1) enqueue at rear and dequeue at front.',
    java: QUEUE_JAVA.code,
    input: { label: 'Initial queue (front → rear)', placeholder: 'e.g. 10, 20, 30', default: '10, 20, 30', random: () => randomList(4, 50) },
    extra: { label: 'Operations', placeholder: 'e.g. enqueue 40, peek, dequeue', default: 'enqueue 40, peek, dequeue' },
    build(inputStr, extraStr) {
      const arr = parseNumbers(inputStr, { min: 0, max: 14 });
      const ops = String(extraStr || '').trim()
        ? parseOps(extraStr, { enqueue: { n: 1, ex: 'enqueue 40' }, dequeue: { n: 0, ex: 'dequeue' }, peek: { n: 0, ex: 'peek' } }, { add: 'enqueue', push: 'enqueue', pop: 'dequeue', poll: 'dequeue', front: 'peek' })
        : [];
      return { steps: queueSteps(arr, ops), data: arr };
    }
  }
];