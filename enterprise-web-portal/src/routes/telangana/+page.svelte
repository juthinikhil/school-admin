<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import { downloadPdfDocument } from '#lib/pdf-export';
  import { apiFetch, inr, showToast, tenantState, type UserProfile } from '#lib/school.svelte';

  type DistrictKey = 'hanamkonda' | 'hyderabad' | 'karimnagar' | 'khammam' | 'nizamabad';
  type TabKey = 'hallticket' | 'epass' | 'apaar' | 'ssc_gpa' | 'calendar' | 'sms_bus' | 'audit';

  let tab = $state<TabKey>('hallticket');
  let district = $state<DistrictKey>('hanamkonda');
  let gradingSchema = $state<'TG_SSC_GPA' | 'CBSE_PCT'>('TG_SSC_GPA');
  let smsLang = $state<'te' | 'en' | 'ur'>('te');
  let dbLive = $state(false);
  let busy = $state(false);

  const DISTRICTS: Record<DistrictKey, { label: string; note: string; holidays: { date: string; name: string; scope: string }[] }> = {
    hanamkonda: {
      label: 'Hanamkonda / Warangal',
      note: 'Includes Sammakka–Sarakka Medaram Jatara local observance; Bonalu optional.',
      holidays: [
        { date: '2026-06-02', name: 'Telangana Formation Day', scope: 'State' },
        { date: '2026-10-12', name: 'Bathukamma & Dasara Break (Saddula)', scope: 'State' },
        { date: '2027-01-14', name: 'Bhogi / Sankranti / Kanuma', scope: 'State' },
        { date: '2027-02-18', name: 'Medaram Sammakka–Sarakka Jatara', scope: 'District' }
      ]
    },
    hyderabad: {
      label: 'Hyderabad / Secunderabad',
      note: 'Includes Twin-Cities Ashada Bonalu mandatory holiday.',
      holidays: [
        { date: '2026-06-02', name: 'Telangana Formation Day', scope: 'State' },
        { date: '2026-07-20', name: 'Golconda / Secunderabad Bonalu', scope: 'District' },
        { date: '2026-10-12', name: 'Bathukamma & Dasara Break', scope: 'State' },
        { date: '2027-01-14', name: 'Sankranti / Kanuma', scope: 'State' }
      ]
    },
    karimnagar: {
      label: 'Karimnagar',
      note: 'Includes Vemulawada Maha Shivaratri local school holiday.',
      holidays: [
        { date: '2026-06-02', name: 'Telangana Formation Day', scope: 'State' },
        { date: '2026-10-12', name: 'Bathukamma & Dasara Break', scope: 'State' },
        { date: '2027-01-14', name: 'Sankranti', scope: 'State' },
        { date: '2027-03-06', name: 'Vemulawada Maha Shivaratri', scope: 'District' }
      ]
    },
    khammam: {
      label: 'Khammam',
      note: 'Includes Bhadrachalam Sri Rama Navami local observance.',
      holidays: [
        { date: '2026-06-02', name: 'Telangana Formation Day', scope: 'State' },
        { date: '2026-10-12', name: 'Bathukamma & Dasara Break', scope: 'State' },
        { date: '2027-01-14', name: 'Sankranti', scope: 'State' },
        { date: '2027-04-15', name: 'Bhadradri Sri Rama Navami', scope: 'District' }
      ]
    },
    nizamabad: {
      label: 'Nizamabad',
      note: 'State schedule with local harvest & Edupayala observance options.',
      holidays: [
        { date: '2026-06-02', name: 'Telangana Formation Day', scope: 'State' },
        { date: '2026-10-12', name: 'Bathukamma & Dasara Break', scope: 'State' },
        { date: '2027-01-14', name: 'Sankranti', scope: 'State' },
        { date: '2027-03-22', name: 'Ugadi (Telugu New Year)', scope: 'State' }
      ]
    }
  };

  let hallTicketRows = $state<any[]>([]);
  let epassRows = $state<any[]>([]);
  let apaarRows = $state<any[]>([]);
  let visitingLog = $state<any[]>([]);
  let busSmsLogs = $state<any[]>([]);
  let auditLogs = $state<any[]>([]);

  let overrideNote = $state('Instalment promised by guardian — cleared on record');
  const EPASS_STAGES = ['Applied', 'Verified', 'Sanctioned', 'Disbursed'] as const;

  let sscSubjects = $state([
    { name: 'Telugu (First Lang)', fa: 18, sa: 72 },
    { name: 'English (Second Lang)', fa: 17, sa: 68 },
    { name: 'Mathematics', fa: 19, sa: 76 },
    { name: 'General Science', fa: 16, sa: 62 },
    { name: 'Social Studies', fa: 18, sa: 71 }
  ]);
  function sscGrade(total: number): { g: string; pt: number } {
    if (total >= 91) return { g: 'A1', pt: 10 };
    if (total >= 81) return { g: 'A2', pt: 9 };
    if (total >= 71) return { g: 'B1', pt: 8 };
    if (total >= 61) return { g: 'B2', pt: 7 };
    if (total >= 51) return { g: 'C1', pt: 6 };
    if (total >= 41) return { g: 'C2', pt: 5 };
    if (total >= 35) return { g: 'D', pt: 4 };
    return { g: 'E', pt: 0 };
  }
  const gpa = $derived.by(() => {
    const sum = sscSubjects.reduce((acc, s) => acc + sscGrade(Math.min(100, Number(s.fa) + Number(s.sa))).pt, 0);
    return (sum / sscSubjects.length).toFixed(1);
  });

  let busRoute = $state('Route 02 · Kazipet → Subedari → Hanamkonda');
  let delayMins = $state(15);
  let newVisitorStudent = $state('Aarav Kumar (KB-101)');
  let newVisitorName = $state('Rajesh Kumar (Father)');

  const smsPreview = $derived.by(() => {
    if (smsLang === 'te') {
      return `Namaskaram! ${busRoute} bus ee roju ${delayMins} nimishalu late ga nadustondi. Dayachesi stop daggara vecchi undandi. - ${tenantState.value.schoolName || 'Jananvarta'}`;
    }
    if (smsLang === 'ur') {
      return `Assalamu Alaikum! ${busRoute} bus aaj ${delayMins} minute der se chal rahi hai. Meharbani se stop par intezar karein. - ${tenantState.value.schoolName || 'Jananvarta'}`;
    }
    return `Alert: ${busRoute} is running ${delayMins} min late today due to traffic. Please wait safely at your stop. - ${tenantState.value.schoolName || 'Jananvarta'}`;
  });

  function isValidApaar(val: string) {
    return /^\d{12}$/.test(String(val || '').trim());
  }

  async function loadOverview() {
    try {
      const res = await apiFetch<any>('/api/hostel/telangana/overview');
      if (res.settings?.district && DISTRICTS[res.settings.district as DistrictKey]) {
        district = res.settings.district;
      }
      if (res.settings?.gradingSchema) gradingSchema = res.settings.gradingSchema;
      hallTicketRows = res.hallTickets || [];
      epassRows = res.epassClaims || [];
      apaarRows = res.apaarRecords || [];
      visitingLog = res.visitingLogs || [];
      busSmsLogs = res.busSmsLogs || [];
      auditLogs = res.auditLogs || [];
      dbLive = true;
    } catch (err: any) {
      dbLive = false;
      showToast(err?.message || 'Could not load Telangana DB records', true);
    }
  }

  async function saveDistrict() {
    busy = true;
    try {
      await apiFetch('/api/hostel/telangana/settings', {
        method: 'POST',
        body: JSON.stringify({ district, gradingSchema })
      });
      showToast(`Saved district preset: ${DISTRICTS[district].label}`);
      await loadOverview();
    } catch (err: any) {
      showToast(err?.message || 'Only Principal/Staff can update district preset', true);
    } finally {
      busy = false;
    }
  }

  async function toggleOverride(row: any, _user: UserProfile) {
    const nextOverride = !row.override;
    if (nextOverride && overrideNote.trim().length < 5) {
      showToast('Enter an audit reason (min 5 chars) before overriding clearance.', true);
      return;
    }
    busy = true;
    try {
      await apiFetch('/api/hostel/telangana/hall-tickets/override', {
        method: 'POST',
        body: JSON.stringify({ studentId: row.id, override: nextOverride, reason: overrideNote.trim() })
      });
      showToast(nextOverride ? `Hall ticket cleared & audited for ${row.name}` : `Override revoked for ${row.name}`);
      await loadOverview();
    } catch (err: any) {
      showToast(err?.message || 'Principal permission required for override', true);
    } finally {
      busy = false;
    }
  }

  async function advanceEpass(row: any) {
    busy = true;
    try {
      await apiFetch('/api/hostel/telangana/epass/advance', {
        method: 'POST',
        body: JSON.stringify({ refId: row.id })
      });
      showToast(`Advanced ePass claim ${row.id} in PostgreSQL`);
      await loadOverview();
    } catch (err: any) {
      showToast(err?.message || 'Could not advance claim', true);
    } finally {
      busy = false;
    }
  }

  async function saveApaar(row: any) {
    busy = true;
    try {
      await apiFetch('/api/hostel/telangana/apaar', {
        method: 'POST',
        body: JSON.stringify({ studentId: row.id, apaar: String(row.apaar || '').trim() })
      });
      showToast(`Saved APAAR record for ${row.name}`);
      await loadOverview();
    } catch (err: any) {
      showToast(err?.message || 'APAAR must be exactly 12 digits', true);
    } finally {
      busy = false;
    }
  }

  async function logVisit() {
    busy = true;
    try {
      await apiFetch('/api/hostel/telangana/visits', {
        method: 'POST',
        body: JSON.stringify({ student: newVisitorStudent, visitor: newVisitorName, slot: 'Sun Now' })
      });
      showToast('Visitor ID verified & persisted to PostgreSQL.');
      await loadOverview();
    } catch (err: any) {
      showToast(err?.message || 'Could not log visit', true);
    } finally {
      busy = false;
    }
  }

  async function sendBusSms() {
    busy = true;
    try {
      await apiFetch('/api/hostel/telangana/bus-sms', {
        method: 'POST',
        body: JSON.stringify({ route: busRoute, delayMins, lang: smsLang, messageBody: smsPreview })
      });
      showToast(`Queued & logged SMS-first alert (${smsLang.toUpperCase()})`);
      await loadOverview();
    } catch (err: any) {
      showToast(err?.message || 'Could not queue SMS', true);
    } finally {
      busy = false;
    }
  }

  function downloadHallTicketPdf(row: any) {
    const cleared = (Number(row.feeDue) === 0 && Number(row.attendancePct) >= 75) || row.override;
    downloadPdfDocument({
      filename: `TG-SSC-HallTicket-Status-${row.id}`,
      schoolName: tenantState.value.schoolName || 'Jananvarta',
      title: 'TG SSC Hall-Ticket Clearance Slip',
      subtitle: `${DISTRICTS[district].label} • Fee & Attendance Gate`,
      metaPairs: [
        ['Student', `${row.name} (${row.id} · Class ${row.cls})`],
        ['Pending Fee Due', inr(Number(row.feeDue))],
        ['Attendance %', `${row.attendancePct}% (Min 75%)`],
        ['Clearance Status', cleared ? 'CLEARED' : 'HOLD'],
        ['Override Audit', row.reason ? `${row.reason} (${row.overrideBy || 'Principal'})` : 'Standard clearance']
      ],
      bodyLines: [
        cleared
          ? 'This student meets TG SSC fee and attendance clearance criteria (or holds an audited Principal override stored in PostgreSQL).'
          : 'Hall ticket issuance is currently on HOLD until dues are settled or an audited Principal override is logged.'
      ],
      footerNote: 'Jananvarta · Persistent Telangana Operations Suite'
    });
    showToast(`Downloaded clearance slip for ${row.name}`);
  }
