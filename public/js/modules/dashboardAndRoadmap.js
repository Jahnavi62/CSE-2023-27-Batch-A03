/**
 * Modules 7 & 8 – Personalized Learning Dashboard & 5-Stage Interactive DSA Roadmap.
 */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

const ROADMAP_STAGES = [
  {
    stage: 1,
    title: 'Foundations & Linear Data Structures',
    subtitle: 'Understand contiguous vs. pointer-based memory and O(1) vs. O(n) operations.',
    items: [
      { id: 'array-ops', label: 'Arrays (Insert & Delete)', route: '#visualizer/array-ops' },
      { id: 'linked-list', label: 'Singly Linked List', route: '#visualizer/linked-list' },
      { id: 'stack', label: 'Stack (LIFO)', route: '#visualizer/stack' },
      { id: 'queue', label: 'Queue (FIFO)', route: '#visualizer/queue' }
    ]
  },
  {
    stage: 2,
    title: 'Searching & Elementary Sorting',
    subtitle: 'Compare O(n²) quadratic sorting algorithms with linear and logarithmic search.',
    items: [
      { id: 'linear-search', label: 'Linear Search', route: '#visualizer/linear-search' },
      { id: 'binary-search', label: 'Binary Search', route: '#visualizer/binary-search' },
      { id: 'bubble', label: 'Bubble Sort', route: '#visualizer/bubble' },
      { id: 'selection', label: 'Selection Sort', route: '#visualizer/selection' },
      { id: 'insertion', label: 'Insertion Sort', route: '#visualizer/insertion' }
    ]
  },
  {
    stage: 3,
    title: 'Divide-and-Conquer & Efficient Sorting',
    subtitle: 'Master O(n log n) sorting and compare them side by side.',
    items: [
      { id: 'merge', label: 'Merge Sort', route: '#visualizer/merge' },
      { id: 'quick', label: 'Quick Sort', route: '#visualizer/quick' },
      { id: 'heap', label: 'Heap Sort', route: '#visualizer/heap' }
    ]
  },
  {
    stage: 4,
    title: 'Hierarchical Trees & Self-Balancing Structures',
    subtitle: 'Explore BSTs, tree traversals, AVL rotations, B-Tree splits, and Heaps.',
    items: [
      { id: 'bst', label: 'Binary Search Tree (BST)', route: '#visualizer/bst' },
      { id: 'inorder', label: 'Inorder / Preorder / Postorder', route: '#visualizer/inorder' },
      { id: 'avl', label: 'AVL Tree (LL, RR, LR, RL)', route: '#visualizer/avl' },
      { id: 'btree', label: 'B-Tree (Order 4 Splits)', route: '#visualizer/btree' },
      { id: 'min-heap', label: 'Min Heap', route: '#visualizer/min-heap' }
    ]
  },
  {
    stage: 5,
    title: 'Graphs & AI-Generated Advanced Topics',
    subtitle: 'Traverse networks, compute shortest paths, and generate new lessons on demand.',
    items: [
      { id: 'bfs', label: 'Breadth-First Search (BFS)', route: '#visualizer/bfs' },
      { id: 'dfs', label: 'Depth-First Search (DFS)', route: '#visualizer/dfs' },
      { id: 'dijkstra', label: "Dijkstra's Shortest Path", route: '#visualizer/dijkstra' },
      { id: 'gen:red-black-tree', label: 'Red-Black Tree (AI Lesson)', route: '#generator/red-black-tree' },
      { id: 'gen:segment-tree', label: 'Segment Tree (AI Lesson)', route: '#generator/segment-tree' }
    ]
  }
];

