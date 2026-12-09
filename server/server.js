'use strict';

/**
 * AlgoVista backend
 * ------------------------------------------------------------------
 * - Serves the static frontend from /public
 * - POST /api/tutor            context-aware AI tutor
 * - POST /api/generate-topic   AI topic generator (STRICT JSON schema, never code to eval)
 * - POST /api/compare-analysis AI summary for side-by-side runs
 * - POST /api/execute-java     real Java execution (Piston API or local JDK)
 * - GET  /api/health           feature flags for the UI badge
 *
 * If ANTHROPIC_API_KEY is missing, every AI endpoint transparently falls
 * back to a deterministic "smart mock" so the whole app works on first launch.
 */

require('dotenv').config();

const express = require('express');
const path = require('path');
const os = require('os');
const fs = require('fs');
const { spawn } = require('child_process');

const PORT = Number(process.env.PORT) || 3000;
const API_KEY = (process.env.ANTHROPIC_API_KEY || '').trim();
const HAS_KEY = API_KEY.length > 20 && !/your-api-key/i.test(API_KEY);
const MODEL = (process.env.ANTHROPIC_MODEL || 'claude-sonnet-4-5').trim();
const PISTON_URL = (process.env.PISTON_URL || 'https://emkc.org/api/v2/piston/execute').trim();
const LOCAL_JAVA = String(process.env.ENABLE_LOCAL_JAVA || '').toLowerCase() === 'true';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '200kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

/* ------------------------------------------------------------------ */
/* Small utilities                                                     */
/* ------------------------------------------------------------------ */

const hits = new Map();
function rateLimit(req, res, next) {
  const ip = req.ip || 'local';
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 60000);
  if (recent.length >= 60) {
    return res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
  }
  recent.push(now);
  hits.set(ip, recent);
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [ip, arr] of hits) {
    const recent = arr.filter((t) => now - t < 60000);
    if (recent.length) hits.set(ip, recent);
    else hits.delete(ip);
  }
}, 60000).unref();

