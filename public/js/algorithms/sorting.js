/**
 * Sorting algorithms: step generators + synchronized Java source.
 *
 * ALGORITHM ENTRY CONTRACT (shared by every file in js/algorithms/):
 * {
 *   id, name, category, kind: 'array' | 'tree' | 'graph',
 *   complexity: { best, average, worst, space },
 *   description, java,                      // java = source string shown in the code viewer
 *   input: { label, placeholder, default, random() },
 *   extra?: { label, placeholder, default, random?() },   // optional 2nd input (e.g. search target)
 *   build(inputStr, extraStr) -> { steps, graph?, data? } // throws Error('friendly message') on bad input
 * }
 * STEP: { line (1-based Java line), explanation, state (renderer state),
 *         comparisons (cumulative), operations (cumulative) }
 *
 * This file also exports the shared helpers used by the other algorithm modules.
 */

/* ===================== Shared helpers ===================== */

/**
 * Compile a Java template into { code, L } where every line ending in a marker
 * comment like  Slash-Star-@name-Star-Slash  gets its (1-based) line number stored in L.name and the
 * marker removed. Generators then reference L.name instead of hand-counted numbers.
 */
export function compileJava(src) {
  const L = {};
  const lines = src.replace(/^\n/, '').replace(/\n\s*$/, '').split('\n').map((line, i) => {
    const m = line.match(/\s*\/\*@(\w+)\*\/\s*$/);
    if (m) {
      L[m[1]] = i + 1;
      return line.replace(m[0], '');
    }
    return line;
  });
  return { code: lines.join('\n'), L };
}

/** Collects steps and cumulative counters. */
export class Recorder {
  constructor() {
    this.steps = [];
    this.comparisons = 0;
    this.operations = 0;
  }

  cmp(n = 1) { this.comparisons += n; }

  op(n = 1) { this.operations += n; }

  add(line, explanation, state) {
    this.steps.push({ line, explanation, state, comparisons: this.comparisons, operations: this.operations });
  }
}

export function parseNumbers(str, { min = 1, max = 40, lo = -999, hi = 999 } = {}) {
  const parts = String(str == null ? '' : str).split(/[\s,;]+/).filter(Boolean);
  if (parts.length < min) throw new Error(`Please enter at least ${min} number${min > 1 ? 's' : ''}, separated by commas.`);
  if (parts.length > max) throw new Error(`Please use at most ${max} numbers so the animation stays readable.`);
  const nums = parts.map(Number);
  if (nums.some((v) => !Number.isInteger(v))) throw new Error('Only whole numbers are allowed (example: 5, 3, 8, 1).');
  if (nums.some((v) => v < lo || v > hi)) throw new Error(`Numbers must be between ${lo} and ${hi}.`);
  return nums;
}

export function randomList(n = 8, max = 99) {
  return Array.from({ length: n }, () => Math.floor(Math.random() * max) + 1).join(', ');
}

export function randomUniqueList(n = 8, max = 99) {
  const set = new Set();
  while (set.size < Math.min(n, max)) set.add(Math.floor(Math.random() * max) + 1);
  return [...set].join(', ');
}

const bars = (values, o = {}) => Object.assign({ mode: 'bars', values: values.slice(), compare: [], swap: [], done: [], highlight: [], pointers: {} }, o);
const all = (n) => Array.from({ length: n }, (_, i) => i);

/* ===================== Bubble Sort ===================== */

const BUBBLE = compileJava(String.raw`
public static void bubbleSort(int[] arr) {
    int n = arr.length;
    for (int i = 0; i < n - 1; i++) { /*@outer*/
        boolean swapped = false; /*@flag*/
        for (int j = 0; j < n - i - 1; j++) { /*@inner*/
            if (arr[j] > arr[j + 1]) { /*@cmp*/
                int tmp = arr[j]; /*@swap1*/
                arr[j] = arr[j + 1];
                arr[j + 1] = tmp; /*@swap3*/
                swapped = true; /*@setflag*/
            }
        }
        if (!swapped) break; /*@break*/
    }
} /*@end*/
`);

