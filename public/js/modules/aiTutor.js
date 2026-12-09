/**
 * Module 3 – Context-Aware AI Tutor.
 *
 * Slide-over (or docked, on wide screens) chat panel. Every message is sent together with the
 * student's current context, read live from the active view through ctx.getTutorContext():
 *   { view, topic, stepIndex, totalSteps, explanation, codeLine, codeText,
 *     comparisons, operations, timeComplexity, spaceComplexity, dataSnapshot }
 *
 * mount(ctx) -> { open(), close(), toggle(), ask(text), isOpen() }
 */

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESC[c]);

/** Tiny, safe markdown renderer: code fences, inline code, bold, italics, bullet/numbered lists, paragraphs. */
export function renderMarkdown(text) {
  const blocks = [];
  let t = String(text == null ? '' : text).replace(/```[\w-]*\n?([\s\S]*?)```/g, (m, code) => {
    blocks.push(code.replace(/\n$/, ''));
    return `\u0000${blocks.length - 1}\u0000`;
  });
  t = esc(t)
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/(^|[\s(])_([^_\n]+)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>');

  const out = [];
  let list = null;
  const closeList = () => { if (list) { out.push(`</${list}>`); list = null; } };
  let para = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${para.join('<br>')}</p>`); para = []; } };

  t.split('\n').forEach((line) => {
    const ul = line.match(/^\s*[-*•]\s+(.*)$/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ul || ol) {
      flushPara();
      const kind = ul ? 'ul' : 'ol';
      if (list !== kind) { closeList(); out.push(`<${kind}>`); list = kind; }
      out.push(`<li>${(ul || ol)[1]}</li>`);
    } else if (!line.trim()) {
      closeList();
      flushPara();
    } else {
      closeList();
      para.push(line);
    }
  });
  closeList();
  flushPara();
  return out.join('').replace(/\u0000(\d+)\u0000/g, (m, i) => `<pre><code>${esc(blocks[Number(i)])}</code></pre>`);
}

const QUICK_PROMPTS = [
  'Explain this step',
  'Explain the highlighted line',
  "What's the time complexity?",
  'Quiz me',
  'Why does this work?'
];

export function mount(ctx) {
  const panel = document.getElementById('tutor-panel');
  const toggleBtn = document.getElementById('tutor-toggle');
  panel.innerHTML = `
    <div class="tutor-head">
      <h2>🤖 AI Tutor</h2>
      <div style="display:flex;gap:.5rem;align-items:center">
        <span class="badge" id="tutor-mode" title="Whether answers come from Claude or the built-in offline tutor">…</span>
        <button class="icon-btn" id="tutor-close" aria-label="Close tutor">✕</button>
      </div>
    </div>
    <div class="tutor-ctx" id="tutor-ctx"></div>
    <div class="chat-log" id="tutor-log" role="log" aria-live="polite"></div>
    <div class="chips" id="tutor-chips">${QUICK_PROMPTS.map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    <form class="chat-form" id="tutor-form" autocomplete="off">
      <input class="input" id="tutor-input" type="text" maxlength="600" placeholder="Ask about what you are looking at…" aria-label="Message to the tutor">
      <button class="btn btn-primary" type="submit" id="tutor-send">Send</button>
    </form>`;

  const logEl = panel.querySelector('#tutor-log');
  const ctxEl = panel.querySelector('#tutor-ctx');
  const inputEl = panel.querySelector('#tutor-input');
  const sendBtn = panel.querySelector('#tutor-send');
  const modeBadge = panel.querySelector('#tutor-mode');

  const history = [];
  let busy = false;
  let open = false;
  let greeted = false;
  let ctxTimer = null;
  let lastCtxHtml = '';

  function refreshMode() {
    const h = ctx.health || {};
    modeBadge.textContent = h.ai ? `Claude · ${h.model || 'live'}` : 'Offline tutor';
    modeBadge.style.color = h.ai ? 'var(--ok)' : 'var(--warn)';
  }

  function renderContext() {
    let c;
    try { c = ctx.getTutorContext() || {}; } catch (e) { c = {}; }
    const parts = [`<b>${esc(c.topic || c.view || 'Dashboard')}</b>`];
    if (Number.isInteger(c.stepIndex) && Number.isInteger(c.totalSteps)) parts.push(`step ${c.stepIndex + 1}/${c.totalSteps}`);
    if (Number.isInteger(c.codeLine) && c.codeLine > 0) parts.push(`Java line ${c.codeLine}`);
    let html = `I can see: ${parts.join(' · ')}`;
    if (c.codeText) html += `<br><code>${esc(String(c.codeText).trim().slice(0, 80))}</code>`;
    if (html !== lastCtxHtml) { ctxEl.innerHTML = html; lastCtxHtml = html; }
  }

  function addMessage(role, content, opts = {}) {
    const wrap = document.createElement('div');
    wrap.className = `msg ${role}${opts.typing ? ' typing' : ''}`;
    const bubble = document.createElement('div');
    bubble.className = 'bubble';
    if (role === 'user' || opts.typing) bubble.textContent = content;
    else bubble.innerHTML = renderMarkdown(content);
    wrap.appendChild(bubble);
    logEl.appendChild(wrap);
    logEl.scrollTop = logEl.scrollHeight;
    return wrap;
  }

  function greet() {
    if (greeted) return;
    greeted = true;
    addMessage('bot', "Hi! I'm your AlgoVista tutor. I can see the topic, the current animation step and the highlighted Java line, so just ask things like **\"why did it swap?\"** or **\"explain this line\"**. Use the buttons below for quick questions.");
  }

  async function send(text) {
    const message = String(text || '').trim();
    if (!message || busy) return;
    greet();
    setOpen(true);
    busy = true;
    sendBtn.disabled = true;
    addMessage('user', message);
    const typing = addMessage('bot', 'Thinking…', { typing: true });
    const prior = history.slice(-10);
    history.push({ role: 'user', content: message });
    ctx.progress.recordTutorQuestion();
    try {
      const res = await ctx.api('/api/tutor', { message, history: prior, context: ctx.getTutorContext() || {} });
      typing.remove();
      addMessage('bot', res.reply);
      history.push({ role: 'assistant', content: res.reply });
    } catch (err) {
      typing.remove();
      addMessage('bot', `Sorry, I could not reach the tutor server (${err.message}). Make sure \`npm start\` is running, then try again.`);
      history.pop();
    } finally {
      busy = false;
      sendBtn.disabled = false;
      inputEl.focus();
    }
  }

  function setOpen(value) {
    if (open === value) return;
    open = value;
    panel.classList.toggle('open', open);
    panel.setAttribute('aria-hidden', String(!open));
    document.body.classList.toggle('tutor-open', open);
    toggleBtn.setAttribute('aria-expanded', String(open));
    clearInterval(ctxTimer);
    if (open) {
      greet();
      refreshMode();
      renderContext();
      ctxTimer = setInterval(renderContext, 600);
      setTimeout(() => inputEl.focus(), 280);
    }
  }

  panel.querySelector('#tutor-close').addEventListener('click', () => setOpen(false));
  toggleBtn.addEventListener('click', () => setOpen(!open));
  panel.querySelector('#tutor-chips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]');
    if (b) send(b.dataset.q);
  });
  panel.querySelector('#tutor-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = inputEl.value;
    inputEl.value = '';
    send(v);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && open && panel.contains(document.activeElement)) setOpen(false);
  });

  return {
    open: () => setOpen(true),
    close: () => setOpen(false),
    toggle: () => setOpen(!open),
    isOpen: () => open,
    ask: (text) => { setOpen(true); return send(text); },
    refreshMode
  };
}
