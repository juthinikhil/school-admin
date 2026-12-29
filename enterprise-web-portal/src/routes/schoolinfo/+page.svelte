<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { downloadPdfDocument } from '#lib/pdf-export';
  import { IS_STATIC_DEMO, apiFetch, appHref, canAccess, getActiveTenantId, getToken, showToast, tr, whatsappShareUrl, type UserProfile } from '#lib/school.svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';

  let delayTarget = $state<any | null>(null);
  let delayBusy = $state(false);

  let routeOpen = $state(false);
  let editingRouteId = $state<number | null>(null);
  let routeForm = $state({ routeName: '', vehicleNo: '', driverName: '', driverPhone: '', stops: '', morningStatus: 'On Time' });
  let deleteRouteTarget = $state<any | null>(null);
  let deleteRouteBusy = $state(false);

  let deleteBookTarget = $state<any | null>(null);
  let deleteBookBusy = $state(false);

  function openAddRoute() {
    editingRouteId = null;
    routeForm = { routeName: '', vehicleNo: '', driverName: '', driverPhone: '', stops: '', morningStatus: 'On Time' };
    routeOpen = true;
  }

  function openEditRoute(r: any) {
    editingRouteId = r.id;
    routeForm = {
      routeName: r.routeName || '',
      vehicleNo: r.vehicleNo || '',
      driverName: r.driverName || '',
      driverPhone: r.driverPhone || '',
      stops: r.stops || '',
      morningStatus: r.morningStatus || 'On Time'
    };
    routeOpen = true;
  }

  async function saveRoute(e: Event) {
    e.preventDefault();
    try {
      if (editingRouteId !== null) {
        await apiFetch(`/api/attendance/transport/${editingRouteId}`, { method: 'PATCH', body: JSON.stringify(routeForm) });
        showToast(`Updated ${routeForm.routeName}`);
      } else {
        await apiFetch('/api/attendance/transport', { method: 'POST', body: JSON.stringify(routeForm) });
        showToast(`Added ${routeForm.routeName}`);
      }
      routeOpen = false;
      editingRouteId = null;
      loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Could not save bus route', true);
    }
  }

  async function confirmDeleteRoute() {
    const r = deleteRouteTarget;
    if (!r || deleteRouteBusy) return;
    deleteRouteBusy = true;
    try {
      await apiFetch(`/api/attendance/transport/${r.id}`, { method: 'DELETE' });
      deleteRouteTarget = null;
      showToast(`Deleted ${r.routeName}`);
      loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Delete failed', true);
    } finally {
      deleteRouteBusy = false;
    }
  }

  async function confirmDeleteBook() {
    const b = deleteBookTarget;
    if (!b || deleteBookBusy) return;
    deleteBookBusy = true;
    try {
      await apiFetch(`/api/comms/library/${b.id}`, { method: 'DELETE' });
      deleteBookTarget = null;
      showToast(`Deleted "${b.title}"`);
      loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Delete failed', true);
    } finally {
      deleteBookBusy = false;
    }
  }

  async function confirmBusDelay() {
    const r = delayTarget;
    if (!r || delayBusy) return;
    delayBusy = true;
    const msg = `${r.routeName} (${r.vehicleNo}) is running 15–20 min late today. Driver: ${r.driverName || 'Transport Desk'} ${r.driverPhone || ''}. / ${r.routeName} బస్సు ఈరోజు 15–20 నిమిషాలు ఆలస్యంగా వస్తుంది.`;
    try {
      await Promise.all([
        apiFetch(`/api/attendance/transport/${r.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ morningStatus: 'Delayed' })
        }),
        apiFetch('/api/notify/notifications/publish', {
          method: 'POST',
          body: JSON.stringify({
            title: `Bus Delay: ${r.routeName}`,
            message: msg,
            category: 'Transport',
            severity: 'warn',
            targetRole: 'All',
            linkHref: '/schoolinfo?tab=transport',
            channels: ['in_app', 'whatsapp', 'sms']
          })
        })
      ]);
      showToast(`Marked ${r.routeName} delayed & published alert`);
      delayTarget = null;
      loadAll();
    } catch (err: any) {
      showToast(err?.message || 'Could not publish bus delay alert', true);
    } finally {
      delayBusy = false;
    }
  }

  function exportCertificatePdf(c: any) {
    downloadPdfDocument({
      filename: `${(c.certType || 'Certificate').replace(/\s+/g, '-')}-${c.studentId || c.studentName || 'student'}`,
      title: `${c.certType || 'Official'} Certificate`,
      subtitle: 'Telangana State Recognised High School • Office of the Principal',
      metaPairs: [
        ['Student Name', c.studentName || '—'],
        ['Student ID', c.studentId || '—'],
        ['Class / Grade', c.classGrade || '—'],
        ['Certificate Type', c.certType || 'Bonafide'],
        ['Status', c.status || 'Issued'],
        ['Issued By', c.issuedBy || 'Principal Office']
      ],
      bodyLines: [
        `This is to certify that ${c.studentName || 'the student'} (ID: ${c.studentId || '—'}) of ${c.classGrade || 'our school'} is a bonafide student of this institution.`,
        c.details ? `Details & Remarks: ${c.details}` : 'Issued for official academic and scholarship verification purposes.'
      ],
      footerNote: 'Jananvarta • Digitally Generated Official Certificate'
    });
    showToast(`Downloaded ${c.certType} Certificate PDF`);
  }

  const SERVICES = [
    { key: 'auth', label: 'School Logins & Accounts', port: 4000, url: '/api/auth/health' },
    { key: 'academic', label: 'Marks, Homework & Syllabus', port: 4001, url: '/api/academic/health' },
    { key: 'attendance', label: 'Attendance & School Bus', port: 4002, url: '/api/attendance/health' },
    { key: 'billing', label: 'School Fees & Receipts (₹)', port: 4003, url: '/api/billing/health' },
    { key: 'comms', label: 'Notices, Library & Certificates', port: 4004, url: '/api/comms/health' },
    { key: 'hr', label: 'Salaries & School Expenses', port: 4005, url: '/api/hr/health' },
    { key: 'admissions', label: 'New Admissions', port: 4006, url: '/api/admissions/health' },
    { key: 'notify', label: 'Email, WhatsApp & SMS Alerts', port: 4007, url: '/api/notify/health' },
    { key: 'ai', label: 'Study & Teaching Helper', port: 5002, url: '/api/ai/health' }
  ];

  async function downloadDocument(doc: any) {
    if (IS_STATIC_DEMO) {
      showToast(`Demo preview: ${doc.fileName}`);
      return;
    }
    try {
      const res = await fetch(appHref(`/api/comms/documents/${doc.id}/download`), {
        headers: { Authorization: `Bearer ${getToken()}`, 'X-Tenant-Id': getActiveTenantId() }
      });
      if (!res.ok) throw new Error('Could not download document');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName || 'document';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err: any) {
      showToast(err.message || 'Download failed', true);
    }
  }

  function utf8ToBase64(text: string): string {
    const bytes = new TextEncoder().encode(text);
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    return btoa(bin);
  }

  let tab = $state<'holidays' | 'transport' | 'library' | 'certs' | 'docs' | 'health'>('holidays');
  let loadError = $state('');
  let holidays = $state<any[]>([]);
  let routes = $state<any[]>([]);
  let books = $state<any[]>([]);
  let certs = $state<any[]>([]);
  let documents = $state<any[]>([]);
  let health = $state<Record<string, string>>({});

  let docOpen = $state(false);
  let docForm = $state({ title: '', category: 'Admission Doc', studentId: '', fileName: 'sample-note.txt', mimeType: 'text/plain', contentBase64: '' });

  $effect(() => {
    const t = readTabParam(['holidays', 'transport', 'library', 'certs', 'docs', 'health'] as const, 'holidays');
    if (t) tab = t;
  });

  let holOpen = $state(false);
  let holForm = $state({ holidayDate: '', title: '', category: 'Festival' });

  let certOpen = $state(false);
  let certForm = $state({ studentId: 'STU-901', studentName: 'Aarav Kumar', certType: 'Bonafide', classGrade: 'Class 9', details: 'Passport / Bank Account verification' });

  let bookOpen = $state(false);
  let bookForm = $state({ bookCode: '', title: '', author: '' });
  let students = $state<any[]>([]);
  let issueOpen = $state(false);
  let issueForm = $state({ bookId: 0, bookTitle: '', studentId: '', dueDate: '' });

  function defaultDueDate() {
    const d = new Date(Date.now() + 14 * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }

  async function loadAll(u?: UserProfile) {
    loadError = '';
    if (u?.linkedStudentId && certForm.studentId === 'STU-901') {
      certForm.studentId = u.linkedStudentId;
      certForm.studentName = u.fullName || '';
    }
    try {
      const [hRes, tRes, lRes, cRes, sRes, dRes] = await Promise.all([
        apiFetch('/api/attendance/holidays'),
        apiFetch('/api/attendance/transport'),
        apiFetch('/api/comms/library').catch(() => ({ books: [] })),
        apiFetch('/api/comms/certificates').catch(() => ({ certificates: [] })),
        apiFetch('/api/auth/users?role=Student').catch(() => ({ users: [] })),
        apiFetch('/api/comms/documents').catch(() => ({ documents: [] }))
      ]);
      holidays = hRes.holidays || [];
      routes = tRes.routes || [];
      books = lRes.books || [];
      certs = cRes.certificates || [];
      students = sRes.users || [];
      documents = dRes.documents || [];
      if (students.length && certForm.studentId === 'STU-901') {
        const s0 = students[0];
        certForm = {
          ...certForm,
          studentId: s0.linkedStudentId || s0.username,
          studentName: s0.fullName || '',
          classGrade: s0.grade || certForm.classGrade
        };
      }
    } catch (err: any) {
      loadError = err?.message || 'Failed to load campus details';
      showToast(loadError, true);
    }
    checkMatrix();
  }

  async function checkMatrix() {
    const next: Record<string, string> = {};
    await Promise.all(
      SERVICES.map(async (s) => {
        if (IS_STATIC_DEMO) {
          next[s.key] = 'demo active';
          return;
        }
        try {
          const res = await fetch(s.url);
          next[s.key] = res.ok ? 'healthy' : `http ${res.status}`;
        } catch {
          next[s.key] = 'unreachable';
        }
      })
    );
    health = next;
  }
</script>

<SchoolShell
  title={tr('Campus Services', 'క్యాంపస్ సేవలు')}
  eyebrow={tr('Bus Routes · Library · Certificates · Holidays · Documents', 'బస్సు రూట్లు · లైబ్రరీ · ధృవీకరణలు · సెలవులు · డాక్యుమెంట్లు')}
  onUser={loadAll}
>
  {#snippet children(user)}
    {@const isAdmin = canAccess(user, 'Principal', 'Staff')}

    {#if loadError}
      <ErrorState message={loadError} onRetry={() => loadAll(user)} />
    {/if}

    <section class="card">
      <div class="card-header">
        <div class="tabs">
          <button type="button" class={`tab-btn ${tab === 'holidays' ? 'active' : ''}`} onclick={() => selectTab('holidays', 'holidays')}>Holidays ({holidays.length})</button>
          <button type="button" class={`tab-btn ${tab === 'transport' ? 'active' : ''}`} onclick={() => selectTab('transport', 'holidays')}>Bus Routes ({routes.length})</button>
          <button type="button" class={`tab-btn ${tab === 'library' ? 'active' : ''}`} onclick={() => selectTab('library', 'holidays')}>Library ({books.length})</button>
          <button type="button" class={`tab-btn ${tab === 'certs' ? 'active' : ''}`} onclick={() => selectTab('certs', 'holidays')}>Certificates ({certs.length})</button>
          <button type="button" class={`tab-btn ${tab === 'docs' ? 'active' : ''}`} onclick={() => selectTab('docs', 'holidays')}>Document Vault ({documents.length})</button>
          <button type="button" class={`tab-btn ${tab === 'health' ? 'active' : ''}`} onclick={() => selectTab('health', 'holidays')}>System Status</button>
        </div>
        <div class="chip-row">
          {#if tab === 'holidays' && isAdmin}<button class="btn btn-primary btn-sm" type="button" onclick={() => (holOpen = true)}>+ Add Holiday</button>{/if}
          {#if tab === 'transport' && isAdmin}<button class="btn btn-primary btn-sm" type="button" onclick={openAddRoute}>+ Add Bus Route</button>{/if}
          {#if tab === 'library' && isAdmin}<button class="btn btn-primary btn-sm" type="button" onclick={() => (bookOpen = true)}>+ Add Book</button>{/if}
          {#if tab === 'certs' && isAdmin}<button class="btn btn-primary btn-sm" type="button" onclick={() => (certOpen = true)}>+ Issue Certificate</button>{/if}
          {#if tab === 'docs'}<button class="btn btn-primary btn-sm" type="button" onclick={() => (docOpen = true)}>+ Upload Document</button>{/if}
          {#if tab === 'health'}<button class="btn btn-soft btn-sm" type="button" onclick={checkMatrix}>↻ Check Status</button>{/if}
        </div>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'holidays'}
        <div class="list">
          {#if holidays.length}
            {#each holidays as h}
              <div class="list-item">
                <div><strong>{h.title}</strong><small>{h.holidayDate}</small></div>
                <div class="chip-row">
                  <span class="badge info">{h.category || 'Holiday'}</span>
                  {#if isAdmin}
                    <button
                      class="btn btn-danger btn-sm"
                      type="button"
                      onclick={async () => {
                        try {
                          await apiFetch(`/api/attendance/holidays/${h.id}`, { method: 'DELETE' });
                          showToast('Removed');
                          loadAll();
                        } catch (err: any) {
                          showToast(err.message, true);
                        }
                      }}>✕</button>
                  {/if}
                </div>
              </div>
            {/each}
          {:else}
            <EmptyState title="No holidays listed" />
          {/if}
        </div>
      {:else if tab === 'transport'}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Route</th><th>Bus &amp; Driver</th><th>Major Stops</th><th>Morning Status</th></tr></thead>
            <tbody>
              {#if routes.length}
                {#each routes as r}
                  <tr>
                    <td><strong>{r.routeName}</strong></td>
                    <td><code>{r.vehicleNo}</code> · {r.driverName}<br /><small>{r.driverPhone || ''}</small></td>
                    <td><small>{r.stops}</small></td>
                    <td>
                      <div class="chip-row">
                        <span class={`badge ${r.morningStatus === 'Delayed' ? 'warn' : 'good'}`}>{r.morningStatus || 'On Time'}</span>
                        {#if isAdmin}
                          <button
                            class="btn btn-sm"
                            type="button"
                            onclick={async () => {
                              try {
                                const next = r.morningStatus === 'On Time' ? 'Delayed' : 'On Time';
                                await apiFetch(`/api/attendance/transport/${r.id}`, { method: 'PATCH', body: JSON.stringify({ morningStatus: next }) });
                                showToast(`Updated ${r.routeName} → ${next}`);
                                loadAll();
                              } catch (err: any) {
                                showToast(err.message, true);
                              }
                            }}
                          >
                            Toggle
                          </button>
                          <button
                            class="btn btn-danger btn-sm"
                            type="button"
                            onclick={() => (delayTarget = r)}
                          >
                            Delay &amp; Alert
                          </button>
                          <button
                            class="btn btn-sm"
                            type="button"
                            onclick={() => openEditRoute(r)}
                          >
                            Edit
                          </button>
                          <button
                            class="btn btn-danger btn-sm"
                            type="button"
                            onclick={() => (deleteRouteTarget = r)}
                          >
                            Delete
                          </button>
                        {/if}
                        <a
                          class="btn btn-sm"
                          target="_blank"
                          rel="noopener"
                          href={whatsappShareUrl(`*Bus Update: ${r.routeName}*\nStatus: ${r.morningStatus || 'On Time'}\nVehicle: ${r.vehicleNo} · Driver: ${r.driverName || ''} ${r.driverPhone || ''}`)}
                        >
                          WhatsApp
                        </a>
                      </div>
                    </td>
                  </tr>
                {/each}
              {:else}
                <tr><td colspan={4}><EmptyState title="No transport routes configured" /></td></tr>
              {/if}
            </tbody>
          </table>
        </div>
      {:else if tab === 'library'}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Book Title &amp; Author</th><th>Code</th><th>Status</th>{#if isAdmin}<th>Desk Action</th>{/if}</tr></thead>
            <tbody>
              {#if books.length}
                {#each books as b}
                  <tr>
                    <td><strong>{b.title}</strong><br /><small>{b.author}{b.issuedToName ? ` · Issued to ${b.issuedToName} (due ${b.dueDate || '—'})` : ''}</small></td>
                    <td><code>{b.bookCode}</code></td>
                    <td><span class={`badge ${b.status === 'Available' ? 'good' : 'warn'}`}>{b.status}</span></td>
                    {#if isAdmin}
                      <td>
                        {#if b.status === 'Available'}
                          <button
                            class="btn btn-primary btn-sm"
                            type="button"
                            onclick={() => {
                              const firstSid = students[0]?.linkedStudentId || students[0]?.username || '';
                              issueForm = { bookId: b.id, bookTitle: b.title, studentId: firstSid, dueDate: defaultDueDate() };
                              issueOpen = true;
                            }}
                          >
                            Issue
                          </button>
                        {:else}
                          <button
                            class="btn btn-sm"
                            type="button"
                            onclick={async () => {
                              try {
                                await apiFetch(`/api/comms/library/${b.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'Available' }) });
                                showToast(`Returned "${b.title}"`);
                                loadAll();
                              } catch (err: any) {
                                showToast(err.message, true);
                              }
                            }}
                          >
                            Return
                          </button>
                        {/if}
                        <button
                          class="btn btn-danger btn-sm"
                          type="button"
                          onclick={() => (deleteBookTarget = b)}
                        >
                          Delete
                        </button>
                      </td>
                    {/if}
                  </tr>
                {/each}
              {:else}
                <tr><td colspan={4}><EmptyState title="No books in library catalog" /></td></tr>
              {/if}
            </tbody>
          </table>
        </div>
      {:else if tab === 'certs'}
        <div class="list">
          {#if certs.length}
            {#each certs as c}
              <div class="list-item">
                <div><strong>{c.certType} Certificate</strong> — {c.studentName} ({c.classGrade})<small>{c.details || c.studentId} · Issued by {c.issuedBy || 'Office'}</small></div>
                <div class="chip-row">
                  <span class={`badge ${c.status === 'Issued' ? 'good' : 'warn'}`}>{c.status}</span>
                  <button class="btn btn-soft btn-sm" type="button" onclick={() => exportCertificatePdf(c)}>PDF ↓</button>
                </div>
              </div>
            {/each}
          {:else}
            <EmptyState title="No certificates issued" hint="Bonafide and Transfer Certificates appear here once issued." />
          {/if}
        </div>
      {:else if tab === 'docs'}
        <div class="list">
          {#if documents.length}
            {#each documents as doc}
              <div class="list-item">
                <div>
                  <strong>{doc.title}</strong> · <span class="badge info">{doc.category}</span>
                  <small>{doc.fileName} · {Math.max(1, Math.round((doc.sizeBytes || 0) / 1024))} KB {doc.studentId ? `· Student ${doc.studentId}` : ''} · By {doc.uploadedBy || 'Office'}</small>
                </div>
                <div class="chip-row">
                  <button
                    class="btn btn-soft btn-sm"
                    type="button"
                    onclick={() => downloadDocument(doc)}
                  >
                    Download ↓
                  </button>
                  {#if canAccess(user, 'Principal', 'Staff', 'Teacher')}
                    <button
                      class="btn btn-danger btn-sm"
                      type="button"
                      onclick={async () => {
                        try {
                          await apiFetch(`/api/comms/documents/${doc.id}`, { method: 'DELETE' });
                          showToast('Document deleted');
                          loadAll(user);
                        } catch (err: any) {
                          showToast(err?.message || 'Delete failed', true);
                        }
                      }}
                    >
                      ✕
                    </button>
                  {/if}
                </div>
              </div>
            {/each}
          {:else}
            <EmptyState title="No files in document vault" hint="Upload admission docs, circulars, or homework PDFs (< 2 MB)." />
          {/if}
        </div>
      {:else}
        <div>
          <div class="chip-row" style="margin-bottom: 14px;">
            <a class="btn btn-soft btn-sm" href={typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:8282` : 'http://localhost:8282'} target="_blank" rel="noreferrer">Open Workflow Studio (:8282) ↗</a>
            <a class="btn btn-soft btn-sm" href={typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:8181` : 'http://localhost:8181'} target="_blank" rel="noreferrer">Open Swagger Hub (:8181) ↗</a>
          </div>
          <div class="list">
            {#each SERVICES as s}
              {@const st = health[s.key] || 'checking...'}
              <div class="list-item">
                <div><strong>{s.label}</strong><small>Container port :{s.port} · Proxy <code>{s.url}</code></small></div>
                <span class={`badge ${st === 'healthy' ? 'good' : 'bad'}`}>{st}</span>
              </div>
            {/each}
          </div>
        </div>
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={holOpen} title="Add School Holiday" onClose={() => (holOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/attendance/holidays', { method: 'POST', body: JSON.stringify(holForm) }); holOpen = false; holForm = { holidayDate: '', title: '', category: 'Festival' }; showToast('Holiday added'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field">Date<input required type="date" bind:value={holForm.holidayDate} /></label>
        <label class="field">Holiday / Event Title<input required bind:value={holForm.title} /></label>
        <label class="field">Category<select bind:value={holForm.category}><option value="Festival">Festival</option><option value="National Holiday">National Holiday</option><option value="School Event">School Event</option></select></label>
        <button class="btn btn-primary" type="submit">Add Holiday</button>
      </form>
    </Drawer>

    <Drawer open={routeOpen} title={editingRouteId !== null ? 'Edit Bus Route' : 'Add Bus Route'} onClose={() => (routeOpen = false)}>
      <form class="list" onsubmit={saveRoute}>
        <label class="field">Route Name<input required bind:value={routeForm.routeName} placeholder="Route 1 · Kazipet" /></label>
        <div class="form-row">
          <label class="field">Vehicle No<input required bind:value={routeForm.vehicleNo} placeholder="TS-03-UA-1042" /></label>
          <label class="field">Driver Name<input required bind:value={routeForm.driverName} placeholder="Ramesh Yadav" /></label>
        </div>
        <div class="form-row">
          <label class="field">Driver Phone<input bind:value={routeForm.driverPhone} placeholder="+91-98400-12345" /></label>
          <label class="field">Morning Status<select bind:value={routeForm.morningStatus}><option value="On Time">On Time</option><option value="Delayed">Delayed</option></select></label>
        </div>
        <label class="field">Major Stops<input bind:value={routeForm.stops} placeholder="Kazipet, NIT Campus, Subedari" /></label>
        <button class="btn btn-primary" type="submit">{editingRouteId !== null ? 'Save Changes' : 'Add Bus Route'}</button>
      </form>
    </Drawer>

    <Drawer open={bookOpen} title="Add Library Book" onClose={() => (bookOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/comms/library', { method: 'POST', body: JSON.stringify(bookForm) }); bookOpen = false; bookForm = { bookCode: '', title: '', author: '' }; showToast('Book cataloged'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field">Book Code (optional)<input bind:value={bookForm.bookCode} placeholder="LIB-109" /></label>
        <label class="field">Book Title<input required bind:value={bookForm.title} /></label>
        <label class="field">Author<input required bind:value={bookForm.author} /></label>
        <button class="btn btn-primary" type="submit">Add to Catalog</button>
      </form>
    </Drawer>

    <Drawer open={issueOpen} title={`Issue Book: ${issueForm.bookTitle}`} onClose={() => (issueOpen = false)}>
      <form
        class="list"
        onsubmit={async (e) => {
          e.preventDefault();
          const stu = students.find((s) => (s.linkedStudentId || s.username) === issueForm.studentId);
          try {
            await apiFetch(`/api/comms/library/${issueForm.bookId}`, {
              method: 'PATCH',
              body: JSON.stringify({
                status: 'Issued',
                issuedToStudentId: issueForm.studentId,
                issuedToName: stu?.fullName || issueForm.studentId,
                dueDate: issueForm.dueDate
              })
            });
            issueOpen = false;
            showToast(`Issued "${issueForm.bookTitle}" to ${stu?.fullName || issueForm.studentId}`);
            loadAll();
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field">
          Student
          <select required bind:value={issueForm.studentId}>
            {#each students as s}
              {@const sid = s.linkedStudentId || s.username}
              <option value={sid}>{s.fullName} ({sid}{s.grade ? ` · ${s.grade}` : ''})</option>
            {/each}
          </select>
        </label>
        <label class="field">Return Due Date<input required type="date" bind:value={issueForm.dueDate} /></label>
        <button class="btn btn-primary" type="submit">Confirm Issue Book</button>
      </form>
    </Drawer>

    <Drawer open={certOpen} title="Issue Admission / Bonafide / TC" onClose={() => (certOpen = false)}>
      <form class="list" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/comms/certificates', { method: 'POST', body: JSON.stringify(certForm) }); certOpen = false; showToast('Certificate issued'); loadAll(); } catch (err: any) { showToast(err.message, true); } }}>
        {#if students.length}
          <label class="field">
            Select Student
            <select
              value={certForm.studentId}
              onchange={(e) => {
                const sid = (e.target as HTMLSelectElement).value;
                const stu = students.find((s) => (s.linkedStudentId || s.username) === sid);
                if (stu) {
                  certForm = { ...certForm, studentId: sid, studentName: stu.fullName || sid, classGrade: stu.grade || certForm.classGrade };
                }
              }}
            >
              {#each students as s}
                {@const sid = s.linkedStudentId || s.username}
                <option value={sid}>{s.fullName} ({sid}{s.grade ? ` · ${s.grade}` : ''})</option>
              {/each}
            </select>
          </label>
        {/if}
        <div class="form-row">
          <label class="field">Student ID<input required bind:value={certForm.studentId} /></label>
          <label class="field">Class<input required bind:value={certForm.classGrade} /></label>
        </div>
        <label class="field">Student Name<input required bind:value={certForm.studentName} /></label>
        <label class="field">Certificate Type<select bind:value={certForm.certType}><option value="Bonafide">Bonafide Certificate</option><option value="Admission">Admission Certificate</option><option value="TC">Transfer Certificate (TC)</option></select></label>
        <label class="field">Details / Purpose<input required bind:value={certForm.details} /></label>
        <button class="btn btn-primary" type="submit">Issue Official Certificate</button>
      </form>
    </Drawer>

    <Drawer open={docOpen} title="Upload to Document Vault" onClose={() => (docOpen = false)}>
      <form
        class="list"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            const payload = docForm.contentBase64
              ? docForm
              : { ...docForm, contentBase64: utf8ToBase64(`Jananvarta Document: ${docForm.title}\nGenerated on ${new Date().toISOString()}`) };
            await apiFetch('/api/comms/documents', { method: 'POST', body: JSON.stringify(payload) });
            docOpen = false;
            docForm = { title: '', category: 'Admission Doc', studentId: '', fileName: 'sample-note.txt', mimeType: 'text/plain', contentBase64: '' };
            showToast('Document uploaded to vault');
            loadAll(user);
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field">Document Title<input required bind:value={docForm.title} placeholder="e.g. Aarav Birth Certificate / Term 3 Circular" /></label>
        <div class="form-row">
          <label class="field">
            Category
            <select bind:value={docForm.category}>
              <option>Admission Doc</option>
              <option>Circular / Notice</option>
              <option>Homework PDF</option>
              <option>Transfer Certificate Scan</option>
            </select>
          </label>
          <label class="field">Student ID (optional)<input bind:value={docForm.studentId} placeholder="STU-901" /></label>
        </div>
        <label class="field">
          Choose File (&lt; 2 MB)
          <input
            type="file"
            onchange={(e) => {
              const f = (e.target as HTMLInputElement).files?.[0];
              if (!f) return;
              const reader = new FileReader();
              reader.onload = () => {
                docForm = { ...docForm, fileName: f.name, mimeType: f.type || 'application/octet-stream', contentBase64: String(reader.result || '') };
              };
              reader.readAsDataURL(f);
            }}
          />
        </label>
        <button class="btn btn-primary" type="submit">Upload Document</button>
      </form>
    </Drawer>

    <ConfirmDialog
      open={delayTarget !== null}
      title={delayTarget ? `Mark ${delayTarget.routeName} delayed & alert campus?` : 'Bus Delay Alert'}
      message={delayTarget
        ? `This marks ${delayTarget.routeName} (${delayTarget.vehicleNo}) as Delayed and publishes an urgent EN/TE Bus Delay notification.`
        : ''}
      confirmLabel={delayBusy ? 'Sending…' : 'Mark Delayed & Send Alert'}
      danger
      onCancel={() => (delayTarget = null)}
      onConfirm={confirmBusDelay}
    />

    <ConfirmDialog
      open={deleteRouteTarget !== null}
      title={deleteRouteTarget ? `Delete ${deleteRouteTarget.routeName}?` : 'Delete Bus Route'}
      message={deleteRouteTarget
        ? `This removes ${deleteRouteTarget.routeName} (${deleteRouteTarget.vehicleNo}) from the transport fleet.`
        : ''}
      confirmLabel={deleteRouteBusy ? 'Deleting…' : 'Delete Route'}
      danger
      onCancel={() => (deleteRouteTarget = null)}
      onConfirm={confirmDeleteRoute}
    />

    <ConfirmDialog
      open={deleteBookTarget !== null}
      title={deleteBookTarget ? `Delete "${deleteBookTarget.title}"?` : 'Delete Library Book'}
      message={deleteBookTarget
        ? `This removes ${deleteBookTarget.title} (${deleteBookTarget.bookCode}) from the library catalog.`
        : ''}
      confirmLabel={deleteBookBusy ? 'Deleting…' : 'Delete Book'}
      danger
      onCancel={() => (deleteBookTarget = null)}
      onConfirm={confirmDeleteBook}
    />
  {/snippet}
</SchoolShell>