function bubbleSteps(input) {
  const a = input.slice();
  const n = a.length;
  const rec = new Recorder();
  const done = new Set();
  const { L } = BUBBLE;
  const D = () => [...done];

  rec.add(L.outer, `Bubble Sort compares neighbouring elements and swaps them when they are in the wrong order. After every pass the largest remaining value "bubbles" to the end. We start with ${n} unsorted element${n > 1 ? 's' : ''}.`, bars(a));
  let brokeEarly = false;
  for (let i = 0; i < n - 1; i += 1) {
    let swapped = false;
    rec.add(L.flag, `Pass ${i + 1}: walk from the left and compare neighbours. ${i === 0 ? 'Nothing is sorted yet.' : `The last ${i} position${i > 1 ? 's are' : ' is'} already in their final place.`}`, bars(a, { done: D() }));
    for (let j = 0; j < n - i - 1; j += 1) {
      rec.cmp();
      const out = a[j] > a[j + 1];
      rec.add(L.cmp, `Compare arr[${j}] = ${a[j]} with arr[${j + 1}] = ${a[j + 1]}. ${out ? `${a[j]} is larger, so the pair is out of order.` : 'They are already in order – nothing to do.'}`, bars(a, { compare: [j, j + 1], pointers: { j, 'j+1': j + 1 }, done: D() }));
      if (out) {
        rec.add(L.swap1, `Swap ${a[j]} and ${a[j + 1]} using a temporary variable.`, bars(a, { swap: [j, j + 1], pointers: { j, 'j+1': j + 1 }, done: D() }));
        const tmp = a[j];
        a[j] = a[j + 1];
        a[j + 1] = tmp;
        swapped = true;
        rec.op();
        rec.add(L.setflag, `Swapped! Now arr[${j}] = ${a[j]} and arr[${j + 1}] = ${a[j + 1]}. Remember that something moved in this pass.`, bars(a, { swap: [j, j + 1], pointers: { j, 'j+1': j + 1 }, done: D() }));
      }
    }
    done.add(n - i - 1);
    if (!swapped) {
      all(n).forEach((k) => done.add(k));
      rec.add(L.break, 'No swaps happened in this pass, so the array is already sorted. Stopping early is what makes Bubble Sort O(n) on sorted input.', bars(a, { done: D() }));
      brokeEarly = true;
      break;
    }
  }
  if (!brokeEarly) {
    all(n).forEach((k) => done.add(k));
    rec.add(L.end, `Sorted! Bubble Sort made ${rec.comparisons} comparisons and ${rec.operations} swaps.`, bars(a, { done: D() }));
  }
  return rec.steps;
}

/* ===================== Selection Sort ===================== */

const SELECTION = compileJava(String.raw`
public static void selectionSort(int[] arr) {
    int n = arr.length;
    for (int i = 0; i < n - 1; i++) { /*@outer*/
        int min = i; /*@min*/
        for (int j = i + 1; j < n; j++) { /*@inner*/
            if (arr[j] < arr[min]) { /*@cmp*/
                min = j; /*@update*/
            }
        }
        if (min != i) { /*@check*/
            int tmp = arr[i]; /*@swap1*/
            arr[i] = arr[min];
            arr[min] = tmp; /*@swap3*/
        }
    }
} /*@end*/
`);

function selectionSteps(input) {
  const a = input.slice();
  const n = a.length;
  const rec = new Recorder();
  const done = new Set();
  const { L } = SELECTION;
  const D = () => [...done];

  rec.add(L.outer, 'Selection Sort repeatedly finds the smallest value in the unsorted part and moves it to the front of that part.', bars(a));
  for (let i = 0; i < n - 1; i += 1) {
    let min = i;
    rec.add(L.min, `Position ${i}: assume arr[${i}] = ${a[i]} is the smallest so far.`, bars(a, { highlight: [i], pointers: { i, min }, done: D() }));
    for (let j = i + 1; j < n; j += 1) {
      rec.cmp();
      const smaller = a[j] < a[min];
      rec.add(L.cmp, `Is arr[${j}] = ${a[j]} smaller than the current minimum arr[${min}] = ${a[min]}? ${smaller ? 'Yes.' : 'No.'}`, bars(a, { compare: [j, min], highlight: [i], pointers: { i, j, min }, done: D() }));
      if (smaller) {
        min = j;
        rec.add(L.update, `New minimum found: ${a[min]} at index ${min}.`, bars(a, { highlight: [i, min], pointers: { i, min }, done: D() }));
      }
    }
    if (min !== i) {
      rec.add(L.check, `The minimum ${a[min]} is not at position ${i}, so swap it into place.`, bars(a, { swap: [i, min], pointers: { i, min }, done: D() }));
      const tmp = a[i];
      a[i] = a[min];
      a[min] = tmp;
      rec.op();
      rec.add(L.swap3, `Swapped: arr[${i}] is now ${a[i]}.`, bars(a, { swap: [i, min], pointers: { i, min }, done: D() }));
    } else {
      rec.add(L.check, `arr[${i}] = ${a[i]} is already the minimum of the unsorted part – no swap needed.`, bars(a, { highlight: [i], pointers: { i }, done: D() }));
    }
    done.add(i);
  }
  all(n).forEach((k) => done.add(k));
  rec.add(L.end, `Sorted! ${rec.comparisons} comparisons but only ${rec.operations} swaps – Selection Sort minimizes the number of swaps.`, bars(a, { done: D() }));
  return rec.steps;
}

