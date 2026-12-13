import { EventBus } from '../core/EventBus.js';
import { GameState } from '../core/GameState.js';

const SPRINT_CHALLENGES = [
  {
    kind: 'complete',
    prompt: 'Complete the async fetch statement:',
    code: 'const res = ____ fetch("/api/users");\nconst data = await res.json();',
    options: ['await', 'async', 'yield', 'return'],
    answer: 0
  },
  {
    kind: 'complete',
    prompt: 'Select the array method that filters items:',
    code: 'const active = users.____(u => u.isOnline);',
    options: ['map', 'filter', 'reduce', 'forEach'],
    answer: 1
  },
  {
    kind: 'bug',
    prompt: 'Click the line containing the syntax/logic bug:',
    lines: [
      'function calcTotal(items) {',
      '  const sum = 0;',
      '  for (const item of items) sum += item.price;',
      '  return sum;',
      '}'
    ],
    answer: 1
  },
  {
    kind: 'complete',
    prompt: 'Complete the SQL query to sort newest first:',
    code: 'SELECT * FROM orders ____ created_at DESC;',
    options: ['GROUP BY', 'WHERE', 'ORDER BY', 'SORT WITH'],
    answer: 2
  },
  {
    kind: 'bug',
    prompt: 'Click the line with the React hook bug:',
    lines: [
      'export function Counter() {',
      '  const [count, setCount] = useState(0);',
      '  return <button onClick={setCount(count + 1)}>{count}</button>;',
      '}'
    ],
    answer: 2
  },
  {
    kind: 'complete',
    prompt: 'Center children horizontally & vertically in CSS:',
    code: 'display: grid;\n____: center;',
    options: ['place-items', 'float-align', 'grid-center', 'box-pack'],
    answer: 0
  },
  {
    kind: 'complete',
    prompt: 'Send a JSON response in Express/Node:',
    code: 'app.get("/health", (req, res) => {\n  res.status(200).____({ ok: true });\n});',
    options: ['write', 'json', 'emit', 'parse'],
    answer: 1
  }
];

const HOTFIX_SCENARIOS = [
  {
    prompt: 'Patch the failing production configuration line:',
    lines: [
      'PORT=443',
      'DB_POOL_MAX=0  # <-- connection pool exhausted!',
      'CACHE_TTL=300',
      'LOG_LEVEL=warn'
    ],
    answer: 1
  },
  {
    prompt: 'Click the line causing the infinite redirect loop:',
    lines: [
      'if (req.headers["x-forwarded-proto"] !== "https") {',
      '  return res.redirect(301, "http://" + req.host + req.url);',
      '}',
      'next();'
    ],
    answer: 1
  },
  {
    prompt: 'Identify the unclosed database connection leak:',
    lines: [
      'const client = await pool.connect();',
      'const rows = await client.query("SELECT * FROM invoices");',
      '// missing client.release() in finally block',
      'return rows;'
    ],
    answer: 2
  },
  {
    prompt: 'Spot the broken CORS header blocking frontend requests:',
    lines: [
      'res.setHeader("Access-Control-Allow-Methods", "GET,POST");',
      'res.setHeader("Access-Control-Allow-Origin", "null");',
      'res.setHeader("Content-Type", "application/json");'
    ],
    answer: 1
  }
];

export class CodingMinigame {
  constructor(projectEngine, maintenanceSys) {
    this.projectEngine = projectEngine;
    this.maintenanceSys = maintenanceSys;

    this.modal = document.getElementById('minigame-modal');
    this.container = document.getElementById('minigame-container');

    this._timerId = null;
    this._mode = null; // 'sprint' | 'hotfix'
    this._targetId = null;
    this._timeLeft = 0;
    this._score = 0;
    this._round = 0;
    this._totalRounds = 5;
    this._deck = [];
    this._locked = false;
  }

  startCodeSprint(projectId) {
    this._stopTimer();
    this._mode = 'sprint';
    this._targetId = projectId;
    this._timeLeft = 15;
    this._score = 0;
    this._round = 0;
    this._totalRounds = 5;
    this._deck = this._shuffle([...SPRINT_CHALLENGES]).slice(0, this._totalRounds);
    this._locked = false;

    this.container.classList.remove('hotfix-mode');
    this.modal.classList.remove('hidden');
    GameState.setModalOpen(true);

    this._renderRound();
    this._startTimer();
  }

