<script lang="ts">
  import {
    ArrowRight,
    BarChart3,
    BedDouble,
    BookOpen,
    Bus,
    CalendarCheck2,
    Clock,
    IndianRupee,
    Languages,
    MapPin,
    MessageSquare,
    Moon,
    Phone,
    Sun,
    Users
  } from '@lucide/svelte';
  import BarChart from './BarChart.svelte';
  import {
    GRADE_ATTENDANCE,
    SCHOOL_INFO,
    SEED_BUS_ROUTES,
    SEED_NOTICES,
    SEED_TIMETABLE_NOW,
    summarizeSeed
  } from '#lib/data/telangana-seed';
  import {
    IS_STATIC_DEMO,
    apiFetch,
    appHref,
    applyTheme,
    getStoredUser,
    getTheme,
    getToken,
    initLang,
    inr,
    langState,
    refreshTenantBranding,
    setLang,
    tenantState,
    tr,
    type UserProfile
  } from '#lib/school.svelte';

  const seed = summarizeSeed();

  let theme = $state<'light' | 'dark'>('light');
  let signedUser = $state<UserProfile | null>(null);

  let kpis = $state({
    studentsCount: seed.totalStudents,
    presentToday: seed.presentToday,
    attendanceTotal: seed.totalStudents,
    feesCollected: seed.collectedFees,
    feesTotal: seed.totalFees,
    overdueCount: seed.overdueCount,
    hostelOccupied: seed.hostelOcc,
    hostelTotal: seed.hostelCap,
    busesOnRoute: SEED_BUS_ROUTES.filter((r) => r.status !== 'Reached').length
  });

  let gradeAttendance = $state<{ label: string; value: number; max?: number; hint?: string }[]>(
    GRADE_ATTENDANCE.map((g) => ({
      label: `Class ${g.grade}`,
      value: g.pct,
      hint: `${g.present}/${g.total} (${g.pct}%)`
    }))
  );

  let timetableSnippet = $state<{ period: string; subject: string; teacher: string; room: string }[]>(
    SEED_TIMETABLE_NOW
  );

  let latestNotices = $state<{ id: string | number; title: string; date: string; category?: string; body?: string }[]>(
    SEED_NOTICES.slice(0, 3)
  );

  const todayLabel = $derived(
    new Date().toLocaleDateString(langState.value === 'te' ? 'te-IN' : 'en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    })
  );

  const modules = [
    {
      href: '/students',
      label: 'Students',
      teLabel: 'విద్యార్థులు',
      desc: 'Directory, class filters, UDISE+ export & 360° profiles.',
      teDesc: 'విద్యార్థుల వివరాలు, తరగతి వారీగా జాబితా & ప్రొఫైల్.'
    },
    {
      href: '/attendance',
      label: 'Attendance',
      teLabel: 'హాజరు',
      desc: 'Daily roll-call, QR check-in & leave approval queue.',
      teDesc: 'రోజువారీ హాజరు నమోదు & సెలవు అభ్యర్థనలు.'
    },
    {
      href: '/finance',
      label: 'Fees',
      teLabel: 'ఫీజులు',
      desc: 'Fee ledger, UPI QR counter, PDF receipts & credit notes.',
      teDesc: 'ఫీజు లెడ్జర్, UPI రసీదులు & బకాయిల వివరాలు.'
    },
    {
      href: '/academics',
      label: 'Academics',
      teLabel: 'విద్యా విషయాలు',
      desc: 'Subjects, homework diary, FA/SA marks & quizzes.',
      teDesc: 'సబ్జెక్టులు, హోంవర్క్, FA/SA మార్కులు & క్విజ్‌లు.'
    },
    {
      href: '/hostel',
      label: 'Hostel',
      teLabel: 'హాస్టల్',
      desc: 'Room bed matrix, mess menu, OTP outpass & canteen wallet.',
      teDesc: 'గదుల వివరాలు, మెస్ మెనూ & అవుట్‌పాస్ OTP.'
    },
    {
      href: '/schoolinfo?tab=transport',
      label: 'Transport',
      teLabel: 'రవాణా',
      desc: 'Bus routes, driver contacts, stops & delay alerts.',
      teDesc: 'బస్సు రూట్లు, డ్రైవర్ నంబర్లు & స్టాప్ వివరాలు.'
    },
    {
      href: '/communication',
      label: 'Notices',
      teLabel: 'ప్రకటనలు',
      desc: 'Circulars, parent messages & automated alert rules.',
      teDesc: 'ప్రకటనల బోర్డు, సందేశాలు & అలర్ట్‌లు.'
    },
    {
      href: '/reports',
      label: 'Reports',
      teLabel: 'నివేదికలు',
      desc: 'Attendance summaries, fee collection & printable exports.',
      teDesc: 'హాజరు నివేదికలు, ఫీజు సారాంశం & ఎగుమతులు.'
    }
  ];

  async function hydrateLiveData() {
    const canTryApi = IS_STATIC_DEMO || Boolean(getToken());
    if (!canTryApi) return;

    const [usersRes, attRes, invRes, hostelRes, ttRes, noticeRes, routeRes] = await Promise.allSettled([
      apiFetch<{ users?: UserProfile[] }>('/api/auth/users?role=Student'),
      apiFetch<{ records?: any[]; summary?: { present?: number; total?: number; rate?: number } }>('/api/attendance/attendance'),
      apiFetch<{ invoices?: any[]; summary?: { totalAmount?: number; paidAmount?: number; pendingAmount?: number } }>('/api/billing/invoices'),
      apiFetch<{ totalBeds?: number; occupiedBeds?: number }>('/api/hostel/summary'),
      apiFetch<{ timetables?: any[] }>('/api/academic/timetables'),
      apiFetch<{ notices?: any[] }>('/api/comms/notices'),
      apiFetch<{ routes?: any[] }>('/api/attendance/transport')
    ]);

    const students = usersRes.status === 'fulfilled' && Array.isArray(usersRes.value?.users) ? usersRes.value.users : [];
    const stuGradeById = new Map<string, string>();
    students.forEach((s) => {
      if (s.linkedStudentId) stuGradeById.set(s.linkedStudentId, s.grade || '');
      stuGradeById.set(s.username, s.grade || '');
    });

    if (students.length > 0) {
      kpis.studentsCount = students.length;
    }

    if (attRes.status === 'fulfilled' && attRes.value) {
      const records = Array.isArray(attRes.value.records) ? attRes.value.records : [];
      const sum = attRes.value.summary;
      if (sum && typeof sum.total === 'number' && sum.total > 0) {
        kpis.presentToday = Number(sum.present ?? 0);
        kpis.attendanceTotal = Number(sum.total);
      }

      const byGrade = new Map<string, { present: number; total: number }>();
      for (const r of records) {
        const grade = stuGradeById.get(r.studentId) || r.grade || r.classId || '';
        const match = String(grade).match(/(?:Class\s*|cls)(\d{1,2})/i);
        const key = match ? `Class ${match[1]}` : '';
        if (!key) continue;
        const cur = byGrade.get(key) || { present: 0, total: 0 };
        cur.total += 1;
        if (r.status === 'present' || r.status === 'late' || r.status === 'Present' || r.status === 'Late') {
          cur.present += 1;
        }
        byGrade.set(key, cur);
      }
      if (byGrade.size >= 3) {
        gradeAttendance = Array.from(byGrade.entries())
          .sort((a, b) => parseInt(a[0].replace(/\D/g, ''), 10) - parseInt(b[0].replace(/\D/g, ''), 10))
          .slice(0, 6)
          .map(([label, v]) => {
            const pct = v.total ? Math.round((v.present / v.total) * 100) : 0;
            return { label, value: pct, hint: `${v.present}/${v.total} (${pct}%)` };
          });
      }
    }

    if (invRes.status === 'fulfilled' && invRes.value) {
      const invoices = Array.isArray(invRes.value.invoices) ? invRes.value.invoices : [];
      const sum = invRes.value.summary;
      if (sum && typeof sum.totalAmount === 'number' && sum.totalAmount > 0) {
        kpis.feesCollected = Number(sum.paidAmount ?? 0);
        kpis.feesTotal = Number(sum.totalAmount);
      }
      if (invoices.length > 0) {
        kpis.overdueCount = invoices.filter((i) => i.status === 'Overdue').length;
      }
    }

    if (hostelRes.status === 'fulfilled' && hostelRes.value && Number(hostelRes.value.totalBeds) > 0) {
      kpis.hostelOccupied = Number(hostelRes.value.occupiedBeds ?? 0);
      kpis.hostelTotal = Number(hostelRes.value.totalBeds);
    }

    if (ttRes.status === 'fulfilled' && Array.isArray(ttRes.value?.timetables) && ttRes.value.timetables.length > 0) {
      const mapped = ttRes.value.timetables.slice(0, 4).map((t: any, idx: number) => ({
        period: t.slot || t.period || t.time || `Period ${idx + 1}`,
        subject: t.subject || t.courseName || t.title || 'Class Session',
        teacher: t.teacher || t.teacherName || 'Faculty',
        room: t.room || t.classGrade || 'Campus'
      }));
      timetableSnippet = mapped;
    }

    if (noticeRes.status === 'fulfilled' && Array.isArray(noticeRes.value?.notices) && noticeRes.value.notices.length > 0) {
      latestNotices = noticeRes.value.notices.slice(0, 3).map((n: any, i: number) => ({
        id: n.id ?? i,
        title: n.title || 'School Notice',
        date: String(n.date || n.createdAt || '').slice(0, 10) || 'Today',
        category: n.category || n.audience || 'Notice',
        body: n.body || n.content || ''
      }));
    }

    if (routeRes.status === 'fulfilled' && Array.isArray(routeRes.value?.routes) && routeRes.value.routes.length > 0) {
      kpis.busesOnRoute = routeRes.value.routes.filter((r: any) => r.status !== 'Reached').length || routeRes.value.routes.length;
    }
  }

  let initialized = false;
  $effect(() => {
    if (initialized) return;
    initialized = true;
    theme = getTheme();
    initLang();
    applyTheme(theme);
    if (getToken()) {
      signedUser = getStoredUser();
      refreshTenantBranding();
    }
    hydrateLiveData();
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
  <title>{tenantState.value.schoolName || SCHOOL_INFO.name} · Jananvarta</title>
</svelte:head>

<div class="home-page">
  <main class="home-container">
    <!-- S1: Header Strip -->
    <header class="card home-header">
      <div class="home-brand">
        <img src={appHref('/school-icon.svg')} alt={tenantState.value.schoolName || SCHOOL_INFO.name} class="home-logo" />
        <div class="home-brand-text">
          <div class="home-title-row">
            <h1>{tenantState.value.schoolName || SCHOOL_INFO.name}</h1>
            {#if signedUser}
              <span class="badge info">{signedUser.role}</span>
            {/if}
          </div>
          <p class="home-meta">
            <span class="meta-item"><MapPin size={13} /> {tenantState.value.city || 'Hanamkonda'}, {tenantState.value.state || 'Telangana'}</span>
            <span aria-hidden="true">·</span>
            <span>{todayLabel}</span>
            <span aria-hidden="true">·</span>
            <span>AY {tenantState.value.academicYear || SCHOOL_INFO.academicYear}</span>
          </p>
        </div>
      </div>

      <div class="home-actions">
        <button type="button" class="btn btn-sm" onclick={toggleLang} aria-label="Toggle language">
          <Languages size={14} /> {langState.value === 'te' ? 'తె' : 'EN'}
        </button>
        <button type="button" class="icon-btn home-theme-btn" onclick={toggleTheme} aria-label="Toggle theme">
          {#if theme === 'dark'}<Sun size={15} />{:else}<Moon size={15} />{/if}
        </button>
        <a href={appHref('/login')} class="btn btn-sm">
          {tr('Sign in', 'లాగిన్')}
        </a>
        <a href={appHref('/overview')} class="btn btn-primary btn-sm">
          {tr('Open Dashboard', 'డ్యాష్‌బోర్డ్ తెరవండి')} <ArrowRight size={14} />
        </a>
      </div>
    </header>

    <!-- S2: KPI Row (6 tiles) -->
    <section aria-label="School key metrics" class="home-kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">{tr('Students', 'విద్యార్థులు')}</div>
        <div class="kpi-value tabular">{kpis.studentsCount}</div>
        <div class="kpi-sub">{tr('Enrolled active', 'నమోదైనవారు')}</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">{tr('Present today', 'నేటి హాజరు')}</div>
        <div class="kpi-value tabular">{kpis.presentToday}/{kpis.attendanceTotal}</div>
        <div class="kpi-sub">
          {kpis.attendanceTotal ? Math.round((kpis.presentToday / kpis.attendanceTotal) * 100) : 0}% {tr('attendance', 'హాజరు')}
        </div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">{tr('Fees collected', 'వసూలైన ఫీజులు')}</div>
        <div class="kpi-value tabular home-kpi-money">{inr(kpis.feesCollected)}</div>
        <div class="kpi-sub tabular">{tr('of', 'మొత్తం')} {inr(kpis.feesTotal)}</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">{tr('Overdue', 'గడువు ముగిసినవి')}</div>
        <div class="kpi-value tabular" style:color={kpis.overdueCount > 0 ? 'var(--warning)' : 'var(--success)'}>
          {kpis.overdueCount}
        </div>
        <div class="kpi-sub">{tr('pending follow-up', 'ఫాలో-అప్ పెండింగ్')}</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">{tr('Hostel occupancy', 'హాస్టల్ వసతి')}</div>
        <div class="kpi-value tabular">{kpis.hostelOccupied}/{kpis.hostelTotal}</div>
        <div class="kpi-sub">{tr('beds occupied', 'పడకలు భర్తీ')}</div>
      </div>

      <div class="kpi-card">
        <div class="kpi-label">{tr('Buses on-route', 'బస్సులు రూట్‌లో')}</div>
        <div class="kpi-value tabular">{kpis.busesOnRoute}</div>
        <div class="kpi-sub">{tr('active lines', 'యాక్టివ్ రూట్లు')}</div>
      </div>
    </section>

    <!-- S3: Today at school -->
    <section aria-labelledby="today-heading" class="home-section">
      <div class="section-title">
        <h2 id="today-heading">{tr('Today at school', 'ఈరోజు పాఠశాలలో')}</h2>
        <small>{tr('Live snapshot of attendance, classes & circulars', 'హాజరు, తరగతులు & ప్రకటనల సారాంశం')}</small>
      </div>

      <div class="today-grid">
        <div class="card">
          <div class="card-header">
            <div>
              <h3>{tr('Attendance by grade', 'తరగతి వారీగా హాజరు')}</h3>
              <small>{tr('Present percentage today', 'నేటి హాజరు శాతం')}</small>
            </div>
            <span class="badge good"><CalendarCheck2 size={12} /> {tr('Live', 'లైవ్')}</span>
          </div>
          <BarChart items={gradeAttendance} />
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3>{tr("Today's timetable", 'నేటి టైమ్‌టేబుల్')}</h3>
              <small>{tr('Morning periods snapshot', 'ఉదయం పీరియడ్‌ల వివరాలు')}</small>
            </div>
            <a href={appHref('/timetable')} class="badge info">{tr('View all', 'అన్నీ చూడండి')}</a>
          </div>
          <div class="list-stack">
            {#each timetableSnippet as slot}
              <div class="list-item home-list-row">
                <div>
                  <strong>{slot.subject}</strong>
                  <small>{slot.teacher} · {slot.room}</small>
                </div>
                <span class="badge mono"><Clock size={11} /> {slot.period.split('·')[0].trim()}</span>
              </div>
            {/each}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3>{tr('Latest notices', 'తాజా ప్రకటనలు')}</h3>
              <small>{tr('Recent school circulars', 'ఇటీవలి సర్క్యులర్లు')}</small>
            </div>
            <a href={appHref('/communication')} class="badge info">{tr('All notices', 'అన్ని ప్రకటనలు')}</a>
          </div>
          <div class="list-stack">
            {#each latestNotices as n}
              <div class="list-item home-notice-row">
                <div class="home-notice-top">
                  <strong>{n.title}</strong>
                  {#if n.category}<span class="badge">{n.category}</span>{/if}
                </div>
                <small>{n.date}{n.body ? ` · ${n.body.slice(0, 72)}${n.body.length > 72 ? '…' : ''}` : ''}</small>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </section>

    <!-- S4: Modules Grid (8 cards) -->
    <section aria-labelledby="modules-heading" class="home-section">
      <div class="section-title">
        <h2 id="modules-heading">{tr('School modules', 'పాఠశాల విభాగాలు')}</h2>
        <small>{tr('Jump directly to any workspace', 'ఏ విభాగానికైనా నేరుగా వెళ్ళండి')}</small>
      </div>

      <div class="modules-grid">
        {#each modules as mod}
          <a href={appHref(mod.href)} class="card module-card">
            <div class="module-head">
              <span class="module-icon">
                {#if mod.label === 'Students'}<Users size={18} />
                {:else if mod.label === 'Attendance'}<CalendarCheck2 size={18} />
                {:else if mod.label === 'Fees'}<IndianRupee size={18} />
                {:else if mod.label === 'Academics'}<BookOpen size={18} />
                {:else if mod.label === 'Hostel'}<BedDouble size={18} />
                {:else if mod.label === 'Transport'}<Bus size={18} />
                {:else if mod.label === 'Notices'}<MessageSquare size={18} />
                {:else}<BarChart3 size={18} />
                {/if}
              </span>
              <ArrowRight size={15} class="module-arrow" />
            </div>
            <h3>{tr(mod.label, mod.teLabel)}</h3>
            <p>{tr(mod.desc, mod.teDesc)}</p>
          </a>
        {/each}
      </div>
    </section>

    <!-- S5: Footer -->
    <footer class="card home-footer">
      <div class="footer-info">
        <strong>{tenantState.value.schoolName || SCHOOL_INFO.name}</strong>
        <div class="footer-meta">
          <span><Phone size={12} /> {tenantState.value.phone || SCHOOL_INFO.phone}</span>
          <span>·</span>
          <span>{SCHOOL_INFO.email}</span>
          <span>·</span>
          <span class="mono">UDISE {tenantState.value.udiseCode || SCHOOL_INFO.udise}</span>
        </div>
      </div>

      <nav class="footer-links" aria-label="Quick links">
        <a href={appHref('/overview')}>{tr('Dashboard', 'డ్యాష్‌బోర్డ్')}</a>
        <a href={appHref('/login')}>{tr('Sign in', 'లాగిన్')}</a>
        <a href={appHref('/demo')}>{tr('Sandbox', 'డెమో')}</a>
        <a href={appHref('/telangana')}>{tr('Telangana Ops', 'తెలంగాణ సేవలు')}</a>
      </nav>

      <small class="footer-copy">© {new Date().getFullYear()} {SCHOOL_INFO.brand} · {tenantState.value.board || SCHOOL_INFO.board}</small>
    </footer>
  </main>
</div>

<style>
  .home-page {
    min-height: 100vh;
    background: var(--bg);
    color: var(--text);
  }
  .home-container {
    width: 100%;
    max-width: 1360px;
    margin: 0 auto;
    padding: 20px clamp(14px, 3vw, 28px) 40px;
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .home-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
    padding: 18px 20px;
  }
  .home-brand {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  .home-logo {
    width: 44px;
    height: 44px;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border);
    flex-shrink: 0;
  }
  .home-brand-text {
    min-width: 0;
  }
  .home-title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .home-title-row h1 {
    margin: 0;
    font-size: clamp(1.1rem, 2.2vw, 1.45rem);
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.02em;
  }
  .home-meta {
    margin: 4px 0 0;
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 0.78rem;
    color: var(--muted);
  }
  .meta-item {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .home-actions {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .home-theme-btn {
    width: 32px;
    height: 32px;
  }

  /* S2: 2-col@360, 3-col@768, 6-col@1280 */
  .home-kpi-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .home-kpi-money {
    font-size: clamp(1.2rem, 2vw, 1.5rem);
  }
  @media (min-width: 768px) {
    .home-kpi-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 14px;
    }
  }
  @media (min-width: 1280px) {
    .home-kpi-grid {
      grid-template-columns: repeat(6, minmax(0, 1fr));
    }
  }

  .home-section {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  /* S3: stacked -> 3-col */
  .today-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 14px;
  }
  @media (min-width: 1024px) {
    .today-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  .home-list-row {
    flex-wrap: nowrap;
    padding: 10px 12px;
  }
  .home-list-row > div {
    min-width: 0;
  }
  .home-list-row strong {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .home-notice-row {
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    padding: 10px 12px;
  }
  .home-notice-top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 8px;
  }

  /* S4: 2-col@360 -> 4-col@1280 */
  .modules-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  @media (min-width: 1280px) {
    .modules-grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 14px;
    }
  }
  .module-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px;
    color: var(--text);
    transition: border-color 0.14s, background 0.14s;
  }
  .module-card:hover {
    border-color: var(--primary);
    background: var(--surface);
  }
  .module-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .module-icon {
    width: 34px;
    height: 34px;
    border-radius: var(--radius-sm);
    background: var(--primary-soft);
    color: var(--primary-soft-text);
    display: grid;
    place-items: center;
  }
  .module-card :global(.module-arrow) {
    color: var(--muted);
  }
  .module-card:hover :global(.module-arrow) {
    color: var(--primary);
  }
  .module-card h3 {
    margin: 2px 0 0;
    font-size: 0.96rem;
    font-weight: 700;
    color: var(--text-strong);
  }
  .module-card p {
    margin: 0;
    font-size: 0.78rem;
    color: var(--muted);
    line-height: 1.45;
  }

  /* S5: Footer */
  .home-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    padding: 16px 20px;
  }
  .footer-info {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .footer-info strong {
    color: var(--text-strong);
    font-size: 0.88rem;
  }
  .footer-meta {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 0.74rem;
    color: var(--muted);
  }
  .footer-meta span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .footer-links {
    display: flex;
    align-items: center;
    gap: 14px;
    flex-wrap: wrap;
    font-size: 0.8rem;
    font-weight: 600;
  }
  .footer-copy {
    color: var(--muted);
    font-size: 0.74rem;
  }
</style>