const asyncHandler = (fn) => (req, res) =>
  Promise.resolve(fn(req, res)).catch((err) => {
    console.error('[AlgoVista] Unhandled error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

function clip(value, max) {
  return String(value == null ? '' : value).slice(0, max);
}

async function callClaude({ system, messages, maxTokens = 1024 }) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': API_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({ model: MODEL, max_tokens: maxTokens, system, messages }),
    signal: AbortSignal.timeout(60000)
  });
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Anthropic API ${response.status}: ${text.slice(0, 300)}`);
  }
  const data = await response.json();
  return (data.content || [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text)
    .join('\n')
    .trim();
}

/* ------------------------------------------------------------------ */
/* Knowledge base used by the offline tutor / comparison fallbacks     */
/* ------------------------------------------------------------------ */

const KB = [
  { keys: ['bubble'], name: 'Bubble Sort', time: 'O(n²) average and worst case, O(n) best case with an early-exit flag', space: 'O(1)', blurb: 'it repeatedly swaps neighbouring elements that are out of order, so the largest value "bubbles" to the end of the unsorted part on every pass.' },
  { keys: ['selection'], name: 'Selection Sort', time: 'O(n²) in every case', space: 'O(1)', blurb: 'it scans the unsorted part for the smallest value and swaps it into the next position of the sorted part.' },
  { keys: ['insertion'], name: 'Insertion Sort', time: 'O(n²) worst/average, O(n) best case (already sorted)', space: 'O(1)', blurb: 'it grows a sorted prefix by taking the next element and shifting larger elements right until its slot is found.' },
  { keys: ['merge'], name: 'Merge Sort', time: 'O(n log n) in every case', space: 'O(n)', blurb: 'it splits the array in halves, sorts each half recursively, then merges the two sorted halves.' },
  { keys: ['quick'], name: 'Quick Sort', time: 'O(n log n) average, O(n²) worst case (bad pivots)', space: 'O(log n) recursion stack', blurb: 'it picks a pivot, partitions the array so smaller values go left and larger go right, then recurses on both sides.' },
  { keys: ['heap sort', 'heapsort'], name: 'Heap Sort', time: 'O(n log n) in every case', space: 'O(1)', blurb: 'it builds a max-heap, then repeatedly swaps the root (largest) to the end and restores the heap on the remaining elements.' },
  { keys: ['linear search', 'sequential'], name: 'Linear Search', time: 'O(n) worst case, O(1) best case', space: 'O(1)', blurb: 'it checks each element one by one until the target is found or the array ends.' },
  { keys: ['binary search tree', 'bst'], name: 'Binary Search Tree', time: 'O(log n) average, O(n) worst case for search/insert/delete (skewed tree)', space: 'O(n) for storage, O(h) recursion', blurb: 'every node keeps smaller keys in its left subtree and larger keys in its right subtree, so each comparison discards half the remaining tree on average.' },
  { keys: ['binary search'], name: 'Binary Search', time: 'O(log n)', space: 'O(1) iterative', blurb: 'on a sorted array it compares the target with the middle element and discards the half that cannot contain it.' },
  { keys: ['avl'], name: 'AVL Tree', time: 'O(log n) guaranteed for search/insert/delete', space: 'O(n)', blurb: 'it is a BST that keeps every node\'s balance factor (left height minus right height) within -1..1 by performing LL, RR, LR and RL rotations.' },
  { keys: ['b-tree', 'btree', 'b tree'], name: 'B-Tree', time: 'O(log n) search/insert/delete', space: 'O(n)', blurb: 'each node holds several sorted keys; when a node overflows it splits and pushes its median key up, keeping all leaves at the same depth.' },
  { keys: ['min heap', 'minheap', 'heap'], name: 'Min Heap', time: 'O(log n) insert and extract-min, O(1) peek, O(n) build-heap', space: 'O(n)', blurb: 'it is a complete binary tree stored in an array where every parent is smaller than or equal to its children, so the minimum is always at the root.' },
  { keys: ['inorder', 'in-order'], name: 'Inorder Traversal', time: 'O(n)', space: 'O(h) recursion stack', blurb: 'it visits left subtree, then the node, then right subtree; on a BST this produces keys in sorted order.' },
  { keys: ['preorder', 'pre-order'], name: 'Preorder Traversal', time: 'O(n)', space: 'O(h) recursion stack', blurb: 'it visits the node first, then the left subtree, then the right subtree; handy for copying a tree.' },
  { keys: ['postorder', 'post-order'], name: 'Postorder Traversal', time: 'O(n)', space: 'O(h) recursion stack', blurb: 'it visits left subtree, right subtree, then the node; handy for deleting a tree or evaluating expressions.' },
  { keys: ['bfs', 'breadth'], name: 'Breadth-First Search', time: 'O(V + E)', space: 'O(V)', blurb: 'it explores a graph level by level using a queue, so it finds the fewest-edges path in unweighted graphs.' },
  { keys: ['dfs', 'depth-first', 'depth first'], name: 'Depth-First Search', time: 'O(V + E)', space: 'O(V)', blurb: 'it dives as deep as possible along each branch using a stack (or recursion) before backtracking.' },
  { keys: ['dijkstra'], name: "Dijkstra's Shortest Path", time: 'O((V + E) log V) with a priority queue', space: 'O(V)', blurb: 'it repeatedly settles the unvisited vertex with the smallest known distance and relaxes its outgoing edges (non-negative weights only).' },
  { keys: ['linked list', 'singly'], name: 'Singly Linked List', time: 'O(1) insert at head, O(n) search/insert at tail', space: 'O(n)', blurb: 'it stores elements in nodes that each point to the next node, so insertion is cheap but random access is not.' },
  { keys: ['stack'], name: 'Stack', time: 'O(1) push/pop/peek', space: 'O(n)', blurb: 'it is a last-in, first-out structure: you only add and remove at the top.' },
  { keys: ['queue'], name: 'Queue', time: 'O(1) enqueue/dequeue', space: 'O(n)', blurb: 'it is a first-in, first-out structure: add at the rear, remove from the front.' },
  { keys: ['array'], name: 'Array', time: 'O(1) access by index, O(n) insert/delete in the middle', space: 'O(n)', blurb: 'it stores elements in contiguous memory so any index can be reached in constant time.' },
  { keys: ['red-black', 'red black'], name: 'Red-Black Tree', time: 'O(log n) search/insert/delete', space: 'O(n)', blurb: 'it is a self-balancing BST that colours nodes red or black and uses recolouring plus rotations to keep the longest path at most twice the shortest.' },
  { keys: ['segment tree'], name: 'Segment Tree', time: 'O(n) build, O(log n) range query and point update', space: 'O(n)', blurb: 'each node stores an aggregate (like a sum) of an array range, so range queries combine only O(log n) nodes.' },
  { keys: ['kmp', 'knuth'], name: 'KMP String Matching', time: 'O(n + m)', space: 'O(m) for the LPS table', blurb: 'it precomputes the longest proper prefix that is also a suffix (LPS) for the pattern, so after a mismatch it never re-reads text characters.' }
];

function lookupKB(topic) {
  const t = String(topic || '').toLowerCase();
  if (!t) return null;
  return KB.find((entry) => entry.keys.some((k) => t.includes(k))) || null;
}

/* ------------------------------------------------------------------ */
/* AI Tutor                                                            */
/* ------------------------------------------------------------------ */

function describeContext(ctx) {
  const lines = [];
  if (ctx.view) lines.push(`Screen: ${ctx.view}`);
  if (ctx.topic) lines.push(`Active topic: ${ctx.topic}`);
  if (Number.isInteger(ctx.stepIndex) && Number.isInteger(ctx.totalSteps)) {
    lines.push(`Visualization step: ${ctx.stepIndex + 1} of ${ctx.totalSteps}`);
  }
  if (ctx.explanation) lines.push(`Current step explanation: ${ctx.explanation}`);
  if (Number.isInteger(ctx.codeLine) && ctx.codeLine > 0) {
    lines.push(`Highlighted Java line ${ctx.codeLine}: ${ctx.codeText || '(text unavailable)'}`);
  }
  if (ctx.comparisons != null) lines.push(`Comparisons so far: ${ctx.comparisons}`);
  if (ctx.operations != null) lines.push(`Swaps/operations so far: ${ctx.operations}`);
  if (ctx.timeComplexity) lines.push(`Time complexity badge: ${ctx.timeComplexity}`);
  if (ctx.spaceComplexity) lines.push(`Space complexity badge: ${ctx.spaceComplexity}`);
  if (ctx.dataSnapshot) lines.push(`Current data state: ${ctx.dataSnapshot}`);
  return lines.join('\n');
}

function tutorFallback(message, ctx) {
  const m = String(message || '').toLowerCase();
  const info = lookupKB(ctx.topic);
  const topic = ctx.topic || 'this topic';
  const hasStep = Number.isInteger(ctx.stepIndex) && Number.isInteger(ctx.totalSteps) && ctx.explanation;
  const stepText = hasStep ? `Right now you are on step ${ctx.stepIndex + 1} of ${ctx.totalSteps}: ${ctx.explanation}` : '';
  const hasLine = Number.isInteger(ctx.codeLine) && ctx.codeLine > 0 && ctx.codeText;

  if (/quiz|test me|question me|practice question/.test(m)) {
    if (info) {
      return [
        `**Quick quiz: ${info.name}**`,
        '',
        `1. What is the time complexity of ${info.name}? (think about best vs. worst case)`,
        `2. How much extra space does it need?`,
        `3. In one sentence, what is the key idea behind it?`,
        '',
        'Type your answers and I will walk through them with you.',
        '',
        `_Answers (no peeking!)_: 1) ${info.time}. 2) ${info.space}. 3) ${info.blurb.charAt(0).toUpperCase() + info.blurb.slice(1)}`
      ].join('\n');
    }
    return [
      `**Quick quiz: ${topic}**`,
      '',
      '1. What problem does this structure or algorithm solve?',
      '2. What is its time complexity in the best and worst case?',
      '3. Can you name one situation where a different approach would be better?',
      '',
      'Reply with your answers and I will give feedback. (Add an ANTHROPIC_API_KEY to get fully custom quizzes.)'
    ].join('\n');
  }

  if (/complex|big.?o|how fast|how slow|efficien|space|memory/.test(m)) {
    if (info) {
      return [
        `**Complexity of ${info.name}**`,
        `- Time: ${info.time}`,
        `- Space: ${info.space}`,
        '',
        `In plain words: ${info.blurb}`,
        ctx.comparisons != null ? `\nSo far on this input it made **${ctx.comparisons}** comparisons and **${ctx.operations ?? 0}** swaps/operations. Try a bigger or already-sorted input and watch how those counters change!` : ''
      ].join('\n').trim();
    }
    return `I don't have a stored complexity for "${topic}" in offline mode. Look at the complexity badges above the visualizer, and add an ANTHROPIC_API_KEY for a full breakdown.`;
  }

  if (hasLine && /line|code|java|highlight|this part|what does/.test(m)) {
    return [
      `The highlighted Java line (line ${ctx.codeLine}) is:`,
      '',
      '```java',
      ctx.codeText.trim(),
      '```',
      '',
      stepText || `It belongs to ${topic}.`,
      '',
      'Tip: press Step Forward and watch how the highlighted line moves together with the picture.'
    ].join('\n');
  }

  if (/why|what('| i)?s happening|explain|step|what now|what is going on|confus/.test(m) && hasStep) {
    return [
      stepText,
      '',
      info ? `Big picture: ${info.name} works because ${info.blurb}` : '',
      hasLine ? `\nThe matching Java line is \`${ctx.codeText.trim()}\`.` : ''
    ].join('\n').trim();
  }

  if (/what is|what's|explain|how does|how do|tell me about|teach/.test(m) && info) {
    return [
      `**${info.name}** in simple terms: ${info.blurb}`,
      '',
      `- Time: ${info.time}`,
      `- Space: ${info.space}`,
      '',
      hasStep ? stepText : 'Press Play on the visualizer and I will explain each step as it happens.'
    ].join('\n');
  }

  if (/hello|hi\b|hey|help/.test(m)) {
    return `Hi! I'm your AlgoVista tutor. You're currently looking at **${topic}**. Ask me things like "why did it swap?", "explain this line", "what's the complexity?" or "quiz me".`;
  }

  if (info) {
    return [
      `Good question about **${info.name}**. ${info.blurb.charAt(0).toUpperCase() + info.blurb.slice(1)}`,
      hasStep ? `\n${stepText}` : '',
      '\nTry asking "explain this line", "what is the complexity?" or "quiz me".'
    ].join('\n').trim();
  }

  return `I'm in offline mode, so my answers are limited. You're on **${topic}**. Try "explain this step", "what's the complexity?" or "quiz me" — or add an ANTHROPIC_API_KEY to .env for full AI explanations.`;
}

