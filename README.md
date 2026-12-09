# AlgoVista 🚀

**Interactive Data Structures & Algorithms Visualizer with Real Java Execution and an AI Tutor**

AlgoVista is a full-stack web platform built to make learning Data Structures & Algorithms visual, hands-on, and intuitive. Watch algorithms execute step by step with synchronized Java line highlighting, race two algorithms side by side, generate interactive lessons on advanced topics, and compile/test real Java solutions directly in the browser.

---

## ✨ Key Features

- **🎬 Interactive Step-by-Step Visualizer**
  - Visualizes **Arrays, Linked Lists, Stacks, Queues, Linear & Binary Search, Bubble/Selection/Insertion/Merge/Quick/Heap Sort, Binary Search Trees (BST), Tree Traversals, AVL Trees (LL, RR, LR, RL rotations), B-Trees, Min Heaps, BFS, DFS, and Dijkstra's Shortest Path**.
  - Full playback controls (Play, Pause, Step Forward/Backward, Reset, Speed Slider) with live comparison/operation counters and synchronized Java source-line highlighting.
- **⚔️ Side-by-Side Algorithm Comparison**
  - Run two algorithms simultaneously on the exact same input dataset to compare execution steps, comparisons, swaps, and time/space complexities in real time.
- **🤖 Context-Aware AI Tutor**
  - Built-in assistant that automatically reads your active visualizer step, highlighted Java code line, and complexity metrics to answer questions on demand (supports both live AI API integration and an offline demo mode).
- **✨ AI Topic Generator**
  - Dynamically generates structured interactive lessons, complexity breakdowns, and visual walkthroughs for advanced data structures like Red-Black Trees, Segment Trees, and KMP String Matching.
- **💻 Java Practice Arena**
  - Write, compile, and execute real Java code against automated multi-case test suites right from the browser.
- **🗺️ 5-Stage Learning Roadmap & Progress Dashboard**
  - Tracks explored topics, solved Java problems, tutor interactions, and recent activity in `localStorage`, complete with dark/light theme support.

---

## 🛠️ Tech Stack

- **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6 Modules), SVG/Canvas Renderers
- **Backend:** Node.js, Express
- **Code Execution:** Server-side Java (`javac` / `java`) compilation & sandboxed test runner
- **State & Storage:** Browser `localStorage` for progress tracking and theme persistence

---

## 📁 Project Structure

```text
AlgoVista/
├── server.js                     # Express server, API endpoints & Java code runner
├── package.json                  # Project dependencies and scripts
├── .env.example                  # Sample environment variables
├── .gitignore                    # Ignored files (node_modules, .env)
└── public/
    ├── index.html                # Single-page application shell
    ├── css/
    │   └── styles.css            # Responsive dark/light UI styling
    └── js/
        ├── app.js                # Main SPA router, playback engine & code viewer
        ├── algorithms/           # Step generators & Java implementations
        │   ├── sorting.js
        │   ├── searchingAndLinear.js
        │   ├── trees.js
        │   └── graphs.js
        ├── renderers/            # Visual rendering engines
        │   ├── arrayRenderer.js
        │   ├── treeRenderer.js
        │   └── graphRenderer.js
        └── modules/              # Feature views & controllers
            ├── comparison.js
            ├── aiTutor.js
            ├── topicGenerator.js
            ├── practiceArena.js
            └── dashboardAndRoadmap.js
```

---

## 🚀 Getting Started Locally

### Prerequisites
- **Node.js** (v18 or higher recommended)
- **Java Development Kit (JDK)** (`javac` and `java` available in system `PATH` for the Practice Arena)

### Installation & Setup

1. **Clone the repository:**
   ```bash
   git clone [https://github.com/Jahnavi448/AlgoVista.git](https://github.com/Jahnavi448/AlgoVista.git)
   cd AlgoVista
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Configure environment variables (optional):**
   ```bash
   cp .env.example .env
   ```
   *(Add your AI API key in `.env` for live AI Tutor responses, or run without a key in built-in Offline Demo Mode.)*

4. **Start the server:**
   ```bash
   npm start
   ```

5. **Open in your browser:**
   Visit `http://localhost:3000`

---

## 👩‍💻 Author

**Sutraaye Jahnavi**  
- GitHub: [@Jahnavi448](https://github.com/Jahnavi448)
