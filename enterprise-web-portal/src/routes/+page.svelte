<script lang="ts">
  import {
    ArrowRight,
    Bell,
    BookOpen,
    Check,
    CheckSquare,
    Cpu,
    Database,
    Download,
    GraduationCap,
    IndianRupee,
    Layers,
    Lock,
    Moon,
    Server,
    ShieldCheck,
    Sparkles,
    Sun,
    UserPlus,
    Users,
    Wallet
  } from 'lucide-svelte';
  import {
    ALL_ROLES,
    IS_STATIC_DEMO,
    ROLE_META,
    appHref,
    applyTheme,
    getLandingPage,
    getStoredUser,
    getTheme,
    getToken,
    pwaState,
    triggerPwaInstall,
    type Role,
    type UserProfile
  } from '$lib/school.svelte';

  let theme = $state<'light' | 'dark'>('light');
  let signedUser = $state<UserProfile | null>(null);
  let selectedRole = $state<Role>('Principal');

  $effect(() => {
    theme = getTheme();
    applyTheme(theme);
    if (getToken()) {
      signedUser = getStoredUser();
    }
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
  }

  const ROLE_DETAILS: Record<
    Role,
    {
      username: string;
      landing: string;
      highlights: string[];
    }
  > = {
    Principal: {
      username: 'enterprise.principal',
      landing: '/principal-ops',
      highlights: [
        'Daily registry compliance & uninformed absence alerts',
        'Approve & lock FA-1 / SA-1 / SA-2 / Pre-Board report cards',
        'Substitute teacher roster, staff audit & role impersonation',
        'Admissions 1-click enrollment & payroll / expense approvals'
      ]
    },
    Teacher: {
      username: 'ramesh.sharma',
      landing: '/overview',
      highlights: [
        '1-click class roll-call & Redis-cached attendance register',
        'Bulk marks entry, homework SLA & interactive MCQ quizzes',
        'Daily classroom recaps & chapter-level syllabus tracker',
        'Personal INR payslips & parent-teacher meeting slots'
      ]
    },
    Parent: {
      username: 'rajesh.kumar',
      landing: '/parent-portal',
      highlights: [
        'Multi-child read-only attendance, timetable & daily recaps',
        'Weighted CBSE transcript, digital ID & SA-1 admit card',
        'UPI QR tuition payments, INR receipts & PTM slot booking',
        'Live SSE alerts & direct Principal escalation desk'
      ]
    },
    Student: {
      username: 'aarav.kumar',
      landing: '/student-profile',
      highlights: [
        'Student 360° dossier, QR ID card & verified progress report',
        'Read-only class timetable, exam countdown & leave requests',
        'Homework submission & anti-cheat MCQ quiz portal',
        'Socratic Study AI copilot with zero-PII protection'
      ]
    },
    Accountant: {
      username: 'meena.accounts',
      landing: '/finance',
      highlights: [
        'Paginated INR (₹) fee ledger & class-wise fee structures',
        'Bulk fee generator with sibling discounts & late fees',
        'UPI, Cash, NEFT & Cheque recording with UTR references',
        'Monthly staff payroll generation & operational expense approvals'
      ]
    },
    Staff: {
      username: 'suresh.clerk',
      landing: '/communication',
      highlights: [
        'Admissions CRM enquiry funnel, assessments & enrollment',
        'Library book issue/return register & ISBN catalog',
        'Bonafide, Admission & Transfer Certificate (TC) issuance',
        'Campus holiday calendar, bus route status & notices'
      ]
    }
  };

  const FEATURES = [
    {
      icon: BookOpen,
      title: 'Academics & CBSE Transcripts',
      desc: 'Subjects, homework SLA, daily classroom recaps, MCQ quizzes, bulk marks entry, report card locking, and weighted CGPA transcripts.'
    },
    {
      icon: CheckSquare,
      title: 'Attendance, QR Gate & Fleet',
      desc: '1-click class roll-call with Redis cache-aside reads, QR gate check-in, leave workflows, PTM booking, holidays, and live bus routes.'
    },
    {
      icon: IndianRupee,
      title: 'INR (₹) Billing & UPI Ledger',
      desc: 'Bulk fee generation with sibling concessions and late fees, UPI QR payment codes, UTR tracking, fee structures, and print receipts.'
    },
    {
      icon: Wallet,
      title: 'HR, Payroll & Campus Expenses',
      desc: 'Configurable salary bands (Basic + HRA + DA − PF), idempotent monthly payroll runs, NEFT disbursement, and expense approvals.'
    },
    {
      icon: UserPlus,
      title: 'Admissions CRM (1-Click Enroll)',
      desc: 'Enquiry pipeline from document check to entrance assessment, scholarship %, and automatic student account + Term 1 invoice creation.'
    },
    {
      icon: Bell,
      title: 'Multi-Channel Alerts & Comms',
      desc: 'Real-time Redis Pub/Sub SSE bell notifications, SMTP email, WhatsApp & SMS dispatch, circular notices, library, and certificates.'
    },
    {
      icon: Sparkles,
      title: 'Zero-PII Local AI Copilot',
      desc: 'On-premise Ollama inference (qwen3.5:4b) with automatic regex PII scrubbing, counselor distress flagging, and role-tuned prompts.'
    },
    {
      icon: ShieldCheck,
      title: 'Governance & Row-Level RBAC',
      desc: '6-role JWT enforcement, horizontal child/employee data isolation, bulk student grade promotion, impersonation, and audit logs.'
    }
  ];

  const MICROSERVICES = [
    { name: 'enterprise-web-portal', port: ':3300', role: 'SvelteKit 3 + Svelte 5 PWA & /api/* Reverse-Proxy Gateway' },
    { name: 'identity-access-service', port: ':4100', role: 'JWT Auth, 6-Role RBAC, Multi-Child Links & Audit (identity_db)' },
    { name: 'academics-curriculum-service', port: ':4101', role: 'Subjects, Homework, Quizzes, Marks & Transcripts (academic_db)' },
    { name: 'attendance-campus-service', port: ':4102', role: 'Roll-Call, QR Gate, PTM, Holidays & Bus Fleet (attendance_db + Redis)' },
    { name: 'finance-billing-service', port: ':4103', role: 'INR Fee Ledger, Bulk Billing & UPI/UTR Receipts (billing_db)' },
    { name: 'communications-portal-service', port: ':4104', role: 'Notices, Messaging, Escalations, Library & Certs (comms_db)' },
    { name: 'hr-payroll-service', port: ':4105', role: 'Salary Bands, Monthly Payslips & Expense Ledger (hr_db)' },
    { name: 'admissions-crm-service', port: ':4106', role: 'Enquiry Pipeline, Assessments & 1-Click Enroll (admissions_db)' },
    { name: 'alerts-notification-service', port: ':4107', role: 'Redis Pub/Sub SSE Stream + SMTP / WhatsApp / SMS (notify_db)' },
    { name: 'ai-copilot-gateway', port: ':5102', role: 'Zero-PII Sanitizer + Local Ollama Inference (ai_db)' }
  ];

  const activeDetails = $derived(ROLE_DETAILS[selectedRole]);
  const activeMeta = $derived(ROLE_META[selectedRole]);
</script>

<svelte:head>
  <title>School OS Enterprise · Institutional Campus ERP &amp; AI Platform</title>
</svelte:head>

<div class="lp-shell">
  <header class="lp-nav">
    <div class="lp-nav-inner">
      <a href={appHref('/')} class="school-brand">
        <img src={appHref('/school-icon.svg')} alt="School OS Enterprise Crest" width="34" height="34" style="border-radius: 9px; flex-shrink: 0;" />
        <div>
          <strong>School OS Enterprise</strong>
          <small>Institutional Edition · Class 1–10</small>
        </div>
      </a>

      <nav class="lp-nav-links" aria-label="Homepage sections">
        <a href="#features">Features</a>
        <a href="#roles">Workspaces</a>
        <a href="#architecture">Architecture</a>
      </nav>

      <div class="lp-nav-actions">
        <button type="button" class="btn btn-sm" onclick={toggleTheme} aria-label="Toggle theme">
          {#if theme === 'dark'}<Sun size={14} />{:else}<Moon size={14} />{/if}
        </button>
        {#if signedUser}
          <a href={appHref(getLandingPage(signedUser))} class="btn btn-sm">
            Open Workspace
          </a>
        {:else}
          <a href={appHref('/login')} class="btn btn-sm lp-hide-xs">Sign In</a>
        {/if}
        <a href={appHref('/login?demo=1')} class="btn btn-primary btn-sm">
          Try Demo <ArrowRight size={14} />
        </a>
      </div>
    </div>
  </header>

  <main>
    <section class="lp-hero">
      <div class="lp-hero-copy">
        <span class="badge info">Enterprise Edition · 9 Microservices · 22 App Routes</span>
        <h1>One calm operating system for your entire school campus.</h1>
        <p>
          Unify admissions CRM, daily attendance, CBSE academics, INR (₹) fee billing, staff payroll,
          multi-channel parent alerts, and zero-PII local AI — engineered with strict 6-role isolation.
        </p>

        <div class="lp-cta-row">
          <a href={appHref('/login?demo=1')} class="btn btn-primary btn-lg">
            Try Live Demo <ArrowRight size={16} />
          </a>
          <a href={appHref('/login')} class="btn btn-lg">
            Sign In to Portal
          </a>
          {#if pwaState.prompt && !pwaState.installed}
            <button type="button" class="btn btn-soft btn-lg" onclick={() => triggerPwaInstall()}>
              <Download size={16} /> Install App
            </button>
          {/if}
        </div>

        <div class="lp-hero-note">
          <span>Instant access with <strong>620+ seeded students</strong>, <strong>3,400+ records</strong>, and <strong>6 switchable roles</strong> (password: <code>password123</code>).</span>
        </div>
      </div>

      <div class="lp-preview-card">
        <div class="lp-preview-head">
          <div>
            <strong>Enterprise Campus Telemetry</strong>
            <small>Preloaded Dummy Dataset Ready</small>
          </div>
          <span class="badge good">Live Stack</span>
        </div>

        <div class="lp-stat-grid">
          <div class="lp-stat">
            <span class="kpi-value">620+</span>
            <small>Class 1–10 Students</small>
          </div>
          <div class="lp-stat">
            <span class="kpi-value">9</span>
            <small>Domain Microservices</small>
          </div>
          <div class="lp-stat">
            <span class="kpi-value">6</span>
            <small>RBAC Workspaces</small>
          </div>
          <div class="lp-stat">
            <span class="kpi-value">22</span>
            <small>SvelteKit Views</small>
          </div>
        </div>

        <div class="lp-preview-list">
          <div class="lp-preview-row">
            <span><GraduationCap size={15} /> Academics &amp; Weighted CGPA</span>
            <span class="badge info">FA-1 · SA-1 · SA-2</span>
          </div>
          <div class="lp-preview-row">
            <span><IndianRupee size={15} /> INR Fee Ledger &amp; UPI QR</span>
            <span class="badge good">UTR Verified</span>
          </div>
          <div class="lp-preview-row">
            <span><Lock size={15} /> Zero-PII Local Ollama AI</span>
            <span class="badge info">qwen3.5:4b</span>
          </div>
          <div class="lp-preview-row">
            <span><Bell size={15} /> Live SSE + Email / WA / SMS</span>
            <span class="badge warn">Multi-Channel</span>
          </div>
        </div>

        <a href={appHref('/login?demo=1')} class="btn btn-soft" style="width: 100%; justify-content: center;">
          Launch Interactive Demo with Dummy Data <ArrowRight size={15} />
        </a>
      </div>
    </section>

    <section id="features" class="lp-section">
      <div class="lp-section-head">
        <span class="lp-eyebrow">Platform Capabilities</span>
        <h2>Everything required to run Class 1–10 operations</h2>
        <p>Every module connects across clean service boundaries with real-time updates and zero clutter.</p>
      </div>

      <div class="lp-feature-grid">
        {#each FEATURES as f}
          {@const Icon = f.icon}
          <article class="lp-feature-card">
            <div class="lp-icon-box">
              <Icon size={18} />
            </div>
            <h3>{f.title}</h3>
            <p>{f.desc}</p>
          </article>
        {/each}
      </div>
    </section>

    <section id="roles" class="lp-section">
      <div class="lp-section-head">
        <span class="lp-eyebrow">6 Role-Scoped Workspaces</span>
        <h2>Tailored views for every campus stakeholder</h2>
        <p>Select a role to preview its permissions and jump directly into the live demo as that user.</p>
      </div>

      <div class="lp-role-shell">
        <div class="lp-role-tabs" role="tablist" aria-label="Campus roles">
          {#each ALL_ROLES as role}
            <button
              type="button"
              role="tab"
              aria-selected={selectedRole === role}
              class={`lp-role-tab ${selectedRole === role ? 'active' : ''}`}
              onclick={() => (selectedRole = role)}
            >
              <strong>{ROLE_META[role].label}</strong>
              <small>{ROLE_META[role].tag}</small>
            </button>
          {/each}
        </div>

        <div class="lp-role-panel">
          <div class="lp-role-panel-head">
            <div>
              <div class="chip-row" style="margin-bottom: 6px;">
                <span class="badge info">{activeMeta.label}</span>
                <code class="lp-code-pill">@{activeDetails.username}</code>
                <code class="lp-code-pill">{activeDetails.landing}</code>
              </div>
              <h3>{activeMeta.tag}</h3>
              <p>{activeMeta.desc}</p>
            </div>
            <a href={appHref(`/login?demo=1&role=${selectedRole}`)} class="btn btn-primary">
              Try as {activeMeta.label} <ArrowRight size={15} />
            </a>
          </div>

          <div class="lp-check-grid">
            {#each activeDetails.highlights as item}
              <div class="lp-check-item">
                <Check size={15} />
                <span>{item}</span>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </section>

    <section id="architecture" class="lp-section">
      <div class="lp-section-head">
        <span class="lp-eyebrow">Enterprise Architecture</span>
        <h2>Self-descriptive 14-container microservice stack</h2>
        <p>Built with SvelteKit 3, Node.js/Express, PostgreSQL 16 (9 isolated logical DBs), Redis Pub/Sub, and local Ollama.</p>
      </div>

      <div class="lp-arch-grid">
        <div class="card">
          <div class="card-header">
            <h3 style="display: flex; align-items: center; gap: 8px;"><Server size={17} /> Domain Services &amp; Gateways</h3>
            <span class="badge info">{MICROSERVICES.length} Services</span>
          </div>
          <div class="lp-svc-list">
            {#each MICROSERVICES as svc}
              <div class="lp-svc-row">
                <div>
                  <code class="lp-svc-name">{svc.name}</code>
                  <small>{svc.role}</small>
                </div>
                <span class="badge">{svc.port}</span>
              </div>
            {/each}
          </div>
        </div>

        <div class="list-stack" style="gap: 16px;">
          <div class="card">
            <div class="card-header">
              <h3 style="display: flex; align-items: center; gap: 8px;"><Database size={17} /> Data &amp; Event Layer</h3>
              <span class="badge good">ACID + Cache</span>
            </div>
            <div class="list">
              <div class="list-item">
                <div><strong>postgres-database (PostgreSQL 16)</strong><small>9 isolated logical DBs (<code>identity_db</code> through <code>ai_db</code>) on <code>postgres_data</code></small></div>
                <span class="badge info">9 DBs</span>
              </div>
              <div class="list-item">
                <div><strong>redis-event-cache (Redis)</strong><small>60s attendance cache-aside + <code>school_events</code> Pub/Sub for live SSE alerts</small></div>
                <span class="badge info">Pub/Sub</span>
              </div>
            </div>
          </div>

          <div class="card">
            <div class="card-header">
              <h3 style="display: flex; align-items: center; gap: 8px;"><Layers size={17} /> Security &amp; Developer Consoles</h3>
              <span class="badge good">Hardened</span>
            </div>
            <div class="list">
              <div class="list-item">
                <div><strong>Two-Layer RBAC &amp; Row Scoping</strong><small>JWT Bearer verification + horizontal child/staff boundary checks (<code>403</code>)</small></div>
                <Users size={15} />
              </div>
              <div class="list-item">
                <div><strong>Zero-PII AI Guardrail</strong><small>Redacts emails, phone numbers &amp; student IDs before local Ollama inference</small></div>
                <Cpu size={15} />
              </div>
              {#if !IS_STATIC_DEMO}
                <div class="list-item">
                  <div><strong>Workflow Studio (:8282) &amp; Swagger (:8181)</strong><small>Interactive API topology map, live flow runner &amp; OpenAPI 3.0 contract</small></div>
                  <span class="badge info">Live Local</span>
                </div>
              {/if}
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="lp-cta-banner">
      <div>
        <h2>Explore School OS Enterprise with live dummy data</h2>
        <p>Jump into the sign-in &amp; 6-role quick demo portal to test any workspace immediately.</p>
      </div>
      <div class="lp-cta-row" style="margin: 0;">
        <a href={appHref('/login?demo=1')} class="btn btn-primary btn-lg">
          Try Live Demo <ArrowRight size={16} />
        </a>
        <a href={appHref('/login')} class="btn btn-lg">Sign In</a>
      </div>
    </section>
  </main>

  <footer class="lp-footer">
    <div class="lp-footer-inner">
      <span><strong>School OS Enterprise Edition</strong> · Institutional Campus Operations Platform</span>
      <span>SvelteKit 3 · PostgreSQL 16 · Redis · Local Ollama AI</span>
    </div>
  </footer>
</div>