/* ===================== Insertion Sort ===================== */

const INSERTION = compileJava(String.raw`
public static void insertionSort(int[] arr) {
    for (int i = 1; i < arr.length; i++) { /*@outer*/
        int key = arr[i]; /*@key*/
        int j = i - 1; /*@j*/
        while (j >= 0 && arr[j] > key) { /*@while*/
            arr[j + 1] = arr[j]; /*@shift*/
            j--; /*@dec*/
        }
        arr[j + 1] = key; /*@place*/
    }
} /*@end*/
`);

function insertionSteps(input) {
  const a = input.slice();
  const n = a.length;
  const rec = new Recorder();
  const { L } = INSERTION;
  const prefix = (upTo) => all(upTo + 1);

  rec.add(L.outer, 'Insertion Sort grows a sorted section on the left. Each new element is slid left until it sits in the right place, like sorting playing cards in your hand.', bars(a, { done: [0] }));
  for (let i = 1; i < n; i += 1) {
    const key = a[i];
    rec.add(L.key, `Take arr[${i}] = ${key} as the "key" to insert into the sorted section [0..${i - 1}].`, bars(a, { highlight: [i], done: prefix(i - 1), pointers: { i }, aux: { label: 'key', values: [key], highlight: [0] } }));
    let j = i - 1;
    rec.add(L.j, `Start comparing with the element just left of the key: j = ${j}.`, bars(a, { highlight: [i], done: prefix(i - 1), pointers: { i, j }, aux: { label: 'key', values: [key], highlight: [0] } }));
    while (j >= 0) {
      rec.cmp();
      if (a[j] > key) {
        rec.add(L.while, `arr[${j}] = ${a[j]} > key ${key}, so ${a[j]} must move one step to the right.`, bars(a, { compare: [j, j + 1], done: prefix(i - 1), pointers: { j }, aux: { label: 'key', values: [key], highlight: [0] } }));
        a[j + 1] = a[j];
        rec.op();
        rec.add(L.shift, `Shift ${a[j]} right into position ${j + 1}.`, bars(a, { swap: [j + 1], done: prefix(i - 1), pointers: { j }, aux: { label: 'key', values: [key], highlight: [0] } }));
        j -= 1;
        rec.add(L.dec, `Move j left to ${j}.`, bars(a, { done: prefix(i - 1), pointers: j >= 0 ? { j } : {}, aux: { label: 'key', values: [key], highlight: [0] } }));
      } else {
        rec.add(L.while, `arr[${j}] = ${a[j]} ≤ key ${key}, so the key belongs right after it. Stop shifting.`, bars(a, { compare: [j], done: prefix(i - 1), pointers: { j }, aux: { label: 'key', values: [key], highlight: [0] } }));
        break;
      }
    }
    if (j < 0) {
      rec.add(L.while, `j reached the left end, so the key is the smallest so far and goes to position 0.`, bars(a, { done: prefix(i - 1), aux: { label: 'key', values: [key], highlight: [0] } }));
    }
    a[j + 1] = key;
    rec.op();
    rec.add(L.place, `Place the key ${key} at index ${j + 1}. The sorted section now covers [0..${i}].`, bars(a, { swap: [j + 1], done: prefix(i) }));
  }
  rec.add(L.end, `Sorted! ${rec.comparisons} comparisons and ${rec.operations} shifts/placements. On nearly sorted data this is very fast.`, bars(a, { done: all(n) }));
  return rec.steps;
}