  startHotfix(bugId) {
    this._stopTimer();
    this._mode = 'hotfix';
    this._targetId = bugId;
    this._timeLeft = 10;
    this._score = 0;
    this._round = 0;
    this._totalRounds = 3;
    this._deck = this._shuffle([...HOTFIX_SCENARIOS]).slice(0, this._totalRounds);
    this._locked = false;

    GameState.get().runtime.inHotfixMinigame = true;
    this.container.classList.add('hotfix-mode');
    this.modal.classList.remove('hidden');
    GameState.setModalOpen(true);

    this._renderRound();
    this._startTimer();
  }

  _shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  _startTimer() {
    this._timerId = window.setInterval(() => {
      this._timeLeft -= 1;
      const pill = document.getElementById('mg-timer');
      if (pill) pill.textContent = `${Math.max(0, this._timeLeft)}s`;
      if (this._timeLeft <= 0) {
        this._finish();
      }
    }, 1000);
  }

  _stopTimer() {
    if (this._timerId) {
      clearInterval(this._timerId);
      this._timerId = null;
    }
  }

  _renderRound() {
    if (this._round >= this._totalRounds) {
      this._finish();
      return;
    }

    const item = this._deck[this._round];
    const isHotfix = this._mode === 'hotfix';
    const title = isHotfix ? 'EMERGENCY SERVER HOTFIX' : 'CODE SPRINT CHALLENGE';

    let bodyHtml = '';
    if (item.kind === 'complete') {
      const formattedCode = this._escapeHtml(item.code).replace(
        '____',
        '<span class="mg-blank">____</span>'
      );
      bodyHtml = `
        <div class="mg-code-box">${formattedCode}</div>
        <div class="mg-options-grid">
          ${item.options
            .map((opt, idx) => `<button class="mg-option-btn" data-idx="${idx}">${this._escapeHtml(opt)}</button>`)
            .join('')}
        </div>
      `;
    } else {
      bodyHtml = `
        <div class="mg-code-box">
          ${item.lines
            .map((line, idx) => `<button class="mg-bug-line" data-idx="${idx}">${idx + 1}. ${this._escapeHtml(line)}</button>`)
            .join('')}
        </div>
      `;
    }

    this.container.innerHTML = `
      <div class="mg-header">
        <span class="mg-title">${title}</span>
        <span id="mg-timer" class="mg-timer-pill">${this._timeLeft}s</span>
      </div>
      <div class="mg-stats-bar">
        <span>Round ${this._round + 1} / ${this._totalRounds}</span>
        <span>Score: <strong>${this._score}</strong></span>
      </div>
      <p style="margin-bottom:10px;color:#cbd5e1;font-size:0.9rem;">${this._escapeHtml(item.prompt)}</p>
      ${bodyHtml}
    `;

    this.container.querySelectorAll('[data-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this._locked) return;
        this._locked = true;
        const chosen = Number(btn.getAttribute('data-idx'));
        const correct = chosen === item.answer;
        if (correct) {
          this._score += 1;
          btn.classList.add('correct');
        } else {
          btn.classList.add('wrong');
        }
        window.setTimeout(() => {
          this._locked = false;
          this._round += 1;
          this._renderRound();
        }, 220);
      });
    });
  }

  _finish() {
    this._stopTimer();
    const ratio = this._score / this._totalRounds;

    if (this._mode === 'sprint') {
      this.projectEngine.applyMinigameBoost(this._targetId, ratio);
      this.container.innerHTML = `
        <div class="mg-summary">
          <h3>Code Sprint Complete!</h3>
          <p>Solved <strong>${this._score} / ${this._totalRounds}</strong> challenges. Progress boosted and bug risk minimized!</p>
          <button id="mg-done-btn" class="btn btn-primary">Return to CodeOS</button>
        </div>
      `;
    } else {
      const success = this._score >= 2;
      if (success) {
        this.maintenanceSys.resolveBug(this._targetId, false);
      } else {
        EventBus.emit('toast', {
          message: 'Hotfix incomplete! Need at least 2/3 patches — try again quickly!',
          type: 'warning'
        });
      }
      this.container.innerHTML = `
        <div class="mg-summary">
          <h3>${success ? 'Production Outage Resolved!' : 'Patch Failed — Retry!'}</h3>
          <p>Patched <strong>${this._score} / ${this._totalRounds}</strong> server anomalies.</p>
          <button id="mg-done-btn" class="btn ${success ? 'btn-success' : 'btn-danger'}">Return to Live Ops</button>
        </div>
      `;
    }

    document.getElementById('mg-done-btn')?.addEventListener('click', () => this.close());
  }

  close() {
    this._stopTimer();
    GameState.get().runtime.inHotfixMinigame = false;
    this.modal.classList.add('hidden');
    GameState.setModalOpen(false);
    EventBus.emit('minigame:closed');
  }

  _escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}