app.post('/api/tutor', rateLimit, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const message = clip(body.message, 2000).trim();
  if (!message) return res.status(400).json({ error: 'message is required' });

  const raw = body.context && typeof body.context === 'object' ? body.context : {};
  const ctx = {
    view: clip(raw.view, 60),
    topic: clip(raw.topic, 80),
    stepIndex: Number.isInteger(raw.stepIndex) ? raw.stepIndex : null,
    totalSteps: Number.isInteger(raw.totalSteps) ? raw.totalSteps : null,
    explanation: clip(raw.explanation, 500),
    codeLine: Number.isInteger(raw.codeLine) ? raw.codeLine : null,
    codeText: clip(raw.codeText, 300),
    comparisons: raw.comparisons != null ? clip(raw.comparisons, 20) : null,
    operations: raw.operations != null ? clip(raw.operations, 20) : null,
    timeComplexity: clip(raw.timeComplexity, 80),
    spaceComplexity: clip(raw.spaceComplexity, 80),
    dataSnapshot: clip(raw.dataSnapshot, 400)
  };

  const history = (Array.isArray(body.history) ? body.history : [])
    .slice(-10)
    .filter((h) => h && (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
    .map((h) => ({ role: h.role, content: clip(h.content, 2000) }));

  if (HAS_KEY) {
    try {
      const system = [
        'You are AlgoVista Tutor, a friendly, beginner-focused Data Structures & Algorithms teacher.',
        'You can see what the student is currently looking at (below). Use it: refer to the exact step and Java line when relevant.',
        'Rules: explain in plain English first, then give Big-O if useful; keep answers under ~180 words; use short paragraphs or bullets; use ```java blocks for code;',
        'when asked for a quiz, give 3 short questions and put the answers at the end under "Answers". Never invent facts about the visualization that are not in the context.',
        '',
        '--- STUDENT CONTEXT ---',
        describeContext(ctx) || '(no active visualization)'
      ].join('\n');
      const messages = [...history];
      if (!messages.length || messages[messages.length - 1].role !== 'user' || messages[messages.length - 1].content !== message) {
        messages.push({ role: 'user', content: message });
      }
      while (messages.length && messages[0].role !== 'user') messages.shift();
      const reply = await callClaude({ system, messages, maxTokens: 700 });
      return res.json({ reply, source: 'claude' });
    } catch (err) {
      console.warn('[tutor] Claude failed, using fallback:', err.message);
    }
  }
  res.json({ reply: tutorFallback(message, ctx), source: 'mock' });
}));