/* ===================== Merge Sort ===================== */

const MERGE = compileJava(String.raw`
import java.util.Arrays;

public static void mergeSort(int[] arr, int l, int r) {
    if (l >= r) return; /*@base*/
    int mid = (l + r) / 2; /*@mid*/
    mergeSort(arr, l, mid); /*@left*/
    mergeSort(arr, mid + 1, r); /*@right*/
    merge(arr, l, mid, r); /*@merge*/
} /*@end*/

static void merge(int[] arr, int l, int mid, int r) {
    int[] left = Arrays.copyOfRange(arr, l, mid + 1); /*@copyL*/
    int[] right = Arrays.copyOfRange(arr, mid + 1, r + 1);
    int i = 0, j = 0, k = l; /*@init*/
    while (i < left.length && j < right.length) { /*@while*/
        if (left[i] <= right[j]) arr[k++] = left[i++]; /*@takeL*/
        else arr[k++] = right[j++]; /*@takeR*/
    }
    while (i < left.length) arr[k++] = left[i++]; /*@restL*/
    while (j < right.length) arr[k++] = right[j++]; /*@restR*/
}
`);

function mergeSteps(input) {
  const a = input.slice();
  const n = a.length;
  const rec = new Recorder();
  const { L } = MERGE;

  rec.add(L.base, 'Merge Sort is divide and conquer: split the array in halves, sort each half recursively, then merge the two sorted halves.', bars(a));

  function merge(l, mid, r) {
    const left = a.slice(l, mid + 1);
    const right = a.slice(mid + 1, r + 1);
    const aux = (hi) => ({ label: 'left half | right half', values: left.concat(right), highlight: hi });
    rec.add(L.copyL, `Copy the sorted halves [${l}..${mid}] and [${mid + 1}..${r}] into temporary arrays.`, bars(a, { range: [l, r], aux: aux([]) }));
    let i = 0;
    let j = 0;
    let k = l;
    rec.add(L.init, 'Pointer i walks the left half, j walks the right half and k is the next slot to fill in the main array.', bars(a, { range: [l, r], pointers: { k }, aux: aux([0, left.length]) }));
    while (i < left.length && j < right.length) {
      rec.cmp();
      const takeLeft = left[i] <= right[j];
      const v = takeLeft ? left[i] : right[j];
      const auxIdx = takeLeft ? i : left.length + j;
      const why = takeLeft
        ? `${left[i]} ≤ ${right[j]}, so take ${v} from the left half`
        : `${right[j]} < ${left[i]}, so take ${v} from the right half`;
      a[k] = v;
      rec.op();
      rec.add(takeLeft ? L.takeL : L.takeR, `${why} and write it to position ${k}.`, bars(a, { range: [l, r], swap: [k], pointers: { k }, aux: aux([auxIdx]) }));
      if (takeLeft) i += 1; else j += 1;
      k += 1;
    }
    while (i < left.length) {
      a[k] = left[i];
      rec.op();
      rec.add(L.restL, `The right half is used up, so copy the remaining ${left[i]} from the left half to position ${k}.`, bars(a, { range: [l, r], swap: [k], pointers: { k }, aux: aux([i]) }));
      i += 1;
      k += 1;
    }
    while (j < right.length) {
      a[k] = right[j];
      rec.op();
      rec.add(L.restR, `The left half is used up, so copy the remaining ${right[j]} from the right half to position ${k}.`, bars(a, { range: [l, r], swap: [k], pointers: { k }, aux: aux([left.length + j]) }));
      j += 1;
      k += 1;
    }
  }

  function sort(l, r) {
    if (l >= r) {
      rec.add(L.base, `Subarray [${l}..${r}] has a single element, so it is already sorted.`, bars(a, { range: [l, r], highlight: [l] }));
      return;
    }
    const mid = Math.floor((l + r) / 2);
    rec.add(L.mid, `Split [${l}..${r}] at mid = ${mid}: left half [${l}..${mid}], right half [${mid + 1}..${r}].`, bars(a, { range: [l, r], pointers: { l, mid, r } }));
    rec.add(L.left, `First sort the left half [${l}..${mid}].`, bars(a, { range: [l, mid] }));
    sort(l, mid);
    rec.add(L.right, `Now sort the right half [${mid + 1}..${r}].`, bars(a, { range: [mid + 1, r] }));
    sort(mid + 1, r);
    rec.add(L.merge, `Both halves of [${l}..${r}] are sorted – merge them into one sorted block.`, bars(a, { range: [l, r] }));
    merge(l, mid, r);
  }

  sort(0, n - 1);
  rec.add(L.end, `Sorted! Merge Sort used ${rec.comparisons} comparisons and ${rec.operations} element writes, always about n·log n.`, bars(a, { done: all(n) }));
  return rec.steps;
}

