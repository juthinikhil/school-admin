<script lang="ts">
  import { fly } from 'svelte/transition';
  import { cubicOut } from 'svelte/easing';
  import {
    ArrowRight,
    Bell,
    BookOpen,
    Building2,
    Bus,
    Check,
    CheckSquare,
    Download,
    GraduationCap,
    IndianRupee,
    Menu,
    Moon,
    ShieldCheck,
    Sparkles,
    Sun,
    UserPlus,
    Users,
    Wallet,
    X
  } from '@lucide/svelte';
  import {
    ALL_ROLES,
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
  } from '#lib/school.svelte';

  let theme = $state<'light' | 'dark'>('light');
  let signedUser = $state<UserProfile | null>(null);
  let selectedRole = $state<Role>('Parent');
  let activePreview = $state<'parent' | 'teacher' | 'fees'>('parent');
  let mobileMenuOpen = $state(false);

  // Interactive hero demo state
  let activeChild = $state<'aarav' | 'ishaan'>('aarav');
  let ptmBooked = $state(false);
  let rollCall = $state<{ id: string; name: string; status: 'Present' | 'Absent' }[]>([
    { id: 'STU-901', name: 'Aarav Kumar', status: 'Present' },
    { id: 'STU-902', name: 'Diya Reddy', status: 'Present' },
    { id: 'STU-905', name: 'Vivaan Joshi', status: 'Absent' }
  ]);
  let siblingDiscount = $state(true);
  let feePaid = $state(false);

  const CHILD_SNAPSHOT = {
    aarav: {
      name: 'Aarav Kumar · Class 9 (Sec A)',
      sub: 'Roll #901 · Bus Route 1 (Kazipet)',
      att: '96.4% Attendance',
      marks: 'Maths 94 · Science 89 · Eng 91',
      hw: 'Linear Equations · Ex 3.1'
    },
    ishaan: {
      name: 'Ishaan Kumar · Class 4 (Sec A)',
      sub: 'Roll #404 · Bus Route 1 (Kazipet)',
      att: '98.2% Attendance',
      marks: 'EVS 96 · Maths 92 · Telugu 94',
      hw: 'Water Cycle Diagram · Ch 5'
    }
  };

  const childData = $derived(CHILD_SNAPSHOT[activeChild]);
  const absentCount = $derived(rollCall.filter((r) => r.status === 'Absent').length);
  const presentTotal = $derived(35 - absentCount);
  const feeAmount = $derived(siblingDiscount ? 14500 : 16000);
  const previewTargetRole = $derived<Role>(
    activePreview === 'teacher' ? 'Teacher' : activePreview === 'fees' ? 'Accountant' : 'Parent'
  );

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

  function reveal(node: HTMLElement, delay = 0) {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      node.classList.add('is-visible');
      return;
    }
    node.style.transitionDelay = `${delay}ms`;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            node.classList.add('is-visible');
            io.unobserve(node);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -24px 0px' }
    );
    io.observe(node);
    return {
      destroy() {
        io.disconnect();
      }
    };
  }

  const PREVIEW_TABS: { id: 'parent' | 'teacher' | 'fees'; label: string }[] = [
    { id: 'parent', label: 'Parent View' },
    { id: 'teacher', label: 'Teacher Roll-Call' },
    { id: 'fees', label: 'Fees & UPI (₹)' }
  ];

  const ROLE_DETAILS: Record<
    Role,
    {
      username: string;
      highlights: string[];
    }
  > = {
    Principal: {
      username: 'enterprise.principal',
      highlights: [
        'See morning class attendance status across Classes 1 to 10',
        'Send quick absence alerts & assign substitute teachers',
        'Approve & lock FA-1 / SA-1 / SA-2 Progress Report Cards',
        'Approve staff salaries, school expenses, admissions & parent requests'
      ]
    },
    Teacher: {
      username: 'ramesh.sharma',
      highlights: [
        'Mark daily class attendance in one click (Mark All Present)',
        'Post today’s class recap & homework for parents and students',
        'Enter FA / SA exam marks, practice quizzes & syllabus chapters',
        'View personal salary slips & book Parent-Teacher Meeting slots'
      ]
    },
    Parent: {
      username: 'rajesh.kumar',
      highlights: [
        'Track all your children from a single parent login',
        'View daily attendance, classwork recaps & exam timetable',
        'Download Progress Report Cards, ID Card & SA-1 Hall Ticket',
        'Pay school fees (₹) via UPI QR, download receipts & book PTM'
      ]
    },
    Student: {
      username: 'aarav.kumar',
      highlights: [
        'View class timetable, upcoming exam dates & attendance %',
        'Submit homework & practice chapter-wise MCQ quizzes',
        'Check verified Progress Card & Digital Student ID Card',
        'Ask the Safe Study Helper for step-by-step homework hints'
      ]
    },
    Accountant: {
      username: 'meena.accounts',
      highlights: [
        'Generate class-wise term fee bills (₹) with sibling discounts',
        'Record UPI, Cash, Bank Transfer (NEFT) & Cheque receipts',
        'Manage Class 1–10 fee structure (Tuition, Bus, Exam & Lab)',
        'Prepare monthly staff salary slips & approve school expenses'
      ]
    },
    Staff: {
      username: 'suresh.clerk',
      highlights: [
        'Handle new admission enquiries, entrance tests & student joining',
        'Issue Admission, Bonafide & Transfer Certificates (TC)',
        'Manage school library book lending & return records',
        'Update Telangana holiday calendar, school bus routes & notices'
      ]
    }
  };

  const FEATURES = [
    {
      icon: BookOpen,
      title: 'Marks, Homework & Progress Cards',
      desc: 'Follows Telangana SSC & CBSE term structure (FA-1, SA-1, SA-2, Pre-Board) with daily class recaps, homework, quizzes & Progress Report Cards.'
    },
    {
      icon: CheckSquare,
      title: 'Daily Roll-Call & Gate Check-In',
      desc: 'Teachers mark class attendance in seconds. Parents get quick absence updates, apply for student leave online, and view attendance history.'
    },
    {
      icon: IndianRupee,
      title: 'School Fees (₹) & UPI QR Receipts',
      desc: 'View pending fees, scan UPI QR to pay, record Cash or Bank Transfer details, apply sibling concessions, and print official fee receipts.'
    },
    {
      icon: UserPlus,
      title: 'New Admissions, Bonafide & TC',
      desc: 'Track enquiries from enquiry form to entrance test and joining, plus issue Bonafide, Admission & Transfer Certificates (TC) cleanly.'
    },
    {
      icon: Bus,
      title: 'School Bus Routes, Holidays & Library',
      desc: 'Live morning bus route status (Hanamkonda, Kazipet & Warangal routes), Telangana festival holiday calendar, and library book register.'
    },
    {
      icon: Wallet,
      title: 'Teacher Salaries (₹) & Expenses',
      desc: 'Monthly salary slips (Basic + HRA + DA − PF) for teachers and office staff, bank payout tracking, and school expense records.'
    },
    {
      icon: Bell,
      title: 'Parent Notices & Multi-Channel Alerts',
      desc: 'Send school circulars, Parent-Teacher Meeting (PTM) reminders, and fee alerts directly inside the portal or via Email, WhatsApp & SMS.'
    },
    {
      icon: Sparkles,
      title: 'Safe Study & Teaching Helper',
      desc: 'Helps students understand textbook concepts step-by-step and helps teachers draft worksheets — without sharing phone numbers or emails outside.'
    }
  ];

  const SCHOOL_BENEFITS = [
    {
      icon: Users,
      title: 'One Login for Siblings',
      desc: 'Parents with two or more children in the school see every child’s attendance, marks, and fees in one place.'
    },
    {
      icon: ShieldCheck,
      title: 'Strict Privacy for Every Family',
      desc: 'Parents and students only see their own family’s marks, attendance, and fee receipts—never other students’ data.'
    },
    {
      icon: Building2,
      title: 'Works on Any Screen Size',
      desc: 'Smooth layout from compact Android phones to Chromebooks, tablets, office laptops, and 4K displays—with home-screen app install.'
    },
    {
      icon: GraduationCap,
      title: 'Ready for Classes 1 to 10',
      desc: 'Pre-configured with Telangana subjects, English, Telugu, Hindi, Maths, Science, Social Studies, and Computer classes.'
    }
  ];

  const activeDetails = $derived(ROLE_DETAILS[selectedRole]);
  const activeMeta = $derived(ROLE_META[selectedRole]);