/* ------------------------------------------------------------------ */
/* Comparison analysis                                                 */
/* ------------------------------------------------------------------ */

function sanitizeRun(r) {
  const o = r && typeof r === 'object' ? r : {};
  const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    name: clip(o.name, 60) || 'Algorithm',
    comparisons: num(o.comparisons),
    operations: num(o.operations),
    steps: num(o.steps),
    time: clip(o.time, 60),
    space: clip(o.space, 60)
  };
}

function compareFallback(a, b, input) {
  const total = (r) => r.comparisons + r.operations;
  const ta = total(a);
  const tb = total(b);
  const n = input.length;
  const sortedAsc = n > 1 && input.every((v, i) => i === 0 || input[i - 1] <= v);
  const sortedDesc = n > 1 && input.every((v, i) => i === 0 || input[i - 1] >= v);
  const shape = sortedAsc ? 'already sorted' : sortedDesc ? 'reverse sorted' : 'unsorted';
  let verdict;
  if (ta === tb) {
    verdict = `${a.name} and ${b.name} did exactly the same amount of work (${ta} basic operations) on this input.`;
  } else {
    const [win, lose] = ta < tb ? [a, b] : [b, a];
    const [wt, lt] = ta < tb ? [ta, tb] : [tb, ta];
    const pct = lt === 0 ? 0 : Math.round(((lt - wt) / lt) * 100);
    verdict = `${win.name} did less work: ${wt} operations (${win.comparisons} comparisons + ${win.operations} swaps/moves) versus ${lose.name}'s ${lt} — about ${pct}% fewer.`;
  }
  const notes = [];
  if (sortedAsc && (/insertion|bubble/i.test(a.name) || /insertion|bubble/i.test(b.name))) {
    notes.push('Because the input is already sorted, Insertion Sort and an early-exit Bubble Sort can finish in a single pass (their O(n) best case).');
  }
  if (sortedDesc && (/quick/i.test(a.name) || /quick/i.test(b.name))) {
    notes.push('Reverse-sorted data can trigger Quick Sort\'s O(n²) worst case when the pivot is the first or last element.');
  }
  if (n <= 10) {
    notes.push('With only a handful of elements the Big-O differences are small; try 30+ values to see O(n log n) algorithms pull ahead of O(n²) ones.');
  }
  return `On this ${shape} input of ${n} values: ${verdict}${notes.length ? ' ' + notes.join(' ') : ''}`;
}

app.post('/api/compare-analysis', rateLimit, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const a = sanitizeRun(body.a);
  const b = sanitizeRun(body.b);
  const input = (Array.isArray(body.input) ? body.input : []).slice(0, 60).map(Number).filter(Number.isFinite);

  if (HAS_KEY) {
    try {
      const system = 'You are AlgoVista, a DSA teacher. Compare two algorithm runs on the SAME input in 3-5 sentences of beginner-friendly prose. State clearly which performed better on THIS input and why (reference the input shape: sorted, reverse, random, size). Mention Big-O only briefly. No markdown headings.';
      const content = `Input (${input.length} values): [${input.join(', ')}]\nAlgorithm A: ${JSON.stringify(a)}\nAlgorithm B: ${JSON.stringify(b)}`;
      const summary = await callClaude({ system, messages: [{ role: 'user', content }], maxTokens: 400 });
      return res.json({ summary, source: 'claude' });
    } catch (err) {
      console.warn('[compare] Claude failed, using fallback:', err.message);
    }
  }
  res.json({ summary: compareFallback(a, b, input), source: 'mock' });
}));

/* ------------------------------------------------------------------ */
/* Topic generator: STRICT JSON schema + validator                     */
/* ------------------------------------------------------------------ */
/*
 * The AI never returns executable code for the frontend. It returns DATA:
 *
 * {
 *   "title": "KMP Algorithm",
 *   "category": "Strings",
 *   "overview": "plain text",
 *   "keyPoints": ["...", "..."],
 *   "complexity": { "time": "O(n + m)", "space": "O(m)" },
 *   "javaCode": "multi-line Java source shown (never executed by the visualizer)",
 *   "visual": {
 *     "type": "array" | "tree" | "graph",
 *     "graph": { "nodes":[{"id":"A","x":20,"y":30}], "edges":[{"from":"A","to":"B","weight":4}], "directed":false },   // graph only
 *     "steps": [ { "explanation":"...", "codeLine":3, "state": { ...see below... } } ]
 *   }
 * }
 *
 * array state: { values:[..], labels?:[..same length], pointers?:{name:index}, highlight?:[idx], done?:[idx] }
 * tree  state: { tree:{label,color?,meta?,left?,right?}|null, highlight?:[label] }
 * graph state: { visited?:[id], current?:id|null, activeEdges?:[[from,to]], labels?:{id:text} }
 */

const TOPIC_LIMITS = { steps: 80, arrayCells: 30, treeNodes: 63, treeDepth: 6, graphNodes: 12, graphEdges: 30, code: 8000 };

function cleanText(v, max) {
  return typeof v === 'string' ? v.replace(/[<>]/g, '').replace(/\u0000/g, '').trim().slice(0, max) : '';
}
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

