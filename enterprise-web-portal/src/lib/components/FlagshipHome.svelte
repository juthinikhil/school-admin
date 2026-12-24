<script lang="ts">
  import {
    ArrowRight,
    ArrowUpRight,
    BedDouble,
    Bus,
    CheckCircle2,
    GraduationCap,
    IndianRupee,
    Languages,
    Layers,
    Moon,
    Server,
    ShieldCheck,
    SlidersHorizontal,
    Sparkles,
    Sun,
    Users
  } from '@lucide/svelte';
  import { SCHOOL_INFO } from '#lib/data/telangana-seed';
  import {
    appHref,
    applyTheme,
    getStoredUser,
    getTheme,
    getToken,
    initLang,
    langState,
    setLang,
    tr,
    type UserProfile
  } from '#lib/school.svelte';

  let theme = $state<'light' | 'dark'>('dark');
  let signedUser = $state<UserProfile | null>(null);

  const features = [
    {
      num: '01',
      label: 'Attendance',
      title: '10-second roll-call with trilingual SMS',
      desc: 'All students default to Present so teachers tap only absentees. Sends Telugu, English, or Urdu alerts directly to feature phones and smartphones.'
    },
    {
      num: '02',
      label: 'Fees & UPI',
      title: 'Part-payments, QR balance & PDF receipts',
      desc: 'Term fee structures, sibling concessions, exact-balance UPI QR codes, instant downloadable PDF receipts, overdue lists, and Tally CSV exports.'
    },
    {
      num: '03',
      label: 'Academics',
      title: 'TG SSC GPA & audited hall-ticket gate',
      desc: 'FA1–FA4 and SA1/SA2 grade points (A1–E) kept separate from CBSE percentages, plus homework diary and fee-clearance gate with Principal override audit.'
    },
    {
      num: '04',
      label: 'Hostel & Gate',
      title: 'Rooms, mess menus & OTP outpass security',
      desc: 'Boys and girls hostel blocks, bed matrix, daily mess menu, Sunday parent visiting-hours log, canteen wallet, and OTP-verified leave gate passes.'
    },
    {
      num: '05',
      label: 'Telangana Ops',
      title: 'Bus delay SMS, ePass, APAAR & calendars',
      desc: 'Route delay SMS without GPS hardware, SC/ST/BC/Minority ePass pipeline, 12-digit APAAR validation, and district-editable holidays for 5 districts.'
    },
    {
      num: '06',
      label: 'Control + AI',
      title: '19 Principal switches & private local AI',
      desc: 'Enable or hide every module globally for all roles from one screen. Includes an on-server AI assistant with PII masking and ₹0/token API cost.'
    }
  ];

  const roles = [
    { num: '01', role: 'Principal', scope: 'Full School Control', desc: '19 module switches, hall-ticket overrides, exception ledger, notices & audit logs.' },
    { num: '02', role: 'Teacher', scope: 'Class & Marks', desc: 'Quick roll-call, FA/SA marks, class diary, homework, leave queue & PTM slots.' },
    { num: '03', role: 'Accountant', scope: 'Fees & Accounts', desc: 'UPI QR fee counter, part-payments, ePass claim stage updates, payroll & Tally CSV.' },
    { num: '04', role: 'Parent', scope: 'Family Access', desc: 'SMS-ready attendance alerts, fee balances, PDF receipts, mess menu & leave notes.' },
    { num: '05', role: 'Student', scope: 'Daily Learning', desc: 'Timetable, homework checklist, SSC GPA progress, quizzes & local AI study helper.' },
    { num: '06', role: 'Gate & Office', scope: 'Hostel & Desk', desc: 'OTP outpass checks, Sunday visitor log, bus delay SMS & Bonafide/TC certificates.' }
  ];

  $effect(() => {
    theme = getTheme();
    initLang();
    applyTheme(theme);
    if (getToken()) signedUser = getStoredUser();
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
  }
  function toggleLang() {
    setLang(langState.value === 'en' ? 'te' : 'en');
  }
</script>

<svelte:head>
  <title>{SCHOOL_INFO.brand} · School &amp; Hostel Operating System</title>
</svelte:head>

<div class="lp-shell">
  <header class="lp-header">
    <div class="lp-header-inner">
      <a href={appHref('/')} class="lp-brand">
        <img src={appHref('/school-icon.svg')} alt={SCHOOL_INFO.brand} />
        <div>
          <strong>{SCHOOL_INFO.brand}</strong>
          <small>{SCHOOL_INFO.board}</small>
        </div>
      </a>

      <nav class="lp-nav" aria-label="Primary sections">
        <a href="#index">01 Index</a>
        <a href="#roles">02 Roles</a>
        <a href="#specs">03 Specs</a>
        <a href={appHref('/demo')}>04 Sandbox</a>
      </nav>

      <div class="chip-row">
        <button type="button" class="btn btn-sm" onclick={toggleLang} aria-label="Toggle language">
          <Languages size={14} /> {langState.value === 'te' ? 'తె' : 'EN'}
        </button>
        <button type="button" class="btn btn-sm btn-icon" onclick={toggleTheme} aria-label="Toggle theme">
          {#if theme === 'dark'}<Sun size={14} />{:else}<Moon size={14} />{/if}
        </button>
        <a href={appHref('/login')} class="btn btn-soft btn-sm">
          {signedUser ? tr('Portal', 'పోర్టల్') : tr('Sign In', 'లాగిన్')}
        </a>
      </div>
    </div>
  </header>

  <main class="lp-main">
    <section class="insight-card lp-hero" aria-labelledby="hero-heading">
      <div class="insight-head">
        <span class="insight-ico"><Sparkles size={16} /></span>
        <span class="mono" style="font-size:0.7rem;letter-spacing:0.08em;text-transform:uppercase;color:var(--muted);">
          Telangana School &amp; Hostel OS · AY {SCHOOL_INFO.academicYear}
        </span>
        <span class="ai-tag">Self-Hosted</span>
      </div>

      <h1 id="hero-heading" class="lp-hero-title">
        {tr('Every daily school workflow,', 'మీ పాఠశాల రోజువారీ పనులన్నీ')}<br />
        {tr('indexed in one sharp system.', 'ఒకే స్పష్టమైన సిస్టమ్‌లో.')}
      </h1>

      <p class="lp-hero-lead">
        {tr(
          'Self-hosted operations platform covering attendance, UPI fee receipts, TG SSC GPA & hall-ticket gates, hostel OTP outpasses, bus delay SMS, ePass scholarships, and 19 Principal-controlled module switches.',
          'హాజరు, UPI ఫీజు రసీదులు, TG SSC మార్కులు, హాస్టల్ అవుట్‌పాస్ OTP, బస్సు SMS అలర్ట్స్, ePass స్కాలర్‌షిప్‌లు మరియు ప్రిన్సిపాల్ పూర్తి నియంత్రణతో కూడిన సెల్ఫ్-హోస్టెడ్ సిస్టమ్.'
        )}
      </p>

      <div class="insight-actions" style="margin-top:6px;">
        <a href={appHref('/demo')} class="btn btn-primary btn-lg">
          {tr('Explore 6-Role Sandbox', 'డెమో సాండ్‌బాక్స్ తెరవండి')} <ArrowRight size={15} />
        </a>
        <a href={appHref('/login')} class="btn btn-lg">
          {tr('Sign In', 'లాగిన్')}
        </a>
      </div>
    </section>

    <section aria-label="System facts" class="dash-grid">
      <div class="stat-tile dash-3">
        <div class="stat-label"><Users size={13} /> Role Workspaces</div>
        <div class="stat-value">06</div>
        <div class="stat-foot">
          <small style="color:var(--muted);">Principal → Gate Staff</small>
          <span class="delta flat">Scoped</span>
        </div>
      </div>
      <div class="stat-tile dash-3">
        <div class="stat-label"><Layers size={13} /> Active Routes</div>
        <div class="stat-value">24</div>
        <div class="stat-foot">
          <small style="color:var(--muted);">Full-stack microservices</small>
          <span class="delta up">Live</span>
        </div>
      </div>
      <div class="stat-tile dash-3">
        <div class="stat-label"><SlidersHorizontal size={13} /> Principal Switches</div>
        <div class="stat-value">19</div>
        <div class="stat-foot">
          <small style="color:var(--muted);">Instant module control</small>
          <span class="delta flat">Global</span>
        </div>
      </div>
      <div class="stat-tile dash-3">
        <div class="stat-label"><Server size={13} /> Per-Student Rent</div>
        <div class="stat-value" style="color:var(--primary);">₹0</div>
        <div class="stat-foot">
          <small style="color:var(--muted);">Campus PostgreSQL DB</small>
          <span class="delta up">Owned</span>
        </div>
      </div>
    </section>

    <section id="index" class="lp-section">
      <div class="section-title">
        <div>
          <span class="mono" style="font-size:0.68rem;color:var(--accent);font-weight:600;letter-spacing:0.1em;text-transform:uppercase;">01 / Modules</span>
          <h2 style="font-size:clamp(1.25rem,2vw,1.55rem);margin-top:2px;">{tr('Core Application Features', 'ప్రధాన యాప్ ఫీచర్లు')}</h2>
        </div>
        <small>6 modules · test all in /demo</small>
      </div>

      <div class="dash-grid">
        {#each features as f, i}
          <article class="card dash-4 lp-feature-card">
            <div class="card-header" style="margin-bottom:10px;padding-bottom:10px;">
              <div style="display:flex;align-items:center;gap:8px;">
                <span class="lp-feat-ico">
                  {#if i === 0}<CheckCircle2 size={15} />
                  {:else if i === 1}<IndianRupee size={15} />
                  {:else if i === 2}<GraduationCap size={15} />
                  {:else if i === 3}<BedDouble size={15} />
                  {:else if i === 4}<Bus size={15} />
                  {:else}<ShieldCheck size={15} />{/if}
                </span>
                <span class="mono" style="font-size:0.78rem;font-weight:600;color:var(--primary);">{f.num}</span>
              </div>
              <span class="badge info">{f.label}</span>
            </div>
            <h3 style="margin:0 0 6px;font-size:1.02rem;line-height:1.3;">{f.title}</h3>
            <p style="margin:0;font-size:0.84rem;color:var(--muted);line-height:1.55;">{f.desc}</p>
          </article>
        {/each}
      </div>
    </section>

    <section id="roles" class="lp-section">
      <div class="section-title">
        <div>
          <span class="mono" style="font-size:0.68rem;color:var(--accent);font-weight:600;letter-spacing:0.1em;text-transform:uppercase;">02 / Workspaces</span>
          <h2 style="font-size:clamp(1.25rem,2vw,1.55rem);margin-top:2px;">{tr('Six Role Workspaces', 'ఆరు వినియోగదారు విభాగాలు')}</h2>
        </div>
        <a href={appHref('/demo')} class="btn btn-sm">Open Sandbox <ArrowUpRight size={14} /></a>
      </div>

      <div class="dash-grid">
        {#each roles as r}
          <a href={appHref('/demo')} class="card dash-4 lp-role-card">
            <div class="card-header" style="margin-bottom:10px;padding-bottom:10px;">
              <span class="mono" style="font-size:0.78rem;font-weight:600;color:var(--accent);">{r.num}</span>
              <span class="badge good">{r.scope}</span>
            </div>
            <h3 style="margin:0 0 6px;font-size:1.06rem;">{r.role}</h3>
            <p style="margin:0;font-size:0.84rem;color:var(--muted);line-height:1.55;flex:1;">{r.desc}</p>
            <span class="lp-role-link">Launch in Sandbox <ArrowRight size={13} /></span>
          </a>
        {/each}
      </div>
    </section>

    <section id="specs" class="lp-section">
      <div class="section-title">
        <div>
          <span class="mono" style="font-size:0.68rem;color:var(--accent);font-weight:600;letter-spacing:0.1em;text-transform:uppercase;">03 / Ownership</span>
          <h2 style="font-size:clamp(1.25rem,2vw,1.55rem);margin-top:2px;">{tr('Self-Hosted vs. Rented SaaS', 'సెల్ఫ్-హోస్టెడ్ vs క్లౌడ్ సాఫ్ట్‌వేర్')}</h2>
        </div>
        <small>500-student benchmark</small>
      </div>

      <div class="card" style="padding:0;overflow:hidden;">
        <div class="table-wrap" style="border:none;border-radius:0;">
          <table class="mob-cards">
            <thead>
              <tr>
                <th>Idx</th>
                <th>Specification</th>
                <th>{SCHOOL_INFO.brand} (Self-Hosted)</th>
                <th>Typical Cloud SaaS</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td data-label="Idx" class="mono" style="color:var(--primary);font-weight:600;">01</td>
                <td data-label="Specification"><strong style="color:var(--text-strong);">Annual Software Fee</strong></td>
                <td data-label={SCHOOL_INFO.brand}><strong style="color:var(--primary);">₹0 per-student rent</strong></td>
                <td data-label="Cloud SaaS">₹3,00,000 – ₹9,00,000 / yr</td>
              </tr>
              <tr>
                <td data-label="Idx" class="mono" style="color:var(--primary);font-weight:600;">02</td>
                <td data-label="Specification"><strong style="color:var(--text-strong);">Data Storage</strong></td>
                <td data-label={SCHOOL_INFO.brand}>Your campus PostgreSQL server</td>
                <td data-label="Cloud SaaS">Shared third-party cloud</td>
              </tr>
              <tr>
                <td data-label="Idx" class="mono" style="color:var(--primary);font-weight:600;">03</td>
                <td data-label="Specification"><strong style="color:var(--text-strong);">Parent SMS (TE / EN / UR)</strong></td>
                <td data-label={SCHOOL_INFO.brand}>Built-in, feature-phone ready</td>
                <td data-label="Cloud SaaS">Paid add-on or English only</td>
              </tr>
              <tr>
                <td data-label="Idx" class="mono" style="color:var(--primary);font-weight:600;">04</td>
                <td data-label="Specification"><strong style="color:var(--text-strong);">Hostel, Mess &amp; OTP Gate</strong></td>
                <td data-label={SCHOOL_INFO.brand}>Included with audit trail</td>
                <td data-label="Cloud SaaS">Separate licensed module</td>
              </tr>
              <tr>
                <td data-label="Idx" class="mono" style="color:var(--primary);font-weight:600;">05</td>
                <td data-label="Specification"><strong style="color:var(--text-strong);">Local AI Assistant</strong></td>
                <td data-label={SCHOOL_INFO.brand}>Runs on local GPU (₹0/token)</td>
                <td data-label="Cloud SaaS">External metered API bills</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="card lp-cta">
      <div>
        <div class="mono" style="font-size:0.68rem;letter-spacing:0.1em;text-transform:uppercase;color:var(--primary);font-weight:600;margin-bottom:4px;">
          04 / Interactive Sandbox
        </div>
        <h2 style="margin:0;font-size:clamp(1.25rem,2.4vw,1.7rem);">Inspect every screen with sample school data.</h2>
        <p style="margin:4px 0 0;color:var(--muted);font-size:0.86rem;">Switch across Principal, Teacher, Accountant, Parent, Student, and Gate Desk roles instantly.</p>
      </div>
      <div class="chip-row">
        <a href={appHref('/demo')} class="btn btn-soft btn-lg">Open 6-Role Sandbox <ArrowRight size={15} /></a>
        <a href={appHref('/login')} class="btn btn-lg">Sign In</a>
      </div>
    </section>
  </main>

  <footer class="lp-footer">
    <div class="lp-footer-inner">
      <span class="mono" style="font-size:0.74rem;">
        <strong style="color:var(--text-strong);">{SCHOOL_INFO.brand}</strong> · {SCHOOL_INFO.campus} · UDISE {SCHOOL_INFO.udise}
      </span>
      <div class="chip-row" style="gap:16px;font-size:0.8rem;font-weight:600;">
        <a href={appHref('/demo')}>Sandbox</a>
        <a href={appHref('/login')}>Sign In</a>
        <a href={appHref('/telangana')}>Telangana Ops</a>
        <a href={appHref('/overview')}>Portal</a>
      </div>
    </div>
  </footer>
</div>

<style>
  .lp-shell {
    min-height: 100vh;
    background: var(--bg);
    color: var(--text);
    display: flex;
    flex-direction: column;
  }

  .lp-header {
    position: sticky;
    top: var(--banner-offset, 0px);
    z-index: 40;
    background: color-mix(in srgb, var(--surface) 92%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border);
  }

  .lp-header-inner {
    max-width: 1280px;
    margin: 0 auto;
    padding: 12px 24px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
  }

  .lp-brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .lp-brand img {
    width: 32px;
    height: 32px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-strong);
    flex-shrink: 0;
  }
  .lp-brand strong {
    display: block;
    font-family: var(--font-display);
    font-size: 0.96rem;
    line-height: 1.1;
    color: var(--text-strong);
  }
  .lp-brand small {
    display: block;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--muted);
  }

  .lp-nav {
    display: none;
    align-items: center;
    gap: 4px;
  }
  .lp-nav a {
    padding: 6px 11px;
    border-radius: var(--radius-sm);
    font-family: var(--font-mono);
    font-size: 0.74rem;
    font-weight: 600;
    color: var(--muted);
    transition: background 0.14s ease, color 0.14s ease;
  }
  .lp-nav a:hover {
    background: var(--surface-subtle);
    color: var(--text-strong);
  }
  @media (min-width: 900px) {
    .lp-nav {
      display: inline-flex;
    }
  }

  .lp-main {
    flex: 1;
    width: 100%;
    max-width: 1280px;
    margin: 0 auto;
    padding: 28px 24px 56px;
    display: flex;
    flex-direction: column;
    gap: 32px;
  }

  .lp-hero {
    padding: 32px 28px;
    gap: 14px;
  }
  .lp-hero-title {
    margin: 0;
    font-size: clamp(1.9rem, 4.4vw, 3.2rem);
    font-weight: 700;
    line-height: 1.06;
    letter-spacing: -0.03em;
    color: var(--text-strong);
  }
  .lp-hero-lead {
    margin: 0;
    max-width: 680px;
    font-size: 0.98rem;
    line-height: 1.62;
    color: var(--text);
  }

  .lp-section {
    display: flex;
    flex-direction: column;
    gap: 14px;
    scroll-margin-top: calc(74px + var(--banner-offset, 0px));
  }

  .lp-feature-card {
    display: flex;
    flex-direction: column;
  }
  .lp-feat-ico {
    width: 28px;
    height: 28px;
    border-radius: var(--radius-sm);
    display: grid;
    place-items: center;
    background: var(--primary-soft);
    color: var(--primary);
    flex-shrink: 0;
  }

  .lp-role-card {
    display: flex;
    flex-direction: column;
    transition: border-color 0.16s ease, transform 0.16s ease;
  }
  .lp-role-card:hover {
    border-color: var(--accent);
    transform: translateY(-2px);
  }
  .lp-role-link {
    margin-top: 12px;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-family: var(--font-mono);
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--accent);
  }

  .lp-cta {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 18px;
    padding: 24px 26px;
  }

  .lp-footer {
    border-top: 1px solid var(--border);
    background: var(--surface);
  }
  .lp-footer-inner {
    max-width: 1280px;
    margin: 0 auto;
    padding: 18px 24px 28px;
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    color: var(--muted);
  }
  .lp-footer-inner a:hover {
    color: var(--primary);
  }

  @media (max-width: 640px) {
    .lp-header-inner,
    .lp-main,
    .lp-footer-inner {
      padding-left: 14px;
      padding-right: 14px;
    }
    .lp-hero {
      padding: 22px 18px;
    }
    .lp-brand small {
      display: none;
    }
  }
</style>
