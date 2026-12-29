<script lang="ts">
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { fade } from 'svelte/transition';
  import {
    ArrowDown,
    ArrowRight,
    ArrowUpRight,
    BarChart3,
    BedDouble,
    BookOpen,
    Building2,
    Bus,
    Calendar,
    CalendarCheck2,
    Check,
    ChevronRight,
    FileCheck2,
    GraduationCap,
    IndianRupee,
    Mail,
    MapPin,
    MessageSquare,
    Moon,
    Phone,
    Server,
    Share2,
    Shield,
    Sparkles,
    Sun,
    UserPlus,
    Users,
    Wallet
  } from '@lucide/svelte';
  import {
    GRADE_ATTENDANCE,
    SCHOOL_INFO,
    SEED_BUS_ROUTES,
    SEED_NOTICES,
    SEED_TIMETABLE_NOW,
    summarizeSeed
  } from '#lib/data/telangana-seed';
  import {
    DEFAULT_HOMEPAGE_SETTINGS,
    IS_STATIC_DEMO,
    STORAGE_THEME,
    apiFetch,
    appHref,
    applyTheme,
    computeThemeStyle,
    getActiveTenantId,
    getSiteSettings,
    getStoredUser,
    getTheme,
    getLandingPage,
    getToken,
    initLang,
    inr,
    isValidHexColor,
    langState,
    refreshTenantBranding,
    sanitizeHref,
    setLang,
    setSession,
    showToast,
    tenantState,
    tr,
    type HomepageSettings,
    type TenantConfig,
    type ThemeSettings,
    type UserProfile
  } from '#lib/school.svelte';

  let {
    tenantOverride = null,
    isSchoolSite = false
  }: {
    tenantOverride?: TenantConfig | null;
    isSchoolSite?: boolean;
  } = $props();

  const seed = summarizeSeed();

  const activeTenant = $derived(tenantOverride || tenantState.value);
  const site = $derived(getSiteSettings(activeTenant));
  const hp = $derived<HomepageSettings>({
    ...DEFAULT_HOMEPAGE_SETTINGS,
    ...(site.homepage || {})
  });
  const brandLabel = $derived(
    isSchoolSite && !activeTenant.siteSettings?.homepage?.brandName?.trim()
      ? activeTenant.schoolName || hp.brandName
      : hp.brandName
  );
  const brandTaglineLabel = $derived(
    isSchoolSite && !activeTenant.siteSettings?.homepage?.brandTagline?.trim()
      ? activeTenant.board || activeTenant.city || hp.brandTagline
      : hp.brandTagline
  );
  const footerCopyrightLabel = $derived(
    isSchoolSite && !activeTenant.siteSettings?.homepage?.footerCopyright?.trim()
      ? `${activeTenant.schoolName || brandLabel} · ${activeTenant.city || 'Campus'}`
      : hp.footerCopyright
  );

  let theme = $state<'light' | 'dark'>('light');
  let logoFailed = $state(false);

  $effect(() => {
    hp.logoUrl;
    logoFailed = false;
  });

  const mergedTheme = $derived<Partial<ThemeSettings>>({
    ...(site.theme || {}),
    ...(isValidHexColor(hp.customAccentHex) ? { accentHex: hp.customAccentHex.trim() } : {})
  });
  const homeAccentStyle = $derived(computeThemeStyle(mergedTheme, theme === 'dark'));

  function safeLinkHref(raw: string | undefined, fallback: string): string {
    const clean = sanitizeHref(raw, fallback);
    if (clean.startsWith('#') || /^(?:https?:\/\/|mailto:|tel:)/i.test(clean)) return clean;
    return appHref(clean);
  }

  function isExternalHref(href: string): boolean {
    return /^https?:\/\//i.test(href);
  }

  const safeLogoSrc = $derived.by(() => {
    const clean = sanitizeHref(hp.logoUrl, '');
    if (!clean || clean.startsWith('#') || /^(?:mailto:|tel:)/i.test(clean)) {
      return appHref('/school-icon.svg');
    }
    return clean.startsWith('/') ? appHref(clean) : clean;
  });

  const homeBrandHref = $derived(
    isSchoolSite && activeTenant.slug
      ? appHref(`/school?slug=${encodeURIComponent(activeTenant.slug)}`)
      : appHref('/')
  );
  const announcementHref = $derived(safeLinkHref(hp.announcementCtaHref, '#enquiry'));
  const heroPrimaryHref = $derived(safeLinkHref(hp.heroPrimaryCtaHref, '/login'));
  const heroSecondaryHref = $derived(safeLinkHref(hp.heroSecondaryCtaHref, '#chapters'));
  const footerCopyrightDisplay = $derived(
    footerCopyrightLabel.trim().startsWith('©')
      ? footerCopyrightLabel
      : `© ${new Date().getFullYear()} ${footerCopyrightLabel}`
  );

  function resolveDefaultTheme(mode?: string): 'light' | 'dark' {
    if (mode === 'dark') return 'dark';
    if (mode === 'system' && typeof window !== 'undefined') {
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }

  function applyBodyThemeOnly(next: 'light' | 'dark') {
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('theme-dark', next === 'dark');
    }
  }
  let signedUser = $state<UserProfile | null>(null);
  let progress = $state(0);
  let scrolled = $state(false);
  let activeChapter = $state(0);
  let railVisible = $state(false);
  let activeStep = $state<Record<string, number>>({
    attendance: 0,
    finance: 0,
    academics: 0,
    briefing: 0
  });

  const tryRoles = [
    {
      role: 'Principal',
      label: 'Principal',
      teLabel: 'ప్రిన్సిపాల్',
      title: 'Run the whole school',
      teTitle: 'మొత్తం పాఠశాలను నడపండి',
      desc: 'Attendance, fees, admissions and parent requests in one school-wide view.',
      teDesc: 'హాజరు, ఫీజులు, ప్రవేశాలు మరియు తల్లిదండ్రుల అభ్యర్థనలు ఒకే పాఠశాల వీక్షణలో.',
      user: 'enterprise.principal'
    },
    {
      role: 'Teacher',
      label: 'Teacher',
      teLabel: 'ఉపాధ్యాయుడు',
      title: 'Your class, today',
      teTitle: 'మీ తరగతి, ఈరోజు',
      desc: 'Quick roll-call, class diary, homework and marks without the office noise.',
      teDesc: 'క్విక్ రోల్-కాల్, క్లాస్ డైరీ, హోమ్‌వర్క్ మరియు మార్కులు సులభంగా.',
      user: 'ramesh.sharma'
    },
    {
      role: 'Parent',
      label: 'Parent',
      teLabel: 'తల్లిదండ్రి',
      title: 'Your child, clearly',
      teTitle: 'మీ బిడ్డ, స్పష్టంగా',
      desc: 'Attendance, diary, fee receipts and leave notes for your child in one calm view.',
      teDesc: 'మీ బిడ్డ హాజరు, డైరీ, ఫీజు రసీదులు మరియు లీవ్ నోట్లు ఒకే వీక్షణలో.',
      user: 'rajesh.kumar'
    },
    {
      role: 'Student',
      label: 'Student',
      teLabel: 'విద్యార్థి',
      title: 'Your day, organised',
      teTitle: 'మీ రోజు, క్రమంగా',
      desc: 'Timetable, homework, quizzes, attendance and report cards in one place.',
      teDesc: 'టైమ్‌టేబుల్, హోమ్‌వర్క్, క్విజ్‌లు, హాజరు మరియు రిపోర్ట్ కార్డులు ఒకే చోట.',
      user: 'aarav.kumar'
    },
    {
      role: 'Accountant',
      label: 'Accountant',
      teLabel: 'అకౌంటెంట్',
      title: 'Fees, balanced',
      teTitle: 'ఫీజులు, సమతూల్యంగా',
      desc: 'Fee collections, UPI receipts, ledgers and payroll in one focused counter.',
      teDesc: 'ఫీజు వసూలు, UPI రసీదులు, లెడ్జర్లు మరియు జీతాలు ఒకే కౌంటర్‌లో.',
      user: 'meena.accounts'
    },
    {
      role: 'Staff',
      label: 'Office Clerk',
      teLabel: 'కార్యాలయ క్లర్క్',
      title: 'Front desk, moving',
      teTitle: 'ఫ్రంట్ డెస్క్, నడుస్తూ',
      desc: 'Outpasses, bus routes, admissions, certificates and library in one queue.',
      teDesc: 'అవుట్‌పాస్‌లు, బస్ రూట్లు, ప్రవేశాలు, ధృవీకరణలు మరియు లైబ్రరీ ఒకే క్యూలో.',
      user: 'suresh.clerk'
    },
    {
      role: 'Admin',
      label: 'Administrator',
      teLabel: 'అడ్మినిస్ట్రేటర్',
      title: 'Every branch, overseen',
      teTitle: 'ప్రతి బ్రాంచ్, ఒకే దృష్టితో',
      desc: 'Branches, principals, alert channels, imports and audit logs at group level.',
      teDesc: 'బ్రాంచ్‌లు, ప్రిన్సిపాల్‌లు, అలర్ట్ ఛానళ్లు, ఇంపోర్ట్‌లు మరియు ఆడిట్ లాగ్‌లు.',
      user: 'enterprise.admin'
    }
  ];
  let tryIndex = $state(0);
  let tryBusy = $state(false);
  const activeTryRole = $derived(tryRoles[tryIndex]);

  const roleImpacts = [
    {
      role: 'Admin',
      label: 'Owner / Admin',
      teLabel: 'యజమాని / అడ్మిన్',
      saved: '~2 hrs / day',
      teSaved: 'రోజుకు ~2 గం. ఆదా',
      before: 'Calling 3 branches separately for attendance, pending fees, and enquiry counts.',
      teBefore: 'హాజరు, పెండింగ్ ఫీజులు, విచారణల కోసం ప్రతి బ్రాంచ్‌కు విడివిడిగా కాల్ చేయడం.',
      after: 'Every branch, WhatsApp enquiry inbox, role matrix, and server health on one live screen.',
      teAfter: 'ప్రతి బ్రాంచ్, వాట్సాప్ విచారణలు, రోల్ యాక్సెస్, సర్వర్ స్థితి ఒకే స్క్రీన్‌లో.',
      points: ['Live branch KPIs & server health', 'Dynamic 7-role page permissions', 'Branded multi-school homepages']
    },
    {
      role: 'Principal',
      label: 'Principal',
      teLabel: 'ప్రిన్సిపాల్',
      saved: '~75 min / day',
      teSaved: 'రోజుకు ~75 ని. ఆదా',
      before: 'Paper morning registers, manual substitute phone trees, and delayed compliance reports.',
      teBefore: 'పేపర్ రిజిస్టర్లు, మాన్యువల్ సబ్‌స్టిట్యూట్ కాల్స్, ఆలస్యమైన నివేదికలు.',
      after: 'Morning summary, uninformed absences, report-card locks, and circular templates ready before assembly.',
      teAfter: 'అసెంబ్లీకి ముందే ఉదయం సారాంశం, గైర్హాజరు, రిపోర్ట్ కార్డ్ లాక్, సర్క్యులర్ టెంప్లేట్లు.',
      points: ['Uninformed absence & SLA alerts', '1-click circular & policy templates', 'Approvals, payroll & escalations']
    },
    {
      role: 'Teacher',
      label: 'Teacher',
      teLabel: 'ఉపాధ్యాయుడు',
      saved: '~45 min / day',
      teSaved: 'రోజుకు ~45 ని. ఆదా',
      before: 'Re-entering attendance in registers, posting homework in messy chat groups, manual mark sheets.',
      teBefore: 'రిజిస్టర్లలో హాజరు, చాట్ గ్రూపులలో హోమ్‌వర్క్, మాన్యువల్ మార్కుల పట్టికలు.',
      after: 'One-tap roll-call, bulk marks entry, instant lesson-plan/question blueprints, and class recaps.',
      teAfter: 'ఒకే క్లిక్ రోల్-కాల్, బల్క్ మార్కులు, తక్షణ లెసన్ ప్లాన్/క్వశ్చన్ బ్లూప్రింట్లు.',
      points: ['1-click attendance & QR check-in', 'Bulk FA/SA marks & homework SLA', 'EN/తె lesson & quiz templates']
    },
    {
      role: 'Accountant',
      label: 'Accountant',
      teLabel: 'అకౌంటెంట్',
      saved: '~90 min / day',
      teSaved: 'రోజుకు ~90 ని. ఆదా',
      before: 'Manual receipt books, chasing UPI screenshots on WhatsApp, and month-end Tally re-keying.',
      teBefore: 'మాన్యువల్ రసీదు పుస్తకాలు, వాట్సాప్ స్క్రీన్‌షాట్లు, నెల చివర Tally రీ-ఎంట్రీ.',
      after: 'Automated fee ledger, instant UPI/gateway receipts, credit notes, payroll, and Tally CSV export.',
      teAfter: 'ఆటో ఫీజు లెడ్జర్, తక్షణ UPI రసీదులు, క్రెడిట్ నోట్లు, జీతాలు, Tally ఎగుమతి.',
      points: ['Bulk fee generation & UPI QR', 'Automated overdue reminders', 'Staff payroll & Tally CSV export']
    },
    {
      role: 'Staff',
      label: 'Office Clerk',
      teLabel: 'కార్యాలయ క్లర్క్',
      saved: '~60 min / day',
      teSaved: 'రోజుకు ~60 ని. ఆదా',
      before: 'Paper admission forms, manual TC/Bonafide typing, and calling drivers for bus status.',
      teBefore: 'పేపర్ అడ్మిషన్ ఫారమ్‌లు, TC/బోనఫైడ్ టైపింగ్, బస్ స్టేటస్ కాల్స్.',
      after: 'Admissions CRM to 1-click enroll, instant certificates, hostel outpasses, and bus delay alerts.',
      teAfter: '1-క్లిక్ ప్రవేశం, తక్షణ సర్టిఫికెట్లు, హాస్టల్ అవుట్‌పాస్‌లు, బస్ అలర్ట్‌లు.',
      points: ['Enquiry-to-admission pipeline', 'Instant Bonafide / TC generation', 'Hostel beds, mess & bus routes']
    },
    {
      role: 'Parent',
      label: 'Parent',
      teLabel: 'తల్లిదండ్రి',
      saved: 'Zero guesswork',
      teSaved: 'పూర్తి స్పష్టత',
      before: 'Missing circulars buried in WhatsApp chats, waiting for paper report cards, queueing for fees.',
      teBefore: 'చాట్‌లలో తప్పిపోయే సర్క్యులర్లు, ఫీజు కోసం క్యూలు, ఆలస్య రిపోర్ట్ కార్డులు.',
      after: 'Live attendance, daily recap, online fee checkout, bus info, and bilingual EN/తె updates.',
      teAfter: 'లైవ్ హాజరు, రోజువారీ డైరీ, ఆన్‌లైన్ ఫీజు చెల్లింపు, తెలుగు/ఇంగ్లీష్ అప్‌డేట్లు.',
      points: ['Multi-child view in one login', 'Online UPI receipts & hall tickets', 'PTM booking & leave requests']
    },
    {
      role: 'Student',
      label: 'Student',
      teLabel: 'విద్యార్థి',
      saved: '1 calm desk',
      teSaved: 'ఒకే ప్రశాంత డెస్క్',
      before: 'Scattered timetables, forgotten homework deadlines, and lost admit cards before exams.',
      teBefore: 'చెల్లాచెదురు టైమ్‌టేబుల్, మర్చిపోయే హోమ్‌వర్క్, పరీక్షల ముందు హాల్ టికెట్ వెతుకులాట.',
      after: 'Today’s timetable, homework checklist, practice quizzes, QR ID card, and instant revision templates.',
      teAfter: 'నేటి టైమ్‌టేబుల్, హోమ్‌వర్క్, ప్రాక్టీస్ క్విజ్‌లు, QR ID కార్డ్, రివిజన్ చెక్‌లిస్ట్.',
      points: ['Clear homework & exam countdowns', 'Printable QR ID & transcript', 'Structured revision checklists']
    }
  ];
  let impactIdx = $state(0);
  const activeImpact = $derived(roleImpacts[impactIdx]);
  let shareCopied = $state(false);

  async function shareHomepage() {
    if (typeof window === 'undefined') return;
    const url = window.location.href;
    const shareTitle = `${brandLabel} — School Operating System`;
    const shareText = tr(
      'One clean school workspace for Principal, Teachers, Accountant, Clerk, Parents & Students.',
      'ప్రిన్సిపాల్, ఉపాధ్యాయులు, అకౌంటెంట్, క్లర్క్, తల్లిదండ్రులు & విద్యార్థుల కోసం ఒకే పాఠశాల వ్యవస్థ.'
    );
    try {
      if (navigator.share) {
        await navigator.share({ title: shareTitle, text: shareText, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      shareCopied = true;
      showToast(tr('Showcase link copied — ready to share!', 'లింక్ కాపీ అయింది — షేర్ చేయడానికి సిద్ధం!'));
      setTimeout(() => (shareCopied = false), 2200);
    } catch {
      showToast(tr('Copy the URL from your address bar to share.', 'షేర్ చేయడానికి URL కాపీ చేయండి.'));
    }
  }

  async function launchTryRole() {
    if (tryBusy) return;
    tryBusy = true;
    try {
      const res = await apiFetch<{ token: string; profile: UserProfile }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: activeTryRole.user, password: 'password123' })
      });
      setSession(res.token, res.profile);
      showToast(`${tr('Signed in as', 'సైన్ ఇన్:')} ${res.profile.fullName}`);
      goto(appHref(getLandingPage(res.profile)), { replaceState: true });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : tr('Could not open this demo login.', 'ఈ డెమో లాగిన్ తెరవలేకపోయాము.'), true);
    } finally {
      tryBusy = false;
    }
  }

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
      label: `G${g.grade}`,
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

  const attendancePct = $derived(
    kpis.attendanceTotal ? Math.round((kpis.presentToday / kpis.attendanceTotal) * 100) : 0
  );

  const feesPaidPct = $derived(
    kpis.feesTotal ? Math.round((kpis.feesCollected / kpis.feesTotal) * 100) : 0
  );

  const todayLabel = $derived(
    new Date().toLocaleDateString(langState.value === 'te' ? 'te-IN' : 'en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    })
  );

  const DEFAULT_ENQUIRY_PHONE_RAW = '+917036888559';
  const DEFAULT_ENQUIRY_PHONE_DISPLAY = '+91 70368 88559';
  const DEFAULT_ENQUIRY_EMAIL = 'juthi.rao.97@gmail.com';
  const DEFAULT_SUPPORT_HOURS = 'Mon–Sat · 9:00 AM – 7:00 PM IST';

  let enquiryCfg = $state({
    displayPhone: DEFAULT_ENQUIRY_PHONE_DISPLAY,
    whatsappNumber: DEFAULT_ENQUIRY_PHONE_RAW,
    whatsappLink: 'https://wa.me/917036888559',
    contactEmail: DEFAULT_ENQUIRY_EMAIL,
    supportHours: DEFAULT_SUPPORT_HOURS
  });

  const ENQUIRY_PHONE_RAW = $derived(enquiryCfg.whatsappNumber || DEFAULT_ENQUIRY_PHONE_RAW);
  const ENQUIRY_PHONE_DISPLAY = $derived(enquiryCfg.displayPhone || DEFAULT_ENQUIRY_PHONE_DISPLAY);
  const ENQUIRY_WHATSAPP_BASE = $derived(
    enquiryCfg.whatsappLink || `https://wa.me/${String(ENQUIRY_PHONE_RAW).replace(/[^0-9]/g, '')}`
  );
  const ENQUIRY_EMAIL = $derived(enquiryCfg.contactEmail || DEFAULT_ENQUIRY_EMAIL);

  let enquiryForm = $state({ name: '', phone: '', email: '', school: '', message: '', website: '' });
  let enquiryBusy = $state(false);
  let enquirySent = $state(false);
  let enquiryRef = $state('');

  const enquiryWhatsappHref = $derived(
    `${ENQUIRY_WHATSAPP_BASE}?text=${encodeURIComponent(
      `Namaste! I'd like a demo/enquiry for ${brandLabel || 'Jananvarta'} School OS.\nRef: ${enquiryRef || 'Web Enquiry'}\nName: ${enquiryForm.name || '—'}\nPhone: ${enquiryForm.phone || '—'}${enquiryForm.email.trim() ? `\nEmail: ${enquiryForm.email.trim()}` : ''}\nSchool: ${enquiryForm.school || '—'}\nNotes: ${enquiryForm.message || 'Please share pricing & deployment details.'}`
    )}`
  );

  async function submitEnquiry(e: Event) {
    e.preventDefault();
    if (!enquiryForm.name.trim() || !enquiryForm.phone.trim()) {
      showToast(tr('Enter your name and phone number.', 'మీ పేరు మరియు ఫోన్ నంబర్ ఇవ్వండి.'), true);
      return;
    }
    enquiryBusy = true;
    try {
      const saved = await apiFetch<{ applicationNo?: string }>('/api/admissions/enquiries', {
        method: 'POST',
        ...(tenantOverride?.id ? { headers: { 'X-Tenant-Id': tenantOverride.id } } : {}),
        body: JSON.stringify({
          studentName: enquiryForm.school.trim() || `${enquiryForm.name.trim()} Campus`,
          guardianName: enquiryForm.name.trim(),
          guardianPhone: enquiryForm.phone.trim(),
          guardianEmail: enquiryForm.email.trim() || undefined,
          website: enquiryForm.website,
          targetGrade: 'School OS Enquiry',
          source: isSchoolSite ? 'School Website' : 'Homepage',
          notes: enquiryForm.message.trim() || `Requested ${brandLabel || 'Jananvarta'} walkthrough`
        })
      });
      enquiryRef = saved?.applicationNo || '';
      enquirySent = true;
      showToast(
        enquiryRef
          ? tr(`Enquiry saved (${enquiryRef})!`, `విచారణ నమోదైంది (${enquiryRef})!`)
          : tr('Enquiry saved! You can also message us on WhatsApp.', 'వివరాలు నమోదయ్యాయి! వాట్సాప్‌లో కూడా సంప్రదించవచ్చు.')
      );
    } catch (err: any) {
      showToast(err?.message || tr('Could not submit enquiry — try WhatsApp.', 'విచారణ పంపలేకపోయాము — వాట్సాప్‌లో సంప్రదించండి.'), true);
    } finally {
      enquiryBusy = false;
    }
  }

  const modules = [
    {
      href: '/students',
      label: 'Students',
      teLabel: 'విద్యార్థులు',
      desc: 'Directory, CSV import, UDISE+ export & 360° profiles',
      teDesc: 'విద్యార్థుల జాబితా & ప్రొఫైల్'
    },
    {
      href: '/admissions',
      label: 'Admissions',
      teLabel: 'ప్రవేశాలు',
      desc: 'Enquiry pipeline, entrance tests & seat conversion',
      teDesc: 'ప్రవేశాల పైప్‌లైన్ & పరీక్షలు'
    },
    {
      href: '/attendance',
      label: 'Attendance',
      teLabel: 'హాజరు',
      desc: '1-click roll-call, QR gate check-in & leave notes',
      teDesc: 'రోజువారీ హాజరు & సెలవులు'
    },
    {
      href: '/academics',
      label: 'Academics',
      teLabel: 'విద్యా విషయాలు',
      desc: 'Homework SLA, daily recaps, FA/SA marks & quizzes',
      teDesc: 'హోంవర్క్, మార్కులు & క్విజ్‌లు'
    },
    {
      href: '/timetable',
      label: 'Timetable',
      teLabel: 'టైమ్‌టేబుల్',
      desc: 'Weekly periods, substitute swaps & exam schedules',
      teDesc: 'తరగతి & పరీక్షల షెడ్యూల్'
    },
    {
      href: '/finance',
      label: 'Fees',
      teLabel: 'ఫీజులు',
      desc: 'Fee ledger, UPI QR receipts, credit notes & Tally CSV',
      teDesc: 'ఫీజు లెడ్జర్ & UPI రసీదులు'
    },
    {
      href: '/payroll',
      label: 'Payroll',
      teLabel: 'జీతాలు',
      desc: 'Pay bands, monthly salary slips, NEFT & expenses',
      teDesc: 'జీతాలు, స్లిప్‌లు & ఖర్చులు'
    },
    {
      href: '/hostel',
      label: 'Hostel',
      teLabel: 'హాస్టల్',
      desc: 'Rooms, bed vacate, mess menu, canteen & OTP outpass',
      teDesc: 'గదులు, మెస్, క్యాంటీన్ & అవుట్‌పాస్'
    },
    {
      href: '/schoolinfo?tab=transport',
      label: 'Transport',
      teLabel: 'రవాణా',
      desc: 'Bus routes CRUD, stops, library, TC certs & vault',
      teDesc: 'బస్సులు, లైబ్రరీ & ధృవీకరణలు'
    },
    {
      href: '/telangana',
      label: 'State Ops',
      teLabel: 'రాష్ట్ర సేవలు',
      desc: 'ePass claims, APAAR IDs, hall-ticket gate & SSC GPA',
      teDesc: 'ఈపాస్, అపార్ & హాల్-టికెట్'
    },
    {
      href: '/communication',
      label: 'Notices',
      teLabel: 'ప్రకటనలు',
      desc: 'Notices, direct chat, WhatsApp/SMS templates & rules',
      teDesc: 'సర్క్యులర్లు & అలర్ట్ నియమాలు'
    },
    {
      href: '/principal-ops',
      label: 'Principal Desk',
      teLabel: 'ప్రిన్సిపాల్',
      desc: 'Morning check, uninformed absences & report locks',
      teDesc: 'ఉదయపు తనిఖీ & ఆమోదాలు'
    },
    {
      href: '/ai',
      label: 'Assistant',
      teLabel: 'అసిస్టెంట్',
      desc: 'Instant rule-based assistant & EN/తె school templates',
      teDesc: 'వేగవంతమైన స్కూల్ అసిస్టెంట్ & టెంప్లేట్లు'
    },
    {
      href: '/reports',
      label: 'Reports',
      teLabel: 'నివేదికలు',
      desc: 'Multi-branch admin, audit trail & A4 printable PDFs',
      teDesc: 'హాజరు, ఫీజు & ఆడిట్ నివేదికలు'
    }
  ];

  const insidePillars = [
    {
      tag: '01 · ACADEMICS',
      title: 'Day-Scholar & Classroom Engine',
      teTitle: 'రోజువారీ తరగతి & విద్యా వ్యవస్థ',
      items: [
        '1-click class roll-call, QR gate check-in & leave approval workflow',
        'FA/SA marks, TG SSC GPA / CBSE CGPA & locked report card PDFs',
        'Daily class diary recaps, homework SLA tracking & practice quizzes',
        'Parent-teacher meeting (PTM) booking & direct teacher messaging'
      ]
    },
    {
      tag: '02 · CAMPUS & SAFETY',
      title: 'Hostel, Mess, Canteen & Transport',
      teTitle: 'హాస్టల్, మెస్, క్యాంటీన్ & రవాణా',
      items: [
        'Hostel blocks, room/bed allocation, vacate & morning/night roll-call',
        'Weekly Telangana mess menu, meal ratings & cashless canteen item wallets',
        'Gate outpass requests with 6-digit OTP verification & WhatsApp pass',
        'Bus routes CRUD, driver contacts, EN/TE delay alerts, library & TC vault'
      ]
    },
    {
      tag: '03 · FINANCE & COMPLIANCE',
      title: 'Fees, Payroll & State Operations',
      teTitle: 'ఫీజులు, జీతాలు & రాష్ట్ర సేవలు',
      items: [
        'Class fee bands, UPI QR receipts, credit notes & Tally accounting CSV',
        'Staff pay bands, monthly salary slips, NEFT/UPI payouts & expense approvals',
        'Telangana ePass scholarship tracker, 12-digit APAAR & hall-ticket clearance',
        'Printable A4 certificates (Bonafide, Admission, Transfer) & audit history'
      ]
    },
    {
      tag: '04 · SECURITY & CONTROL',
      title: 'Self-Hosted, Bilingual & Multi-Branch',
      teTitle: 'స్వీయ హోస్ట్, ద్విభాషా & బహుళ బ్రాంచ్‌లు',
      items: [
        '7 tailored role workspaces (Admin, Principal, Teacher, Parent, Student, Accountant, Clerk)',
        'English & తెలుగు interface toggle across desktop, tablet & mobile dock',
        'Multi-school tenant switcher, RBAC login console & per-module toggles',
        'Fast deterministic School Assistant with EN/తె templates & zero-PII shield'
      ]
    }
  ];

  const chapters = [
    {
      id: 'attendance',
      no: '01',
      kicker: 'Attendance',
      title: 'The roll-call that writes itself.',
      blurb: 'From the gate to the last period, presence is recorded once and understood everywhere.',
      steps: [
        {
          title: 'Scan in at the gate',
          text: 'Students tap an ID or scan the class QR. The register fills in real time — no paper, no double entry, no evening re-count.'
        },
        {
          title: 'Every period, one tap',
          text: 'Teachers mark a period in seconds. Present, late, absent — every class is counted and every gap surfaces before lunch.'
        },
        {
          title: 'Parents know in seconds',
          text: 'Absence alerts leave the moment the register closes. No phone calls, no surprises at 4 pm, no lost messages.'
        }
      ]
    },
    {
      id: 'finance',
      no: '02',
      kicker: 'Fees & Finance',
      title: 'Every rupee, reconciled by breakfast.',
      blurb: 'Fee structures, collections, receipts and dues share one ledger that always adds up.',
      steps: [
        {
          title: 'One fee ledger',
          text: 'Fee structures, concessions, invoices and receipts live together. What is collected, pending and overdue is never a guess.'
        },
        {
          title: 'UPI at the counter',
          text: 'Scan, pay, receipt. Counter collections reconcile instantly, and every credit note stays traceable to its receipt.'
        },
        {
          title: 'Close the month in Tally',
          text: 'Export reconciled ledgers as Tally XML or CSV. Your accountant gets a clean handover — not a shoebox of slips.'
        }
      ]
    },
    {
      id: 'academics',
      no: '03',
      kicker: 'Academics & Time',
      title: 'Periods, marks and homework in one rhythm.',
      blurb: 'The timetable, grade book and homework queue share the same roster as the front office.',
      steps: [
        {
          title: 'The day, period by period',
          text: 'Timetables, rooms and substitutions for every class — visible at a glance to teachers, students and the office.'
        },
        {
          title: 'Marks without the spreadsheet',
          text: 'FA and SA marks with grade bands computed as you enter them. Report cards are ready the hour the term closes.'
        },
        {
          title: 'Homework that gets chased',
          text: 'Assignments carry SLA deadlines. The right students get reminded, and missing work is flagged before it piles up.'
        }
      ]
    },
    {
      id: 'briefing',
      no: '04',
      kicker: 'Notices & Assistant',
      title: 'The whole campus, briefed before assembly.',
      blurb: 'Circulars reach every guardian, and a deterministic School Assistant turns live totals into crisp briefings and EN/తె templates.',
      steps: [
        {
          title: 'Circulars that reach everyone',
          text: 'One compose box for app, SMS, WhatsApp and email. Read receipts and delivery failures sit beside every notice.'
        },
        {
          title: 'Instant templates, zero hallucinations',
          text: 'Generate parent circulars, fee reminders, lesson plans, and question-paper blueprints instantly — no GPU wait or guesswork.'
        },
        {
          title: 'Zero-PII by design',
          text: 'Every query stays role-scoped, strips phone numbers and emails automatically, and logs cleanly for principal audit.'
        }
      ]
    }
  ];

  function reveal(node: HTMLElement) {
    if (typeof IntersectionObserver === 'undefined') {
      node.classList.add('in');
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            node.classList.add('in');
            io.unobserve(node);
          }
        }
      },
      { threshold: 0.12, rootMargin: '0px 0px -6% 0px' }
    );
    io.observe(node);
    return { destroy: () => io.disconnect() };
  }

  function trackStep(node: HTMLElement, params: { chapter: string; step: number }) {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            activeStep = { ...activeStep, [params.chapter]: params.step };
          }
        }
      },
      { threshold: 0.25, rootMargin: '-26% 0px -26% 0px' }
    );
    io.observe(node);
    return { destroy: () => io.disconnect() };
  }

  function trackChapters(node: HTMLElement) {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) railVisible = entry.isIntersecting;
      },
      { threshold: 0.02 }
    );
    io.observe(node);
    return { destroy: () => io.disconnect() };
  }

  function trackChapter(node: HTMLElement, index: number) {
    if (typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) activeChapter = index;
        }
      },
      { threshold: 0.25, rootMargin: '-22% 0px -46% 0px' }
    );
    io.observe(node);
    return { destroy: () => io.disconnect() };
  }

  async function hydrateLiveData() {
    const canTryApi = IS_STATIC_DEMO || Boolean(getToken());
    if (!canTryApi) return;

    const [usersRes, attRes, invRes, hostelRes, ttRes, noticeRes, routeRes] = await Promise.allSettled([
      apiFetch<{ users?: UserProfile[] }>('/api/auth/users?role=Student'),
      apiFetch<{ records?: Array<{ studentId?: string; grade?: string; classId?: string; status?: string }>; summary?: { present?: number; total?: number; rate?: number } }>('/api/attendance/attendance'),
      apiFetch<{ invoices?: Array<{ status?: string }>; summary?: { totalAmount?: number; paidAmount?: number; pendingAmount?: number } }>('/api/billing/invoices'),
      apiFetch<{ totalBeds?: number; occupiedBeds?: number }>('/api/hostel/summary'),
      apiFetch<{ timetables?: Array<{ slot?: string; period?: string; time?: string; subject?: string; courseName?: string; title?: string; teacher?: string; teacherName?: string; room?: string; classGrade?: string }> }>('/api/academic/timetables'),
      apiFetch<{ notices?: Array<{ id?: string | number; title?: string; date?: string; createdAt?: string; category?: string; audience?: string; body?: string; content?: string }> }>('/api/comms/notices'),
      apiFetch<{ routes?: Array<{ status?: string }> }>('/api/attendance/transport')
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
        const grade = (r.studentId ? stuGradeById.get(r.studentId) : '') || r.grade || r.classId || '';
        const match = String(grade).match(/(?:Class\s*|cls)(\d{1,2})/i);
        const key = match ? `G${match[1]}` : '';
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
        kpis.feesTotal = sum.totalAmount;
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
      timetableSnippet = ttRes.value.timetables.slice(0, 4).map((t, idx) => ({
        period: t.slot || t.period || t.time || `Period ${idx + 1}`,
        subject: t.subject || t.courseName || t.title || 'Class Session',
        teacher: t.teacher || t.teacherName || 'Faculty',
        room: t.room || t.classGrade || 'Campus'
      }));
    }

    if (noticeRes.status === 'fulfilled' && Array.isArray(noticeRes.value?.notices) && noticeRes.value.notices.length > 0) {
      latestNotices = noticeRes.value.notices.slice(0, 3).map((n, i) => ({
        id: n.id ?? i,
        title: n.title || 'School Notice',
        date: String(n.date || n.createdAt || '').slice(0, 10) || 'Today',
        category: n.category || n.audience || 'Notice',
        body: n.body || n.content || ''
      }));
    }

    if (routeRes.status === 'fulfilled' && Array.isArray(routeRes.value?.routes)) {
      kpis.busesOnRoute = routeRes.value.routes.filter((r) => r.status !== 'Reached').length;
    }
  }

  let initialized = false;
  $effect(() => {
    if (initialized) return;
    initialized = true;
    const hasSavedTheme = typeof window !== 'undefined' && Boolean(localStorage.getItem(STORAGE_THEME));
    if (hasSavedTheme) {
      theme = getTheme();
    } else {
      theme = resolveDefaultTheme(
        activeTenant.siteSettings?.homepage?.defaultTheme || site.theme?.defaultMode || hp.defaultTheme
      );
    }
    applyBodyThemeOnly(theme);
    initLang();
    if (!tenantOverride) {
      refreshTenantBranding().then((tenant) => {
        if (tenant && typeof window !== 'undefined' && !localStorage.getItem(STORAGE_THEME)) {
          const nextSite = getSiteSettings(tenant);
          const nextMode =
            tenant.siteSettings?.homepage?.defaultTheme ||
            nextSite.theme?.defaultMode ||
            DEFAULT_HOMEPAGE_SETTINGS.defaultTheme;
          theme = resolveDefaultTheme(nextMode);
          applyBodyThemeOnly(theme);
        }
      });
    }
    apiFetch<{ config?: any }>(
      '/api/admissions/enquiry-config',
      tenantOverride?.id ? { headers: { 'X-Tenant-Id': tenantOverride.id } } : {}
    )
      .then((res) => {
        if (res?.config) {
          enquiryCfg = {
            displayPhone: res.config.displayPhone || DEFAULT_ENQUIRY_PHONE_DISPLAY,
            whatsappNumber: res.config.whatsappNumber || DEFAULT_ENQUIRY_PHONE_RAW,
            whatsappLink: res.config.whatsappLink || 'https://wa.me/917036888559',
            contactEmail: res.config.contactEmail || DEFAULT_ENQUIRY_EMAIL,
            supportHours: res.config.supportHours || DEFAULT_SUPPORT_HOURS
          };
        }
      })
      .catch(() => {});
    if (getToken()) {
      signedUser = getStoredUser();
    }
    if (!tenantOverride || tenantOverride.id === getActiveTenantId()) {
      hydrateLiveData();
    }
  });

  onMount(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      scrolled = window.scrollY > 20;
    };
    const onResize = () => refreshThumbs();
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize, { passive: true });
    document.fonts?.ready.then(() => refreshThumbs());
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
    };
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    applyTheme(theme);
  }

  type ThumbBox = { x: number; y: number; w: number; h: number; on: boolean };
  const NO_THUMB: ThumbBox = { x: 0, y: 0, w: 0, h: 0, on: false };

  let activeSection = $state<string | null>(null);
  let mastNavEl = $state<HTMLElement | undefined>(undefined);
  let impactTabsEl = $state<HTMLElement | undefined>(undefined);
  let tryRolesEl = $state<HTMLElement | undefined>(undefined);
  let navThumb = $state<ThumbBox>(NO_THUMB);
  let impactThumb = $state<ThumbBox>(NO_THUMB);
  let tryThumb = $state<ThumbBox>(NO_THUMB);

  function measureTab(container: HTMLElement | undefined, index: number): ThumbBox {
    const tab = container?.querySelectorAll<HTMLElement>('[role="tab"]')[index];
    if (!tab || tab.offsetWidth === 0) return NO_THUMB;
    return { x: tab.offsetLeft, y: tab.offsetTop, w: tab.offsetWidth, h: tab.offsetHeight, on: true };
  }

  function measureNavLink(nav: HTMLElement | undefined, section: string | null): ThumbBox {
    const link = section ? nav?.querySelector<HTMLElement>(`a[data-section="${section}"]`) : null;
    if (!link || link.offsetWidth === 0) return NO_THUMB;
    return {
      x: link.offsetLeft,
      y: link.offsetTop + link.offsetHeight - 2,
      w: link.offsetWidth,
      h: 2,
      on: true
    };
  }

  function refreshThumbs() {
    impactThumb = measureTab(impactTabsEl, impactIdx);
    tryThumb = measureTab(tryRolesEl, tryIndex);
    navThumb = measureNavLink(mastNavEl, activeSection);
  }

  $effect(() => {
    void [langState.value, hp.showChapters, hp.showModules, hp.showEnquiry];
    refreshThumbs();
  });

  $effect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const sectionIds = [
      'roles',
      ...(hp.showChapters ? ['chapters'] : []),
      ...(hp.showModules ? ['modules'] : []),
      ...(hp.showEnquiry ? ['enquiry'] : [])
    ];
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) seen.set(entry.target.id, entry.isIntersecting);
        activeSection = sectionIds.find((id) => seen.get(id)) ?? null;
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 }
    );
    for (const id of sectionIds) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  });

  const tickerItems = [
    'Students',
    'Attendance',
    'Fees & Receipts',
    'Academics',
    'Timetable',
    'Hostel & Mess',
    'Transport',
    'Notices',
    'School Assistant',
    'Reports'
  ];
</script>

<svelte:head>
  <title>{activeTenant.schoolName || SCHOOL_INFO.name} · {brandLabel}</title>
</svelte:head>

{#snippet moduleIcon(label: string)}
  {#if label === 'Students'}<Users size={17} />
  {:else if label === 'Admissions'}<UserPlus size={17} />
  {:else if label === 'Attendance'}<CalendarCheck2 size={17} />
  {:else if label === 'Fees'}<IndianRupee size={17} />
  {:else if label === 'Payroll'}<Wallet size={17} />
  {:else if label === 'Academics'}<BookOpen size={17} />
  {:else if label === 'Timetable'}<Calendar size={17} />
  {:else if label === 'Hostel'}<BedDouble size={17} />
  {:else if label === 'Transport'}<Bus size={17} />
  {:else if label === 'State Ops'}<FileCheck2 size={17} />
  {:else if label === 'Principal Desk'}<Building2 size={17} />
  {:else if label === 'AI Desk' || label === 'Assistant'}<Sparkles size={17} />
  {:else if label === 'Notices'}<MessageSquare size={17} />
  {:else}<BarChart3 size={17} />
  {/if}
{/snippet}

<div class="home" style={homeAccentStyle}>
  {#if hp.showAnnouncement && hp.announcementText.trim()}
    <div class="home-announcement" role="status">
      <span>{hp.announcementText}</span>
      {#if hp.announcementCtaLabel.trim()}
        <a
          href={announcementHref}
          target={isExternalHref(announcementHref) ? '_blank' : undefined}
          rel={isExternalHref(announcementHref) ? 'noopener noreferrer' : undefined}
        >{hp.announcementCtaLabel}</a>
      {/if}
    </div>
  {/if}
  <header class="masthead" class:scrolled>
    <div class="masthead-inner">
      <a href={homeBrandHref} class="mast-brand">
        <img
          src={logoFailed ? appHref('/school-icon.svg') : safeLogoSrc}
          alt=""
          class="mast-logo"
          onerror={() => (logoFailed = true)}
        />
        <span class="mast-brand-copy">
          <strong>{brandLabel}</strong>
          <small>{brandTaglineLabel}</small>
        </span>
      </a>

      <nav class="mast-nav" aria-label="Home sections" bind:this={mastNavEl}>
        <a href="#roles" data-section="roles" aria-current={activeSection === 'roles' ? 'location' : undefined}>{tr('Roles', 'పాత్రలు')}</a>
        {#if hp.showChapters}
          <a href="#chapters" data-section="chapters" aria-current={activeSection === 'chapters' ? 'location' : undefined}>{tr('A Day Inside', 'రోజువారీ పని')}</a>
        {/if}
        {#if hp.showModules || hp.showScope}
          <a href="#modules" data-section="modules" aria-current={activeSection === 'modules' ? 'location' : undefined}>{tr('Included', 'వివరాలు')}</a>
        {/if}
        {#if hp.showEnquiry}
          <a href="#enquiry" data-section="enquiry" aria-current={activeSection === 'enquiry' ? 'location' : undefined}>{tr('Enquiry', 'విచారణ')}</a>
        {/if}
        <span
          class="mast-nav-indicator"
          class:on={navThumb.on}
          style={`transform:translate3d(${navThumb.x}px,${navThumb.y}px,0);width:${navThumb.w}px`}
          aria-hidden="true"
        ></span>
      </nav>

      <div class="mast-actions">
        <div class="mast-lang" role="group" aria-label="Language selector">
          <button type="button" class:active={langState.value === 'en'} onclick={() => setLang('en')}>EN</button>
          <button type="button" class:active={langState.value === 'te'} lang="te" onclick={() => setLang('te')}>తె</button>
        </div>

        <button type="button" class="mast-icon" onclick={toggleTheme} aria-label="Toggle theme">
          {#if theme === 'dark'}<Sun size={16} />{:else}<Moon size={16} />{/if}
        </button>

        <a href={appHref('/login')} class="mast-signin">
          {signedUser ? signedUser.fullName.split(' ')[0] : tr('Sign in', 'లాగిన్')}
        </a>

        <a href={appHref('/overview')} class="mast-cta">
          <span>{tr('Open dashboard', 'డ్యాష్‌బోర్డ్')}</span>
          <ArrowUpRight size={14} />
        </a>
      </div>
    </div>
    <div class="scroll-progress" aria-hidden="true">
      <i style={`transform:scaleX(${progress})`}></i>
    </div>
  </header>

  <main>
    <!-- COVER -->
    <section class="hero" aria-labelledby="hero-title">
      <div class="hero-gridlines" aria-hidden="true"></div>
      <div class="hero-inner" class:hero-inner-solo={!hp.showLiveStats}>
        <div class="hero-copy">
          <div class="hero-kicker reveal" use:reveal>
            <span class="hero-kicker-rule"></span>
            <span>{hp.heroKicker}</span>
            {#if hp.heroKickerNo.trim()}
              <span class="hero-kicker-no">{hp.heroKickerNo}</span>
            {/if}
          </div>

          <h1 class="hero-title" id="hero-title">
            <span class="reveal" use:reveal>{hp.heroHeadlineLine1}</span>
            <span class="reveal reveal-d1" use:reveal>{hp.heroHeadlineLine2}</span>
            <span class="reveal reveal-d2 hero-title-em" use:reveal>
              <em>{hp.heroHeadlineEm}</em>
            </span>
          </h1>

          <p class="hero-lede reveal reveal-d3" use:reveal>
            {hp.heroSubcopy}
          </p>

          <div class="hero-actions reveal reveal-d4" use:reveal>
            {#if hp.heroPrimaryCtaLabel.trim()}
              <a
                href={heroPrimaryHref}
                target={isExternalHref(heroPrimaryHref) ? '_blank' : undefined}
                rel={isExternalHref(heroPrimaryHref) ? 'noopener noreferrer' : undefined}
                class="cta-solid"
              >
                {hp.heroPrimaryCtaLabel}
                <ArrowRight size={16} />
              </a>
            {/if}
            {#if hp.heroSecondaryCtaLabel.trim()}
              <a
                href={heroSecondaryHref}
                target={isExternalHref(heroSecondaryHref) ? '_blank' : undefined}
                rel={isExternalHref(heroSecondaryHref) ? 'noopener noreferrer' : undefined}
                class="cta-text"
              >
                {hp.heroSecondaryCtaLabel}
                <ArrowDown size={15} />
              </a>
            {/if}
            <button type="button" class="cta-share" onclick={shareHomepage} aria-label="Share this page">
              <Share2 size={14} />
              <span>{shareCopied ? tr('Link copied', 'కాపీ అయింది') : tr('Share', 'షేర్')}</span>
            </button>
          </div>

          <div class="hero-pillars reveal reveal-d4" use:reveal aria-label="Platform highlights">
            <span><Check size={13} /> {tr('7 role desks', '7 పాత్రల డెస్కులు')}</span>
            <span><Check size={13} /> EN / తెలుగు</span>
            <span><Check size={13} /> {tr('Instant Assistant', 'తక్షణ అసిస్టెంట్')}</span>
            <span><Check size={13} /> {tr('WhatsApp ready', 'వాట్సాప్ సిద్ధం')}</span>
          </div>

          {#if hp.showLiveStats}
            <div class="hero-proof reveal reveal-d5" use:reveal>
              <span><i class="proof-dot"></i>{IS_STATIC_DEMO ? tr('Demo preview', 'డెమో ప్రివ్యూ') : tr('Live overview', 'లైవ్ అవలోకనం')}</span>
              <span>{kpis.studentsCount.toLocaleString('en-IN')} {tr('students', 'విద్యార్థులు')}</span>
              <span>{kpis.busesOnRoute} {tr('buses on route', 'బస్సులు')}</span>
            </div>
          {/if}
        </div>

        <!-- TODAY'S EDITION -->
        {#if hp.showLiveStats}
          <aside class="edition reveal reveal-d2" use:reveal aria-label="Today at a glance">
          <div class="edition-head">
            <div class="edition-head-copy">
              <span class="edition-kicker">{isSchoolSite ? tr('Today at school', 'నేటి అవలోకనం') : tr('Sample school · Today', 'నమూనా పాఠశాల · నేడు')}</span>
              <strong class="edition-date">{todayLabel}</strong>
            </div>
            <span class="edition-live">
              <i></i>{isSchoolSite ? 'LIVE' : 'SAMPLE'}
            </span>
          </div>

          <div class="edition-lead">
            <span class="edition-lead-label">{tr('Attendance today', 'నేటి హాజరు')}</span>
            <div class="edition-lead-row">
              <strong class="edition-pct">{attendancePct}<small>%</small></strong>
              <span class="edition-lead-sub tabular">
                {kpis.presentToday.toLocaleString('en-IN')} / {kpis.attendanceTotal.toLocaleString('en-IN')}
                <small>{tr('checked in', 'హాజరయ్యారు')}</small>
              </span>
            </div>
            <div class="edition-scale"><i style={`width:${attendancePct}%`}></i></div>
          </div>

          <div class="edition-grid">
            <div>
              <span>{tr('Fees collected', 'వసూలైన ఫీజులు')}</span>
              <strong class="tabular">{inr(kpis.feesCollected)}</strong>
            </div>
            <div>
              <span>{tr('Overdue accounts', 'బకాయి ఖాతాలు')}</span>
              <strong class="tabular">{kpis.overdueCount}</strong>
            </div>
            <div>
              <span>{tr('Hostel beds', 'హాస్టల్ బెడ్లు')}</span>
              <strong class="tabular">{kpis.hostelOccupied} / {kpis.hostelTotal}</strong>
            </div>
            <div>
              <span>{tr('Buses on route', 'రూట్లలో బస్సులు')}</span>
              <strong class="tabular">{kpis.busesOnRoute}</strong>
            </div>
          </div>

          {#if latestNotices[0]}
            <div class="edition-notice">
              <span class="edition-notice-tag">{tr('Notice', 'ప్రకటన')}</span>
              <p>{latestNotices[0].title}</p>
            </div>
          {/if}

          <div class="edition-foot">
            <span><Shield size={12} /> {tr('Zero-PII shield active', 'జీరో-పీఐఐ రక్షణ')}</span>
            <span class="mono">AY {activeTenant.academicYear || '2026-27'}</span>
          </div>
        </aside>
        {/if}
      </div>

      <div class="hero-scrollcue" aria-hidden="true">
        <span class="scrollcue-line"></span>
        <span>{tr('Scroll to explore', 'స్క్రోల్ చేసి చూడండి')}</span>
        <ArrowDown size={13} />
      </div>
    </section>

    <!-- UNIFIED ROLE SHOWCASE: BEFORE -> AFTER + 1-CLICK LIVE DEMO -->
    <section id="roles" class="impact-band" aria-labelledby="impact-title">
      <div class="section-shell">
        <div class="impact-head reveal" use:reveal>
          <div>
            <span class="section-kicker">{tr('Built for every desk', 'ప్రతి డెస్క్ కోసం')}</span>
            <h2 class="section-big" id="impact-title">
              {tr('One system,', 'ఒకే వ్యవస్థ,')}<br />
              <em>{tr('less work for everyone.', 'అందరికీ తక్కువ పని.')}</em>
            </h2>
          </div>
          <p class="modules-lede">
            {tr(
              'Pick any role to see the daily problem it removes — then open that exact live workspace in one click.',
              'ఏ పాత్రనైనా ఎంచుకుని, అది తగ్గించే రోజువారీ పనిని చూడండి — ఆపై ఒకే క్లిక్‌లో ఆ లైవ్ వర్క్‌స్పేస్‌ను తెరవండి.'
            )}
          </p>
        </div>

        <div class="impact-tabs-wrap">
          <div
            class="impact-tabs"
            role="tablist"
            aria-label={tr('Select a school role', 'పాఠశాల పాత్రను ఎంచుకోండి')}
            bind:this={impactTabsEl}
          >
            <span
              class="impact-thumb"
              class:on={impactThumb.on}
              style={`transform:translateX(${impactThumb.x}px);top:${impactThumb.y}px;width:${impactThumb.w}px;height:${impactThumb.h}px`}
              aria-hidden="true"
            ></span>
            {#each roleImpacts as item, i (item.role)}
              <button
                type="button"
                role="tab"
                class="impact-tab"
                class:active={impactIdx === i}
                aria-selected={impactIdx === i}
                onclick={() => {
                  impactIdx = i;
                  const tIdx = tryRoles.findIndex((r) => r.role === item.role);
                  if (tIdx !== -1) tryIndex = tIdx;
                }}
              >
                <span>{tr(item.label, item.teLabel)}</span>
                <small>{tr(item.saved, item.teSaved)}</small>
              </button>
            {/each}
          </div>
        </div>

        {#key activeImpact.role}
          <div class="impact-showcase" in:fade={{ duration: 170 }}>
            <article class="impact-col impact-before">
              <span class="impact-badge before">{tr('Before · Manual work', 'ముందు · మాన్యువల్ పని')}</span>
              <h3>{tr(activeImpact.label, activeImpact.teLabel)}</h3>
              <p>{tr(activeImpact.before, activeImpact.teBefore)}</p>
            </article>

            <div class="impact-arrow-col" aria-hidden="true">
              <ArrowRight size={20} />
            </div>

            <article class="impact-col impact-after">
              <span class="impact-badge after">{tr('With Jananvarta', 'జనన్వర్తతో')} · {tr(activeImpact.saved, activeImpact.teSaved)}</span>
              <h3>{tr('One calm workspace', 'ఒకే ప్రశాంత వర్క్‌స్పేస్')}</h3>
              <p>{tr(activeImpact.after, activeImpact.teAfter)}</p>
              <ul class="impact-points">
                {#each activeImpact.points as pt}
                  <li><Check size={14} /><span>{pt}</span></li>
                {/each}
              </ul>
              {#if !isSchoolSite && hp.showSandbox}
                {@const roleLogin = tryRoles.find((r) => r.role === activeImpact.role) || activeTryRole}
                <div class="impact-demo-bar">
                  <div class="impact-demo-creds">
                    <span>{tr('Demo login', 'డెమో లాగిన్')}: <code>{roleLogin.user}</code></span>
                    <span><code>password123</code></span>
                  </div>
                  <div class="impact-demo-actions">
                    <button
                      type="button"
                      class="btn btn-primary btn-sm"
                      disabled={tryBusy}
                      onclick={() => {
                        const idx = tryRoles.findIndex((r) => r.role === activeImpact.role);
                        if (idx !== -1) tryIndex = idx;
                        launchTryRole();
                      }}
                    >
                      {tryBusy ? tr('Opening…', 'తెరుస్తోంది…') : tr(`Open ${activeImpact.label} live`, `${activeImpact.teLabel} లైవ్ తెరవండి`)}
                      <ArrowRight size={14} />
                    </button>
                    <a href={appHref('/demo')} class="impact-all-link">{tr('All 7 logins →', 'అన్ని లాగిన్లు →')}</a>
                  </div>
                </div>
              {/if}
            </article>
          </div>
        {/key}

        <div class="impact-overview-grid reveal" use:reveal aria-label="Quick summary across all 7 roles">
          {#each roleImpacts as item, i (item.role)}
            <button
              type="button"
              class="impact-mini"
              class:active={impactIdx === i}
              style={`--i:${i}`}
              onclick={() => {
                impactIdx = i;
                const tIdx = tryRoles.findIndex((r) => r.role === item.role);
                if (tIdx !== -1) tryIndex = tIdx;
              }}
            >
              <strong>{tr(item.label, item.teLabel)}</strong>
              <span class="impact-mini-saved">{tr(item.saved, item.teSaved)}</span>
              <small>{tr(item.after, item.teAfter)}</small>
            </button>
          {/each}
          <a
            href={hp.showEnquiry ? '#enquiry' : appHref('/demo')}
            class="impact-mini impact-mini-cta"
            style={`--i:${roleImpacts.length}`}
          >
            <strong>{tr('Ready for your school?', 'మీ పాఠశాలకు సిద్ధమా?')}</strong>
            <span class="impact-mini-saved">{tr('7 roles · 1 calm login', '7 పాత్రలు · 1 లాగిన్')}</span>
            <small>{tr('Book a guided walkthrough or share this page with your team.', 'డెమో బుక్ చేయండి లేదా మీ బృందంతో షేర్ చేయండి.')}</small>
            <span class="impact-mini-link">{tr('Request demo', 'డెమో కోరండి')} <ArrowRight size={13} /></span>
          </a>
        </div>
      </div>
    </section>

    <!-- CHAPTERS -->
    {#if hp.showChapters}
    <section id="chapters" class="chapters" use:trackChapters>
      <div class="chapters-intro">
        <div class="reveal" use:reveal>
          <span class="section-kicker">01 — 04 · {tr('Inside the platform', 'ప్లాట్‌ఫారమ్ లోపల')}</span>
          <h2 class="section-big">
            {tr('Four chapters', 'నాలుగు అధ్యాయాలు')}<br />
            <em>{tr('that run every day.', 'ప్రతిరోజూ నడుస్తాయి.')}</em>
          </h2>
        </div>
        <p class="chapters-intro-copy reveal reveal-d1" use:reveal>
          {tr(
            'Keep scrolling. Each chapter layers a real part of the school day onto the same live record — no tabs to chase, no registers to re-key.',
            'కిందకు స్క్రోల్ చేయండి. ప్రతి అధ్యాయం పాఠశాల దినచర్యలోని ఒక భాగాన్ని అదే లైవ్ రికార్డుకు జోడిస్తుంది.'
          )}
        </p>
      </div>

      <div class="chapter-list">
        {#each chapters as ch, ci (ch.id)}
          {@const step = activeStep[ch.id] ?? 0}
          <section
            class="chapter"
            class:alt={ci % 2 === 1}
            id={`chapter-${ch.id}`}
            aria-labelledby={`chapter-title-${ch.id}`}
            use:trackChapter={ci}
          >
            <div class="chapter-inner">
              <div class="chapter-sticky">
                <div class="chapter-head reveal" use:reveal>
                  <div class="chapter-meta">
                    <span class="chapter-no">{ch.no}</span>
                    <span class="chapter-kicker">{ch.kicker}</span>
                  </div>
                  <h2 class="chapter-title" id={`chapter-title-${ch.id}`}>{ch.title}</h2>
                  <p class="chapter-blurb">{ch.blurb}</p>
                </div>

                <div class="artifact reveal" use:reveal>
                  <div class="artifact-bar">
                    <span class="artifact-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                    <span class="artifact-label">
                      {#if ch.id === 'attendance'}REGISTER · {step === 0 ? 'GATE SCAN' : step === 1 ? 'PERIOD 2' : 'PARENT ALERT'}
                      {:else if ch.id === 'finance'}LEDGER · {step === 0 ? 'COLLECTIONS' : step === 1 ? 'RECEIPT' : 'EXPORTS'}
                      {:else if ch.id === 'academics'}PLANNER · {step === 0 ? 'TIMETABLE' : step === 1 ? 'GRADE BOOK' : 'HOMEWORK SLA'}
                      {:else}DESK · {step === 0 ? 'CIRCULARS' : step === 1 ? 'ASSISTANT' : 'PII SHIELD'}{/if}
                    </span>
                    <span class="artifact-live"><i></i>{IS_STATIC_DEMO ? 'DEMO' : 'LIVE'}</span>
                  </div>

                  {#key step}
                    <div class="artifact-body" in:fade={{ duration: 170 }}>
                      {#if ch.id === 'attendance'}
                        {#if step === 0}
                          <div class="viz-split">
                            <div class="viz-big">
                              <span class="viz-kicker">{tr('Present today', 'నేటి హాజరు')}</span>
                              <strong class="viz-num">{attendancePct}<small>%</small></strong>
                              <span class="viz-note">
                                {kpis.presentToday.toLocaleString('en-IN')} / {kpis.attendanceTotal.toLocaleString('en-IN')} {tr('checked in', 'హాజరు')}
                              </span>
                            </div>
                            <div class="viz-register" aria-hidden="true">
                              {#each Array(15) as _, i}
                                <span class={`reg-dot ${i === 4 ? 'is-absent' : i === 8 || i === 12 ? 'is-late' : 'is-present'}`}></span>
                              {/each}
                            </div>
                          </div>
                          <div class="viz-meta-row">
                            <span class="badge good">Gate scan synced</span>
                            <span class="badge">Period 1 · 08:42</span>
                          </div>
                        {:else if step === 1}
                          <div class="viz-bars">
                            {#each gradeAttendance.slice(0, 6) as g}
                              <div class="viz-bar-row">
                                <span class="viz-bar-label">{g.label}</span>
                                <div class="viz-bar-track"><i style={`width:${Math.min(100, g.value)}%`}></i></div>
                                <span class="viz-bar-val tabular">{g.value}%</span>
                              </div>
                            {/each}
                          </div>
                          <div class="viz-meta-row">
                            <span class="badge good">6 classes marked</span>
                            <span class="badge warn">1 late arriving</span>
                          </div>
                        {:else}
                          <div class="viz-message">
                            <div class="viz-message-head">
                              <span class="badge warn">SMS · SENT</span>
                              <span class="mono">09:02</span>
                            </div>
                            <p class="viz-message-title">{tr('Attendance alert — Class 9', 'హాజరు హెచ్చరిక — తరగతి 9')}</p>
                            <p class="viz-message-body">
                              Dear parent, Aarav was marked absent in Period 2 today. Please contact the class teacher if this is unexpected.
                            </p>
                            <div class="viz-receipt-row"><span>{tr('Recipient', 'గ్రహీత')}</span><strong>Parent · +91 98XXX XXX21</strong></div>
                            <div class="viz-receipt-row"><span>{tr('Delivered', 'చేరింది')}</span><strong class="ok">09:02 · Delivered</strong></div>
                          </div>
                        {/if}
                      {:else if ch.id === 'finance'}
                        {#if step === 0}
                          <div class="viz-split">
                            <div class="viz-big">
                              <span class="viz-kicker">{tr('Collected this year', 'ఈ సంవత్సరం వసూలు')}</span>
                              <strong class="viz-money">{inr(kpis.feesCollected)}</strong>
                              <span class="viz-note">{feesPaidPct}% of {inr(kpis.feesTotal)}</span>
                            </div>
                            <div class="viz-meter-stack">
                              <div class="viz-meter-label"><span>Collected</span><strong class="tabular">{feesPaidPct}%</strong></div>
                              <div class="meter"><i style={`width:${feesPaidPct}%`}></i></div>
                              <div class="viz-receipt-row"><span>Pending dues</span><strong class="tabular">{inr(Math.max(0, kpis.feesTotal - kpis.feesCollected))}</strong></div>
                              <div class="viz-receipt-row"><span>Overdue accounts</span><strong class="tabular warn">{kpis.overdueCount}</strong></div>
                            </div>
                          </div>
                        {:else if step === 1}
                          <div class="viz-receipt">
                            <div class="viz-receipt-top">
                              <div>
                                <span class="viz-kicker">{tr('Fee receipt', 'ఫీజు రసీదు')}</span>
                                <strong class="mono">RCPT-B13600</strong>
                              </div>
                              <span class="viz-paid-stamp">PAID · UPI</span>
                            </div>
                            <div class="viz-receipt-row"><span>Student</span><strong>Aarav Kumar · Class 9</strong></div>
                            <div class="viz-receipt-row"><span>Term</span><strong>Lab Test Term</strong></div>
                            <div class="viz-receipt-row"><span>Amount</span><strong class="tabular">₹17,190</strong></div>
                            <div class="viz-receipt-row"><span>Reference</span><strong class="mono">UPI 4261 8830 21</strong></div>
                          </div>
                        {:else}
                          <div class="viz-export">
                            <div class="viz-file-row">
                              <span class="viz-file-ico">XLS</span>
                              <div><strong>Fee ledger · September</strong><small>214 receipts · reconciled</small></div>
                              <span class="badge good">Ready</span>
                            </div>
                            <div class="viz-file-row">
                              <span class="viz-file-ico">XML</span>
                              <div><strong>Tally day book</strong><small>Ledger sync · batch 09</small></div>
                              <span class="badge good">Ready</span>
                            </div>
                            <div class="viz-file-row">
                              <span class="viz-file-ico">CSV</span>
                              <div><strong>Outstanding statement</strong><small>By class & guardian</small></div>
                              <span class="badge good">Ready</span>
                            </div>
                          </div>
                        {/if}
                      {:else if ch.id === 'academics'}
                        {#if step === 0}
                          <div class="viz-periods">
                            {#each timetableSnippet.slice(0, 4) as slot, i}
                              <div class="viz-period" class:is-now={i === 1}>
                                <span class="viz-period-time tabular">{slot.period.split('·')[0].trim()}</span>
                                <div class="viz-period-main">
                                  <strong>{slot.subject}</strong>
                                  <small>{slot.teacher} · {slot.room}</small>
                                </div>
                                {#if i === 1}<span class="viz-now">NOW</span>{/if}
                              </div>
                            {/each}
                          </div>
                        {:else if step === 1}
                          <div class="viz-marks">
                            <div class="viz-marks-head"><span>FA-2 · Class 9</span><span>Score</span><span>Grade</span></div>
                            {#each [['Aarav Kumar', 92, 'A1'], ['Sana Fatima', 86, 'A1'], ['Rohan Das', 74, 'A2'], ['Meera Nair', 68, 'B1']] as row}
                              <div class="viz-marks-row">
                                <span>{row[0]}</span>
                                <div class="viz-mark-bar"><i style={`width:${row[1]}%`}></i></div>
                                <span class="tabular">{row[1]}</span>
                                <span class="badge good">{row[2]}</span>
                              </div>
                            {/each}
                          </div>
                        {:else}
                          <div class="viz-homework">
                            <div class="viz-hw-summary">
                              <span class="badge warn">SLA · DUE 18:00</span>
                              <strong class="tabular">3 pending</strong>
                            </div>
                            <div class="viz-hw-row">
                              <span class="viz-check done"><Check size={12} /></span>
                              <div><strong>Quadratic equations · Set B</strong><small>38 submitted</small></div>
                            </div>
                            <div class="viz-hw-row">
                              <span class="viz-check done"><Check size={12} /></span>
                              <div><strong>Telugu comprehension · Unit 4</strong><small>36 submitted</small></div>
                            </div>
                            <div class="viz-hw-row">
                              <span class="viz-check"></span>
                              <div><strong>Lab record · Ohm's law</strong><small>Reminder queued to 3 guardians</small></div>
                              <span class="badge warn">Remind</span>
                            </div>
                          </div>
                        {/if}
                      {:else}
                        {#if step === 0}
                          <div class="viz-notices">
                            {#each latestNotices.slice(0, 3) as n, i (n.id)}
                              <div class="viz-notice">
                                <span class="viz-notice-no">0{i + 1}</span>
                                <div class="viz-notice-main">
                                  <strong>{n.title}</strong>
                                  <small>{n.category || 'Notice'} · {n.date}</small>
                                </div>
                                <span class="badge good">Sent</span>
                              </div>
                            {/each}
                          </div>
                        {:else if step === 1}
                          <div class="viz-brief">
                            <div class="viz-brief-head">
                              <span class="ai-chip"><Sparkles size={12} /> SCHOOL ASSISTANT BRIEF</span>
                              <span class="mono">06:45</span>
                            </div>
                            <p>
                              Attendance is <strong>{attendancePct}%</strong> across {kpis.studentsCount.toLocaleString('en-IN')} students. Fee recovery stands at <strong>{feesPaidPct}%</strong> ({inr(kpis.feesCollected)} collected) with <strong>{kpis.overdueCount}</strong> overdue accounts. {kpis.busesOnRoute} buses are on route; hostel is at {kpis.hostelOccupied}/{kpis.hostelTotal} beds.
                            </p>
                            <div class="viz-brief-foot">
                              <span>Generated offline</span>
                              <span class="ok">Ready for assembly</span>
                            </div>
                          </div>
                        {:else}
                          <div class="viz-shield">
                            <div class="viz-shield-stamp">
                              <Shield size={28} />
                              <span>ZERO-PII</span>
                              <small>SHIELD</small>
                            </div>
                            <div class="viz-mask-list">
                              <div><span>Student name</span><code>██████ ████</code></div>
                              <div><span>Guardian phone</span><code>+91 █████ ███21</code></div>
                              <div><span>UDISE / IDs</span><code>TS-██-████</code></div>
                              <div><span>Aggregate metrics</span><strong class="ok">Ready for templates</strong></div>
                            </div>
                          </div>
                        {/if}
                      {/if}
                    </div>
                  {/key}

                  <div class="artifact-foot">
                    <span class="mono">{step + 1} / {ch.steps.length}</span>
                    <span>{ch.steps[step].title}</span>
                  </div>
                </div>
              </div>

              <div class="chapter-steps">
                {#each ch.steps as stepCopy, si}
                  <article
                    class="step-block"
                    class:active={step === si}
                    use:trackStep={{ chapter: ch.id, step: si }}
                  >
                    <span class="step-no">{ch.no}.{si + 1}</span>
                    <h3>{stepCopy.title}</h3>
                    <p>{stepCopy.text}</p>
                  </article>
                {/each}
              </div>
            </div>
          </section>
        {/each}
      </div>
    </section>
    {/if}

    <!-- EVERYTHING INCLUDED: MERGED 4-PILLAR BENTO (NO DEAD-END LOGIN WALLS) -->
    {#if hp.showModules || hp.showScope}
    <section id="modules" class="inside-band">
      <div class="section-shell">
        <div class="inside-head reveal" use:reveal>
          <div>
            <span class="section-kicker">{tr('Everything included', 'అన్నీ ఒకే చోట')}</span>
            <h2 class="section-big">
              {tr('Every register,', 'ప్రతి రిజిస్టర్,')}<br />
              <em>{tr('zero extra apps.', 'ఒకే ప్లాట్‌ఫారమ్.')}</em>
            </h2>
          </div>
          <p class="modules-lede">
            {tr(
              'No separate apps for fees, hostel, bus alerts, TC/Bonafide, or payroll — one roster, one ledger, one login for Telangana SSC & CBSE schools.',
              'ఫీజులు, హాస్టల్, బస్సు అలర్ట్‌లు, సర్టిఫికెట్లు, జీతాలు — అన్నింటికీ వేర్వేరు యాప్‌లు అవసరం లేదు. ఒకే రోస్టర్, ఒకే లాగిన్.'
            )}
          </p>
        </div>

        <div class="inside-grid">
          {#each insidePillars as pillar, idx (pillar.tag)}
            <article class="inside-card reveal" use:reveal style={`--stagger:${idx * 50}ms`}>
              <span class="inside-tag">{pillar.tag}</span>
              <h3>{tr(pillar.title, pillar.teTitle)}</h3>
              <ul class="inside-list">
                {#each pillar.items as item}
                  <li><Check size={14} /><span>{item}</span></li>
                {/each}
              </ul>
            </article>
          {/each}
        </div>
      </div>
    </section>
    {/if}

    <!-- GO LIVE IN 3 SIMPLE STEPS (REPLACES DUPLICATE NUMBERS BAND) -->
    <section id="deploy" class="deploy-band" aria-labelledby="deploy-title">
      <div class="section-shell">
        <div class="deploy-head reveal" use:reveal>
          <div>
            <span class="live-kicker">{tr('How onboarding works', 'ప్రారంభం ఎలా')}</span>
            <h2 class="live-title" id="deploy-title">{tr('Live in one week,', 'ఒక్క వారంలో లైవ్,')} <em>{tr('your server.', 'మీ సర్వర్.')}</em></h2>
          </div>
          <span class="deploy-badge"><Shield size={13} /> {tr('100% data ownership · Zero lock-in', '100% డేటా మీదే')}</span>
        </div>

        <div class="deploy-grid">
          <div class="deploy-step">
            <span class="deploy-num">01</span>
            <h3>{tr('Pick your hosting', 'హోస్టింగ్ ఎంచుకోండి')}</h3>
            <p>{tr('Run on a single school PC/server via Docker or deploy to your own cloud VM with free HTTPS.', 'డాకర్ ద్వారా మీ పాఠశాల సర్వర్‌లో లేదా మీ క్లౌడ్‌లో HTTPSతో సులభంగా నడపండి.')}</p>
          </div>
          <div class="deploy-step">
            <span class="deploy-num">02</span>
            <h3>{tr('Import & connect WhatsApp', 'డేటా & వాట్సాప్ కలపండి')}</h3>
            <p>{tr('Bulk-import students & teachers from Excel/CSV, pick your school theme, and scan one WhatsApp QR.', 'Excel/CSV నుండి విద్యార్థులను అప్‌లోడ్ చేసి, మీ స్కూల్ బ్రాండింగ్ మరియు వాట్సాప్ QR కలపండి.')}</p>
          </div>
          <div class="deploy-step">
            <span class="deploy-num">03</span>
            <h3>{tr('Hand out 7 calm logins', '7 పాత్రలకు లాగిన్లు ఇవ్వండి')}</h3>
            <p>{tr('Principal, teachers, accountant, clerk, parents and students start immediately in English or Telugu.', 'ప్రిన్సిపాల్, ఉపాధ్యాయులు, అకౌంటెంట్, తల్లిదండ్రులు, విద్యార్థులు EN / తెలుగులో వెంటనే మొదలుపెట్టవచ్చు.')}</p>
          </div>
        </div>
      </div>
    </section>

    <!-- ENQUIRY CONTACT -->
    {#if hp.showEnquiry}
    <section id="enquiry" class="enquiry-band">
      <div class="section-shell">
        <div class="enquiry-grid reveal" use:reveal>
          <div class="enquiry-info">
            <span class="section-kicker">{tr('Demo & deployment enquiry', 'డెమో & విచారణ')}</span>
            <h2 class="section-big enquiry-title">
              {tr('Talk to us for', 'మీ పాఠశాల కోసం')}<br />
              <em>{tr('a live walkthrough.', 'సంప్రదించండి.')}</em>
            </h2>
            <p class="modules-lede">
              {tr(
                'Schedule a guided setup for your school or group of branches — self-hosted Docker, cloud deployment, data migration, and staff onboarding included.',
                'మీ పాఠశాల లేదా బ్రాంచ్‌ల కోసం సెల్ఫ్-హోస్టెడ్ డాకర్, క్లౌడ్ సెటప్, డేటా మైగ్రేషన్ మరియు సిబ్బంది శిక్షణ.'
              )}
            </p>

            <div class="contact-cards">
              <a class="contact-pill" href={`tel:${ENQUIRY_PHONE_RAW}`}>
                <Phone size={18} />
                <div>
                  <small>{tr('Phone / Call', 'ఫోన్')}</small>
                  <strong class="tabular">{ENQUIRY_PHONE_DISPLAY}</strong>
                </div>
              </a>
              <a class="contact-pill wa" href={ENQUIRY_WHATSAPP_BASE} target="_blank" rel="noopener">
                <MessageSquare size={18} />
                <div>
                  <small>WhatsApp</small>
                  <strong class="tabular">{ENQUIRY_PHONE_DISPLAY}</strong>
                </div>
              </a>
              <a class="contact-pill" href={`mailto:${ENQUIRY_EMAIL}`}>
                <Mail size={18} />
                <div>
                  <small>{tr('Email Enquiry', 'ఈమెయిల్')}</small>
                  <strong>{ENQUIRY_EMAIL}</strong>
                </div>
              </a>
              <div class="contact-pill static">
                <Server size={18} />
                <div>
                  <small>{tr('Support Hours', 'సమయాలు')}</small>
                  <strong>{enquiryCfg.supportHours}</strong>
                </div>
              </div>
            </div>
          </div>

          <div class="enquiry-card">
            {#if enquirySent}
              <div class="enquiry-done">
                <span class="badge good">{tr('Received', 'అందింది')}{enquiryRef ? ` · ${enquiryRef}` : ''}</span>
                <h3>{tr('Thank you — your enquiry is ready.', 'ధన్యవాదాలు — మీ విచారణ సిద్ధంగా ఉంది.')}</h3>
                <p>
                  {tr(
                    `Reach us directly on ${ENQUIRY_PHONE_DISPLAY} or ${ENQUIRY_EMAIL}, or send this summary on WhatsApp for the fastest reply.`,
                    `${ENQUIRY_PHONE_DISPLAY} లేదా ${ENQUIRY_EMAIL} లో నేరుగా సంప్రదించండి లేదా వాట్సాప్‌లో పంపండి.`
                  )}
                </p>
                {#if enquiryForm.email.trim()}
                  <p class="enquiry-confirm-note">
                    {tr(
                      `A confirmation email is on its way to ${enquiryForm.email.trim()}.`,
                      `${enquiryForm.email.trim()} కు నిర్ధారణ ఈమెయిల్ పంపబడుతోంది.`
                    )}
                  </p>
                {/if}
                <div class="chip-row">
                  <a class="btn btn-primary" href={enquiryWhatsappHref} target="_blank" rel="noopener">
                    {tr('Send on WhatsApp', 'వాట్సాప్‌లో పంపండి')}
                    <ArrowRight size={15} />
                  </a>
                  <button
                    type="button"
                    class="btn btn-soft"
                    onclick={() => {
                      enquirySent = false;
                      enquiryForm = { name: '', phone: '', email: '', school: '', message: '', website: '' };
                    }}
                  >
                    {tr('New enquiry', 'కొత్త విచారణ')}
                  </button>
                </div>
              </div>
            {:else}
              <form class="enquiry-form" onsubmit={submitEnquiry}>
                <h3>{tr('Request a callback or demo', 'కాల్‌బ్యాక్ లేదా డెమో కోరండి')}</h3>
                <div class="hp-trap" aria-hidden="true">
                  <label for="enquiry-website">Website</label>
                  <input
                    id="enquiry-website"
                    name="website"
                    type="text"
                    tabindex="-1"
                    autocomplete="off"
                    bind:value={enquiryForm.website}
                  />
                </div>
                <label class="field">
                  <span>{tr('Your Name', 'మీ పేరు')}</span>
                  <input required bind:value={enquiryForm.name} placeholder="Sri / Smt. Name" />
                </label>
                <label class="field">
                  <span>{tr('Phone / WhatsApp Number', 'ఫోన్ / వాట్సాప్ నంబర్')}</span>
                  <input required type="tel" bind:value={enquiryForm.phone} placeholder="+91 98XXX XXXXX" />
                </label>
                <label class="field">
                  <span>{tr('Email (for confirmation)', 'ఈమెయిల్ (నిర్ధారణ కోసం)')} <small class="opt-tag">{tr('optional', 'ఐచ్ఛికం')}</small></span>
                  <input type="email" bind:value={enquiryForm.email} placeholder="you@school.edu" autocomplete="email" />
                </label>
                <label class="field">
                  <span>{tr('School Name & City', 'పాఠశాల పేరు & నగరం')}</span>
                  <input bind:value={enquiryForm.school} placeholder="e.g. Vidya Bharathi High School, Warangal" />
                </label>
                <label class="field">
                  <span>{tr('What would you like to see?', 'మీకు ఏమి కావాలి?')}</span>
                  <textarea rows={3} bind:value={enquiryForm.message} placeholder="Day-scholar / Hostel, student strength, branches, custom branding…"></textarea>
                </label>
                <div class="enquiry-actions">
                  <button type="submit" class="btn btn-primary" disabled={enquiryBusy}>
                    {enquiryBusy ? tr('Sending…', 'పంపుతోంది…') : tr('Submit Enquiry', 'విచారణ పంపండి')}
                    <ArrowRight size={15} />
                  </button>
                  <a class="btn btn-soft" href={enquiryWhatsappHref} target="_blank" rel="noopener">
                    WhatsApp
                  </a>
                </div>
              </form>
            {/if}
          </div>
        </div>
      </div>
    </section>
    {/if}

    <!-- CLOSING -->
    <section class="closing">
      {#if hp.showClosing}
        <div class="closing-inner reveal" use:reveal>
          <span class="section-kicker">{hp.closingKicker}</span>
          <h2 class="closing-title">
            {hp.closingTitle}<br />
            <em>{hp.closingTitleEm}</em>
          </h2>
          <div class="closing-actions">
            <a
              href={heroPrimaryHref}
              target={isExternalHref(heroPrimaryHref) ? '_blank' : undefined}
              rel={isExternalHref(heroPrimaryHref) ? 'noopener noreferrer' : undefined}
              class="cta-solid"
            >
              {hp.heroPrimaryCtaLabel || tr('Open dashboard', 'డ్యాష్‌బోర్డ్ తెరవండి')}
              <ArrowRight size={16} />
            </a>
            <a href={appHref('/login')} class="cta-text">
              {tr('Sign in to your role', 'మీ పాత్రతో లాగిన్')}
              <ChevronRight size={15} />
            </a>
          </div>
          <p class="closing-note">
            {hp.closingNote}
          </p>
        </div>
      {/if}

      <footer class="home-footer">
        <div class="footer-inner">
          <div class="footer-brand">
            <img
              src={logoFailed ? appHref('/school-icon.svg') : safeLogoSrc}
              alt=""
              class="footer-logo"
              onerror={() => (logoFailed = true)}
            />
            <div>
              <strong>{activeTenant.schoolName || SCHOOL_INFO.name}</strong>
              <small>
                <span>{brandLabel}</span> · <span><MapPin size={11} /> {activeTenant.city || 'Hanamkonda'}</span> · <span>{activeTenant.academicYear || SCHOOL_INFO.academicYear}</span>
              </small>
            </div>
          </div>

          <div class="footer-cols">
            <div class="footer-col">
              <span class="footer-title">{tr('Product', 'ఉత్పత్తి')}</span>
              {#if hp.showChapters}<a href="#chapters">{tr('Features', 'ఫీచర్లు')}</a>{/if}
              {#if hp.showModules}<a href="#modules">{tr('Modules', 'విభాగాలు')}</a>{/if}
              {#if !isSchoolSite}<a href={appHref('/demo')}>{tr('Sandbox', 'డెమో')}</a>{/if}
            </div>
            <div class="footer-col">
              <span class="footer-title">{tr('Workspaces', 'వర్క్‌స్పేస్‌లు')}</span>
              <a href={appHref('/overview')}>{tr('Dashboard', 'డ్యాష్‌బోర్డ్')}</a>
              <a href={appHref('/login')}>{tr('Sign in', 'లాగిన్')}</a>
              <a href={appHref('/telangana')}>{tr('Telangana Ops', 'తెలంగాణ సేవలు')}</a>
            </div>
            <div class="footer-col">
              <span class="footer-title">{tr('Enquiry & Contact', 'విచారణ & సంప్రదింపు')}</span>
              <a class="footer-text" href={`tel:${ENQUIRY_PHONE_RAW}`}><Phone size={11} /> {ENQUIRY_PHONE_DISPLAY}</a>
              <a class="footer-text" href={ENQUIRY_WHATSAPP_BASE} target="_blank" rel="noopener"><MessageSquare size={11} /> WhatsApp</a>
              <a class="footer-text" href={`mailto:${ENQUIRY_EMAIL}`}><Mail size={11} /> {ENQUIRY_EMAIL}</a>
            </div>
          </div>
        </div>
        <div class="footer-base">
          <span>{footerCopyrightDisplay}</span>
          <span class="footer-status"><i></i>{hp.footerStatusText}</span>
        </div>
      </footer>
    </section>
  </main>

  {#if hp.showChapters}
    <aside class="scroll-rail" class:visible={railVisible} aria-label="Chapters">
      {#each chapters as ch, i (ch.id)}
        <a
          href={`#chapter-${ch.id}`}
          class:active={activeChapter === i}
          aria-label={`Chapter ${ch.no}: ${ch.kicker}`}
          aria-current={activeChapter === i ? 'true' : undefined}
        >{ch.no}</a>
      {/each}
    </aside>
  {/if}