/* ===================== Quick Sort ===================== */

const QUICK = compileJava(String.raw`
public static void quickSort(int[] arr, int low, int high) {
    if (low < high) { /*@check*/
        int p = partition(arr, low, high); /*@part*/
        quickSort(arr, low, p - 1); /*@left*/
        quickSort(arr, p + 1, high); /*@right*/
    }
} /*@end*/

static int partition(int[] arr, int low, int high) {
    int pivot = arr[high]; /*@pivot*/
    int i = low - 1; /*@i*/
    for (int j = low; j < high; j++) { /*@for*/
        if (arr[j] < pivot) { /*@cmp*/
            i++; /*@inc*/
            swap(arr, i, j); /*@swap*/
        }
    }
    swap(arr, i + 1, high); /*@final*/
    return i + 1; /*@ret*/
}

static void swap(int[] arr, int x, int y) {
    int tmp = arr[x];
    arr[x] = arr[y];
    arr[y] = tmp;
}
`);

function quickSteps(input) {
  const a = input.slice();
  const n = a.length;
  const rec = new Recorder();
  const done = new Set();
  const { L } = QUICK;
  const D = () => [...done];
  const swapVals = (x, y) => { const t = a[x]; a[x] = a[y]; a[y] = t; };

  rec.add(L.check, 'Quick Sort picks a pivot, moves smaller values to its left and larger values to its right, then repeats on both sides. Here the pivot is always the last element of the range.', bars(a));

  function partition(low, high) {
    const pivot = a[high];
    rec.add(L.pivot, `Choose the last element, ${pivot}, as the pivot for the range [${low}..${high}].`, bars(a, { range: [low, high], pivot: high, pointers: { low, high }, done: D() }));
    let i = low - 1;
    rec.add(L.i, `i marks the end of the "smaller than pivot" zone. It starts just before the range (i = ${i}).`, bars(a, { range: [low, high], pivot: high, pointers: i >= 0 ? { i } : {}, done: D() }));
    for (let j = low; j < high; j += 1) {
      rec.cmp();
      const smaller = a[j] < pivot;
      rec.add(L.cmp, `Is arr[${j}] = ${a[j]} smaller than the pivot ${pivot}? ${smaller ? 'Yes – it belongs in the left zone.' : 'No – it stays in the right zone.'}`, bars(a, { range: [low, high], pivot: high, compare: [j], pointers: i >= 0 ? { i, j } : { j }, done: D() }));
      if (smaller) {
        i += 1;
        rec.add(L.inc, `Grow the left zone: i becomes ${i}.`, bars(a, { range: [low, high], pivot: high, compare: [j], pointers: { i, j }, done: D() }));
        swapVals(i, j);
        rec.op();
        rec.add(L.swap, i === j ? `i and j are the same position, so nothing visibly moves.` : `Swap arr[${i}] and arr[${j}] to move ${a[i]} into the left zone.`, bars(a, { range: [low, high], pivot: high, swap: [i, j], pointers: { i, j }, done: D() }));
      }
    }
    swapVals(i + 1, high);
    rec.op();
    rec.add(L.final, `Swap the pivot into position ${i + 1}, right after the left zone.`, bars(a, { range: [low, high], pivot: i + 1, swap: [i + 1, high], pointers: { 'i+1': i + 1 }, done: D() }));
    done.add(i + 1);
    rec.add(L.ret, `The pivot ${a[i + 1]} is now at its final sorted position ${i + 1}. Everything left of it is smaller, everything right is larger.`, bars(a, { range: [low, high], pivot: i + 1, done: D() }));
    return i + 1;
  }

  function sort(low, high) {
    if (low < high) {
      rec.add(L.check, `quickSort(${low}, ${high}): the range has ${high - low + 1} elements, so partition it.`, bars(a, { range: [low, high], done: D() }));
      const p = partition(low, high);
      rec.add(L.part, `partition returned ${p}. Now sort the two sides around the pivot.`, bars(a, { range: [low, high], pivot: p, done: D() }));
      rec.add(L.left, `Sort the left side [${low}..${p - 1}].`, bars(a, { range: [low, p - 1], done: D() }));
      sort(low, p - 1);
      rec.add(L.right, `Sort the right side [${p + 1}..${high}].`, bars(a, { range: [p + 1, high], done: D() }));
      sort(p + 1, high);
    } else if (low === high) {
      done.add(low);
      rec.add(L.check, `Range [${low}..${high}] has one element, so it is already in place.`, bars(a, { highlight: [low], done: D() }));
    }
  }

  sort(0, n - 1);
  rec.add(L.end, `Sorted! Quick Sort made ${rec.comparisons} comparisons and ${rec.operations} swaps.`, bars(a, { done: all(n) }));
  return rec.steps;
}