function validateArrayState(s, field) {
  if (!s || typeof s !== 'object') throw new Error(`${field} must be an object`);
  if (!Array.isArray(s.values) || s.values.length < 1 || s.values.length > TOPIC_LIMITS.arrayCells) {
    throw new Error(`${field}.values must have 1..${TOPIC_LIMITS.arrayCells} items`);
  }
  const n = s.values.length;
  const values = s.values.map((v, i) => {
    if (typeof v === 'number' && Number.isFinite(v)) return v;
    if (typeof v === 'string') return cleanText(v, 12);
    throw new Error(`${field}.values[${i}] must be a number or short string`);
  });
  const out = { values };
  if (s.labels != null) {
    if (!Array.isArray(s.labels) || s.labels.length !== n) throw new Error(`${field}.labels must match values length`);
    out.labels = s.labels.map((l) => cleanText(String(l), 12));
  }
  if (s.pointers != null) {
    if (typeof s.pointers !== 'object' || Array.isArray(s.pointers)) throw new Error(`${field}.pointers must be an object`);
    const keys = Object.keys(s.pointers);
    if (keys.length > 6) throw new Error(`${field}.pointers allows at most 6 pointers`);
    out.pointers = {};
    keys.forEach((k) => {
      out.pointers[cleanText(k, 8) || 'p'] = reqInt(s.pointers[k], -1, n - 1, `${field}.pointers.${k}`);
    });
  }
  out.highlight = intList(s.highlight, 0, n - 1, n, `${field}.highlight`);
  out.done = intList(s.done, 0, n - 1, n, `${field}.done`);
  return out;
}

function validateTreeNode(node, depth, counter, field) {
  if (node == null) return null;
  if (typeof node !== 'object' || Array.isArray(node)) throw new Error(`${field} must be an object or null`);
  if (depth > TOPIC_LIMITS.treeDepth) throw new Error('tree is too deep');
  counter.n += 1;
  if (counter.n > TOPIC_LIMITS.treeNodes) throw new Error('tree has too many nodes');
  const out = { label: reqText(String(node.label == null ? '' : node.label), 24, `${field}.label`) };
  out.color = ['red', 'black', 'default'].includes(node.color) ? node.color : 'default';
  const meta = cleanText(node.meta == null ? '' : String(node.meta), 20);
  if (meta) out.meta = meta;
  out.left = validateTreeNode(node.left, depth + 1, counter, `${field}.left`);
  out.right = validateTreeNode(node.right, depth + 1, counter, `${field}.right`);
  return out;
}

function validateTreeState(s, field) {
  if (!s || typeof s !== 'object') throw new Error(`${field} must be an object`);
  const counter = { n: 0 };
  const tree = validateTreeNode(s.tree, 1, counter, `${field}.tree`);
  const highlight = Array.isArray(s.highlight) ? s.highlight.slice(0, 20).map((h) => cleanText(String(h), 24)) : [];
  return { tree, highlight };
}

function validateGraphDef(g) {
  if (!g || typeof g !== 'object') throw new Error('visual.graph is required for graph topics');
  if (!Array.isArray(g.nodes) || g.nodes.length < 2 || g.nodes.length > TOPIC_LIMITS.graphNodes) {
    throw new Error(`visual.graph.nodes must have 2..${TOPIC_LIMITS.graphNodes} items`);
  }
  const ids = new Set();
  const nodes = g.nodes.map((n, i) => {
    const id = reqText(String(n && n.id != null ? n.id : ''), 8, `graph.nodes[${i}].id`);
    if (ids.has(id)) throw new Error(`duplicate graph node id ${id}`);
    ids.add(id);
    const x = Number(n.x);
    const y = Number(n.y);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > 100 || y < 0 || y > 100) {
      throw new Error(`graph.nodes[${i}] x/y must be percentages 0..100`);
    }
    return { id, x, y };
  });
  if (!Array.isArray(g.edges) || g.edges.length > TOPIC_LIMITS.graphEdges) {
    throw new Error(`visual.graph.edges must be an array of at most ${TOPIC_LIMITS.graphEdges}`);
  }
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
  const idList = (arr) => (Array.isArray(arr) ? arr.map(String).filter((x) => ids.has(x)).slice(0, TOPIC_LIMITS.graphNodes) : []);
  const out = { visited: idList(s.visited), current: s.current != null && ids.has(String(s.current)) ? String(s.current) : null };
  out.activeEdges = (Array.isArray(s.activeEdges) ? s.activeEdges : [])
    .slice(0, TOPIC_LIMITS.graphEdges)
    .filter((p) => Array.isArray(p) && p.length === 2 && ids.has(String(p[0])) && ids.has(String(p[1])))
    .map((p) => [String(p[0]), String(p[1])]);
  out.labels = {};
  if (s.labels && typeof s.labels === 'object' && !Array.isArray(s.labels)) {
    Object.keys(s.labels).slice(0, TOPIC_LIMITS.graphNodes).forEach((k) => {
      if (ids.has(k)) out.labels[k] = cleanText(String(s.labels[k]), 12);
    });
  }
  return out;
}

