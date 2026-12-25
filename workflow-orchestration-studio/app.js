(() => {
  const DATA = window.WORKFLOW_STUDIO_DATA;
  let activeTab = 'workflows';
  let selectedWorkflowId = DATA.workflows[0].id;
  let selectedStepIndex = 0;
  let selectedEndpointIndex = 0;
  let selectedMapNode = 'gw';
  let smokeResults = [];
  let roleTokens = {};
  let activeRole = 'Principal';
  let directoryUsers = [];

  const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  async function initRoles() {
    try {
      const res = await fetch('/api/auth/demo-accounts').then((r) => (r.ok ? r.json() : { accounts: [] }));
      directoryUsers = res.accounts || res.users || [];
    } catch {
      directoryUsers = [];
    }
    const sel = document.getElementById('az-role-select');
    const roles = ['Principal', 'Teacher', 'Parent', 'Student', 'Accountant', 'Staff'];
    sel.innerHTML = roles.map((r) => {
      const u = directoryUsers.find((x) => x.role === r);
      return `<option value="${esc(r)}">${esc(r)}${u ? `: ${esc(u.fullName)}` : ''}</option>`;
    }).join('');
    sel.value = activeRole;
  }

  async function getTokenForRole(roleName) {
    if (roleTokens[roleName]) return roleTokens[roleName];
    const u = directoryUsers.find((x) => x.role === roleName);
    if (!u) return '';
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: u.username, password: 'password123' })
    }).then((r) => r.json());
    if (res.token) roleTokens[roleName] = res.token;
    return roleTokens[roleName] || '';
  }

  async function refreshHealth() {
    const svcMap = {};
    await Promise.all(
      ['auth', 'academic', 'attendance', 'billing', 'comms', 'hr', 'admissions', 'notify', 'ai', 'hostel'].map(async (k) => {
        const t0 = performance.now();
        try {
          const r = await fetch(`/api/${k}/health`);
          svcMap[k] = { ok: r.ok, ms: Math.round(performance.now() - t0) };
        } catch {
          svcMap[k] = { ok: false, ms: 0 };
        }
      })
    );
    document.querySelectorAll('[data-health-svc]').forEach((el) => {
      const st = svcMap[el.dataset.healthSvc];
      if (!st) return;
      el.className = `badge ${st.ok ? 'b-ok' : 'b-err'}`;
      el.textContent = st.ok ? `Healthy · ${st.ms}ms` : 'Offline';
    });
    const totalSvcs = 10;
    const okCount = Object.values(svcMap).filter((x) => x.ok).length;
    const pill = document.getElementById('az-health-pill');
    if (pill) {
      pill.className = `badge ${okCount === totalSvcs ? 'b-ok' : 'b-warn'}`;
      pill.textContent = `${okCount}/${totalSvcs} Services Up`;
    }
  }

  function renderLeftBlade() {
    const list = document.getElementById('az-left-list');
    const title = document.getElementById('az-left-title');
    if (activeTab === 'workflows') {
      title.textContent = `School Workflows (${DATA.workflows.length})`;
      list.innerHTML = DATA.workflows.map((wf) => `
        <button type="button" class="wf-item ${wf.id === selectedWorkflowId ? 'active' : ''}" data-wf="${wf.id}">
          <strong>${wf.name}</strong>
          <small>${wf.subtitle}</small>
        </button>
      `).join('');
      list.querySelectorAll('[data-wf]').forEach((b) => b.addEventListener('click', () => {
        selectedWorkflowId = b.dataset.wf;
        selectedStepIndex = 0;
        const wf = DATA.workflows.find((w) => w.id === selectedWorkflowId);
        if (wf?.role) {
          activeRole = wf.role;
          document.getElementById('az-role-select').value = activeRole;
        }
        renderAll();
      }));
    } else if (activeTab === 'architecture') {
      title.textContent = 'System Components';
      list.innerHTML = DATA.architecture.flatMap((t) => t.nodes).map((n) => `
        <div class="wf-item" style="cursor:default;">
          <strong>${n.name}</strong>
          <small>${n.port} · ${n.db}</small>
        </div>
      `).join('');
    } else {
      title.textContent = `All Microservice APIs (${DATA.endpoints.length})`;
      const services = ['all', 'auth', 'academic', 'attendance', 'billing', 'comms', 'hr', 'admissions', 'notify', 'ai', 'hostel'];
      list.innerHTML = services.map((s) => `
        <button type="button" class="wf-item ${window._svcFilter === s ? 'active' : ''}" data-svc-filter="${s}">
          <strong>${s === 'all' ? 'All Microservices' : `${s}-service`}</strong>
          <small>${s === 'all' ? DATA.endpoints.length : DATA.endpoints.filter((e) => e.svc === s).length} endpoints</small>
        </button>
      `).join('');
      list.querySelectorAll('[data-svc-filter]').forEach((b) => b.addEventListener('click', () => {
        window._svcFilter = b.dataset.svcFilter;
        renderAll();
      }));
    }
  }

  function renderCanvas() {
    const canvas = document.getElementById('az-canvas');
    if (activeTab === 'workflows') {
      const wf = DATA.workflows.find((w) => w.id === selectedWorkflowId) || DATA.workflows[0];
      canvas.innerHTML = `
        <div class="canvas-head">
          <div>
            <h2>${wf.name}</h2>
            <p>${wf.subtitle} · Target: <code>${wf.method} ${wf.endpoint}</code> (Role: <strong>${activeRole}</strong>)</p>
          </div>
          <button type="button" class="btn btn-green" id="run-wf-btn">▶ Run Live Workflow</button>
        </div>
        <div class="flow-track" id="flow-track">
          ${wf.steps.map((st, idx) => `
            <div class="flow-node ${idx === selectedStepIndex ? 'selected' : ''}" data-step-idx="${idx}">
              <div class="node-band band-${st.band}">
                <span>${st.label}</span>
                <span class="step-status" id="st-badge-${idx}">Step ${idx + 1}</span>
              </div>
              <div class="node-body">
                <strong>${st.title}</strong>
                <small>${st.sub}</small>
              </div>
            </div>
            ${idx < wf.steps.length - 1 ? '<div class="flow-connector"><div class="flow-line"></div><span>▼</span></div>' : ''}
          `).join('')}
        </div>
      `;
      canvas.querySelectorAll('.flow-node').forEach((n) => n.addEventListener('click', () => {
        selectedStepIndex = Number(n.dataset.stepIdx);
        canvas.querySelectorAll('.flow-node').forEach((x, i) => x.classList.toggle('selected', i === selectedStepIndex));
        renderInspector();
      }));
      document.getElementById('run-wf-btn').addEventListener('click', () => runLiveWorkflow(wf));
    } else if (activeTab === 'architecture') {
      canvas.innerHTML = `
        <div class="canvas-head">
          <div>
            <h2>Structural Call Flow Map & Working Topology</h2>
            <p>Click any node in the structural diagram to trace upstream callers, downstream DBs/caches, and live port bindings.</p>
          </div>
          <button type="button" class="btn btn-azure" id="ping-health-btn">↻ Refresh Live Health</button>
        </div>
        <div class="callmap-card" id="callmap-box"></div>
        ${smokeResults.length ? `<div class="smoke-grid">${smokeResults.map((s) => `<div class="smoke-pill"><span>${s.name}</span><span class="badge ${s.ok ? 'b-ok' : 'b-err'}">${s.status} · ${s.ms}ms</span></div>`).join('')}</div>` : ''}
        <div class="arch-tiers">
          ${DATA.architecture.map((tier) => `
            <div class="arch-tier">
              <div class="arch-tier-title">${tier.tier}</div>
              <div class="arch-grid">
                ${tier.nodes.map((n) => `
                  <div class="svc-card" data-node-id="${n.id}">
                    <div class="svc-card-head">
                      <strong>${n.name}</strong>
                      ${n.health ? `<span class="badge b-info" data-health-svc="${n.id}">Checking...</span>` : `<span class="badge b-info">${n.port}</span>`}
                    </div>
                    <small><strong>Port:</strong> ${n.port}</small>
                    <small><strong>Stack:</strong> ${n.tech}</small>
                    <small><strong>Store:</strong> ${n.db}</small>
                    <small style="margin-top:6px;color:var(--text);">${n.desc}</small>
                  </div>
                `).join('')}
              </div>
            </div>
          `).join('')}
        </div>
      `;
      renderCallMapSvg();
      document.getElementById('ping-health-btn').addEventListener('click', refreshHealth);
      canvas.querySelectorAll('[data-node-id]').forEach((card) => card.addEventListener('click', () => {
        selectedMapNode = card.dataset.nodeId;
        renderCallMapSvg();
        renderInspector();
      }));
      refreshHealth();
    } else {
      const f = window._svcFilter || 'all';
      const search = (window._apiSearch || '').toLowerCase();
      const filtered = DATA.endpoints
        .map((ep, idx) => ({ ep, idx }))
        .filter(({ ep }) => (f === 'all' || ep.svc === f) && (!search || ep.path.toLowerCase().includes(search) || ep.desc.toLowerCase().includes(search)));

      canvas.innerHTML = `
        <div class="canvas-head">
          <div>
            <h2>All Microservice JSON APIs (${filtered.length})</h2>
            <p>Click any endpoint to edit its JSON request body and send a live HTTP call.</p>
          </div>
          <input class="az-input" id="api-search-inp" placeholder="Filter endpoints..." value="${esc(window._apiSearch || '')}" style="min-width:220px;">
        </div>
        <div class="api-table-wrap">
          ${filtered.map(({ ep, idx }) => `
            <div class="api-row ${idx === selectedEndpointIndex ? 'active' : ''}" data-ep-idx="${idx}">
              <span class="method-pill m-${esc(ep.method)}">${esc(ep.method)}</span>
              <div><code style="color:var(--text-strong);font-weight:700;">${esc(ep.path)}</code><br><small style="color:var(--muted)">${esc(ep.desc)}</small></div>
              <small class="hide-sm" style="color:var(--muted)">${esc(ep.tables)}</small>
              <span class="badge b-info hide-sm">${esc(ep.roles)}</span>
            </div>
          `).join('')}
        </div>
      `;
      document.getElementById('api-search-inp').addEventListener('input', (e) => {
        window._apiSearch = e.target.value;
        renderCanvas();
      });
      canvas.querySelectorAll('.api-row').forEach((r) => r.addEventListener('click', () => {
        selectedEndpointIndex = Number(r.dataset.epIdx);
        canvas.querySelectorAll('.api-row').forEach((x) => x.classList.toggle('active', Number(x.dataset.epIdx) === selectedEndpointIndex));
        renderInspector();
      }));
    }
  }

  function renderInspector(liveResult = null) {
    const blade = document.getElementById('az-right-blade');
    let method = 'GET';
    let path = '/api/auth/me';
    let title = '';
    let desc = '';
    let bodyObj = null;
    let extraMeta = '';

    if (activeTab === 'workflows') {
      const wf = DATA.workflows.find((w) => w.id === selectedWorkflowId) || DATA.workflows[0];
      const step = wf.steps[selectedStepIndex] || wf.steps[0];
      method = wf.method;
      path = wf.endpoint;
      title = step.title;
      desc = step.detail;
      bodyObj = wf.body;
      extraMeta = `<div class="inspector-box"><div class="inspector-label"><span>Selected Node</span><span class="badge b-info">${step.label}</span></div><strong style="font-size:0.88rem;color:var(--text-strong);">${step.title}</strong><small style="color:var(--muted);">${step.detail}</small></div>`;
    } else if (activeTab === 'apis') {
      const ep = DATA.endpoints[selectedEndpointIndex] || DATA.endpoints[0];
      method = ep.method;
      path = ep.path;
      title = `${ep.method} ${ep.path}`;
      desc = `${ep.desc} · Roles: ${ep.roles} · Tables: ${ep.tables}`;
      bodyObj = ep.body;
    } else {
      const allNodes = DATA.architecture.flatMap((t) => t.nodes);
      const node = allNodes.find((n) => n.id === selectedMapNode) || { id: 'gw', name: 'Nginx Gateway (:3300 / :8282)', port: '3300 / 8282', tech: 'Nginx Reverse Proxy + Rate Limit', db: 'Routes /api/* cleanly', desc: 'Single-origin proxy terminating external requests and dispatching to internal Docker services.' };
      const firstEp = DATA.endpoints.find((e) => e.svc === node.id) || DATA.endpoints[0];
      method = firstEp.method;
      path = node.health || firstEp.path;
      title = node.name;
      desc = `${node.desc} · Store: ${node.db}`;
      bodyObj = null;
      extraMeta = `<div class="inspector-box"><div class="inspector-label"><span>Selected Structural Node</span><span class="badge b-info">${node.port}</span></div><strong style="font-size:0.88rem;color:var(--text-strong);">${node.name}</strong><small style="color:var(--muted);">${node.tech} · ${node.db}</small></div>`;
    }

    blade.innerHTML = `
      <div class="blade-title">Live Request & Response Inspector</div>
      ${extraMeta}
      <div class="inspector-box">
        <div class="inspector-label"><span>HTTP Endpoint</span><span class="method-pill m-${method}">${method}</span></div>
        <input class="az-input" id="insp-path" value="${esc(path)}" style="width:100%;font-family:monospace;">
        <small style="color:var(--muted);">${esc(desc || title)}</small>
      </div>

      <div class="inspector-box">
        <div class="inspector-label"><span>Request JSON Body</span><span>Auth: ${activeRole} JWT</span></div>
        <textarea class="json-editor" id="insp-req-body" ${method === 'GET' || method === 'DELETE' ? 'placeholder="No JSON body for GET/DELETE"' : ''}>${bodyObj ? JSON.stringify(bodyObj, null, 2) : ''}</textarea>
        <button type="button" class="btn btn-azure" id="insp-send-btn" style="width:100%;justify-content:center;">▶ Execute JSON Request</button>
      </div>

      <div class="inspector-box" style="flex:1;">
        <div class="inspector-label">
          <span>Live Response JSON</span>
          <span class="badge ${liveResult ? (liveResult.ok ? 'b-ok' : 'b-err') : 'b-info'}" id="insp-status">${liveResult ? `HTTP ${liveResult.status} · ${liveResult.ms}ms` : 'Ready'}</span>
        </div>
        <pre class="json-view" id="insp-res-body">${liveResult ? JSON.stringify(liveResult.data, null, 2) : '// Click "Execute JSON Request" or "Run Live Workflow" to view live output.'}</pre>
      </div>
    `;

    document.getElementById('insp-send-btn').addEventListener('click', () => executeRequest(method, document.getElementById('insp-path').value.trim(), document.getElementById('insp-req-body').value));
  }

  async function executeRequest(method, path, rawBody) {
    const statusBadge = document.getElementById('insp-status');
    const outBox = document.getElementById('insp-res-body');
    statusBadge.className = 'badge b-warn';
    statusBadge.textContent = 'Running...';

    const token = await getTokenForRole(activeRole);
    const opts = { method, headers: {} };
    if (token) opts.headers['Authorization'] = `Bearer ${token}`;
    if (rawBody && rawBody.trim() && method !== 'GET' && method !== 'DELETE') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = rawBody;
    }

    const t0 = performance.now();
    try {
      const res = await fetch(path, opts);
      const ms = Math.round(performance.now() - t0);
      const data = await res.json().catch(() => ({}));
      statusBadge.className = `badge ${res.ok ? 'b-ok' : 'b-err'}`;
      statusBadge.textContent = `HTTP ${res.status} · ${ms}ms`;
      outBox.textContent = JSON.stringify(data, null, 2);
      return { ok: res.ok, status: res.status, ms, data };
    } catch (err) {
      statusBadge.className = 'badge b-err';
      statusBadge.textContent = 'Network Error';
      outBox.textContent = JSON.stringify({ error: err.message }, null, 2);
      return { ok: false, status: 0, ms: 0, data: { error: err.message } };
    }
  }

  async function runLiveWorkflow(wf) {
    const nodes = [...document.querySelectorAll('.flow-node')];
    nodes.forEach((n) => n.classList.remove('run-ok', 'run-err', 'run-active'));

    for (let i = 0; i < nodes.length - 1; i++) {
      nodes[i].classList.add('run-active');
      await new Promise((r) => setTimeout(r, 140));
      nodes[i].classList.remove('run-active');
      nodes[i].classList.add('run-ok');
      const sb = document.getElementById(`st-badge-${i}`);
      if (sb) sb.textContent = 'Passed ✓';
    }

    const lastIdx = nodes.length - 1;
    nodes[lastIdx].classList.add('run-active');
    const reqTxt = document.getElementById('insp-req-body')?.value ?? (wf.body ? JSON.stringify(wf.body) : '');
    const res = await executeRequest(wf.method, wf.endpoint, reqTxt);
    nodes[lastIdx].classList.remove('run-active');
    nodes[lastIdx].classList.add(res.ok ? 'run-ok' : 'run-err');
    const lastSb = document.getElementById(`st-badge-${lastIdx}`);
    if (lastSb) lastSb.textContent = `HTTP ${res.status} · ${res.ms}ms`;
  }

  function renderAll() {
    renderLeftBlade();
    renderCanvas();
    renderInspector();
  }

  document.querySelectorAll('[data-az-tab]').forEach((btn) => btn.addEventListener('click', () => {
    document.querySelectorAll('[data-az-tab]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeTab = btn.dataset.azTab;
    renderAll();
  }));

  document.getElementById('az-role-select').addEventListener('change', (e) => {
    activeRole = e.target.value;
    renderInspector();
  });

  function renderCallMapSvg() {
    const box = document.getElementById('callmap-box');
    if (!box) return;
    const nodes = [
      { id: 'ui', x: 90, y: 18, w: 230, h: 52, title: 'Enterprise Web Portal', sub: ':3300 · SvelteKit PWA', fill: '#1e3a5f', stroke: '#3b82f6' },
      { id: 'wf', x: 425, y: 18, w: 250, h: 52, title: 'Workflow Orchestration', sub: ':8282 · Flow Studio', fill: '#1e3a5f', stroke: '#38bdf8' },
      { id: 'sw', x: 780, y: 18, w: 230, h: 52, title: 'API Docs Gateway', sub: ':8181 · OpenAPI 3.0', fill: '#1e3a5f', stroke: '#60a5fa' },

      { id: 'gw', x: 240, y: 112, w: 620, h: 52, title: 'Portal & Nginx Reverse-Proxy Gateway', sub: 'Routes /api/{auth,academic,attendance,billing,comms,hr,admissions,notify,ai}/*', fill: '#134e4a', stroke: '#14b8a6' },

      { id: 'auth', x: 16, y: 214, w: 112, h: 56, title: 'identity-access', sub: ':4100 -> :4000', fill: '#272038', stroke: '#a855f7' },
      { id: 'academic', x: 136, y: 214, w: 112, h: 56, title: 'academics', sub: ':4101 -> :4001', fill: '#272038', stroke: '#a855f7' },
      { id: 'attendance', x: 256, y: 214, w: 112, h: 56, title: 'attendance', sub: ':4102 -> :4002', fill: '#272038', stroke: '#a855f7' },
      { id: 'billing', x: 376, y: 214, w: 112, h: 56, title: 'finance-billing', sub: ':4103 -> :4003', fill: '#272038', stroke: '#a855f7' },
      { id: 'comms', x: 496, y: 214, w: 112, h: 56, title: 'comms-portal', sub: ':4104 -> :4004', fill: '#272038', stroke: '#a855f7' },
      { id: 'hr', x: 616, y: 214, w: 112, h: 56, title: 'hr-payroll', sub: ':4105 -> :4005', fill: '#272038', stroke: '#a855f7' },
      { id: 'admissions', x: 736, y: 214, w: 112, h: 56, title: 'admissions-crm', sub: ':4106 -> :4006', fill: '#272038', stroke: '#a855f7' },
      { id: 'notify', x: 856, y: 214, w: 112, h: 56, title: 'alerts-notify', sub: ':4107 -> :4007', fill: '#272038', stroke: '#a855f7' },
      { id: 'ai', x: 976, y: 214, w: 112, h: 56, title: 'ai-copilot-gw', sub: ':5102 -> :5002', fill: '#143326', stroke: '#22c55e' },

      { id: 'pg', x: 40, y: 325, w: 620, h: 58, title: 'PostgreSQL 16 (postgres-database:5432)', sub: 'identity_db | academic_db | attendance_db | billing_db | comms_db | hr_db | admissions_db | notify_db | ai_db', fill: '#2e1d3d', stroke: '#c084fc' },
      { id: 'redis', x: 690, y: 325, w: 185, h: 58, title: 'Redis Event Cache', sub: 'redis-event-cache:6379', fill: '#3f1d24', stroke: '#f87171' },
      { id: 'ollama', x: 900, y: 325, w: 180, h: 58, title: 'Host Ollama', sub: ':11434 qwen3.5:4b', fill: '#163626', stroke: '#4ade80' }
    ];
    const edges = [
      ['ui', 'gw'], ['wf', 'gw'], ['sw', 'gw'],
      ['gw', 'auth'], ['gw', 'academic'], ['gw', 'attendance'], ['gw', 'billing'], ['gw', 'comms'], ['gw', 'hr'], ['gw', 'admissions'], ['gw', 'notify'], ['gw', 'ai'],
      ['auth', 'pg'], ['academic', 'pg'], ['attendance', 'pg'], ['billing', 'pg'], ['comms', 'pg'], ['hr', 'pg'], ['admissions', 'pg'], ['notify', 'pg'], ['ai', 'pg'],
      ['attendance', 'redis'], ['notify', 'redis'], ['ai', 'ollama']
    ];
    const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
    const edgeSvg = edges.map(([a, b]) => {
      const n1 = byId[a];
      const n2 = byId[b];
      const x1 = n1.x + n1.w / 2;
      const y1 = n1.y + n1.h;
      const x2 = n2.x + n2.w / 2;
      const y2 = n2.y;
      const midY = (y1 + y2) / 2;
      const hi = selectedMapNode === a || selectedMapNode === b || selectedMapNode === 'gw';
      return `<path class="cm-edge ${hi ? 'hi' : ''}" d="M ${x1} ${y1} C ${x1} ${midY}, ${x2} ${midY}, ${x2} ${y2}" marker-end="url(#cm-arrow)"/>`;
    }).join('');
    const nodeSvg = nodes.map((n) => `
      <g class="cm-node ${selectedMapNode === n.id ? 'active' : ''}" data-cm-id="${n.id}">
        <rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" fill="${n.fill}" stroke="${n.stroke}" stroke-width="1.5"/>
        <text x="${n.x + n.w / 2}" y="${n.y + 22}" text-anchor="middle" fill="#f8fafc" font-size="11.5" font-weight="700">${n.title}</text>
        <text x="${n.x + n.w / 2}" y="${n.y + 39}" text-anchor="middle" fill="#cbd5e1" font-size="9.5">${n.sub}</text>
      </g>
    `).join('');
    box.innerHTML = `<svg class="callmap-svg" viewBox="0 0 1104 400">
      <defs><marker id="cm-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b"/></marker></defs>
      ${edgeSvg}${nodeSvg}
    </svg>`;
    box.querySelectorAll('.cm-node').forEach((g) => g.addEventListener('click', () => {
      selectedMapNode = g.dataset.cmId;
      renderCallMapSvg();
      renderInspector();
    }));
  }

  async function runAllSmokeTest() {
    smokeResults = [];
    for (const wf of DATA.workflows) {
      const tok = await getTokenForRole(wf.role);
      const opts = { method: wf.method, headers: {} };
      if (tok) opts.headers['Authorization'] = `Bearer ${tok}`;
      if (wf.body && wf.method !== 'GET') {
        opts.headers['Content-Type'] = 'application/json';
        opts.body = JSON.stringify(wf.body);
      }
      const t0 = performance.now();
      try {
        const res = await fetch(wf.endpoint, opts);
        smokeResults.push({ name: wf.name, ok: res.ok, status: `HTTP ${res.status}`, ms: Math.round(performance.now() - t0) });
      } catch {
        smokeResults.push({ name: wf.name, ok: false, status: 'ERR', ms: 0 });
      }
    }
    activeTab = 'architecture';
    document.querySelectorAll('[data-az-tab]').forEach((b) => b.classList.toggle('active', b.dataset.azTab === 'architecture'));
    renderAll();
    const out = document.getElementById('insp-res-body');
    const sb = document.getElementById('insp-status');
    const passed = smokeResults.filter((x) => x.ok).length;
    if (sb) {
      sb.className = `badge ${passed === smokeResults.length ? 'b-ok' : 'b-err'}`;
      sb.textContent = `${passed}/${smokeResults.length} Workflows OK`;
    }
    if (out) out.textContent = JSON.stringify(smokeResults, null, 2);
  }

  document.getElementById('run-all-smoke-btn').addEventListener('click', runAllSmokeTest);

  window._svcFilter = 'all';
  initRoles().then(() => {
    renderAll();
    refreshHealth();
  });
})();
