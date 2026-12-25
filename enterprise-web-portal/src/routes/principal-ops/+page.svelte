<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import { apiFetch, showToast } from '#lib/school.svelte';
  import { readTabParam, selectTab } from '#lib/tabs.svelte';

  const PO_TABS = ['reg', 'abs', 'hw', 'subs', 'tl', 'esc', 'audit'] as const;

  let tab = $state<'reg' | 'abs' | 'hw' | 'subs' | 'tl' | 'esc' | 'audit'>('reg');

  $effect(() => {
    const t = readTabParam(PO_TABS);
    if (t) tab = t;
  });
  let loading = $state(true);
  let loadError = $state('');
  let reg = $state<{ date: string; compliance: any[] }>({ date: '', compliance: [] });
  let uninformed = $state<any[]>([]);
  let sla = $state<any[]>([]);
  let subs = $state<any[]>([]);
  let teacherLeaves = $state<any[]>([]);
  let escs = $state<any[]>([]);
  let audits = $state<any[]>([]);
  let teachers = $state<any[]>([]);
  let classes = $state<any[]>([]);

  let subDrawer = $state(false);
  let subAbs = $state('');
  let subRep = $state('');
  let subCls = $state('');
  let subPer = $state('10:30 AM');
  let subRsn = $state('Teacher leave');

  let escDrawer = $state(false);
  let escId = $state('');
  let escStatus = $state('Under Review');
  let escReply = $state('');

  let confirmApprove = $state(false);
  let approvingAll = $state(false);

  async function loadAll() {
    loading = true;
    loadError = '';
    try {
      const [regRes, absRes, slaRes, subRes, tlRes, escRes, acA, atA, tRes, cRes] = await Promise.all([
        apiFetch('/api/attendance/compliance/registry'),
        apiFetch('/api/attendance/compliance/uninformed-absences'),
        apiFetch('/api/academic/compliance/homework-sla'),
        apiFetch('/api/attendance/substitutes'),
        apiFetch('/api/attendance/teacher-leaves'),
        apiFetch('/api/comms/escalations'),
        apiFetch('/api/academic/audit'),
        apiFetch('/api/attendance/audit'),
        apiFetch('/api/auth/users?role=Teacher'),
        apiFetch('/api/attendance/classes')
      ]);
      reg = regRes;
      uninformed = absRes.uninformed || [];
      sla = slaRes.sla || [];
      subs = subRes.substitutes || [];
      teacherLeaves = tlRes.leaves || [];
      escs = escRes.escalations || [];
      teachers = tRes.users || [];
      classes = cRes.classes || [];
      if (tRes.users?.[0]) {
        subAbs = subAbs || tRes.users[0].fullName;
        subRep = subRep || tRes.users[1]?.fullName || tRes.users[0].fullName;
      }
      if (cRes.classes?.[0]) subCls = subCls || cRes.classes[0].classId;

      audits = [
        ...(acA.logs || []).map((l: any) => ({ actor: l.actor, domain: l.entity, action: l.action, details: l.details, ts: l.createdAt })),
        ...(atA.logs || []).map((l: any) => ({ actor: l.actor, domain: 'Attendance', action: l.action, details: l.details, ts: l.createdAt }))
      ]
        .sort((a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime())
        .slice(0, 30);
    } catch (err: any) {
      loadError = err?.message || 'Could not load principal desk data';
      showToast(loadError, true);
    } finally {
      loading = false;
    }
  }

  async function approveAllReportCards() {
    try {
      const res = await apiFetch<{ updatedCount: number }>('/api/academic/grades/approve', {
        method: 'POST',
        body: JSON.stringify({ lock: true })
      });
      showToast(`Approved & locked ${res.updatedCount} report card marks`);
      return true;
    } catch (err: any) {
      showToast(err.message, true);
      return false;
    }
  }

  async function sendAbsenceAlert(a: any) {
    try {
      const cRes = await apiFetch<{ contacts: any[] }>(`/api/auth/contacts?studentId=${encodeURIComponent(a.studentId)}`).catch(() => ({ contacts: [] }));
      const parent = (cRes.contacts || []).find((c) => c.role === 'Parent') || (cRes.contacts || [])[0];
      const msgBody = `Namaste, ${a.studentName} (${a.studentId}) was marked absent today without a prior leave request. Please update via Parent Desk.`;
      await Promise.all([
        apiFetch('/api/notify/notifications/publish', {
          method: 'POST',
          body: JSON.stringify({
            title: `Absence Alert: ${a.studentName}`,
            message: msgBody,
            category: 'Attendance',
            severity: 'warn',
            targetRole: 'Parent',
            targetUsername: parent?.username || '',
            studentId: a.studentId,
            linkHref: '/attendance',
            channels: ['in_app', 'email', 'whatsapp', 'sms']
          })
        }),
        parent?.username
          ? apiFetch('/api/comms/messages', {
              method: 'POST',
              body: JSON.stringify({
                recipientRole: parent.role,
                recipientUsername: parent.username,
                subject: `Absence Alert: ${a.studentName}`,
                body: msgBody
              })
            })
          : Promise.resolve()
      ]);
      showToast(`Multi-channel absence alert dispatched for ${a.studentName}${parent ? ` (${parent.fullName})` : ''}`);
    } catch (err: any) {
      showToast(err.message, true);
    }
  }

  const submitted = $derived(reg.compliance.filter((c) => c.status === 'Submitted').length);
  const totalUngraded = $derived(sla.reduce((a, s) => a + s.ungradedCount, 0));
  const openTickets = $derived(escs.filter((e) => e.status !== 'Resolved').length);
</script>

<SchoolShell title="Principal Desk" eyebrow="Morning Attendance · Homework Check · Parent Requests" allowedRoles={['Principal']} onUser={loadAll}>
  {#snippet children(_user)}
    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll()} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">Morning Attendance</div>
        <div class="kpi-value">{submitted}/{reg.compliance.length}</div>
        <div class="kpi-sub">{reg.date}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Ungraded Homework</div>
        <div class="kpi-value">{totalUngraded}</div>
        <div class="kpi-sub">Pending grading</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Open Parent Tickets</div>
        <div class="kpi-value">{openTickets}</div>
        <div class="kpi-sub">Awaiting review</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Substitutes Assigned</div>
        <div class="kpi-value">{subs.length}</div>
        <div class="kpi-sub">Class cover</div>
      </div>
    </section>

    <section class="card">
      <div class="card-header">
        <div class="tabs" style="margin-bottom: 0; border-bottom: none; width: auto;">
          <button type="button" class={`tab-btn ${tab === 'reg' ? 'active' : ''}`} onclick={() => selectTab('reg', 'reg')}>Class Attendance</button>
          <button type="button" class={`tab-btn ${tab === 'abs' ? 'active' : ''}`} onclick={() => selectTab('abs', 'reg')}>Uninformed Absences</button>
          <button type="button" class={`tab-btn ${tab === 'hw' ? 'active' : ''}`} onclick={() => selectTab('hw', 'reg')}>Pending Homework</button>
          <button type="button" class={`tab-btn ${tab === 'subs' ? 'active' : ''}`} onclick={() => selectTab('subs', 'reg')}>Substitutes</button>
          <button type="button" class={`tab-btn ${tab === 'tl' ? 'active' : ''}`} onclick={() => selectTab('tl', 'reg')}>Teacher Leaves</button>
          <button type="button" class={`tab-btn ${tab === 'esc' ? 'active' : ''}`} onclick={() => selectTab('esc', 'reg')}>Parent Requests</button>
          <button type="button" class={`tab-btn ${tab === 'audit' ? 'active' : ''}`} onclick={() => selectTab('audit', 'reg')}>Activity Log</button>
        </div>
        <div class="chip-row">
          <button class="btn btn-soft btn-sm" type="button" onclick={() => (confirmApprove = true)}>✔ Approve Report Cards</button>
          <button class="btn btn-primary btn-sm" type="button" onclick={() => (subDrawer = true)}>+ Assign Substitute</button>
        </div>
      </div>

      {#key tab}
        <div class="tab-stage">
      {#if tab === 'reg'}
        {#if reg.compliance.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Class</th><th>Teacher</th><th>Period</th><th>Marked</th><th>Status</th></tr></thead>
            <tbody>
              {#each reg.compliance as c}
                <tr>
                  <td><strong>{c.title}</strong></td>
                  <td>{c.teacher}</td>
                  <td>{c.period}</td>
                  <td>{c.markedCount} students</td>
                  <td><span class={`badge ${c.status === 'Submitted' ? 'good' : 'bad'}`}>{c.status}</span></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No classes registered" hint="Class attendance compliance will appear here once classes are set up." />
        {/if}
      {:else if tab === 'abs'}
        <div class="list-stack">
          {#if uninformed.length}
            {#each uninformed as a}
              <div class="list-item">
                <div>
                  <strong>{a.studentName} (<code>{a.studentId}</code>)</strong>
                  <small>Absent in <code>{a.classId}</code> on {a.date} · No leave submitted</small>
                </div>
                <button class="btn btn-soft btn-sm" type="button" onclick={() => sendAbsenceAlert(a)}>Send Parent Alert</button>
              </div>
            {/each}
          {:else}
            <div class="list-item">
              <div><strong>All absences accounted for</strong><small>Every absent student has a leave request.</small></div>
              <span class="badge good">Clear</span>
            </div>
          {/if}
        </div>
      {:else if tab === 'hw'}
        {#if sla.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Subject</th><th>Teacher</th><th>Homework</th><th>Submissions</th><th>Ungraded</th><th>Status</th></tr></thead>
            <tbody>
              {#each sla as s}
                <tr>
                  <td><strong>{s.courseTitle}</strong></td>
                  <td>{s.teacher}</td>
                  <td>{s.assignmentsCount}</td>
                  <td>{s.submissionsCount}</td>
                  <td><strong>{s.ungradedCount}</strong></td>
                  <td><span class={`badge ${s.ungradedCount === 0 ? 'good' : 'warn'}`}>{s.slaStatus}</span></td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No homework tracked" hint="Homework grading SLAs will appear here once teachers post assignments." />
        {/if}
      {:else if tab === 'subs'}
        {#if subs.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Absent Teacher</th><th>Substitute</th><th>Class &amp; Period</th><th>Date</th><th>Action</th></tr></thead>
            <tbody>
              {#each subs as s}
                <tr>
                  <td><strong>{s.absentTeacher}</strong><br /><small style="color: var(--muted);">{s.reason}</small></td>
                  <td><span class="badge info">{s.substituteTeacher}</span></td>
                  <td><code>{s.classId}</code> · {s.periodLabel}</td>
                  <td>{s.subDate}</td>
                  <td>
                    <button
                      class="btn btn-danger btn-sm"
                      type="button"
                      onclick={async () => {
                        await apiFetch(`/api/attendance/substitutes/${s.id}`, { method: 'DELETE' });
                        showToast('Removed');
                        loadAll();
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No substitutes assigned" hint="Assign a substitute to cover an absent teacher's class." />
        {/if}
      {:else if tab === 'tl'}
        {#if teacherLeaves.length}
        <div class="list-stack">
          {#each teacherLeaves as tl}
            <div class="list-item">
              <div>
                <strong>{tl.teacherName} · <code>{tl.classId}</code></strong>
                <small>{tl.leaveDate} · {tl.reason}{tl.substituteTeacher ? ` · Sub: ${tl.substituteTeacher}` : ''}</small>
              </div>
              <div class="chip-row">
                <span class={`badge ${tl.status === 'Approved' ? 'good' : 'warn'}`}>{tl.status}</span>
                {#if tl.status === 'Pending'}
                  <button
                    class="btn btn-soft btn-sm"
                    type="button"
                    onclick={async () => {
                      await apiFetch(`/api/attendance/teacher-leaves/${tl.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: 'Approved', substituteTeacher: teachers[0]?.fullName || 'Sri Ramesh Sharma' })
                      });
                      showToast('Approved & substitute assigned');
                      loadAll();
                    }}
                  >
                    Approve + Assign Sub
                  </button>
                {/if}
              </div>
            </div>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No teacher leave requests" hint="Teacher leave applications will appear here for approval." />
        {/if}
      {:else if tab === 'esc'}
        {#if escs.length}
        <div class="list-stack">
          {#each escs as e}
            <div class="list-item" style="align-items: flex-start;">
              <div>
                <strong>#{e.id} · {e.subject}</strong>
                <p style="font-size: 0.84rem; margin: 4px 0;">{e.description}</p>
                <small>Parent: {e.parentName} · Student: <code>{e.studentId}</code> · {e.category}</small>
                {#if e.principalReply}
                  <div style="margin-top: 6px; padding: 8px 10px; border-radius: 6px; background: var(--surface-subtle); border: 1px solid var(--border); font-size: 0.8rem;">
                    <strong>Principal:</strong> {e.principalReply}
                  </div>
                {/if}
              </div>
              <div style="display: flex; flex-direction: column; gap: 6px; align-items: flex-end;">
                <span class={`badge ${e.status === 'Resolved' ? 'good' : e.status === 'Under Review' ? 'warn' : 'bad'}`}>{e.status}</span>
                <button
                  class="btn btn-soft btn-sm"
                  type="button"
                  onclick={() => {
                    escId = String(e.id);
                    escStatus = e.status;
                    escReply = e.principalReply || '';
                    escDrawer = true;
                  }}
                >
                  Respond
                </button>
              </div>
            </div>
          {/each}
        </div>
        {:else if !loading}
          <EmptyState title="No parent requests" hint="Escalations raised by parents will appear here for review." />
        {/if}
      {:else}
        {#if audits.length}
        <div class="table-wrap">
          <table>
            <thead><tr><th>Staff</th><th>Area</th><th>Action</th><th>Details</th></tr></thead>
            <tbody>
              {#each audits as l}
                <tr>
                  <td><code>@{l.actor}</code></td>
                  <td><span class="badge info">{l.domain}</span></td>
                  <td><strong>{l.action}</strong></td>
                  <td>{l.details}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        {:else if !loading}
          <EmptyState title="No activity recorded" hint="Academic and attendance actions will be logged here." />
        {/if}
      {/if}
        </div>
      {/key}
    </section>

    <Drawer open={subDrawer} title="Assign Substitute Teacher" onClose={() => (subDrawer = false)}>
      <form
        class="form-grid"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            await apiFetch('/api/attendance/substitutes', {
              method: 'POST',
              body: JSON.stringify({
                absentTeacher: subAbs,
                substituteTeacher: subRep,
                classId: subCls,
                periodLabel: subPer,
                reason: subRsn
              })
            });
            subDrawer = false;
            showToast('Substitute assigned');
            loadAll();
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field">
          Absent Teacher
          <select bind:value={subAbs}>
            {#each teachers as t}<option value={t.fullName}>{t.fullName}</option>{/each}
          </select>
        </label>
        <label class="field">
          Substitute Teacher
          <select bind:value={subRep}>
            {#each teachers as t}<option value={t.fullName}>{t.fullName}</option>{/each}
          </select>
        </label>
        <label class="field">
          Class
          <select bind:value={subCls}>
            {#each classes as c}<option value={c.classId}>{c.title}</option>{/each}
          </select>
        </label>
        <label class="field">Period<input bind:value={subPer} required /></label>
        <label class="field" style="grid-column: 1 / -1;">Reason<input bind:value={subRsn} /></label>
        <div style="grid-column: 1 / -1;">
          <button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Assign Substitute</button>
        </div>
      </form>
    </Drawer>

    <Drawer open={escDrawer} title="Respond to Escalation" onClose={() => (escDrawer = false)}>
      <form
        class="form-grid"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            await apiFetch(`/api/comms/escalations/${encodeURIComponent(escId)}`, {
              method: 'PATCH',
              body: JSON.stringify({ status: escStatus, principalReply: escReply })
            });
            escDrawer = false;
            escReply = '';
            showToast('Escalation updated');
            loadAll();
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field" style="grid-column: 1 / -1;">
          Status
          <select bind:value={escStatus}>
            <option value="Under Review">Under Review</option>
            <option value="Resolved">Resolved</option>
            <option value="Open">Open</option>
          </select>
        </label>
        <label class="field" style="grid-column: 1 / -1;">
          Principal Reply
          <textarea rows={4} required bind:value={escReply}></textarea>
        </label>
        <div style="grid-column: 1 / -1;">
          <button class="btn btn-primary" type="submit" style="width: 100%; justify-content: center;">Save Response</button>
        </div>
      </form>
    </Drawer>

    <ConfirmDialog
      open={confirmApprove}
      title="Approve & Lock All Report Cards"
      message="This will approve and permanently lock all report card marks. This action cannot be undone."
      confirmLabel="Approve & Lock All"
      danger
      busy={approvingAll}
      onConfirm={async () => {
        approvingAll = true;
        try {
          if (await approveAllReportCards()) confirmApprove = false;
        } finally {
          approvingAll = false;
        }
      }}
      onCancel={() => (confirmApprove = false)}
    />
  {/snippet}
</SchoolShell>