function validateTopic(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('response must be a JSON object');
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
  out.javaCode = raw.javaCode.replace(/\r\n/g, '\n').replace(/\u0000/g, '').slice(0, TOPIC_LIMITS.code);
  const lineCount = out.javaCode.split('\n').length;

  const v = raw.visual;
  if (!v || typeof v !== 'object') throw new Error('visual is required');
  if (!['array', 'tree', 'graph'].includes(v.type)) throw new Error('visual.type must be "array", "tree" or "graph"');
  if (!Array.isArray(v.steps) || v.steps.length < 1 || v.steps.length > TOPIC_LIMITS.steps) {
    throw new Error(`visual.steps must have 1..${TOPIC_LIMITS.steps} items`);
  }
  out.visual = { type: v.type };
  let ids = null;
  if (v.type === 'graph') {
    out.visual.graph = validateGraphDef(v.graph);
    ids = new Set(out.visual.graph.nodes.map((n) => n.id));
  }
  out.visual.steps = v.steps.map((step, i) => {
    const f = `steps[${i}]`;
    if (!step || typeof step !== 'object') throw new Error(`${f} must be an object`);
    const base = {
      explanation: reqText(step.explanation, 300, `${f}.explanation`),
      codeLine: reqInt(step.codeLine, 1, lineCount, `${f}.codeLine`)
    };
    if (v.type === 'array') base.state = validateArrayState(step.state, `${f}.state`);
    else if (v.type === 'tree') base.state = validateTreeState(step.state, `${f}.state`);
    else base.state = validateGraphState(step.state, ids, `${f}.state`);
    return base;
  });
  return out;
}

function extractJson(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('no JSON object found in response');
  return JSON.parse(text.slice(start, end + 1));
}

const TOPIC_SYSTEM_PROMPT = `You are the content engine of AlgoVista, a DSA learning site. Given a topic, return ONE JSON object and NOTHING else (no markdown fences, no commentary).
The JSON is DATA for a safe renderer. Never include HTML, JavaScript, or functions.

Schema:
{
  "title": string,
  "category": string,
  "overview": string (beginner friendly, 80-180 words, plain text),
  "keyPoints": string[] (3-6 short bullets),
  "complexity": { "time": string, "space": string },
  "javaCode": string (complete, correct, compilable Java, 12-45 lines, with \\n line breaks; the visualization steps point to its 1-based lines),
  "visual": {
    "type": "array" | "tree" | "graph",
    "graph": { "nodes":[{"id":"A","x":20,"y":30}], "edges":[{"from":"A","to":"B","weight":4}], "directed":false },   // ONLY when type is "graph"; x,y are 0-100 percentages; max 10 nodes
    "steps": [ { "explanation": string (<=200 chars, plain English), "codeLine": integer (1-based line of javaCode being executed), "state": object } ]  // 10-40 steps
  }
}
State shapes:
- array: { "values": (number|string)[] (<=20, same length every step unless the algorithm changes size), "labels": string[] (optional, same length as values, shown under cells), "pointers": {"i":0,"j":2} (optional, index or -1), "highlight": int[] (optional), "done": int[] (optional) }
- tree: { "tree": { "label": string, "color": "red"|"black"|"default" (optional), "meta": string (optional), "left": node|null, "right": node|null } | null, "highlight": string[] (labels of highlighted nodes) }  // at most 31 nodes, depth <= 5
- graph: { "visited": string[] (node ids), "current": string|null, "activeEdges": [[from,to]], "labels": {"A":"0"} (optional per-node text) }
Choose the visual type that best teaches the topic (strings/DP/arrays -> array, hierarchical structures -> tree, networks -> graph). Every step must show the FULL state (not a diff). Make the steps actually simulate the algorithm on a small concrete example.`;