export function mountDashboard(ctx) {
  const root = ctx.views.dashboard;

  function render() {
    const state = ctx.progress.get();
    const exploredCount = Object.keys(state.topics || {}).length;
    const totalBuiltIn = ctx.registry.all.length;
    const pct = Math.min(100, Math.round((exploredCount / Math.max(1, totalBuiltIn)) * 100));
    const solvedCount = (state.solvedProblems || []).length;
    const tutorCount = state.tutorQuestions || 0;
    const recent = (state.activity || []).slice(0, 8);

    root.innerHTML = `
      <div class="view-header">
        <div>
          <h1>📊 Learning Dashboard</h1>
          <p class="muted">Track your Data Structures & Algorithms progress across visualizations, comparisons, AI lessons, and Java coding practice.</p>
        </div>
        <div class="field-actions">
          <a href="#visualizer/avl" class="btn btn-primary">🎬 Launch Visualizer</a>
          <a href="#generator" class="btn btn-ghost">✨ AI Topic Generator</a>
        </div>
      </div>

      <div class="stat-grid">
        <div class="card">
          <div class="stat-value">${exploredCount}</div>
          <div class="stat-label">Topics Explored</div>
          <div class="progress" style="margin-top:.55rem"><span style="width:${pct}%"></span></div>
        </div>
        <div class="card">
          <div class="stat-value">${pct}%</div>
          <div class="stat-label">Curriculum Coverage</div>
        </div>
        <div class="card">
          <div class="stat-value">${solvedCount} / 5</div>
          <div class="stat-label">Java Problems Solved</div>
        </div>
        <div class="card">
          <div class="stat-value">${tutorCount}</div>
          <div class="stat-label">AI Tutor Questions</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-title"><span>🚀 Quick Launch</span></div>
          <div class="grid-2">
            <a href="#visualizer/avl" class="card" style="text-decoration:none;color:inherit;margin:0">
              <h3>🌳 AVL Rotations</h3>
              <p class="muted">Watch LL, RR, LR, and RL rotations glide smoothly with live balance factors.</p>
            </a>
            <a href="#compare" class="card" style="text-decoration:none;color:inherit;margin:0">
              <h3>⚔️ Algorithm Race</h3>
              <p class="muted">Run Bubble Sort vs. Quick Sort on the exact same array and compare work.</p>
            </a>
            <a href="#generator/segment-tree" class="card" style="text-decoration:none;color:inherit;margin:0">
              <h3>✨ AI Topic Generator</h3>
              <p class="muted">Generate interactive lessons for Segment Trees, Red-Black Trees, KMP, and more.</p>
            </a>
            <a href="#practice" class="card" style="text-decoration:none;color:inherit;margin:0">
              <h3>💻 Practice Arena</h3>
              <p class="muted">Write, compile, and test real Java solutions against multi-case suites.</p>
            </a>
          </div>
        </div>

        <div class="card">
          <div class="card-title">
            <span>🕒 Recent Activity</span>
            <button id="dash-clear" class="btn btn-ghost btn-sm">Reset</button>
          </div>
          ${recent.length
            ? `<ul class="activity">${recent.map((a) => `<li class="activity-item"><span>${esc(a.text)}</span><span class="muted">${esc(a.time)}</span></li>`).join('')}</ul>`
            : '<p class="muted">No activity recorded yet. Open any visualizer or run a comparison to start tracking!</p>'}
        </div>
      </div>
    `;

    const clearBtn = root.querySelector('#dash-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        ctx.progress.reset();
        render();
        ctx.toast('Progress reset');
      });
    }
  }

  return {
    show() {
      ctx.setTutorContext(() => ({ view: 'Dashboard', topic: 'Learning Dashboard', explanation: 'Viewing overall DSA study progress.' }));
      render();
    },
    hide() {}
  };
}

export function mountRoadmap(ctx) {
  const root = ctx.views.roadmap;

  function render() {
    const explored = ctx.progress.get().topics || {};
    let foundCurrent = false;

    root.innerHTML = `
      <div class="view-header">
        <div>
          <h1>🗺️ 5-Stage DSA Learning Roadmap</h1>
          <p class="muted">Follow a structured path from basic arrays to self-balancing trees, shortest paths, and AI-generated topics. Click any topic to launch its visualization.</p>
        </div>
      </div>

      <div class="roadmap">
        ${ROADMAP_STAGES.map((st) => {
          const doneCount = st.items.filter((it) => Boolean(explored[it.id])).length;
          const isComplete = doneCount === st.items.length;
          let stateCls = '';
          if (isComplete) stateCls = 'complete';
          else if (!foundCurrent) { stateCls = 'current'; foundCurrent = true; }

          return `
            <div class="card rm-stage ${stateCls}">
              <div class="rm-num">${isComplete ? '✔' : st.stage}</div>
              <div class="rm-body">
                <div class="rm-head">
                  <h3>Stage ${st.stage}: ${esc(st.title)}</h3>
                  <span class="badge">${doneCount} / ${st.items.length} completed</span>
                </div>
                <p class="muted">${esc(st.subtitle)}</p>
                <div class="rm-links">
                  ${st.items.map((it) => {
                    const done = Boolean(explored[it.id]);
                    return `<a href="${esc(it.route)}" class="chip ${done ? 'visited' : ''}">${done ? '✔ ' : ''}${esc(it.label)}</a>`;
                  }).join('')}
                </div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  return {
    show() {
      ctx.setTutorContext(() => ({ view: 'Roadmap', topic: 'DSA Learning Roadmap', explanation: 'Browsing the 5-stage structured DSA curriculum.' }));
      render();
    },
    hide() {}
  };
}