/* ===================== Heap Sort ===================== */

const HEAP = compileJava(String.raw`
public static void heapSort(int[] arr) {
    int n = arr.length;
    for (int i = n / 2 - 1; i >= 0; i--) { /*@build*/
        heapify(arr, n, i); /*@buildCall*/
    }
    for (int end = n - 1; end > 0; end--) { /*@extract*/
        swap(arr, 0, end); /*@swap*/
        heapify(arr, end, 0); /*@siftCall*/
    }
} /*@end*/

static void heapify(int[] arr, int n, int i) {
    int largest = i; /*@largest*/
    int l = 2 * i + 1, r = 2 * i + 2; /*@children*/
    if (l < n && arr[l] > arr[largest]) largest = l; /*@cmpL*/
    if (r < n && arr[r] > arr[largest]) largest = r; /*@cmpR*/
    if (largest != i) { /*@need*/
        swap(arr, i, largest); /*@hswap*/
        heapify(arr, n, largest); /*@rec*/
    }
}

static void swap(int[] arr, int x, int y) {
    int tmp = arr[x];
    arr[x] = arr[y];
    arr[y] = tmp;
}
`);

function heapSteps(input) {
  const a = input.slice();
  const n = a.length;
  const rec = new Recorder();
  const done = new Set();
  const { L } = HEAP;
  const D = () => [...done];
  const swapVals = (x, y) => { const t = a[x]; a[x] = a[y]; a[y] = t; };

  rec.add(L.build, 'Heap Sort first rearranges the array into a max-heap (every parent ≥ its children, with children of index i at 2i+1 and 2i+2). Then it repeatedly moves the biggest value to the end.', bars(a));

  function heapify(size, start) {
    let cur = start;
    for (;;) {
      let largest = cur;
      const l = 2 * cur + 1;
      const r = 2 * cur + 2;
      const ptr = (extra) => Object.assign({ i: cur }, l < size ? { l } : {}, r < size ? { r } : {}, extra || {});
      rec.add(L.largest, `heapify node ${cur} (value ${a[cur]}) inside the heap of size ${size}.`, bars(a, { range: [0, size - 1], highlight: [cur], pointers: ptr(), done: D() }));
      rec.add(L.children, l < size ? `Its children are at indexes ${l}${r < size ? ` and ${r}` : ''}.` : 'It has no children, so it is already a valid heap.', bars(a, { range: [0, size - 1], highlight: [cur], pointers: ptr(), done: D() }));
      if (l < size) {
        rec.cmp();
        const bigger = a[l] > a[largest];
        rec.add(L.cmpL, `Left child arr[${l}] = ${a[l]} vs current largest arr[${largest}] = ${a[largest]}: ${bigger ? 'the child is larger.' : 'no change.'}`, bars(a, { range: [0, size - 1], compare: [l, largest], pointers: ptr(), done: D() }));
        if (bigger) largest = l;
      }
      if (r < size) {
        rec.cmp();
        const bigger = a[r] > a[largest];
        rec.add(L.cmpR, `Right child arr[${r}] = ${a[r]} vs current largest arr[${largest}] = ${a[largest]}: ${bigger ? 'the child is larger.' : 'no change.'}`, bars(a, { range: [0, size - 1], compare: [r, largest], pointers: ptr(), done: D() }));
        if (bigger) largest = r;
      }
      if (largest !== cur) {
        rec.add(L.need, `The largest is at index ${largest}, not ${cur}, so the heap property is broken here.`, bars(a, { range: [0, size - 1], swap: [cur, largest], pointers: ptr(), done: D() }));
        swapVals(cur, largest);
        rec.op();
        rec.add(L.hswap, `Swap arr[${cur}] and arr[${largest}]. Then keep sifting the moved value down.`, bars(a, { range: [0, size - 1], swap: [cur, largest], pointers: ptr(), done: D() }));
        rec.add(L.rec, `Recursively heapify index ${largest}.`, bars(a, { range: [0, size - 1], highlight: [largest], pointers: { i: largest }, done: D() }));
        cur = largest;
      } else {
        rec.add(L.need, `Node ${cur} is already larger than its children – this part is a valid heap.`, bars(a, { range: [0, size - 1], highlight: [cur], pointers: ptr(), done: D() }));
        return;
      }
    }
  }

  for (let i = Math.floor(n / 2) - 1; i >= 0; i -= 1) {
    rec.add(L.buildCall, `Build phase: make the subtree rooted at index ${i} a heap.`, bars(a, { highlight: [i], pointers: { i } }));
    heapify(n, i);
  }
  rec.add(L.extract, `The array is now a max-heap: the largest value ${a[0]} sits at index 0. Next, move it to the end.`, bars(a, { highlight: [0] }));
  for (let end = n - 1; end > 0; end -= 1) {
    rec.add(L.swap, `Swap the root ${a[0]} with the last heap element ${a[end]} (index ${end}).`, bars(a, { swap: [0, end], range: [0, end], done: D() }));
    swapVals(0, end);
    rec.op();
    done.add(end);
    rec.add(L.siftCall, `${a[end]} is now in its final position. Restore the heap on the first ${end} elements.`, bars(a, { highlight: [0], range: [0, end - 1], done: D() }));
    heapify(end, 0);
  }
  rec.add(L.end, `Sorted! Heap Sort made ${rec.comparisons} comparisons and ${rec.operations} swaps in O(n log n) with no extra memory.`, bars(a, { done: all(n) }));
  return rec.steps;
}