function matchPreset(topic) {
  const t = String(topic || '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
  if (/\b(red ?black|rb ?tree|rbt)\b/.test(t)) return 'red-black-tree';
  if (/\bsegment tree\b/.test(t) || t === 'segtree') return 'segment-tree';
  return null;
}

function buildKmpTopic() {
  const pattern = 'AABAACAABAA'.split('');
  const n = pattern.length;
  const lps = new Array(n).fill('?');
  lps[0] = 0;
  const steps = [];
  const filled = () => lps.map((v, i) => (v === '?' ? -1 : i)).filter((i) => i >= 0);
  const snap = (explanation, codeLine, i, len, highlight) => {
    steps.push({
      explanation,
      codeLine,
      state: {
        values: pattern.slice(),
        labels: lps.map(String),
        pointers: { i: Math.min(i, n - 1), len },
        highlight: highlight || [],
        done: filled()
      }
    });
  };
  snap('The LPS table stores, for each prefix of the pattern, the length of its longest proper prefix that is also a suffix. lps[0] is always 0.', 3, 1, 0, [0]);
  let len = 0;
  let i = 1;
  while (i < n) {
    if (pattern[i] === pattern[len]) {
      len += 1;
      lps[i] = len;
      snap(`pattern[${i}] ("${pattern[i]}") equals pattern[${len - 1}] ("${pattern[len - 1]}"), so the matched prefix grows: lps[${i}] = ${len}.`, 7, i, len, [i, len - 1]);
      i += 1;
    } else if (len > 0) {
      const prev = lps[len - 1];
      snap(`pattern[${i}] ("${pattern[i]}") does not match pattern[${len}] ("${pattern[len]}"). Fall back: len = lps[${len - 1}] = ${prev} instead of restarting from 0.`, 9, i, len, [i, len]);
      len = prev;
    } else {
      lps[i] = 0;
      snap(`pattern[${i}] ("${pattern[i]}") does not match pattern[0] and len is 0, so lps[${i}] = 0.`, 11, i, 0, [i]);
      i += 1;
    }
  }
  steps.push({
    explanation: 'The LPS table is complete. During matching, a mismatch at pattern index j jumps to lps[j-1] so text characters are never re-read: total O(n + m).',
    codeLine: 14,
    state: { values: pattern.slice(), labels: lps.map(String), pointers: {}, highlight: [], done: pattern.map((_, k) => k) }
  });

  const javaCode = [
    'static int[] buildLps(String p) {',
    '    int[] lps = new int[p.length()];',
    '    int len = 0;',
    '    int i = 1;',
    '    while (i < p.length()) {',
    '        if (p.charAt(i) == p.charAt(len)) {',
    '            lps[i++] = ++len;',
    '        } else if (len > 0) {',
    '            len = lps[len - 1];',
    '        } else {',
    '            lps[i++] = 0;',
    '        }',
    '    }',
    '    return lps;',
    '}',
    '',
    'static int kmpSearch(String text, String p) {',
    '    int[] lps = buildLps(p);',
    '    int i = 0, j = 0;',
    '    while (i < text.length()) {',
    '        if (text.charAt(i) == p.charAt(j)) { i++; j++; }',
    '        if (j == p.length()) return i - j;          // match found',
    '        if (i < text.length() && text.charAt(i) != p.charAt(j)) {',
    '            if (j > 0) j = lps[j - 1]; else i++;',
    '        }',
    '    }',
    '    return -1;',
    '}'
  ].join('\n');

  return {
    title: 'KMP Algorithm (LPS table)',
    category: 'Strings',
    overview: 'Knuth-Morris-Pratt finds a pattern inside a text in linear time. Naive matching restarts from scratch after every mismatch; KMP instead precomputes an LPS ("longest proper prefix which is also a suffix") table for the pattern. When a mismatch happens, the table tells us how many characters we already know match, so the text pointer never moves backwards. The visualization below builds the LPS table for the pattern AABAACAABAA step by step: the pointer i scans forward while len tracks the length of the current matched prefix.',
    keyPoints: [
      'lps[k] = length of the longest proper prefix of pattern[0..k] that is also its suffix',
      'On a match both i and len advance; on a mismatch len falls back to lps[len - 1] without moving i',
      'Building the table is O(m); searching the text is O(n); total O(n + m)',
      'The text pointer never moves backwards, unlike naive O(n·m) matching'
    ],
    complexity: { time: 'O(n + m)', space: 'O(m)' },
    javaCode,
    visual: { type: 'array', steps }
  };
}

function buildGenericTopic(topicName) {
  const name = cleanText(topicName, 60) || 'Custom Topic';
  const data = [4, 8, 15, 16, 23, 42];
  const steps = [];
  let sum = 0;
  const prefix = data.map(() => '·');
  steps.push({
    explanation: 'We start with an array and a running total of 0.',
    codeLine: 3,
    state: { values: data.slice(), labels: prefix.slice(), pointers: {}, highlight: [], done: [] }
  });
  data.forEach((v, i) => {
    steps.push({
      explanation: `The loop pointer i is at index ${i}, which holds ${v}.`,
      codeLine: 5,
      state: { values: data.slice(), labels: prefix.slice(), pointers: { i }, highlight: [i], done: data.map((_, k) => k).filter((k) => k < i) }
    });
    sum += v;
    prefix[i] = String(sum);
    steps.push({
      explanation: `Add ${v} to the total, which becomes ${sum} (shown under the cell).`,
      codeLine: 6,
      state: { values: data.slice(), labels: prefix.slice(), pointers: { i }, highlight: [i], done: data.map((_, k) => k).filter((k) => k <= i) }
    });
  });
  steps.push({
    explanation: `Done: the final total is ${sum}.`,
    codeLine: 8,
    state: { values: data.slice(), labels: prefix.slice(), pointers: {}, highlight: [], done: data.map((_, k) => k) }
  });
  return {
    title: name,
    category: 'Custom',
    overview: `Offline preview mode: AlgoVista has no built-in lesson for "${name}" yet, and no ANTHROPIC_API_KEY is configured, so this page shows a generic array walkthrough (a running sum) to demonstrate the interactive visualizer and synchronized Java viewer. Add your key to the .env file and generate "${name}" again to get a real, topic-specific explanation, Java implementation and step-by-step visualization. Built-in lessons that work without a key: Red-Black Tree, Segment Tree and KMP Algorithm.`,
    keyPoints: [
      'Add ANTHROPIC_API_KEY to .env to unlock any topic',
      'Built-in offline lessons: Red-Black Tree, Segment Tree, KMP Algorithm',
      'The visualizer only renders validated JSON data, never AI-written code'
    ],
    complexity: { time: 'O(n) for this demo', space: 'O(1) for this demo' },
    javaCode: [
      'public class Main {',
      '    public static void main(String[] args) {',
      '        int[] data = {4, 8, 15, 16, 23, 42};',
      '        int sum = 0;',
      '        for (int i = 0; i < data.length; i++) {',
      '            sum += data[i];',
      '        }',
      '        System.out.println(sum);',
      '    }',
      '}'
    ].join('\n'),
    visual: { type: 'array', steps }
  };
}

app.post('/api/generate-topic', rateLimit, asyncHandler(async (req, res) => {
  const topic = cleanText((req.body || {}).topic, 80);
  if (!topic) return res.status(400).json({ error: 'topic is required' });

  const presetId = matchPreset(topic);
  if (presetId) {
    // Rich presets live in the frontend (public/js/modules/topicGenerator.js) so they work instantly and offline.
    return res.json({ source: 'preset', presetId });
  }

  if (HAS_KEY) {
    let lastError = '';
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const userMsg = attempt === 0
          ? `Topic: ${topic}`
          : `Topic: ${topic}\n\nYour previous JSON was rejected by the validator: ${lastError}\nReturn a corrected JSON object only.`;
        const text = await callClaude({ system: TOPIC_SYSTEM_PROMPT, messages: [{ role: 'user', content: userMsg }], maxTokens: 6000 });
        const topicData = validateTopic(extractJson(text));
        return res.json({ source: 'claude', topic: topicData });
      } catch (err) {
        lastError = err.message;
        console.warn(`[generate-topic] attempt ${attempt + 1} failed:`, err.message);
      }
    }
  }

  if (/\bkmp\b|knuth|morris.?pratt/i.test(topic)) {
    return res.json({ source: 'mock', topic: validateTopic(buildKmpTopic()) });
  }
  res.json({ source: 'mock', topic: validateTopic(buildGenericTopic(topic)), notice: HAS_KEY ? 'AI generation failed validation; showing a generic demo.' : 'No API key configured; showing a generic demo.' });
}));