</div>

<style>
  .home {
    --home-spring: cubic-bezier(0.34, 1.32, 0.64, 1);
    min-height: 100dvh;
    background-color: var(--bg-stage);
    color: var(--ink-primary);
    overflow-x: clip;
  }

  .home-announcement {
    display: flex;
    align-items: center;
    justify-content: center;
    flex-wrap: wrap;
    gap: 0.5rem 0.875rem;
    padding: 0.45rem 1rem;
    background: linear-gradient(90deg, var(--bg-chalk-deep), var(--bg-chalk), var(--bg-chalk-deep));
    color: var(--ink-on-chalk);
    font-size: 0.78rem;
    font-weight: 500;
    letter-spacing: 0.01em;
    border-bottom: 1px solid rgba(255, 255, 255, 0.12);
    text-align: center;
  }

  .home-announcement a {
    color: var(--ink-on-chalk);
    font-weight: 600;
    text-decoration: underline;
    text-underline-offset: 2px;
    white-space: nowrap;
  }

  /* ------------------------------------------------------------------------
     MASTHEAD
     ------------------------------------------------------------------------ */
  .masthead {
    position: sticky;
    top: 0;
    z-index: 60;
    background-color: var(--bg-stage);
    border-bottom: 1px solid var(--border-subtle);
    box-shadow: var(--shadow-bar);
  }

  .masthead-inner {
    max-width: var(--home-max);
    height: 4rem;
    margin: 0 auto;
    padding: 0 clamp(1rem, 3vw, 2rem);
    display: flex;
    align-items: center;
    gap: 1.75rem;
  }

  .mast-brand {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    text-decoration: none;
    color: var(--ink-primary);
    flex-shrink: 0;
  }

  .mast-logo {
    width: 2.125rem;
    height: 2.125rem;
    border-radius: 3px;
  }

  .mast-brand-copy {
    display: flex;
    flex-direction: column;
    line-height: 1.1;
  }

  .mast-brand-copy strong {
    font-family: var(--font-display);
    font-size: 1.08rem;
    font-weight: 600;
    letter-spacing: -0.02em;
  }

  .mast-brand-copy small {
    font-family: var(--font-mono);
    font-size: 0.55rem;
    letter-spacing: 0.15em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .mast-nav {
    position: relative;
    display: flex;
    align-items: center;
    gap: 1.5rem;
    margin-left: 0.75rem;
  }

  .mast-nav-indicator {
    position: absolute;
    left: 0;
    top: 0;
    height: 2px;
    width: 0;
    border-radius: 2px;
    background-color: var(--accent-signal);
    opacity: 0;
    pointer-events: none;
    transition:
      transform 560ms var(--home-spring),
      width 560ms var(--home-spring),
      opacity 200ms var(--ease-os);
  }

  .mast-nav-indicator.on { opacity: 1; }

  .mast-nav a {
    position: relative;
    font-size: 0.82rem;
    font-weight: 500;
    color: var(--ink-secondary);
    text-decoration: none;
    padding: 0.25rem 0;
  }

  .mast-nav a::after {
    content: "";
    position: absolute;
    left: 0;
    right: 100%;
    bottom: 0;
    height: 0.0625rem;
    background-color: var(--accent-signal);
    transition: right 220ms var(--ease-os);
  }

  .mast-nav a:hover { color: var(--ink-primary); }
  .mast-nav a:hover::after { right: 0; }
  .mast-nav a[aria-current='location'] { color: var(--ink-primary); }

  .mast-actions {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-left: auto;
  }

  .mast-lang {
    display: inline-flex;
    align-items: center;
    gap: 0.125rem;
    padding: 0.125rem;
    border: 1px solid transparent;
    border-radius: var(--radius-control);
    overflow: hidden;
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
  }

  .mast-lang button {
    appearance: none;
    border: 0;
    background: transparent;
    padding: 0.25rem 0.45rem;
    border-radius: calc(var(--radius-control) - 4px);
    font-family: var(--font-mono);
    font-size: 0.64rem;
    font-weight: 600;
    color: var(--ink-muted);
    cursor: pointer;
    transition: background-color var(--dur-ui) var(--ease-os), color var(--dur-ui) var(--ease-os), box-shadow var(--dur-ui) var(--ease-os);
  }

  .mast-lang button.active {
    background-color: var(--accent-signal);
    color: var(--ink-on-accent);
    box-shadow: var(--shadow-raised-xs);
  }

  .mast-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2rem;
    height: 2rem;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-control);
    background: var(--bg-surface);
    color: var(--ink-secondary);
    cursor: pointer;
    box-shadow: var(--shadow-raised-xs);
    transition:
      color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os);
  }

  .mast-icon:hover {
    color: var(--ink-primary);
    border-color: var(--border-subtle);
    background-color: var(--bg-elevated);
    box-shadow: var(--shadow-raised-sm);
  }

  .mast-signin {
    padding: 0.375rem 0.375rem;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--ink-primary);
    text-decoration: none;
  }

  .mast-signin:hover { color: var(--accent-signal); }

  .mast-cta {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    height: 2.125rem;
    padding: 0 0.8125rem;
    border: 1px solid var(--accent-signal);
    border-radius: var(--radius-control);
    background-color: var(--accent-signal);
    color: var(--ink-on-accent);
    font-family: var(--font-sans);
    font-size: 0.78rem;
    font-weight: 600;
    text-decoration: none;
    white-space: nowrap;
    box-shadow: var(--shadow-raised-xs);
    transition:
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os);
  }

  .mast-cta:hover {
    background-color: var(--accent-signal-hover);
    border-color: var(--accent-signal-hover);
    color: var(--ink-on-accent);
    box-shadow: var(--shadow-raised-sm);
  }

  .scroll-progress {
    position: absolute;
    left: 0;
    right: 0;
    bottom: -0.0625rem;
    height: 0.125rem;
    overflow: hidden;
    pointer-events: none;
  }

  .scroll-progress i {
    display: block;
    width: 100%;
    height: 100%;
    background-color: var(--accent-signal);
    transform-origin: 0 50%;
    transition: transform 80ms linear;
  }

  /* ------------------------------------------------------------------------
     HERO
     ------------------------------------------------------------------------ */
  .hero {
    position: relative;
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: calc(100svh - 4rem);
    padding: clamp(2.25rem, 6vh, 4rem) 0 5.375rem;
    background-color: var(--bg-stage);
    overflow: hidden;
  }

  .hero-gridlines {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background-image:
      radial-gradient(ellipse 52% 58% at 14% 20%, var(--accent-wash), transparent 62%),
      radial-gradient(ellipse 46% 52% at 88% 78%, var(--accent-brass-wash), transparent 64%);
    opacity: 0.85;
  }

  .hero-inner {
    position: relative;
    z-index: 1;
    width: 100%;
    max-width: var(--home-max);
    margin: 0 auto;
    padding: 0 clamp(1rem, 3vw, 2rem);
    display: grid;
    grid-template-columns: minmax(0, 1.16fr) minmax(0, 0.84fr);
    align-items: center;
    gap: clamp(2rem, 5vw, 5rem);
  }

  .hero-copy {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1.25rem;
    min-width: 0;
  }

  .hero-kicker {
    display: inline-flex;
    align-items: center;
    gap: 0.625rem;
    font-family: var(--font-mono);
    font-size: 0.65rem;
    font-weight: 500;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--ink-secondary);
  }

  .hero-kicker-rule {
    width: 1.75rem;
    height: 0.0625rem;
    background-color: var(--accent-signal);
  }

  .hero-kicker-no {
    padding: 0.125rem 0.375rem;
    border: 1px solid var(--border-strong);
    border-radius: 2px;
    color: var(--ink-primary);
    font-size: 0.58rem;
  }

  .hero-title {
    margin: 0;
    display: flex;
    flex-direction: column;
    font-family: var(--font-display);
    font-size: clamp(2.85rem, 6.5vw, 5.7rem);
    font-weight: 500;
    line-height: 0.95;
    letter-spacing: -0.045em;
    color: var(--ink-primary);
    text-wrap: balance;
  }

  .hero-title > span { display: block; }

  .hero-title-em {
    padding-bottom: 0.08em;
  }

  .hero-title-em em {
    font-style: italic;
    font-weight: 600;
    color: var(--accent-signal);
    background-image: linear-gradient(transparent 82%, color-mix(in srgb, var(--accent-signal) 30%, transparent) 82%);
    background-repeat: no-repeat;
    background-size: 100% 100%;
    padding-right: 0.06em;
  }

  .hero-lede {
    margin: 0;
    max-width: 50ch;
    font-size: clamp(0.95rem, 1.15vw, 1.06rem);
    line-height: 1.62;
    color: var(--ink-secondary);
  }

  .hero-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.75rem 1.125rem;
    padding-top: 0.25rem;
  }

  .cta-solid {
    display: inline-flex;
    align-items: center;
    gap: 0.5625rem;
    height: 2.875rem;
    padding: 0 1.25rem;
    border: 1px solid var(--accent-signal);
    border-radius: var(--radius-control);
    background-color: var(--accent-signal);
    color: var(--ink-on-accent);
    font-family: var(--font-sans);
    font-size: 0.9rem;
    font-weight: 600;
    text-decoration: none;
    box-shadow: var(--shadow-raised-sm);
    transition:
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      color var(--dur-ui) var(--ease-os),
      transform var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os);
  }

  .cta-solid:hover {
    background-color: var(--accent-signal-hover);
    border-color: var(--accent-signal-hover);
    color: var(--ink-on-accent);
    transform: translateY(-1px);
    box-shadow: var(--shadow-raised);
  }

  .cta-solid:active {
    transform: translateY(0);
    box-shadow: var(--shadow-inset-sm);
  }

  .cta-text {
    display: inline-flex;
    align-items: center;
    gap: 0.4375rem;
    height: 2.875rem;
    padding: 0 0.25rem;
    color: var(--ink-primary);
    font-family: var(--font-sans);
    font-size: 0.88rem;
    font-weight: 600;
    text-decoration: none;
    border-bottom: 1px solid var(--ink-primary);
    border-radius: 0;
  }

  .cta-text:hover { color: var(--accent-signal); border-color: var(--accent-signal); }

  .hero-proof {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 1.125rem;
    padding-top: 0.5rem;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .hero-proof span { display: inline-flex; align-items: center; gap: 0.375rem; }

  .proof-dot {
    width: 0.375rem;
    height: 0.375rem;
    border-radius: 50%;
    background-color: var(--status-ok);
    box-shadow: 0 0 0 0.1875rem var(--status-ok-wash);
  }

  /* TODAY'S EDITION CARD */
  .edition {
    position: relative;
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-overlay);
    padding: 1.375rem 1.375rem 1.125rem;
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-width: 0;
  }

  .edition.reveal {
    transition:
      opacity 720ms var(--ease-os),
      transform 720ms var(--ease-os),
      translate 280ms var(--home-spring),
      scale 140ms var(--ease-os),
      box-shadow 280ms var(--ease-os);
    transition-delay: 160ms;
  }

  .edition.reveal.in:hover {
    translate: 0 -3px;
    box-shadow: var(--shadow-overlay), 0 28px 56px -26px rgba(0, 0, 0, 0.3);
    transition-delay: 0ms;
  }

  .edition.reveal.in:active { scale: 0.985; }

  .edition-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 0.75rem;
    padding-bottom: 0.875rem;
    border-bottom: 1px solid var(--border-strong);
  }

  .edition-head-copy {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
  }

  .edition-kicker {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .edition-date {
    font-family: var(--font-display);
    font-size: 1.02rem;
    font-weight: 600;
    letter-spacing: -0.015em;
    color: var(--ink-primary);
  }

  .edition-live {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.1875rem 0.4375rem;
    border: 1px solid var(--border-strong);
    border-radius: 2px;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    color: var(--ink-primary);
  }

  .edition-live i {
    width: 0.375rem;
    height: 0.375rem;
    border-radius: 50%;
    background-color: var(--accent-signal);
    animation: pulseDot 1.8s ease-in-out infinite;
  }

  @keyframes pulseDot {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.35; }
  }

  .edition-lead {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }

  .edition-lead-label {
    font-family: var(--font-mono);
    font-size: 0.6rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .edition-lead-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .edition-pct {
    font-family: var(--font-sans);
    font-variant-numeric: tabular-nums lining-nums;
    font-size: clamp(2.5rem, 4vw, 3.2rem);
    font-weight: 700;
    line-height: 1;
    letter-spacing: -0.04em;
    color: var(--ink-primary);
  }

  .edition-pct small {
    font-size: 0.42em;
    font-weight: 500;
    color: var(--accent-signal);
    margin-left: 0.0625rem;
  }

  .edition-lead-sub {
    display: flex;
    flex-direction: column;
    text-align: right;
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--ink-secondary);
    line-height: 1.35;
  }

  .edition-lead-sub small {
    color: var(--ink-muted);
    font-size: 0.58rem;
    text-transform: uppercase;
    letter-spacing: 0.08em;
  }

  .edition-scale {
    height: 0.3125rem;
    background-color: var(--bg-subtle);
    border-radius: 1px;
    overflow: hidden;
    margin-top: 0.25rem;
  }

  .edition-scale i {
    display: block;
    height: 100%;
    background-color: var(--accent-signal);
    transition: width 500ms var(--ease-os);
  }

  .edition-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    border-top: 1px solid var(--border-subtle);
    border-left: 1px solid var(--border-subtle);
  }

  .edition-grid > div {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    padding: 0.625rem 0.75rem;
    border-right: 1px solid var(--border-subtle);
    border-bottom: 1px solid var(--border-subtle);
    min-width: 0;
  }

  .edition-grid span {
    font-size: 0.66rem;
    font-weight: 500;
    color: var(--ink-muted);
  }

  .edition-grid strong {
    font-family: var(--font-mono);
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--ink-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .edition-notice {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    padding-top: 0.125rem;
  }

  .edition-notice-tag {
    flex-shrink: 0;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    color: var(--accent-signal);
  }

  .edition-notice p {
    margin: 0;
    font-family: var(--font-display);
    font-size: 0.88rem;
    font-weight: 500;
    line-height: 1.35;
    color: var(--ink-primary);
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }

  .edition-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--border-subtle);
    font-family: var(--font-mono);
    font-size: 0.57rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .edition-foot span { display: inline-flex; align-items: center; gap: 0.3125rem; }

  .hero-scrollcue {
    position: absolute;
    left: 50%;
    bottom: 1.375rem;
    transform: translateX(-50%);
    display: flex;
    align-items: center;
    gap: 0.5625rem;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--ink-muted);
    white-space: nowrap;
  }

  .scrollcue-line {
    width: 2.125rem;
    height: 0.0625rem;
    background-color: var(--ink-muted);
    animation: cueGrow 2.2s ease-in-out infinite;
    transform-origin: left center;
  }

  @keyframes cueGrow {
    0%, 100% { transform: scaleX(0.4); opacity: 0.5; }
    50% { transform: scaleX(1); opacity: 1; }
  }

  /* ------------------------------------------------------------------------
     TICKER
     ------------------------------------------------------------------------ */
  .ticker {
    overflow: hidden;
    background-color: var(--bg-chalk);
    color: var(--ink-on-chalk);
    border-top: 1px solid var(--bg-chalk);
    border-bottom: 1px solid var(--bg-chalk);
    padding: 0.8125rem 0;
  }

  .ticker-track {
    display: flex;
    width: max-content;
    animation: tickerScroll 34s linear infinite;
  }

  .ticker-group {
    display: flex;
    align-items: center;
    flex-shrink: 0;
  }

  .ticker-item {
    display: inline-flex;
    align-items: center;
    gap: 1.375rem;
    padding-right: 1.375rem;
    font-family: var(--font-mono);
    font-size: 0.68rem;
    font-weight: 500;
    letter-spacing: 0.13em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .ticker-item i {
    font-style: normal;
    color: var(--sidebar-accent);
    font-size: 0.72rem;
  }

  @keyframes tickerScroll {
    from { transform: translateX(0); }
    to { transform: translateX(-50%); }
  }

  /* ------------------------------------------------------------------------
     SHARED SECTION TYPOGRAPHY
     ------------------------------------------------------------------------ */
  .section-shell {
    max-width: var(--home-max);
    margin: 0 auto;
    padding: 0 clamp(1rem, 3vw, 2rem);
  }

  .section-kicker {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    margin-bottom: 0.875rem;
    font-family: var(--font-mono);
    font-size: 0.63rem;
    font-weight: 500;
    letter-spacing: 0.14em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .section-kicker::before {
    content: "";
    width: 1.375rem;
    height: 0.0625rem;
    background-color: var(--accent-signal);
  }

  .section-big {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(2.3rem, 4.8vw, 4.1rem);
    font-weight: 500;
    line-height: 0.98;
    letter-spacing: -0.04em;
    color: var(--ink-primary);
  }

  .section-big em {
    font-style: italic;
    font-weight: 600;
    color: var(--accent-signal);
  }

  /* ------------------------------------------------------------------------
     CHAPTERS
     ------------------------------------------------------------------------ */
  .chapters {
    background-color: var(--bg-stage);
    padding-top: clamp(4.5rem, 10vw, 8rem);
  }

  .chapters-intro {
    max-width: var(--home-max);
    margin: 0 auto;
    padding: 0 clamp(1rem, 3vw, 2rem) clamp(3rem, 6vw, 5rem);
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
    align-items: end;
    gap: 2rem;
  }

  .chapters-intro-copy {
    margin: 0;
    max-width: 42ch;
    justify-self: end;
    font-size: 0.96rem;
    line-height: 1.65;
    color: var(--ink-secondary);
  }

  .chapter {
    border-top: 1px solid var(--border-strong);
    background-color: var(--bg-stage);
  }

  .chapter.alt {
    background-color: color-mix(in srgb, var(--bg-surface) 55%, var(--bg-stage));
  }

  .chapter-inner {
    max-width: var(--home-max);
    margin: 0 auto;
    padding: clamp(2.75rem, 6vw, 4.75rem) clamp(1rem, 3vw, 2rem);
    display: grid;
    grid-template-columns: minmax(0, 1.04fr) minmax(0, 0.96fr);
    gap: clamp(2rem, 6vw, 5.5rem);
    align-items: start;
  }

  .chapter-sticky {
    position: sticky;
    top: 5.75rem;
    display: flex;
    flex-direction: column;
    gap: 1.375rem;
    min-width: 0;
  }

  .chapter-head {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }

  .chapter-meta {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }

  .chapter-no {
    font-family: var(--font-sans);
    font-variant-numeric: tabular-nums lining-nums;
    font-size: 0.95rem;
    font-weight: 700;
    color: var(--accent-signal);
    letter-spacing: 0.02em;
  }

  .chapter-kicker {
    font-family: var(--font-mono);
    font-size: 0.63rem;
    font-weight: 600;
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .chapter-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.85rem, 3.3vw, 2.85rem);
    font-weight: 500;
    line-height: 1.03;
    letter-spacing: -0.035em;
    color: var(--ink-primary);
    text-wrap: balance;
  }

  .chapter-blurb {
    margin: 0;
    max-width: 46ch;
    font-size: 0.9rem;
    line-height: 1.55;
    color: var(--ink-secondary);
  }

  /* ARTIFACT MOCK */
  .artifact {
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-card);
    overflow: hidden;
  }

  .artifact-bar {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.5625rem 0.8125rem;
    background-color: var(--bg-subtle);
    border-bottom: 1px solid var(--border-subtle);
  }

  .artifact-dots {
    display: inline-flex;
    gap: 0.25rem;
  }

  .artifact-dots i {
    width: 0.375rem;
    height: 0.375rem;
    border-radius: 50%;
    background-color: var(--border-strong);
    opacity: 0.4;
  }

  .artifact-dots i:first-child { background-color: var(--accent-signal); opacity: 1; }

  .artifact-label {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--ink-secondary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .artifact-live {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    font-family: var(--font-mono);
    font-size: 0.54rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    color: var(--ink-muted);
  }

  .artifact-live i {
    width: 0.3125rem;
    height: 0.3125rem;
    border-radius: 50%;
    background-color: var(--status-ok);
  }

  .artifact-body {
    min-height: 16.875rem;
    padding: 1.375rem;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 1rem;
  }

  .artifact-foot {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.625rem 0.875rem;
    border-top: 1px solid var(--border-subtle);
    background-color: color-mix(in srgb, var(--bg-subtle) 45%, var(--bg-surface));
    font-family: var(--font-sans);
    font-size: 0.74rem;
    font-weight: 500;
    color: var(--ink-secondary);
  }

  .artifact-foot .mono {
    color: var(--accent-signal);
    font-size: 0.64rem;
    font-weight: 600;
  }

  /* Shared artifact bits */
  .viz-kicker {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .viz-split {
    display: grid;
    grid-template-columns: minmax(0, 0.95fr) minmax(0, 1.05fr);
    gap: 1.125rem;
    align-items: center;
  }

  .viz-big {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }

  .viz-num {
    font-family: var(--font-sans);
    font-variant-numeric: tabular-nums lining-nums;
    font-size: clamp(2.6rem, 5vw, 3.4rem);
    font-weight: 700;
    line-height: 1;
    letter-spacing: -0.04em;
    color: var(--ink-primary);
  }

  .viz-num small {
    font-size: 0.44em;
    color: var(--accent-signal);
    font-weight: 600;
  }

  .viz-money {
    font-family: var(--font-sans);
    font-variant-numeric: tabular-nums lining-nums;
    font-size: clamp(1.5rem, 2.6vw, 2rem);
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.03em;
    color: var(--ink-primary);
    overflow-wrap: anywhere;
  }

  .viz-note {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: var(--ink-muted);
    line-height: 1.45;
  }

  .viz-register {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 0.375rem;
    padding: 0.75rem;
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-stage);
  }

  .reg-dot {
    height: 1.125rem;
    border-radius: 1px;
    background-color: var(--status-ok);
    opacity: 0.85;
  }

  .reg-dot.is-late { background-color: var(--status-warn); }
  .reg-dot.is-absent { background-color: var(--status-danger); opacity: 0.9; }

  .viz-meta-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .viz-bars {
    display: flex;
    flex-direction: column;
    gap: 0.6875rem;
  }

  .viz-bar-row {
    display: grid;
    grid-template-columns: 2.125rem minmax(0, 1fr) 2.625rem;
    align-items: center;
    gap: 0.625rem;
  }

  .viz-bar-label {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: var(--ink-secondary);
  }

  .viz-bar-track {
    height: 0.5625rem;
    background-color: var(--bg-subtle);
    border-radius: 1px;
    overflow: hidden;
  }

  .viz-bar-track i {
    display: block;
    height: 100%;
    background-color: var(--accent-signal);
    border-radius: 1px;
    transition: width 500ms var(--ease-os);
  }

  .viz-bar-row:nth-child(even) .viz-bar-track i { background-color: var(--accent-cobalt); }

  .viz-bar-val {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    font-weight: 600;
    color: var(--ink-primary);
    text-align: right;
  }

  .viz-message,
  .viz-receipt,
  .viz-brief {
    display: flex;
    flex-direction: column;
    gap: 0.5625rem;
    padding: 0.875rem;
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-stage);
  }

  .viz-message-head,
  .viz-receipt-top,
  .viz-brief-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
  }

  .viz-brief-head { justify-content: flex-start; }

  .viz-message-title {
    margin: 0.125rem 0 0;
    font-family: var(--font-display);
    font-size: 0.98rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .viz-message-body {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.55;
    color: var(--ink-secondary);
  }

  .viz-receipt-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding-top: 0.4375rem;
    border-top: 1px solid var(--border-subtle);
    font-size: 0.74rem;
    color: var(--ink-muted);
  }

  .viz-receipt-row strong {
    color: var(--ink-primary);
    font-weight: 600;
    font-size: 0.76rem;
    text-align: right;
    overflow-wrap: anywhere;
  }

  .ok { color: var(--status-ok) !important; }
  .warn { color: var(--status-warn) !important; }

  .viz-meter-stack {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
  }

  .viz-meter-label {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-family: var(--font-mono);
    font-size: 0.62rem;
    color: var(--ink-muted);
  }

  .viz-meter-label strong { color: var(--ink-primary); }

  .viz-receipt-top strong {
    display: block;
    font-size: 0.86rem;
    color: var(--ink-primary);
  }

  .viz-paid-stamp {
    padding: 0.25rem 0.5rem;
    border: 1.5px solid var(--status-ok);
    border-radius: 2px;
    color: var(--status-ok);
    font-family: var(--font-mono);
    font-size: 0.6rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    transform: rotate(-3deg);
    white-space: nowrap;
  }

  .viz-export {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .viz-file-row {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.625rem 0.75rem;
    border: 1px solid var(--border-subtle);
    border-radius: 2px;
    background-color: var(--bg-stage);
  }

  .viz-file-ico {
    width: 2.25rem;
    height: 2.25rem;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-strong);
    border-radius: 2px;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    font-weight: 600;
    color: var(--ink-primary);
    background-color: var(--bg-surface);
  }

  .viz-file-row > div {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }

  .viz-file-row strong {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .viz-file-row small {
    font-family: var(--font-mono);
    font-size: 0.6rem;
    color: var(--ink-muted);
  }

  .viz-periods {
    display: flex;
    flex-direction: column;
  }

  .viz-period {
    display: grid;
    grid-template-columns: 4.625rem minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.625rem;
    padding: 0.625rem 0.625rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .viz-period:first-child { border-top: 1px solid var(--border-subtle); }

  .viz-period.is-now {
    background-color: color-mix(in srgb, var(--accent-signal) 7%, transparent);
    border-left: 2px solid var(--accent-signal);
    padding-left: 0.5rem;
  }

  .viz-period-time {
    font-family: var(--font-mono);
    font-size: 0.63rem;
    color: var(--ink-muted);
  }

  .viz-period-main {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.0625rem;
  }

  .viz-period-main strong {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--ink-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .viz-period-main small {
    font-family: var(--font-mono);
    font-size: 0.6rem;
    color: var(--ink-muted);
  }

  .viz-now {
    padding: 0.125rem 0.3125rem;
    border-radius: 2px;
    background-color: var(--accent-signal);
    color: var(--ink-on-accent);
    font-family: var(--font-mono);
    font-size: 0.52rem;
    font-weight: 600;
    letter-spacing: 0.08em;
  }

  .viz-marks {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }

  .viz-marks-head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 4.5rem 1.875rem 2.375rem;
    gap: 0.5rem;
    font-family: var(--font-mono);
    font-size: 0.56rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .viz-marks-head span:last-child { text-align: right; }

  .viz-marks-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 4.5rem 1.875rem 2.375rem;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.76rem;
    color: var(--ink-primary);
  }

  .viz-marks-row > span:first-child {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 500;
  }

  .viz-mark-bar {
    height: 0.4375rem;
    background-color: var(--bg-subtle);
    border-radius: 1px;
    overflow: hidden;
  }

  .viz-mark-bar i {
    display: block;
    height: 100%;
    background-color: var(--accent-cobalt);
  }

  .viz-homework {
    display: flex;
    flex-direction: column;
    gap: 0.5625rem;
  }

  .viz-hw-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    margin-bottom: 0.125rem;
  }

  .viz-hw-summary strong {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--ink-primary);
  }

  .viz-hw-row {
    display: flex;
    align-items: center;
    gap: 0.625rem;
    padding: 0.625rem 0.6875rem;
    border: 1px solid var(--border-subtle);
    border-radius: 2px;
    background-color: var(--bg-stage);
  }

  .viz-hw-row > div {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.0625rem;
  }

  .viz-hw-row strong {
    font-size: 0.77rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .viz-hw-row small {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    color: var(--ink-muted);
  }

  .viz-check {
    width: 1.25rem;
    height: 1.25rem;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-strong);
    border-radius: 2px;
    color: transparent;
  }

  .viz-check.done {
    background-color: var(--status-ok);
    border-color: var(--status-ok);
    color: #FFFFFF;
  }

  .viz-notices {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .viz-notice {
    display: flex;
    align-items: center;
    gap: 0.6875rem;
    padding: 0.625rem 0.6875rem;
    border: 1px solid var(--border-subtle);
    border-radius: 2px;
    background-color: var(--bg-stage);
  }

  .viz-notice-no {
    font-family: var(--font-display);
    font-size: 0.94rem;
    font-weight: 600;
    color: var(--accent-signal);
    flex-shrink: 0;
  }

  .viz-notice-main {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.0625rem;
  }

  .viz-notice-main strong {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--ink-primary);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .viz-notice-main small {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    color: var(--ink-muted);
  }

  .ai-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    padding: 0.1875rem 0.4375rem;
    border: 1px solid color-mix(in srgb, var(--accent-brass) 45%, transparent);
    border-radius: 2px;
    background-color: var(--accent-brass-wash);
    color: var(--accent-brass);
    font-family: var(--font-mono);
    font-size: 0.56rem;
    font-weight: 600;
    letter-spacing: 0.08em;
  }

  .viz-brief p {
    margin: 0.125rem 0 0;
    font-size: 0.82rem;
    line-height: 1.62;
    color: var(--ink-secondary);
  }

  .viz-brief p strong { color: var(--ink-primary); font-weight: 600; }

  .viz-brief-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--border-subtle);
    font-family: var(--font-mono);
    font-size: 0.58rem;
    color: var(--ink-muted);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }

  .viz-shield {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 1.125rem;
    align-items: center;
  }

  .viz-shield-stamp {
    width: 6.75rem;
    height: 6.75rem;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.125rem;
    border: 1.5px solid var(--ink-primary);
    border-radius: 50%;
    transform: rotate(-8deg);
    color: var(--ink-primary);
    font-family: var(--font-mono);
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.08em;
  }

  .viz-shield-stamp small { font-size: 0.5rem; color: var(--ink-muted); }

  .viz-mask-list {
    display: flex;
    flex-direction: column;
  }

  .viz-mask-list > div {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.625rem;
    padding: 0.4375rem 0;
    border-bottom: 1px solid var(--border-subtle);
    font-size: 0.7rem;
    color: var(--ink-muted);
  }

  .viz-mask-list > div:last-child { border-bottom: 0; }

  .viz-mask-list code {
    font-family: var(--font-mono);
    font-size: 0.64rem;
    color: var(--ink-secondary);
  }

  .viz-mask-list strong { font-size: 0.68rem; font-weight: 600; }

  /* STEPS */
  .chapter-steps {
    display: flex;
    flex-direction: column;
    gap: clamp(1rem, 3vh, 2rem);
    padding: 4vh 0 14vh;
  }

  .step-block {
    min-height: 13.125rem;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.5625rem;
    padding: 1.5rem 0 1.5rem 1.625rem;
    border-left: 2px solid var(--border-subtle);
    opacity: 0.36;
    transform: translateY(8px);
    transition:
      opacity 360ms var(--ease-os),
      transform 360ms var(--ease-os),
      border-color 360ms var(--ease-os);
  }

  .step-block.active {
    opacity: 1;
    transform: none;
    border-left-color: var(--accent-signal);
  }

  .step-no {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    font-weight: 600;
    letter-spacing: 0.12em;
    color: var(--ink-muted);
  }

  .step-block.active .step-no { color: var(--accent-signal); }

  .step-block h3 {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.3rem, 2.1vw, 1.72rem);
    font-weight: 600;
    line-height: 1.12;
    letter-spacing: -0.025em;
    color: var(--ink-primary);
  }

  .step-block p {
    margin: 0;
    max-width: 46ch;
    font-size: 0.92rem;
    line-height: 1.65;
    color: var(--ink-secondary);
  }

  /* ------------------------------------------------------------------------
     MODULES
     ------------------------------------------------------------------------ */
  .modules-section {
    padding: clamp(4.5rem, 9vw, 7.5rem) 0 clamp(4rem, 8vw, 6.5rem);
    background-color: var(--bg-stage);
    border-top: 1px solid var(--border-strong);
  }

  .modules-head {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
    align-items: end;
    gap: 2rem;
    margin-bottom: clamp(2rem, 4vw, 3.25rem);
  }

  .modules-lede {
    margin: 0;
    max-width: 44ch;
    justify-self: end;
    font-size: 0.94rem;
    line-height: 1.65;
    color: var(--ink-secondary);
  }

  .module-index {
    border-bottom: 1px solid var(--border-strong);
  }

  .module-row {
    display: grid;
    grid-template-columns: 2.75rem 2.75rem minmax(0, 1fr) 11.875rem 2.25rem;
    align-items: center;
    gap: 1.125rem;
    padding: 1.125rem 0.875rem;
    border-top: 1px solid var(--border-strong);
    color: var(--ink-primary);
    text-decoration: none;
  }

  .module-row.reveal {
    transition:
      opacity 720ms var(--ease-os),
      transform 720ms var(--ease-os),
      translate 260ms var(--home-spring),
      scale 140ms var(--ease-os),
      background-color 200ms var(--ease-os),
      color 200ms var(--ease-os),
      padding 200ms var(--ease-os);
    transition-delay: var(--stagger, 0ms);
  }

  .module-row.reveal.in:hover {
    translate: 4px 0;
    transition-delay: 0ms;
  }

  .module-row.reveal.in:active { scale: 0.985; }

  .module-row:hover {
    background-color: var(--ink-primary);
    color: var(--bg-stage);
    padding-left: 1.375rem;
    padding-right: 1.375rem;
  }

  .module-no {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    font-weight: 500;
    letter-spacing: 0.08em;
    color: var(--ink-muted);
  }

  .module-row:hover .module-no { color: var(--sidebar-accent); }

  .module-ico {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 2.25rem;
    height: 2.25rem;
    border: 1px solid var(--border-subtle);
    border-radius: 2px;
    color: var(--ink-primary);
    transition: border-color 200ms var(--ease-os), color 200ms var(--ease-os);
  }

  .module-row:hover .module-ico {
    border-color: rgba(246, 240, 228, 0.28);
    color: var(--sidebar-accent);
  }

  .module-main {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
  }

  .module-main strong {
    font-family: var(--font-display);
    font-size: clamp(1.2rem, 1.9vw, 1.55rem);
    font-weight: 600;
    letter-spacing: -0.02em;
    line-height: 1.15;
  }

  .module-main small {
    font-size: 0.8rem;
    color: var(--ink-muted);
    line-height: 1.4;
  }

  .module-row:hover .module-main small {
    color: color-mix(in srgb, var(--bg-stage) 72%, transparent);
  }

  .module-te {
    font-family: var(--font-sans);
    font-size: 0.82rem;
    color: var(--ink-muted);
    text-align: right;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .module-row:hover .module-te { color: color-mix(in srgb, var(--bg-stage) 70%, transparent); }

  .module-arrow {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    justify-self: end;
    color: var(--ink-secondary);
    transition: transform 200ms var(--ease-os), color 200ms var(--ease-os);
  }

  .module-row:hover .module-arrow {
    color: var(--sidebar-accent);
    transform: translate(3px, -3px);
  }

  /* ------------------------------------------------------------------------
     LIVE LEDGER BAND
     ------------------------------------------------------------------------ */
  .live-band {
    background-color: var(--bg-chalk);
    color: var(--ink-on-chalk);
    padding: clamp(4rem, 8vw, 6.25rem) 0;
    position: relative;
    overflow: hidden;
  }

  .live-band::before {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    background-image:
      radial-gradient(ellipse 44% 62% at 88% 0%, color-mix(in srgb, var(--accent-cobalt) 24%, transparent), transparent 62%),
      radial-gradient(ellipse 36% 50% at 4% 100%, color-mix(in srgb, var(--accent-brass) 14%, transparent), transparent 60%);
  }

  .live-band .section-shell {
    position: relative;
    z-index: 1;
  }

  .live-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1.25rem;
    flex-wrap: wrap;
    padding-bottom: 1.625rem;
    border-bottom: 1px solid rgba(246, 240, 228, 0.22);
  }

  .live-kicker {
    display: block;
    margin-bottom: 0.75rem;
    font-family: var(--font-mono);
    font-size: 0.63rem;
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: var(--ink-on-chalk-muted);
  }

  .live-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(2.2rem, 4.2vw, 3.6rem);
    font-weight: 500;
    line-height: 1;
    letter-spacing: -0.04em;
    color: var(--ink-on-chalk);
  }

  .live-title em {
    font-style: italic;
    color: var(--sidebar-accent);
  }

  .live-cta {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    height: 2.625rem;
    padding: 0 1rem;
    border: 1px solid rgba(246, 240, 228, 0.36);
    border-radius: var(--radius-control);
    color: var(--ink-on-chalk);
    font-size: 0.82rem;
    font-weight: 600;
    text-decoration: none;
    transition:
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      color var(--dur-ui) var(--ease-os);
  }

  .live-cta:hover {
    background-color: var(--sidebar-accent);
    border-color: var(--sidebar-accent);
    color: #1B1204;
  }

  .live-grid {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    border-left: 1px solid rgba(246, 240, 228, 0.14);
  }

  .live-cell {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 1.5rem 1.125rem;
    border-right: 1px solid rgba(246, 240, 228, 0.14);
    min-width: 0;
  }

  .live-cell span {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-on-chalk-muted);
    line-height: 1.35;
  }

  .live-cell strong {
    font-family: var(--font-sans);
    font-variant-numeric: tabular-nums lining-nums;
    font-size: clamp(1.25rem, 2vw, 1.8rem);
    font-weight: 700;
    line-height: 1.08;
    letter-spacing: -0.025em;
    color: var(--ink-on-chalk);
    overflow-wrap: anywhere;
  }

  .live-cell strong small {
    font-family: var(--font-mono);
    font-size: 0.52rem;
    color: var(--sidebar-accent);
    letter-spacing: 0;
  }

  .live-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    padding-top: 1.25rem;
    font-family: var(--font-mono);
    font-size: 0.59rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--ink-on-chalk-muted);
  }

  .live-foot span { display: inline-flex; align-items: center; gap: 0.375rem; }

  /* ------------------------------------------------------------------------
     CLOSING & FOOTER
     ------------------------------------------------------------------------ */
  .closing {
    background-color: var(--bg-stage);
  }

  .closing-inner {
    max-width: var(--home-max);
    margin: 0 auto;
    padding: clamp(4.5rem, 9vw, 7.5rem) clamp(1rem, 3vw, 2rem) clamp(3.5rem, 7vw, 5.5rem);
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.875rem;
  }

  .closing-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(2.5rem, 5.8vw, 4.9rem);
    font-weight: 500;
    line-height: 0.98;
    letter-spacing: -0.043em;
    color: var(--ink-primary);
  }

  .closing-title em {
    font-style: italic;
    font-weight: 600;
    color: var(--accent-signal);
  }

  .closing-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.75rem 1.125rem;
    padding-top: 0.75rem;
  }

  .closing-note {
    margin: 0.5rem 0 0;
    max-width: 54ch;
    font-size: 0.9rem;
    line-height: 1.6;
    color: var(--ink-secondary);
  }

  .home-footer {
    border-top: 1px solid var(--border-strong);
    background-color: var(--bg-surface);
  }

  .footer-inner {
    max-width: var(--home-max);
    margin: 0 auto;
    padding: 2.375rem clamp(1rem, 3vw, 2rem) 1.875rem;
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.25fr);
    gap: 2rem;
  }

  .footer-brand {
    display: flex;
    align-items: flex-start;
    gap: 0.6875rem;
  }

  .footer-logo {
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 3px;
    flex-shrink: 0;
  }

  .footer-brand > div {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }

  .footer-brand strong {
    font-family: var(--font-display);
    font-size: 1.02rem;
    font-weight: 600;
    letter-spacing: -0.015em;
    color: var(--ink-primary);
  }

  .footer-brand small {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.375rem;
    font-family: var(--font-mono);
    font-size: 0.59rem;
    color: var(--ink-muted);
    line-height: 1.5;
  }

  .footer-brand small span { display: inline-flex; align-items: center; gap: 0.1875rem; }

  .footer-cols {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.25rem;
  }

  .footer-col {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.375rem;
    min-width: 0;
  }

  .footer-title {
    margin-bottom: 0.25rem;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    font-weight: 600;
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .footer-col a {
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--ink-secondary);
    text-decoration: none;
  }

  .footer-col a:hover { color: var(--accent-signal); }

  .footer-text {
    display: inline-flex;
    align-items: center;
    gap: 0.3125rem;
    font-size: 0.76rem;
    color: var(--ink-secondary);
    overflow-wrap: anywhere;
  }

  .footer-base {
    max-width: var(--home-max);
    margin: 0 auto;
    padding: 0.875rem clamp(1rem, 3vw, 2rem) 1.125rem;
    border-top: 1px solid var(--border-subtle);
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
    font-family: var(--font-mono);
    font-size: 0.58rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--ink-muted);
  }

  .footer-status {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
  }

  .footer-status i {
    width: 0.375rem;
    height: 0.375rem;
    border-radius: 50%;
    background-color: var(--status-ok);
  }

  /* ------------------------------------------------------------------------
     SCROLL RAIL
     ------------------------------------------------------------------------ */
  .scroll-rail {
    position: fixed;
    right: 0.875rem;
    top: 50%;
    transform: translateY(-50%) translateX(8px);
    z-index: 50;
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    opacity: 0;
    pointer-events: none;
    transition:
      opacity 260ms var(--ease-os),
      transform 260ms var(--ease-os);
  }

  .scroll-rail.visible {
    opacity: 1;
    pointer-events: auto;
    transform: translateY(-50%);
  }

  .scroll-rail a {
    width: 1.875rem;
    height: 1.875rem;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--border-subtle);
    border-radius: 2px;
    background-color: var(--bg-surface);
    color: var(--ink-muted);
    font-family: var(--font-mono);
    font-size: 0.56rem;
    font-weight: 600;
    text-decoration: none;
    transition:
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      color var(--dur-ui) var(--ease-os);
  }

  .scroll-rail a:hover {
    border-color: var(--border-strong);
    color: var(--ink-primary);
  }

  .scroll-rail a.active {
    background-color: var(--ink-primary);
    border-color: var(--ink-primary);
    color: var(--bg-stage);
  }

  /* ------------------------------------------------------------------------
     SCROLL REVEAL
     ------------------------------------------------------------------------ */
  .reveal {
    opacity: 0;
    transform: translateY(22px);
    transition:
      opacity 720ms var(--ease-os),
      transform 720ms var(--ease-os);
  }

  .reveal.in {
    opacity: 1;
    transform: none;
  }

  .reveal-d1 { transition-delay: 80ms; }
  .reveal-d2 { transition-delay: 160ms; }
  .reveal-d3 { transition-delay: 240ms; }
  .reveal-d4 { transition-delay: 320ms; }
  .reveal-d5 { transition-delay: 400ms; }

  /* ------------------------------------------------------------------------
     RESPONSIVE
     ------------------------------------------------------------------------ */
  @media (max-width: 1180px) {
    .scroll-rail { display: none; }

    .hero-inner {
      gap: 2.25rem;
    }

    .live-grid {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      border-bottom: 1px solid rgba(246, 240, 228, 0.14);
    }

    .live-cell:nth-child(n + 4) { border-top: 1px solid rgba(246, 240, 228, 0.14); }
  }

  @media (max-width: 980px) {
    .mast-nav { display: none; }

    .masthead-inner { gap: 0.875rem; }

    .hero {
      min-height: auto;
      padding: 2.75rem 0 4.875rem;
    }

    .hero-inner {
      grid-template-columns: minmax(0, 1fr);
      gap: 2.375rem;
    }

    .hero-copy { gap: 1rem; }

    .edition { max-width: 35rem; }

    .hero-scrollcue { display: none; }

    .chapters-intro,
    .modules-head {
      grid-template-columns: minmax(0, 1fr);
      gap: 1rem;
    }

    .chapters-intro-copy,
    .modules-lede {
      justify-self: start;
    }

    .chapter-inner {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.75rem;
      padding-top: 2.75rem;
      padding-bottom: 2.75rem;
    }

    .chapter-sticky {
      position: static;
      gap: 1.125rem;
    }

    .chapter-steps {
      padding: 0 0 1.5rem;
      gap: 0.5rem;
    }

    .step-block {
      min-height: 0;
      padding: 1.25rem 0 1.25rem 1.25rem;
      opacity: 0.55;
    }

    .step-block.active { opacity: 1; }

    .module-row {
      grid-template-columns: 2.125rem 2.5rem minmax(0, 1fr) 2rem;
      gap: 0.75rem;
      padding: 0.9375rem 0.5rem;
    }

    .module-te { display: none; }

    .footer-inner {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.625rem;
    }
  }

  @media (max-width: 680px) {
    .masthead-inner {
      height: 3.625rem;
      padding: 0 0.75rem;
      gap: 0.4375rem;
    }

    .mast-actions {
      gap: 0.3125rem;
      margin-left: auto;
    }

    .mast-logo { width: 1.875rem; height: 1.875rem; }

    .mast-brand-copy strong { font-size: 1rem; }

    .mast-brand-copy small { display: none; }

    .mast-lang {
      display: inline-flex;
      height: 1.875rem;
    }

    .mast-lang button {
      padding: 0 0.4375rem;
      font-size: 0.65rem;
    }

    .mast-signin {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 1.875rem;
      padding: 0 0.5rem;
      font-size: 0.72rem;
      white-space: nowrap;
    }

    .mast-cta {
      height: 1.875rem;
      padding: 0 0.5rem;
      font-size: 0.7rem;
    }

    .mast-cta span { display: none; }

    .hero { padding: 2.125rem 0 2.875rem; }

    .hero-title { font-size: clamp(2.55rem, 12.5vw, 3.5rem); }

    .hero-lede { font-size: 0.93rem; }

    .edition { padding: 1.125rem 1rem 0.9375rem; box-shadow: var(--shadow-card); }

    .edition-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }

    .edition-foot { flex-wrap: wrap; }

    .ticker { padding: 0.6875rem 0; }
    .ticker-item { font-size: 0.6rem; gap: 1rem; padding-right: 1rem; }

    .section-big { font-size: clamp(2.05rem, 9.5vw, 2.7rem); }

    .chapters { padding-top: 3.5rem; }

    .chapters-intro { padding-bottom: 2.25rem; }

    .chapter-title { font-size: clamp(1.65rem, 7.6vw, 2.1rem); }

    .artifact { box-shadow: var(--shadow-card); }

    .artifact-body { padding: 1rem; min-height: 15rem; }

    .viz-split { grid-template-columns: minmax(0, 1fr); gap: 0.875rem; }

    .viz-marks-head,
    .viz-marks-row { grid-template-columns: minmax(0, 1fr) 3.25rem 1.75rem 2.125rem; }

    .viz-shield { grid-template-columns: minmax(0, 1fr); gap: 0.875rem; }

    .viz-shield-stamp { width: 5.5rem; height: 5.5rem; }

    .modules-section { padding: 3.5rem 0 3.25rem; }

    .module-row {
      grid-template-columns: 1.625rem minmax(0, 1fr) 1.75rem;
      gap: 0.625rem;
      padding: 0.875rem 0.375rem;
    }

    .module-ico { display: none; }

    .module-main strong { font-size: 1.2rem; }

    .module-main small { font-size: 0.74rem; }

    .module-row:hover { padding-left: 0.75rem; padding-right: 0.75rem; }

    .live-band { padding: 3.25rem 0; }

    .live-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }

    .live-cell { padding: 1rem 0.75rem; }

    .live-head { padding-bottom: 1.25rem; }

    .live-cta { width: 100%; justify-content: center; }

    .closing-inner { padding-top: 3.5rem; padding-bottom: 3rem; }

    .closing-title { font-size: clamp(2.25rem, 10.5vw, 3rem); }

    .footer-cols { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.375rem 1rem; }

    .footer-base { flex-direction: column; align-items: flex-start; }
  }

  @media (prefers-reduced-motion: reduce) {
    .reveal {
      opacity: 1 !important;
      transform: none !important;
    }

    .ticker-track {
      animation: none;
    }

    .step-block {
      opacity: 1;
      transform: none;
    }

    .edition-live i,
    .scrollcue-line {
      animation: none;
    }
  }

  /* TRY A ROLE */
  .try-band {
    padding: clamp(3.25rem, 7vw, 5.5rem) 0;
    background-color: var(--bg-stage);
  }

  .try-shell {
    width: 100%;
    max-width: var(--home-max);
    margin: 0 auto;
    padding: 0 clamp(1rem, 3vw, 2rem);
    display: grid;
    grid-template-columns: minmax(0, 0.82fr) minmax(0, 1.18fr);
    gap: clamp(1.5rem, 4vw, 3.5rem);
    align-items: center;
  }

  .try-head {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.7rem;
    min-width: 0;
  }

  .try-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.9rem, 3.6vw, 2.7rem);
    font-weight: 500;
    line-height: 1.08;
    letter-spacing: -0.02em;
    color: var(--ink-primary);
  }

  .try-lede {
    margin: 0;
    max-width: 48ch;
    font-size: 0.92rem;
    line-height: 1.6;
    color: var(--ink-secondary);
  }

  .try-all {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    margin-top: 0.15rem;
    color: var(--accent-signal);
    font-size: 0.8rem;
    font-weight: 600;
    text-decoration: none;
  }

  .try-all:hover { color: var(--accent-signal-hover); }

  .try-panel {
    min-width: 0;
    padding: 1.1rem;
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-raised);
  }

  .try-roles {
    position: relative;
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-bottom: 0.9rem;
  }

  .try-thumb {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 0;
    border: 1px solid var(--accent-signal);
    border-radius: 999px;
    background-color: var(--accent-signal);
    box-shadow: var(--shadow-raised-xs);
    box-sizing: border-box;
    pointer-events: none;
    opacity: 0;
    transition:
      transform 560ms var(--home-spring),
      width 560ms var(--home-spring),
      height 560ms var(--home-spring),
      opacity 200ms var(--ease-os);
  }

  .try-thumb.on { opacity: 1; }

  .try-role {
    position: relative;
    z-index: 1;
    height: 2rem;
    padding: 0 0.8rem;
    border: 1px solid var(--border-subtle);
    border-radius: 999px;
    background-color: var(--bg-surface);
    color: var(--ink-secondary);
    font-family: var(--font-sans);
    font-size: 0.75rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: var(--shadow-raised-xs);
    transition:
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      color var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os);
  }

  .try-role:hover {
    background-color: var(--bg-elevated);
    color: var(--ink-primary);
    box-shadow: var(--shadow-raised-sm);
  }

  .try-role.active {
    background-color: transparent;
    border-color: transparent;
    color: var(--ink-on-accent);
    box-shadow: none;
  }

  .try-card {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(11rem, 0.82fr);
    gap: 1rem;
    align-items: center;
    padding: 1rem;
    background-color: var(--bg-subtle);
    border-radius: calc(var(--radius-panel) - 4px);
    box-shadow: var(--shadow-inset-sm);
  }

  .try-copy { min-width: 0; }

  .try-kicker {
    font-family: var(--font-mono);
    font-size: 0.56rem;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--accent-signal);
  }

  .try-copy h3 {
    margin: 0.2rem 0 0.3rem;
    font-family: var(--font-display);
    font-size: 1.2rem;
    font-weight: 600;
    line-height: 1.2;
    letter-spacing: -0.015em;
    color: var(--ink-primary);
  }

  .try-copy p {
    margin: 0;
    font-size: 0.8rem;
    line-height: 1.5;
    color: var(--ink-secondary);
  }

  .try-login {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
  }

  .try-cred {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.5rem;
    font-size: 0.68rem;
    color: var(--ink-muted);
  }

  .try-cred code {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--ink-primary);
    text-align: right;
    overflow-wrap: anywhere;
  }

  .try-launch {
    width: 100%;
    justify-content: center;
    margin-top: 0.25rem;
  }

  @media (max-width: 980px) {
    .try-shell {
      grid-template-columns: minmax(0, 1fr);
      gap: 1.5rem;
    }
    .try-head { max-width: 62ch; }
  }

  @media (max-width: 680px) {
    .try-card {
      grid-template-columns: minmax(0, 1fr);
      gap: 0.8rem;
    }
    .try-roles { gap: 0.32rem; }
    .try-role { height: 1.9rem; padding: 0 0.65rem; font-size: 0.72rem; }
    .try-panel { padding: 0.9rem; }
  }

  /* Everything Inside + Enquiry Split Section */
  .inside-band,
  .enquiry-band {
    padding: clamp(3.5rem, 6vw, 5.25rem) 0;
    border-top: 1px solid var(--border-subtle);
  }

  .inside-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 1.5rem;
    margin-bottom: 2rem;
  }

  .inside-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 1.125rem;
  }

  .inside-card {
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-card);
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
  }

  .inside-card.reveal {
    transition:
      opacity 720ms var(--ease-os),
      transform 720ms var(--ease-os),
      translate 280ms var(--home-spring),
      scale 140ms var(--ease-os),
      box-shadow 280ms var(--ease-os);
    transition-delay: var(--stagger, 0ms);
  }

  .inside-card.reveal.in:hover {
    translate: 0 -3px;
    box-shadow: var(--shadow-raised);
    transition-delay: 0ms;
  }

  .inside-card.reveal.in:active { scale: 0.985; }

  .inside-tag {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    font-weight: 600;
    letter-spacing: 0.14em;
    color: var(--accent-signal);
  }

  .inside-card h3 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.2rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .inside-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
  }

  .inside-list li {
    display: flex;
    align-items: flex-start;
    gap: 0.5625rem;
    font-size: 0.86rem;
    line-height: 1.45;
    color: var(--ink-secondary);
  }

  .inside-list li :global(svg) {
    color: var(--status-success);
    flex-shrink: 0;
    margin-top: 0.2rem;
  }

  .enquiry-grid {
    display: grid;
    grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    gap: clamp(1.5rem, 3.5vw, 3rem);
    align-items: start;
  }

  .enquiry-title {
    margin-bottom: 0.875rem;
  }

  .enquiry-info .modules-lede {
    justify-self: start;
  }

  .contact-cards {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
    margin-top: 1.5rem;
  }

  .contact-pill {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.875rem 1rem;
    border-radius: var(--radius-panel);
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    box-shadow: var(--shadow-raised-sm);
    text-decoration: none;
    color: var(--ink-primary);
    min-width: 0;
    transition: box-shadow var(--dur-ui) var(--ease-os), border-color var(--dur-ui) var(--ease-os);
  }

  .contact-pill:not(.static):hover {
    border-color: var(--accent-signal);
    box-shadow: var(--shadow-raised);
  }

  .contact-pill :global(svg) {
    flex-shrink: 0;
    color: var(--accent-signal);
  }

  .contact-pill.wa :global(svg) {
    color: var(--status-success);
  }

  .contact-pill > div {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
  }

  .contact-pill small {
    font-family: var(--font-mono);
    font-size: 0.58rem;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: var(--ink-muted);
  }

  .contact-pill strong {
    font-size: 0.84rem;
    font-weight: 600;
    color: var(--ink-primary);
    overflow-wrap: anywhere;
  }

  .enquiry-card {
    background-color: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-card);
    padding: 1.5rem;
  }

  .enquiry-form {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
  }

  .enquiry-form h3,
  .enquiry-done h3 {
    margin: 0 0 0.125rem;
    font-family: var(--font-display);
    font-size: 1.18rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .enquiry-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.625rem;
    margin-top: 0.25rem;
  }

  .enquiry-actions .btn-primary {
    flex: 1 1 10rem;
    justify-content: center;
  }

  .enquiry-done {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
  }

  .enquiry-done p {
    margin: 0;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--ink-secondary);
  }

  @media (max-width: 980px) {
    .inside-grid,
    .enquiry-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 680px) {
    .contact-cards {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .hero-inner-solo {
    grid-template-columns: minmax(0, 1fr);
    max-width: 56rem;
  }

  .hp-trap {
    position: absolute;
    left: -10000px;
    top: auto;
    width: 1px;
    height: 1px;
    overflow: hidden;
    opacity: 0;
    pointer-events: none;
  }

  .opt-tag {
    font-family: var(--font-mono);
    font-size: 0.62rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink-muted);
    font-weight: 500;
  }

  .enquiry-confirm-note {
    padding: 0.5rem 0.75rem;
    border-radius: var(--radius-control);
    background-color: var(--status-ok-wash);
    border: 1px solid var(--status-ok);
    color: var(--ink-primary);
    font-size: 0.82rem;
  }

  /* ── 2026 Showcase additions: Share button, Hero pillars & Role Impact ── */
  .cta-share {
    appearance: none;
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.625rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--border-strong);
    background-color: var(--bg-surface);
    color: var(--ink-secondary);
    font-family: var(--font-sans);
    font-size: 0.82rem;
    font-weight: 600;
    cursor: pointer;
    box-shadow: var(--shadow-raised-xs);
    transition: color var(--dur-ui) var(--ease-os), border-color var(--dur-ui) var(--ease-os), transform var(--dur-press) var(--ease-os);
  }

  .cta-share:hover {
    color: var(--ink-primary);
    border-color: var(--accent-signal);
    transform: translateY(-1px);
  }

  .hero-pillars {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 0.875rem;
    margin-top: 1.25rem;
    padding-top: 1rem;
    border-top: 1px solid var(--border-subtle);
  }

  .hero-pillars span {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--ink-secondary);
  }

  .hero-pillars span :global(svg) {
    color: var(--accent-signal);
    flex-shrink: 0;
  }

  .impact-band {
    padding: clamp(3.5rem, 7vw, 6rem) 0;
    background-color: var(--bg-stage);
    border-top: 1px solid var(--border-subtle);
    border-bottom: 1px solid var(--border-subtle);
  }

  .impact-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 1.25rem;
    margin-bottom: 1.75rem;
  }

  .impact-tabs-wrap {
    position: relative;
    margin-bottom: 1.5rem;
  }

  .impact-tabs-wrap::after {
    content: "";
    position: absolute;
    top: 0;
    right: 0;
    bottom: 0;
    width: 2rem;
    pointer-events: none;
    background: linear-gradient(270deg, var(--bg-stage) 15%, transparent);
  }

  .impact-tabs {
    position: relative;
    display: flex;
    gap: 0.5rem;
    overflow-x: auto;
    overscroll-behavior-x: contain;
    scroll-snap-type: x proximity;
    padding: 0.25rem 2rem 0.5rem 0.125rem;
    scrollbar-width: none;
  }

  .impact-tabs::-webkit-scrollbar { display: none; }

  .impact-thumb {
    position: absolute;
    left: 0;
    top: 0;
    z-index: 0;
    border: 1px solid var(--accent-signal);
    border-radius: 12px;
    background-color: var(--accent-wash);
    box-shadow: var(--shadow-raised-xs);
    box-sizing: border-box;
    pointer-events: none;
    opacity: 0;
    transition:
      transform 560ms var(--home-spring),
      width 560ms var(--home-spring),
      height 560ms var(--home-spring),
      top 560ms var(--home-spring),
      opacity 200ms var(--ease-os);
  }

  .impact-thumb.on { opacity: 1; }

  .impact-tab {
    position: relative;
    z-index: 1;
    flex: 0 0 auto;
    scroll-snap-align: start;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.125rem;
    padding: 0.625rem 0.95rem;
    border-radius: 12px;
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    color: var(--ink-secondary);
    cursor: pointer;
    box-shadow: var(--shadow-raised-xs);
    transition: border-color var(--dur-ui) var(--ease-os), color var(--dur-ui) var(--ease-os), background-color var(--dur-ui) var(--ease-os), transform var(--dur-press) var(--ease-os);
  }

  .impact-tab span {
    font-size: 0.84rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .impact-tab small {
    font-family: var(--font-mono);
    font-size: 0.65rem;
    color: var(--ink-muted);
    white-space: nowrap;
  }

  .impact-tab:hover {
    border-color: var(--border-strong);
    color: var(--ink-primary);
    transform: translateY(-1px);
  }

  .impact-tab.active {
    border-color: var(--accent-signal);
    background-color: transparent;
    box-shadow: none;
    color: var(--ink-primary);
  }

  .impact-tab.active small { color: var(--accent-signal); font-weight: 600; }

  .impact-showcase {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1.35fr);
    align-items: stretch;
    gap: 1rem;
    margin-bottom: 1.5rem;
  }

  .impact-col {
    border-radius: var(--radius-panel);
    padding: clamp(1.25rem, 2.5vw, 1.75rem);
    border: 1px solid var(--border-subtle);
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    transition:
      translate 280ms var(--home-spring),
      scale 140ms var(--ease-os),
      box-shadow 280ms var(--ease-os);
  }

  .impact-col:hover {
    translate: 0 -3px;
    box-shadow: var(--shadow-raised);
  }

  .impact-col:active { scale: 0.985; }

  .impact-before {
    background-color: var(--bg-subtle);
  }

  .impact-after {
    background-color: var(--bg-surface);
    border-color: color-mix(in srgb, var(--accent-signal) 38%, var(--border-subtle));
    box-shadow: var(--shadow-card);
  }

  .impact-badge {
    align-self: flex-start;
    padding: 0.25rem 0.6rem;
    border-radius: 999px;
    font-family: var(--font-mono);
    font-size: 0.65rem;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  .impact-badge.before {
    background-color: var(--bg-surface);
    color: var(--ink-muted);
    border: 1px solid var(--border-subtle);
  }

  .impact-badge.after {
    background-color: var(--accent-wash);
    color: var(--accent-signal);
    border: 1px solid color-mix(in srgb, var(--accent-signal) 30%, transparent);
  }

  .impact-col h3 {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(1.15rem, 2vw, 1.45rem);
    font-weight: 600;
    color: var(--ink-primary);
  }

  .impact-col p {
    margin: 0;
    font-size: 0.92rem;
    line-height: 1.58;
    color: var(--ink-secondary);
  }

  .impact-arrow-col {
    display: grid;
    place-items: center;
    color: var(--accent-signal);
    padding: 0 0.25rem;
  }

  .impact-points {
    list-style: none;
    margin: 0.25rem 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: 0.45rem 0.75rem;
  }

  .impact-points li {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.83rem;
    font-weight: 500;
    color: var(--ink-primary);
  }

  .impact-points li :global(svg) {
    color: var(--status-ok);
    flex-shrink: 0;
  }

  .impact-cta {
    align-self: flex-start;
    margin-top: 0.5rem;
  }

  .impact-overview-grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.75rem;
  }

  .impact-mini {
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.95rem 1.05rem;
    border-radius: 12px;
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    text-decoration: none;
    cursor: pointer;
    transition:
      border-color var(--dur-ui) var(--ease-os),
      background-color var(--dur-ui) var(--ease-os),
      translate 260ms var(--home-spring),
      scale 140ms var(--ease-os),
      box-shadow 260ms var(--ease-os);
  }

  .impact-overview-grid.in > .impact-mini {
    animation: impactMiniIn 560ms var(--ease-os) backwards;
    animation-delay: calc(var(--i, 0) * 70ms);
  }

  @keyframes impactMiniIn {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }

  .impact-mini-cta {
    background-color: var(--accent-wash);
    border-color: color-mix(in srgb, var(--accent-signal) 38%, var(--border-subtle));
  }

  .impact-mini-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    margin-top: auto;
    padding-top: 0.35rem;
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--accent-signal);
  }

  @media (max-width: 1080px) {
    .impact-overview-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 560px) {
    .impact-overview-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  .impact-mini:hover {
    border-color: var(--border-strong);
    translate: 0 -3px;
    box-shadow: var(--shadow-raised);
  }

  .impact-mini:active { scale: 0.985; }

  .impact-mini.active {
    border-color: var(--accent-signal);
    background-color: var(--accent-wash);
  }

  .impact-mini strong {
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .impact-mini-saved {
    font-family: var(--font-mono);
    font-size: 0.66rem;
    font-weight: 600;
    color: var(--accent-signal);
    letter-spacing: 0.03em;
  }

  .impact-mini small {
    font-size: 0.78rem;
    line-height: 1.45;
    color: var(--ink-secondary);
    display: -webkit-box;
    -webkit-line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  @media (max-width: 860px) {
    .impact-showcase {
      grid-template-columns: minmax(0, 1fr);
    }

    .impact-arrow-col {
      transform: rotate(90deg);
      padding: 0.125rem 0;
    }
  }

  #roles,
  #chapters,
  #modules,
  #deploy,
  #enquiry {
    scroll-margin-top: 4.25rem;
  }

  .impact-demo-bar {
    margin-top: 0.65rem;
    padding-top: 0.75rem;
    border-top: 1px solid var(--border-subtle);
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.65rem;
  }

  .impact-demo-creds {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem 0.65rem;
    font-size: 0.75rem;
    color: var(--ink-muted);
  }

  .impact-demo-creds code {
    padding: 0.14rem 0.4rem;
    border-radius: 6px;
    background-color: var(--bg-subtle);
    border: 1px solid var(--border-subtle);
    font-family: var(--font-mono);
    font-size: 0.72rem;
    color: var(--ink-primary);
  }

  .impact-demo-actions {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .impact-all-link {
    font-size: 0.78rem;
    font-weight: 600;
    color: var(--accent-signal);
    text-decoration: none;
  }

  .impact-all-link:hover { text-decoration: underline; }

  .deploy-band {
    padding: clamp(3.5rem, 6.5vw, 5.25rem) 0;
    background-color: var(--bg-chalk);
    color: var(--ink-on-chalk);
    border-top: 1px solid rgba(255, 255, 255, 0.08);
  }

  .deploy-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 1rem;
    margin-bottom: 2rem;
  }

  .deploy-badge {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.375rem 0.75rem;
    border-radius: 999px;
    background-color: rgba(255, 255, 255, 0.08);
    border: 1px solid rgba(255, 255, 255, 0.16);
    font-family: var(--font-mono);
    font-size: 0.68rem;
    font-weight: 600;
    color: var(--ink-on-chalk);
  }

  .deploy-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
  }

  .deploy-step {
    padding: 1.35rem;
    border-radius: 14px;
    background-color: rgba(255, 255, 255, 0.05);
    border: 1px solid rgba(255, 255, 255, 0.12);
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .deploy-num {
    font-family: var(--font-sans);
    font-variant-numeric: tabular-nums lining-nums;
    font-size: 1.5rem;
    font-weight: 700;
    color: var(--sidebar-accent);
    line-height: 1;
  }

  .deploy-step h3 {
    margin: 0;
    font-family: var(--font-display);
    font-size: 1.15rem;
    font-weight: 600;
    color: var(--ink-on-chalk);
  }

  .deploy-step p {
    margin: 0;
    font-size: 0.87rem;
    line-height: 1.55;
    color: rgba(255, 255, 255, 0.74);
  }

  @media (max-width: 860px) {
    .deploy-grid {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .impact-tab:hover,
    .cta-share:hover {
      transform: none;
    }

    .mast-nav-indicator,
    .impact-thumb,
    .try-thumb {
      transition: none;
    }

    .impact-overview-grid.in > .impact-mini {
      animation: none;
    }

    .impact-mini,
    .impact-col,
    .inside-card.reveal,
    .edition.reveal,
    .module-row.reveal {
      transition-delay: 0ms;
    }

    .impact-mini:hover,
    .impact-col:hover {
      translate: none;
    }

    .impact-mini:active,
    .impact-col:active,
    .inside-card.reveal.in:active,
    .edition.reveal.in:active,
    .module-row.reveal.in:active {
      scale: none;
    }

    .inside-card.reveal.in:hover,
    .edition.reveal.in:hover,
    .module-row.reveal.in:hover {
      translate: none;
      transition-delay: 0ms;
    }
  }
</style>