/* ===================== Registry ===================== */

const arrayInput = {
  label: 'Array (whole numbers, comma-separated)',
  placeholder: 'e.g. 64, 34, 25, 12, 22, 11, 90',
  default: '64, 34, 25, 12, 22, 11, 90',
  random: () => randomList(8)
};

function makeSort(id, name, compiled, gen, complexity, description) {
  return {
    id,
    name,
    category: 'Sorting',
    kind: 'array',
    complexity,
    description,
    java: compiled.code,
    input: arrayInput,
    build(inputStr) {
      const data = parseNumbers(inputStr);
      return { steps: gen(data), data };
    }
  };
}

export const sortingAlgorithms = [
  makeSort('bubble', 'Bubble Sort', BUBBLE, bubbleSteps,
    { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)', space: 'O(1)' },
    'Repeatedly swaps adjacent out-of-order elements so the largest values bubble to the end.'),
  makeSort('selection', 'Selection Sort', SELECTION, selectionSteps,
    { best: 'O(n²)', average: 'O(n²)', worst: 'O(n²)', space: 'O(1)' },
    'Finds the minimum of the unsorted part and swaps it into the next sorted position.'),
  makeSort('insertion', 'Insertion Sort', INSERTION, insertionSteps,
    { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)', space: 'O(1)' },
    'Builds a sorted prefix by inserting each new element into its correct place.'),
  makeSort('merge', 'Merge Sort', MERGE, mergeSteps,
    { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)', space: 'O(n)' },
    'Divide and conquer: split in halves, sort each half, merge the sorted halves.'),
  makeSort('quick', 'Quick Sort', QUICK, quickSteps,
    { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n²)', space: 'O(log n)' },
    'Partitions around a pivot so smaller values go left and larger go right, then recurses.'),
  makeSort('heap', 'Heap Sort', HEAP, heapSteps,
    { best: 'O(n log n)', average: 'O(n log n)', worst: 'O(n log n)', space: 'O(1)' },
    'Builds a max-heap, then repeatedly moves the root to the end and restores the heap.')
];

export const getSortingAlgorithm = (id) => sortingAlgorithms.find((a) => a.id === id);