</script>

<SchoolShell
  title="Telangana Operations Suite"
  eyebrow="Persistent PostgreSQL workflows: SSC hall-ticket fee gate, ePass pipeline, APAAR validator, TG SSC GPA, district calendar, SMS-first bus/Gurukul logs & immutable audit trail"
  allowedRoles={['Principal', 'Staff', 'Accountant']}
  onUser={() => loadOverview()}
>
  {#snippet children(user)}
    <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
      <div class="chip-scroll" style="display:flex;flex-wrap:wrap;gap:6px;">
        {#each [
          { id: 'hallticket', label: 'Hall-Ticket Gate' },
          { id: 'epass', label: 'ePass Pipeline' },
          { id: 'apaar', label: 'APAAR / UDISE+' },
          { id: 'ssc_gpa', label: 'TG SSC GPA' },
          { id: 'calendar', label: 'District Calendar' },
          { id: 'sms_bus', label: 'SMS Bus & Gurukul' },
          { id: 'audit', label: `Audit Trail (${auditLogs.length})` }
        ] as t}
          <button type="button" class={`chip ${tab === t.id ? 'active' : ''}`} onclick={() => (tab = t.id as TabKey)}>
            {t.label}
          </button>
        {/each}
      </div>

      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class={`badge ${dbLive ? 'good' : 'warn'}`}>{dbLive ? 'PostgreSQL Live' : 'Syncing…'}</span>
        <select bind:value={district} onchange={saveDistrict} class="input-sm" aria-label="Telangana district preset" disabled={busy}>
          {#each Object.entries(DISTRICTS) as [key, val]}
            <option value={key}>{val.label}</option>
          {/each}
        </select>
      </div>
    </div>

    {#if tab === 'hallticket'}
      <div class="sheet">
        <div class="sheet-head">
          <div class="sheet-title">
            <div>
              <h3>TG SSC Hall-Ticket Fee &amp; Attendance Gate</h3>
              <small>Every Principal override writes an immutable audit row (who, when, why) to PostgreSQL</small>
            </div>
          </div>
          <span class="badge warn">{DISTRICTS[district].label}</span>
        </div>
        <div class="sheet-body" style="border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <label class="field" style="flex:1;min-width:240px;">
            Mandatory Audit Reason for Principal Override
            <input bind:value={overrideNote} placeholder="e.g. Fee instalment promised by parent" />
          </label>
        </div>
        <div class="table-wrap">
          <table class="mob-cards">
            <thead>
              <tr><th>Student</th><th>Fee Due</th><th>Attendance</th><th>Status</th><th>Audit / Action</th></tr>
            </thead>
            <tbody>
              {#each hallTicketRows as row}
                {@const cleared = (Number(row.feeDue) === 0 && Number(row.attendancePct) >= 75) || row.override}
                <tr>
                  <td data-label="Student"><strong>{row.name}</strong><div class="mono" style="font-size:0.72rem;color:var(--muted);">{row.id} · Class {row.cls}</div></td>
                  <td data-label="Fee Due" class="mono">{inr(Number(row.feeDue))}</td>
                  <td data-label="Attendance" class="mono">{row.attendancePct}%</td>
                  <td data-label="Status"><span class={`badge ${cleared ? 'ok' : 'bad'}`}>{cleared ? (row.override ? 'Override Cleared' : 'Cleared') : 'HOLD'}</span></td>
                  <td data-label="Action">
                    <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
                      {#if (Number(row.feeDue) > 0 || Number(row.attendancePct) < 75) && user.role === 'Principal'}
                        <button type="button" class="btn btn-sm" disabled={busy} onclick={() => toggleOverride(row, user)}>
                          {row.override ? 'Revoke Override' : 'Principal Override'}
                        </button>
                      {/if}
                      <button type="button" class="btn btn-primary btn-sm" onclick={() => downloadHallTicketPdf(row)}>Slip PDF</button>
                    </div>
                    {#if row.reason}
                      <div style="font-size:0.7rem;color:var(--muted);margin-top:4px;">{row.reason} · by {row.overrideBy || 'Principal'}</div>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>

    {:else if tab === 'epass'}
      <div class="sheet">
        <div class="sheet-head">
          <div class="sheet-title">
            <div>
              <h3>TS ePass / Fee Reimbursement Pipeline</h3>
              <small>Persisted in PostgreSQL · SC / ST / BC / Minority claims</small>
            </div>
          </div>
          <span class="badge info">{epassRows.length} Claims</span>
        </div>
        <div class="table-wrap">
          <table class="mob-cards">
            <thead>
              <tr><th>Ref ID</th><th>Student</th><th>Category</th><th>Amount</th><th>Stage</th><th>Advance</th></tr>
            </thead>
            <tbody>
              {#each epassRows as r}
                <tr>
                  <td data-label="Ref ID" class="mono">{r.id}</td>
                  <td data-label="Student"><strong>{r.student}</strong></td>
                  <td data-label="Category"><span class="badge info">{r.cat}</span></td>
                  <td data-label="Amount" class="mono">{inr(Number(r.amount))}</td>
                  <td data-label="Stage"><span class={`badge ${r.stageIdx === 3 ? 'good' : 'warn'}`}>{EPASS_STAGES[r.stageIdx]}</span></td>
                  <td data-label="Advance">
                    <button type="button" class="btn btn-sm" disabled={busy || r.stageIdx === 3} onclick={() => advanceEpass(r)}>
                      {r.stageIdx === 3 ? 'Completed' : `Move → ${EPASS_STAGES[r.stageIdx + 1]}`}
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>

    {:else if tab === 'apaar'}
      <div class="sheet">
        <div class="sheet-head">
          <div class="sheet-title">
            <div>
              <h3>APAAR 12-Digit ID &amp; UDISE+ Readiness</h3>
              <small>Persisted in PostgreSQL with strict 12-digit validation</small>
            </div>
          </div>
          <span class="badge info">UDISE {tenantState.value.udiseCode || '36090100101'}</span>
        </div>
        <div class="table-wrap">
          <table class="mob-cards">
            <thead>
              <tr><th>Student</th><th>12-Digit APAAR ID</th><th>Validation</th><th>Save</th></tr>
            </thead>
            <tbody>
              {#each apaarRows as r}
                {@const ok = isValidApaar(r.apaar)}
                <tr>
                  <td data-label="Student"><strong>{r.name}</strong><div class="mono" style="font-size:0.72rem;color:var(--muted);">{r.id}</div></td>
                  <td data-label="APAAR ID">
                    <input class="input-sm mono" maxlength="12" bind:value={r.apaar} placeholder="12 digits" style="width:180px;" />
                  </td>
                  <td data-label="Status">
                    <span class={`badge ${ok ? 'good' : r.apaar ? 'bad' : 'warn'}`}>
                      {ok ? 'Valid 12-digit' : r.apaar ? 'Invalid format' : 'Pending'}
                    </span>
                  </td>
                  <td data-label="Save">
                    <button type="button" class="btn btn-primary btn-sm" disabled={busy || (r.apaar !== '' && !ok)} onclick={() => saveApaar(r)}>
                      Save
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>

    {:else if tab === 'ssc_gpa'}
      <div class="sheet">
        <div class="sheet-head">
          <div class="sheet-title">
            <div>
              <h3>TG SSC Grading Schema (FA1–FA4 + SA1/SA2 → GPA)</h3>
              <small>Active school schema saved separately so historical transcripts are never overwritten</small>
            </div>
          </div>
          <span class="badge good mono" style="font-size:0.9rem;">GPA: {gpa} / 10.0</span>
        </div>
        <div class="sheet-body" style="border-bottom:1px solid var(--border);display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          <span style="font-size:0.82rem;color:var(--muted);">Tenant Grading Schema:</span>
          <button type="button" class={`chip ${gradingSchema === 'TG_SSC_GPA' ? 'active' : ''}`} onclick={() => { gradingSchema = 'TG_SSC_GPA'; saveDistrict(); }}>TG SSC GPA (A1=10..E)</button>
          <button type="button" class={`chip ${gradingSchema === 'CBSE_PCT' ? 'active' : ''}`} onclick={() => { gradingSchema = 'CBSE_PCT'; saveDistrict(); }}>CBSE Percentage</button>
        </div>
        <div class="table-wrap">
          <table class="mob-cards">
            <thead>
              <tr><th>Subject</th><th>FA (0–20)</th><th>SA (0–80)</th><th>Total (100)</th><th>SSC Grade</th><th>Points</th></tr>
            </thead>
            <tbody>
              {#each sscSubjects as s}
                {@const tot = Math.min(100, Number(s.fa || 0) + Number(s.sa || 0))}
                {@const gr = sscGrade(tot)}
                <tr>
                  <td data-label="Subject"><strong>{s.name}</strong></td>
                  <td data-label="FA"><input type="number" min="0" max="20" bind:value={s.fa} class="input-sm mono" style="width:84px;" /></td>
                  <td data-label="SA"><input type="number" min="0" max="80" bind:value={s.sa} class="input-sm mono" style="width:84px;" /></td>
                  <td data-label="Total" class="mono"><strong>{tot}</strong></td>
                  <td data-label="Grade"><span class={`badge ${gr.pt >= 8 ? 'good' : gr.pt >= 6 ? 'info' : 'warn'}`}>{gr.g}</span></td>
                  <td data-label="Points" class="mono">{gr.pt}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>

    {:else if tab === 'calendar'}
      <div class="sheet">
        <div class="sheet-head">
          <div class="sheet-title">
            <div>
              <h3>District-Editable Telangana Calendar — {DISTRICTS[district].label}</h3>
              <small>{DISTRICTS[district].note} (Saved to PostgreSQL per tenant)</small>
            </div>
          </div>
          <span class="badge info">AY 2026–27</span>
        </div>
        <div class="sheet-body tg-grid-2">
          {#each DISTRICTS[district].holidays as h}
            <div style="padding:14px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface-subtle);display:flex;justify-content:space-between;gap:10px;align-items:center;">
              <div>
                <strong>{h.name}</strong>
                <div class="mono" style="font-size:0.75rem;color:var(--muted);margin-top:2px;">{h.date}</div>
              </div>
              <span class={`badge ${h.scope === 'District' ? 'warn' : 'good'}`}>{h.scope}</span>
            </div>
          {/each}
        </div>
      </div>

    {:else if tab === 'sms_bus'}
      <div class="tg-grid-2">
        <div class="sheet">
          <div class="sheet-head">
            <div class="sheet-title">
              <div>
                <h3>SMS-First Bus Delay Alert (Feature-Phone Safe)</h3>
                <small>Works without GPS hardware; persisted to PostgreSQL alert log</small>
              </div>
            </div>
          </div>
          <div class="sheet-body" style="display:flex;flex-direction:column;gap:12px;">
            <label class="field">Route<input bind:value={busRoute} /></label>
            <div style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap;">
              <label class="field" style="width:140px;">Delay (mins)<input type="number" min="5" max="90" step="5" bind:value={delayMins} class="mono" /></label>
              <div style="display:flex;gap:6px;">
                {#each [['te', 'తెలుగు'], ['en', 'English'], ['ur', 'اردو']] as [code, lbl]}
                  <button type="button" class={`chip ${smsLang === code ? 'active' : ''}`} onclick={() => (smsLang = code as 'te' | 'en' | 'ur')}>{lbl}</button>
                {/each}
              </div>
            </div>
            <div class="tg-sms-box">{smsPreview}</div>
            <button type="button" class="btn btn-primary btn-sm" style="width:fit-content;" disabled={busy} onclick={sendBusSms}>Queue &amp; Save SMS Log</button>
            {#if busSmsLogs.length > 0}
              <div style="border-top:1px dashed var(--border);padding-top:10px;display:flex;flex-direction:column;gap:6px;">
                {#each busSmsLogs.slice(0, 3) as s}
                  <div style="font-size:0.75rem;color:var(--muted);">
                    <strong class="mono">{s.lang.toUpperCase()} +{s.delayMins}m</strong> · {s.route} (by {s.sentBy})
                  </div>
                {/each}
              </div>
            {/if}
          </div>
        </div>

        <div class="sheet">
          <div class="sheet-head">
            <div class="sheet-title">
              <div>
                <h3>Gurukul Hostel Sunday Visiting-Hours Log</h3>
                <small>Persisted visitor ID checks in PostgreSQL</small>
              </div>
            </div>
            <span class="badge good">{visitingLog.length} Logged</span>
          </div>
          <div class="sheet-body" style="display:flex;flex-direction:column;gap:10px;">
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              <input class="input-sm" style="flex:1;min-width:140px;" bind:value={newVisitorStudent} placeholder="Student (Room)" />
              <input class="input-sm" style="flex:1;min-width:140px;" bind:value={newVisitorName} placeholder="Visitor name" />
              <button type="button" class="btn btn-primary btn-sm" disabled={busy} onclick={logVisit}>Log Visit</button>
            </div>
            {#each visitingLog as v}
              <div style="padding:10px 12px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface-subtle);display:flex;justify-content:space-between;gap:8px;align-items:center;">
                <div>
                  <strong style="font-size:0.86rem;">{v.student}</strong>
                  <div style="font-size:0.74rem;color:var(--muted);">{v.visitor} · {v.slot} · by {v.loggedBy}</div>
                </div>
                <span class="badge good">ID Verified</span>
              </div>
            {/each}
          </div>
        </div>
      </div>

    {:else}
      <div class="sheet">
        <div class="sheet-head">
          <div class="sheet-title">
            <div>
              <h3>Immutable Telangana Operations Audit Trail</h3>
              <small>Append-only PostgreSQL log (who, role, action, reference, reason, timestamp)</small>
            </div>
          </div>
          <span class="badge info">{auditLogs.length} Events</span>
        </div>
        <div class="table-wrap">
          <table class="mob-cards">
            <thead>
              <tr><th>Action</th><th>Actor</th><th>Ref</th><th>Details</th><th>Time</th></tr>
            </thead>
            <tbody>
              {#each auditLogs as log}
                <tr>
                  <td data-label="Action"><span class="badge info mono">{log.action}</span></td>
                  <td data-label="Actor"><strong>{log.actor}</strong> <span style="font-size:0.72rem;color:var(--muted);">({log.role})</span></td>
                  <td data-label="Ref" class="mono">{log.entityRef || '—'}</td>
                  <td data-label="Details" style="font-size:0.82rem;">{log.details}</td>
                  <td data-label="Time" class="mono" style="font-size:0.72rem;color:var(--muted);">{new Date(log.createdAt).toLocaleString('en-IN')}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      </div>
    {/if}
  {/snippet}
</SchoolShell>