/* ------------------------------------------------------------------ */
/* Java execution                                                      */
/* ------------------------------------------------------------------ */

function runProcess(cmd, args, { cwd, stdin = '', timeoutMs = 8000, maxBytes = 100000 }) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
    }, timeoutMs);
    child.stdout.on('data', (d) => { if (stdout.length < maxBytes) stdout += d.toString(); });
    child.stderr.on('data', (d) => { if (stderr.length < maxBytes) stderr += d.toString(); });
    child.on('error', (err) => { clearTimeout(timer); reject(err); });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr, timedOut });
    });
    child.stdin.on('error', () => {});
    child.stdin.end(stdin);
  });
}

async function runJavaLocal(code, className, stdin) {
  const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'algovista-'));
  const started = Date.now();
  try {
    await fs.promises.writeFile(path.join(dir, `${className}.java`), code, 'utf8');
    const compile = await runProcess('javac', [`${className}.java`], { cwd: dir, timeoutMs: 15000 });
    if (compile.code !== 0) {
      return { ok: false, runner: 'local', compileError: compile.stderr || compile.stdout || 'Compilation failed', stdout: '', stderr: '', exitCode: compile.code, timeMs: Date.now() - started };
    }
    const run = await runProcess('java', ['-Xmx128m', '-Xss8m', '-cp', dir, className], { cwd: dir, stdin, timeoutMs: 5000 });
    return {
      ok: !run.timedOut && run.code === 0,
      runner: 'local',
      stdout: run.stdout,
      stderr: run.timedOut ? `${run.stderr}\nTime limit exceeded (5s)` : run.stderr,
      exitCode: run.code,
      timedOut: run.timedOut,
      timeMs: Date.now() - started
    };
  } finally {
    fs.promises.rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function runJavaPiston(code, className, stdin) {
  const started = Date.now();
  const response = await fetch(PISTON_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      language: 'java',
      version: '*',
      files: [{ name: `${className}.java`, content: code }],
      stdin,
      compile_timeout: 10000,
      run_timeout: 5000
    }),
    signal: AbortSignal.timeout(25000)
  });
  if (!response.ok) throw new Error(`Piston responded with HTTP ${response.status}`);
  const data = await response.json();
  const compile = data.compile || {};
  const run = data.run || {};
  if (compile.code != null && compile.code !== 0) {
    return { ok: false, runner: 'piston', compileError: compile.stderr || compile.output || 'Compilation failed', stdout: '', stderr: '', exitCode: compile.code, timeMs: Date.now() - started };
  }
  if (data.message && !run.stdout && !run.stderr && run.code == null) throw new Error(data.message);
  return {
    ok: run.code === 0,
    runner: 'piston',
    stdout: clip(run.stdout, 100000),
    stderr: clip(run.stderr, 100000),
    exitCode: run.code,
    timeMs: Date.now() - started
  };
}

app.post('/api/execute-java', rateLimit, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const code = typeof body.code === 'string' ? body.code : '';
  const stdin = clip(body.stdin, 20000);
  if (!code.trim()) return res.status(400).json({ error: 'code is required' });
  if (code.length > 50000) return res.status(400).json({ error: 'code is too long (max 50,000 characters)' });

  const match = code.match(/public\s+(?:final\s+|abstract\s+)*class\s+([A-Za-z_][A-Za-z0-9_]*)/);
  const className = match ? match[1] : 'Main';

  const order = LOCAL_JAVA ? ['local', 'piston'] : ['piston'];
  const errors = [];
  for (const runner of order) {
    try {
      const result = runner === 'local'
        ? await runJavaLocal(code, className, stdin)
        : await runJavaPiston(code, className, stdin);
      return res.json(result);
    } catch (err) {
      const reason = err && err.code === 'ENOENT' ? 'javac/java not found on PATH' : (err && err.message) || 'unknown error';
      errors.push(`${runner}: ${reason}`);
      console.warn(`[execute-java] ${runner} runner failed:`, reason);
    }
  }
  res.json({
    ok: false,
    mock: true,
    runner: 'none',
    stdout: '',
    stderr: '',
    message: `No Java runner is reachable (${errors.join('; ')}). Install a JDK and set ENABLE_LOCAL_JAVA=true in .env, or check your internet connection for the remote runner.`
  });
}));

/* ------------------------------------------------------------------ */
/* Health + SPA fallback                                               */
/* ------------------------------------------------------------------ */

app.get('/api/health', (req, res) => {
  res.json({ ok: true, ai: HAS_KEY, model: HAS_KEY ? MODEL : null, localJava: LOCAL_JAVA });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API endpoint' }));

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

/* Self-check: built-in generated topics must satisfy our own validator. */
try {
  validateTopic(buildKmpTopic());
  validateTopic(buildGenericTopic('Self check'));
} catch (err) {
  console.error('[AlgoVista] Built-in topic failed validation:', err.message);
}

app.listen(PORT, () => {
  console.log('');
  console.log(`  AlgoVista running at http://localhost:${PORT}`);
  console.log(`  AI mode:   ${HAS_KEY ? `Claude (${MODEL})` : 'MOCK (set ANTHROPIC_API_KEY in .env for live AI)'}`);
  console.log(`  Java run:  ${LOCAL_JAVA ? 'local JDK first, then Piston' : 'Piston remote API'}`);
  console.log('');
});
