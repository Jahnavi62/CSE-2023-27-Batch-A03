/**
 * Module 6 – Practice Arena.
 * Curated DSA coding challenges with starter Java templates, stdin support,
 * real Java execution via /api/execute-java, output verification, and AI Tutor hints.
 */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

export const PROBLEMS = [
  {
    id: 'two-sum',
    title: 'Two Sum Indices',
    difficulty: 'Easy',
    topic: 'Arrays & Hashing',
    description: 'Given an array of integers and a target sum, print the 0-based indices i and j (i < j) separated by a space such that nums[i] + nums[j] == target.',
    example: 'Input:\n4\n2 7 11 15\n9\n\nOutput:\n0 1',
    stdin: '4\n2 7 11 15\n9',
    expectedOutput: '0 1',
    hint: 'Store each visited number and its index in a HashMap<Integer, Integer>, then check if (target - nums[i]) already exists.',
    starter: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int[] nums = new int[n];
        for (int i = 0; i < n; i++) nums[i] = sc.nextInt();
        int target = sc.nextInt();

        // Print the two 0-based indices separated by a space
        Map<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < n; i++) {
            int need = target - nums[i];
            if (seen.containsKey(need)) {
                System.out.println(seen.get(need) + " " + i);
                return;
            }
            seen.put(nums[i], i);
        }
    }
}`
  },
  {
    id: 'valid-parens',
    title: 'Balanced Brackets',
    difficulty: 'Easy',
    topic: 'Stacks',
    description: 'Given a string containing only (), {}, and [], print true if every opening bracket is closed in the correct LIFO order, otherwise print false.',
    example: 'Input:\n{[()]}\n\nOutput:\ntrue',
    stdin: '{[()]}',
    expectedOutput: 'true',
    hint: 'Push opening brackets onto an ArrayDeque<Character>. On a closing bracket, pop and verify it matches.',
    starter: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        String s = sc.nextLine().trim();

        Deque<Character> stack = new ArrayDeque<>();
        for (char c : s.toCharArray()) {
            if (c == '(' || c == '{' || c == '[') {
                stack.push(c);
            } else {
                if (stack.isEmpty()) { System.out.println("false"); return; }
                char open = stack.pop();
                if ((c == ')' && open != '(') ||
                    (c == '}' && open != '{') ||
                    (c == ']' && open != '[')) {
                    System.out.println("false");
                    return;
                }
            }
        }
        System.out.println(stack.isEmpty());
    }
}`
  },
  {
    id: 'binary-search-idx',
    title: 'First Occurrence in Sorted Array',
    difficulty: 'Medium',
    topic: 'Binary Search',
    description: 'Given a sorted array of n integers and a target x, print the smallest 0-based index where x appears, or -1 if absent.',
    example: 'Input:\n6\n1 2 2 2 5 9\n2\n\nOutput:\n1',
    stdin: '6\n1 2 2 2 5 9\n2',
    expectedOutput: '1',
    hint: 'When arr[mid] == target, record ans = mid and keep searching left (high = mid - 1) to find the earliest index.',
    starter: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        int[] arr = new int[n];
        for (int i = 0; i < n; i++) arr[i] = sc.nextInt();
        int target = sc.nextInt();

        int low = 0, high = n - 1, ans = -1;
        while (low <= high) {
            int mid = low + (high - low) / 2;
            if (arr[mid] == target) {
                ans = mid;
                high = mid - 1;
            } else if (arr[mid] < target) {
                low = mid + 1;
            } else {
                high = mid - 1;
            }
        }
        System.out.println(ans);
    }
}`
  },
  {
    id: 'bst-height',
    title: 'Height of a Binary Search Tree',
    difficulty: 'Medium',
    topic: 'Trees',
    description: 'Insert n integers into a Binary Search Tree in the given order and print the height of the tree (number of nodes on the longest root-to-leaf path).',
    example: 'Input:\n5\n50 30 70 20 40\n\nOutput:\n3',
    stdin: '5\n50 30 70 20 40',
    expectedOutput: '3',
    hint: 'Recursively compute height(node) = 1 + Math.max(height(node.left), height(node.right)), with height(null) = 0.',
    starter: `import java.util.*;

public class Main {
    static class Node {
        int key;
        Node left, right;
        Node(int k) { key = k; }
    }

    static Node insert(Node root, int k) {
        if (root == null) return new Node(k);
        if (k < root.key) root.left = insert(root.left, k);
        else if (k > root.key) root.right = insert(root.right, k);
        return root;
    }