</script>

<svelte:head>
  <title>School OS Enterprise · Telangana School Portal (Classes 1–10)</title>
</svelte:head>

<div class="lp-shell">
  <header class="lp-nav">
    <div class="lp-nav-inner">
      <a href={appHref('/')} class="school-brand">
        <img src={appHref('/school-icon.svg')} alt="School OS Enterprise Crest" width="34" height="34" style="border-radius: 9px; flex-shrink: 0;" />
        <div>
          <strong>School OS Enterprise</strong>
          <small>Telangana School Portal · Classes 1–10</small>
        </div>
      </a>

      <nav class="lp-nav-links" aria-label="Homepage sections">
        <a href="#features">What’s Included</a>
        <a href="#roles">School Logins</a>
        <a href="#why">Why Schools Use It</a>
      </nav>

      <div class="lp-nav-actions">
        <button type="button" class="btn btn-sm" onclick={toggleTheme} aria-label="Toggle theme">
          {#if theme === 'dark'}<Sun size={14} />{:else}<Moon size={14} />{/if}
        </button>
        {#if signedUser}
          <a href={appHref(getLandingPage(signedUser))} class="btn btn-sm lp-hide-xs">
            My Portal
          </a>
        {:else}
          <a href={appHref('/login')} class="btn btn-sm lp-hide-xs">Sign In</a>
        {/if}
        <a href={appHref('/login?demo=1')} class="btn btn-primary btn-sm">
          Try Demo <ArrowRight size={14} />
        </a>
        <button
          type="button"
          class="btn btn-sm lp-mobile-toggle"
          onclick={() => (mobileMenuOpen = !mobileMenuOpen)}
          aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
        >
          {#if mobileMenuOpen}<X size={15} />{:else}<Menu size={15} />{/if}
        </button>
      </div>
    </div>

    {#if mobileMenuOpen}
      <div class="lp-mobile-drawer" transition:fly={{ y: -8, duration: 180, easing: cubicOut }}>
        <a href="#features" onclick={() => (mobileMenuOpen = false)}>What’s Included</a>
        <a href="#roles" onclick={() => (mobileMenuOpen = false)}>6 School Logins</a>
        <a href="#why" onclick={() => (mobileMenuOpen = false)}>Why Schools Use It</a>
        <div class="lp-mobile-drawer-actions">
          <a href={appHref(signedUser ? getLandingPage(signedUser) : '/login')} class="btn" onclick={() => (mobileMenuOpen = false)}>
            {signedUser ? 'Open My Portal' : 'Sign In'}
          </a>
          <a href={appHref('/login?demo=1')} class="btn btn-primary" onclick={() => (mobileMenuOpen = false)}>
            Try Live Demo <ArrowRight size={14} />
          </a>
        </div>
      </div>
    {/if}
  </header>

  <main>
    <section class="lp-hero">
      <div class="lp-hero-copy" in:fly={{ y: 16, duration: 360, easing: cubicOut }}>
        <span class="badge info lp-pill-pulse">Telangana State &amp; CBSE Syllabus · Classes 1–10</span>
        <h1>Everything your school needs, in one calm portal.</h1>
        <p>
          Track daily attendance, FA/SA exam marks, homework, school fees (₹) with UPI QR receipts,
          bus routes, new admissions, staff salaries, and parent notices — simple enough for every parent and teacher.
        </p>

        <div class="lp-cta-row">
          <a href={appHref('/login?demo=1')} class="btn btn-primary btn-lg lp-cta-primary">
            Try Live Demo <ArrowRight size={16} />
          </a>
          <a href={appHref('/login')} class="btn btn-lg">
            Sign In
          </a>
          {#if pwaState.prompt && !pwaState.installed}
            <button type="button" class="btn btn-soft btn-lg" onclick={() => triggerPwaInstall()}>
              <Download size={16} /> Install App
            </button>
          {/if}
        </div>

        <div class="lp-hero-metrics">
          <div class="lp-metric-pill"><strong>620+</strong><span>Students</span></div>
          <div class="lp-metric-pill"><strong>1–10</strong><span>Classes</span></div>
          <div class="lp-metric-pill"><strong>6</strong><span>Logins</span></div>
          <div class="lp-metric-pill"><code>password123</code><span>Demo Key</span></div>
        </div>
      </div>

      <div class="lp-preview-card" in:fly={{ y: 18, delay: 90, duration: 400, easing: cubicOut }}>
        <div class="lp-preview-head">
          <div>
            <strong>Interactive Mini Sandbox</strong>
            <small>Try clicking buttons below — no login needed</small>
          </div>
          {#if activePreview === 'parent'}
            <span class="badge good">{childData.att}</span>
          {:else if activePreview === 'teacher'}
            <span class={`badge ${absentCount === 0 ? 'good' : 'warn'}`}>{presentTotal} / 35 Present</span>
          {:else}
            <span class={`badge ${feePaid ? 'good' : 'warn'}`}>{feePaid ? 'Paid · UTR-849201' : `Due ₹${feeAmount.toLocaleString('en-IN')}`}</span>
          {/if}
        </div>

        <div class="lp-preview-switcher" role="tablist" aria-label="Sample portal screens">
          {#each PREVIEW_TABS as p}
            <button
              type="button"
              role="tab"
              aria-selected={activePreview === p.id}
              class={`lp-switch-pill ${activePreview === p.id ? 'active' : ''}`}
              onclick={() => (activePreview = p.id)}
            >
              {p.label}
            </button>
          {/each}
        </div>

        {#key activePreview}
          <div class="lp-preview-stage" in:fly={{ y: 8, duration: 220, easing: cubicOut }}>
            {#if activePreview === 'parent'}
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                <div class="lp-stage-title">
                  <strong>{childData.name}</strong>
                  <small>{childData.sub}</small>
                </div>
                <div class="chip-row">
                  <button type="button" class={`chip ${activeChild === 'aarav' ? 'active' : ''}`} onclick={() => (activeChild = 'aarav')}>Aarav (Cl 9)</button>
                  <button type="button" class={`chip ${activeChild === 'ishaan' ? 'active' : ''}`} onclick={() => (activeChild = 'ishaan')}>Ishaan (Cl 4)</button>
                </div>
              </div>
              <div class="lp-preview-list">
                <div class="lp-preview-row">
                  <div><span class="lp-row-title">SA-1 Progress Report</span><small>{childData.marks}</small></div>
                  <span class="badge info">Verified</span>
                </div>
                <div class="lp-preview-row">
                  <div><span class="lp-row-title">Today’s Homework</span><small>{childData.hw}</small></div>
                  <span class="badge warn">Due Fri</span>
                </div>
                <div class="lp-preview-row">
                  <div><span class="lp-row-title">Saturday PTM · 10:30 AM</span><small>{ptmBooked ? 'Slot confirmed with class teacher' : 'Tap to reserve your 10-min slot'}</small></div>
                  <button type="button" class={`btn btn-sm ${ptmBooked ? 'btn-soft' : 'btn-primary'}`} onclick={() => (ptmBooked = !ptmBooked)}>
                    {ptmBooked ? 'Booked ✔' : 'Book PTM'}
                  </button>
                </div>
              </div>
            {:else if activePreview === 'teacher'}
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                <div class="lp-stage-title">
                  <strong>Class 9 Maths · Period 1</strong>
                  <small>{absentCount ? `${absentCount} absent · parent alert queued` : 'All 35 students marked present'}</small>
                </div>
                <button
                  type="button"
                  class="btn btn-soft btn-sm"
                  onclick={() => (rollCall = rollCall.map((r) => ({ ...r, status: 'Present' })))}
                >
                  Mark All Present
                </button>
              </div>
              <div class="lp-preview-list">
                {#each rollCall as stu, i}
                  <div class="lp-preview-row">
                    <div><span class="lp-row-title">{stu.name}</span><small>{stu.id} · Tap status to toggle</small></div>
                    <button
                      type="button"
                      class={`btn btn-sm ${stu.status === 'Present' ? 'btn-soft' : 'btn-danger'}`}
                      onclick={() => {
                        rollCall = rollCall.map((r, idx) =>
                          idx === i ? { ...r, status: r.status === 'Present' ? 'Absent' : 'Present' } : r
                        );
                      }}
                    >
                      {stu.status}
                    </button>
                  </div>
                {/each}
              </div>
            {:else}
              <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap;">
                <div class="lp-stage-title">
                  <strong>Term 3 Tuition &amp; Bus Fee</strong>
                  <small>Base ₹16,000 {siblingDiscount ? '− ₹1,500 sibling concession' : '(standard rate)'}</small>
                </div>
                <button
                  type="button"
                  class={`chip ${siblingDiscount ? 'active' : ''}`}
                  disabled={feePaid}
                  onclick={() => (siblingDiscount = !siblingDiscount)}
                >
                  {siblingDiscount ? 'Sibling −₹1,500 ✔' : '+ Sibling −₹1,500'}
                </button>
              </div>
              <div class="lp-preview-list">
                <div class="lp-preview-row">
                  <div><span class="lp-row-title">Net Payable (INR)</span><small>{feePaid ? 'Paid via UPI · Ref UTR-849201' : 'UPI QR / Bank Transfer / Cash'}</small></div>
                  <strong>₹{feeAmount.toLocaleString('en-IN')}</strong>
                </div>
                <div class="lp-preview-row">
                  <div><span class="lp-row-title">Instant Receipt Action</span><small>{feePaid ? 'Receipt ready for parent download' : 'Click to simulate instant UPI payment'}</small></div>
                  {#if feePaid}
                    <button type="button" class="btn btn-sm" onclick={() => (feePaid = false)}>Reset Demo</button>
                  {:else}
                    <button type="button" class="btn btn-primary btn-sm" onclick={() => (feePaid = true)}>
                      Pay ₹{feeAmount.toLocaleString('en-IN')} via UPI
                    </button>
                  {/if}
                </div>
              </div>
            {/if}
          </div>
        {/key}

        <a href={appHref(`/login?demo=1&role=${previewTargetRole}`)} class="btn btn-soft" style="width: 100%; justify-content: center;">
          Open Full {previewTargetRole === 'Accountant' ? 'Accounts' : previewTargetRole} Portal <ArrowRight size={15} />
        </a>
      </div>
    </section>

    <section id="features" class="lp-section lp-reveal" use:reveal>
      <div class="lp-section-head">
        <span class="lp-eyebrow">What’s Included</span>
        <h2>Designed for everyday school work in Telangana</h2>
        <p>Clear screens for attendance, exams, fees, bus routes, admissions, and parent communication.</p>
      </div>

      <div class="lp-feature-grid">
        {#each FEATURES as f, idx}
          {@const Icon = f.icon}
          <article class="lp-feature-card lp-reveal" use:reveal={idx * 45}>
            <div class="lp-icon-box">
              <Icon size={18} />
            </div>
            <h3>{f.title}</h3>
            <p>{f.desc}</p>
          </article>
        {/each}
      </div>
    </section>

    <section id="roles" class="lp-section lp-reveal" use:reveal>
      <div class="lp-section-head">
        <span class="lp-eyebrow">6 School Logins</span>
        <h2>Separate, easy screens for everyone in the school</h2>
        <p>Choose any role below to preview what they can do and jump directly into the live demo as that user.</p>
      </div>

      <div class="lp-role-shell">
        <div class="lp-role-tabs" role="tablist" aria-label="School logins">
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

        {#key selectedRole}
          <div class="lp-role-panel" in:fly={{ y: 10, duration: 220, easing: cubicOut }}>
            <div class="lp-role-panel-head">
              <div>
                <div class="chip-row" style="margin-bottom: 6px;">
                  <span class="badge info">{activeMeta.label}</span>
                  <code class="lp-code-pill">Login ID: {activeDetails.username}</code>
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
        {/key}
      </div>
    </section>

    <section id="why" class="lp-section lp-reveal" use:reveal>
      <div class="lp-section-head">
        <span class="lp-eyebrow">Built for Parents, Teachers &amp; Management</span>
        <h2>Simple, private, and reliable for daily school life</h2>
        <p>No confusing menus or technical setup needed for parents, teachers, or office staff.</p>
      </div>

      <div class="lp-feature-grid">
        {#each SCHOOL_BENEFITS as b, idx}
          {@const Icon = b.icon}
          <article class="lp-feature-card lp-reveal" use:reveal={idx * 55}>
            <div class="lp-icon-box">
              <Icon size={18} />
            </div>
            <h3>{b.title}</h3>
            <p>{b.desc}</p>
          </article>
        {/each}
      </div>
    </section>

    <section class="lp-cta-banner lp-reveal" use:reveal>
      <div>
        <h2>Want to see how it works?</h2>
        <p>Open the sign-in page and pick any sample account to explore the full school portal.</p>
      </div>
      <div class="lp-cta-row" style="margin: 0;">
        <a href={appHref('/login?demo=1')} class="btn btn-primary btn-lg lp-cta-primary">
          Try Live Demo <ArrowRight size={16} />
        </a>
        <a href={appHref('/login')} class="btn btn-lg">Sign In</a>
      </div>
    </section>
  </main>

  <footer class="lp-footer">
    <div class="lp-footer-inner">
      <span><strong>School OS Enterprise</strong> · Digital School Portal (Classes 1–10 · Telangana)</span>
      <span>Attendance · Marks · Fees (₹) · Admissions · Salaries · Parent Alerts</span>
    </div>
  </footer>
</div>