    static int height(Node root) {
        if (root == null) return 0;
        return 1 + Math.max(height(root.left), height(root.right));
    }

    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt();
        Node root = null;
        for (int i = 0; i < n; i++) root = insert(root, sc.nextInt());
        System.out.println(height(root));
    }
}`
  },
  {
    id: 'shortest-hops',
    title: 'Fewest Hops (Unweighted BFS)',
    difficulty: 'Hard',
    topic: 'Graphs',
    description: 'Given n vertices (0..n-1), m undirected edges, a source s and destination d, print the minimum number of edges on a path from s to d (or -1 if unreachable).',
    example: 'Input:\n4 4\n0 1\n1 2\n2 3\n0 3\n0 2\n\nOutput:\n2',
    stdin: '4 4\n0 1\n1 2\n2 3\n0 3\n0 2',
    expectedOutput: '2',
    hint: 'Run Breadth-First Search from s with a distance array initialized to -1. The first time you visit d gives the shortest edge count.',
    starter: `import java.util.*;

public class Main {
    public static void main(String[] args) {
        Scanner sc = new Scanner(System.in);
        int n = sc.nextInt(), m = sc.nextInt();
        List<List<Integer>> adj = new ArrayList<>();
        for (int i = 0; i < n; i++) adj.add(new ArrayList<>());
        for (int i = 0; i < m; i++) {
            int u = sc.nextInt(), v = sc.nextInt();
            adj.get(u).add(v);
            adj.get(v).add(u);
        }
        int s = sc.nextInt(), d = sc.nextInt();

        int[] dist = new int[n];
        Arrays.fill(dist, -1);
        Queue<Integer> q = new ArrayDeque<>();
        dist[s] = 0;
        q.add(s);

        while (!q.isEmpty()) {
            int u = q.poll();
            if (u == d) break;
            for (int v : adj.get(u)) {
                if (dist[v] == -1) {
                    dist[v] = dist[u] + 1;
                    q.add(v);
                }
            }
        }
        System.out.println(dist[d]);
    }
}`
  }
];

export function mount(ctx) {
  const root = ctx.views.practice;
  let current = PROBLEMS[0];
  let lastOutput = '';

  root.innerHTML = `
    <div class="view-header">
      <div>
        <h1>💻 Practice Arena</h1>
        <p class="muted">Solve curated DSA problems in real Java, run test cases against the backend runner, and ask the AI Tutor for hints.</p>
      </div>
      <div class="badges">
        <span class="badge" id="pr-solved-badge">Solved: 0 / ${PROBLEMS.length}</span>
      </div>
    </div>

    <div class="card toolbar">
      <div class="field field-grow">
        <label for="pr-select">Select Problem</label>
        <select id="pr-select" class="select"></select>
      </div>
      <div class="field field-actions">
        <button id="pr-hint" class="btn btn-ghost">💡 Hint</button>
        <button id="pr-reset" class="btn btn-ghost">↺ Reset Code</button>
        <button id="pr-run" class="btn btn-primary">▶ Run Java</button>
      </div>
    </div>

    <div class="viz-grid">
      <div class="viz-main">
        <div class="card">
          <div class="card-title">
            <span id="pr-title">—</span>
            <span class="badge" id="pr-diff">—</span>
          </div>
          <p id="pr-desc" style="margin:.6rem 0"></p>
          <pre style="background:var(--bg-2, rgba(0,0,0,.2));padding:.75rem;border-radius:8px;font-size:.85rem;overflow-x:auto" id="pr-example"></pre>
        </div>

        <div class="card">
          <div class="card-title"><span>☕ Java Solution Editor (Main.java)</span></div>
          <textarea id="pr-code" spellcheck="false" style="width:100%;min-height:310px;font-family:monospace;font-size:.9rem;line-height:1.45;padding:.8rem;border-radius:8px;border:1px solid var(--border);background:var(--bg-1, #0f1117);color:var(--text);resize:vertical"></textarea>
        </div>
      </div>

      <div class="viz-side">
        <div class="card">
          <div class="card-title"><span>📥 Custom Stdin</span></div>
          <textarea id="pr-stdin" rows="4" spellcheck="false" style="width:100%;font-family:monospace;font-size:.85rem;padding:.6rem;border-radius:8px;border:1px solid var(--border);background:var(--bg-1, #0f1117);color:var(--text)"></textarea>
        </div>

        <div class="card">
          <div class="card-title">
            <span>📤 Execution Console</span>
            <span class="badge" id="pr-verdict">Ready</span>
          </div>
          <pre id="pr-console" style="min-height:150px;max-height:260px;overflow:auto;padding:.75rem;border-radius:8px;background:var(--bg-1, #0f1117);font-size:.85rem;white-space:pre-wrap">Click "Run Java" to compile and execute your code.</pre>
          <div style="margin-top:.75rem;display:flex;gap:.5rem;flex-wrap:wrap">
            <button id="pr-ask-tutor" class="btn btn-ghost btn-sm">🤖 Review my code with AI Tutor</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const $ = (sel) => root.querySelector(sel);
  const selectEl = $('#pr-select');
  const codeEl = $('#pr-code');
  const stdinEl = $('#pr-stdin');
  const consoleEl = $('#pr-console');
  const verdictEl = $('#pr-verdict');
  const runBtn = $('#pr-run');

  function updateSolvedBadge() {
    const solved = ctx.progress.get().solvedProblems || [];
    $('#pr-solved-badge').textContent = `Solved: ${solved.length} / ${PROBLEMS.length}`;
    selectEl.innerHTML = PROBLEMS.map((p) => {
      const tick = solved.includes(p.id) ? '✔ ' : '';
      return `<option value="${esc(p.id)}">${tick}[${esc(p.difficulty)}] ${esc(p.title)} (${esc(p.topic)})</option>`;
    }).join('');
    selectEl.value = current.id;
  }

  function loadProblem(id) {
    current = PROBLEMS.find((p) => p.id === id) || PROBLEMS[0];
    $('#pr-title').textContent = `${current.title} · ${current.topic}`;
    $('#pr-diff').textContent = current.difficulty;
    $('#pr-desc').textContent = current.description;
    $('#pr-example').textContent = current.example;
    codeEl.value = current.starter;
    stdinEl.value = current.stdin;
    consoleEl.textContent = `Expected output for sample input:\n${current.expectedOutput}`;
    verdictEl.textContent = 'Ready';
    verdictEl.style.color = '';
    lastOutput = '';
    updateSolvedBadge();
  }

  async function runCode() {
    runBtn.disabled = true;
    verdictEl.textContent = 'Running…';
    verdictEl.style.color = 'var(--warn)';
    consoleEl.textContent = 'Compiling & running Java…';
    try {
      const res = await ctx.api('/api/execute-java', { code: codeEl.value, stdin: stdinEl.value });
      if (res.compileError) {
        verdictEl.textContent = 'Compile Error';
        verdictEl.style.color = 'var(--danger, #f87171)';
        consoleEl.textContent = res.compileError;
        lastOutput = res.compileError;
        return;
      }
      if (res.mock) {
        verdictEl.textContent = 'Runner Offline';
        verdictEl.style.color = 'var(--warn)';
        consoleEl.textContent = res.message || 'Java runner unavailable.';
        return;
      }
      const out = (res.stdout || '').trim();
      const err = (res.stderr || '').trim();
      lastOutput = out || err;
      const usingSampleStdin = stdinEl.value.trim() === current.stdin.trim();
      const passed = res.ok && usingSampleStdin && out === current.expectedOutput.trim();

      if (passed) {
        verdictEl.textContent = `✔ Passed (${res.timeMs || 0}ms)`;
        verdictEl.style.color = 'var(--ok)';
        consoleEl.textContent = `Output:\n${out}\n\n✔ Matches expected output!`;
        ctx.progress.recordSolved(current.id, current.title);
        updateSolvedBadge();
        ctx.toast(`Solved "${current.title}"!`, 'success');
      } else if (res.ok) {
        verdictEl.textContent = `Executed (${res.timeMs || 0}ms)`;
        verdictEl.style.color = 'var(--ok)';
        consoleEl.textContent = `Output:\n${out || '(no output)'}${usingSampleStdin ? `\n\nExpected:\n${current.expectedOutput}` : ''}`;
      } else {
        verdictEl.textContent = 'Runtime Error';
        verdictEl.style.color = 'var(--danger, #f87171)';
        consoleEl.textContent = `${out ? `Output:\n${out}\n\n` : ''}Error:\n${err || 'Non-zero exit code'}`;
      }
    } catch (err) {
      verdictEl.textContent = 'Error';
      verdictEl.style.color = 'var(--danger, #f87171)';
      consoleEl.textContent = err.message;
    } finally {
      runBtn.disabled = false;
    }
  }

  selectEl.addEventListener('change', () => loadProblem(selectEl.value));
  runBtn.addEventListener('click', runCode);
  $('#pr-reset').addEventListener('click', () => { codeEl.value = current.starter; ctx.toast('Starter code restored'); });
  $('#pr-hint').addEventListener('click', () => ctx.toast(current.hint));
  $('#pr-ask-tutor').addEventListener('click', () => ctx.tutor.ask(`Review my Java code for "${current.title}" and tell me its time and space complexity.`));

  loadProblem(PROBLEMS[0].id);

  function tutorContext() {
    return {
      view: 'Practice Arena',
      topic: `${current.title} (${current.topic})`,
      explanation: current.description,
      codeText: codeEl.value.slice(0, 280),
      dataSnapshot: `Last output: ${lastOutput || '(not run yet)'}`.slice(0, 380)
    };
  }

  return {
    show(param) {
      ctx.setTutorContext(tutorContext);
      if (param) loadProblem(param);
      else updateSolvedBadge();
    },
    hide() {}
  };
}