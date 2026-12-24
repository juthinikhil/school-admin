<script lang="ts">
  import { page } from '$app/state';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import CampusOpsQueue from '#lib/components/os/CampusOpsQueue.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import QrSvg from '#lib/components/QrSvg.svelte';
  import {
    apiFetch,
    canAccess,
    getChildIds,
    inr,
    showToast,
    tr,
    whatsappShareUrl,
    type UserProfile
  } from '#lib/school.svelte';

  let tab = $state<'rollcall' | 'rooms' | 'outpass' | 'menu' | 'canteen'>('menu');
  let loading = $state(true);
  let loadError = $state('');
  let summary = $state({ totalBeds: 0, occupiedBeds: 0, activeOutpasses: 0, todayRollcalls: 0, canteenFloatInr: 0 });
  let rooms = $state<any[]>([]);
  let allocations = $state<any[]>([]);
  let rollcalls = $state<any[]>([]);
  let outpasses = $state<any[]>([]);
  let menu = $state<any[]>([]);
  let feedback = $state<any[]>([]);
  let wallets = $state<any[]>([]);
  let transactions = $state<any[]>([]);

  let rollSession = $state<'Morning' | 'Night'>('Night');
  let rollStatusMap = $state<Record<string, string>>({});

  let roomOpen = $state(false);
  let roomForm = $state({ blockName: 'Kakatiya Boys Block', roomNo: '', floorLabel: '2nd Floor', wing: 'Boys', capacity: 4, wardenName: 'Sri Venkat Rao' });
  let allocOpen = $state(false);
  let allocForm = $state({ studentId: '', studentName: '', classGrade: 'Class 9', roomId: '', bedNo: 'Bed-A', guardianPhone: '+91-98490-' });
  let outpassOpen = $state(false);
  let outpassForm = $state({ studentId: '', studentName: '', reason: '', destination: 'Subedari, Hanamkonda', leaveFrom: '', returnBy: '', pickupPerson: 'Parent / Guardian' });
  let topupOpen = $state(false);
  let topupForm = $state({ studentId: '', studentName: '', amount: 200, note: 'UPI Canteen Recharge' });
  let chargeForm = $state({ studentId: '', amount: 30, itemNote: 'Evening Milk & Snacks' });
  let fbForm = $state({ mealType: 'Lunch', rating: 5, comment: '' });
  let menuEditDay = $state('');
  let menuForm = $state({ breakfast: '', lunch: '', snacks: '', dinner: '', specialNote: '' });

  $effect(() => {
    const t = page.url.searchParams.get('tab');
    if (t === 'rollcall' || t === 'rooms' || t === 'outpass' || t === 'menu' || t === 'canteen') {
      tab = t;
    }
  });

  function loadAll(u?: UserProfile) {
    loading = true;
    loadError = '';
    if (u && ['Principal', 'Teacher', 'Staff'].includes(u.role) && !page.url.searchParams.get('tab')) {
      tab = 'rollcall';
    }
    if (u && (u.role === 'Parent' || u.role === 'Student')) {
      const cid = getChildIds(u)[0] || u.linkedStudentId || u.username;
      if (!outpassForm.studentId) outpassForm.studentId = cid;
      if (!topupForm.studentId) topupForm.studentId = cid;
    }
    Promise.all([
      apiFetch('/api/hostel/summary'),
      apiFetch('/api/hostel/rooms'),
      apiFetch('/api/hostel/allocations'),
      apiFetch('/api/hostel/rollcalls'),
      apiFetch('/api/hostel/outpasses'),
      apiFetch('/api/hostel/mess/menu'),
      apiFetch('/api/hostel/mess/feedback'),
      apiFetch('/api/hostel/canteen/wallets')
    ])
      .then(([sRes, rmRes, alRes, rcRes, opRes, mnRes, fbRes, cwRes]) => {
        summary = sRes;
        rooms = rmRes.rooms || [];
        allocations = alRes.allocations || [];
        rollcalls = rcRes.rollcalls || [];
        outpasses = opRes.outpasses || [];
        menu = mnRes.menu || [];
        feedback = fbRes.feedback || [];
        wallets = cwRes.wallets || [];
        transactions = cwRes.transactions || [];
        const map: Record<string, string> = {};
        for (const a of allocations) map[a.studentId] = map[a.studentId] || 'present';
        rollStatusMap = map;
        if (wallets.length && !chargeForm.studentId) chargeForm.studentId = wallets[0].studentId;
      })
      .catch((err: any) => {
        loadError = err?.message || 'Failed to load Hostel & Mess data';
        showToast(loadError, true);
      })
      .finally(() => {
        loading = false;
      });
  }

  async function submitRollCall(user: UserProfile) {
    if (!allocations.length) return;
    try {
      const entries = allocations.map((a) => ({
        studentId: a.studentId,
        studentName: a.studentName,
        status: rollStatusMap[a.studentId] || 'present'
      }));
      await apiFetch('/api/hostel/rollcalls/bulk', {
        method: 'POST',
        body: JSON.stringify({ blockName: allocations[0]?.blockName || 'Kakatiya Boys Block', session: rollSession, entries })
      });
      showToast(`${rollSession} hostel roll-call saved (${entries.length} boarders)`);
      loadAll(user);
    } catch (err: any) {
      showToast(err.message, true);
    }
  }

  async function updateOutpass(id: number, status: string, user: UserProfile) {
    try {
      await apiFetch(`/api/hostel/outpasses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      showToast(`Outpass #${id} marked ${status}`);
      loadAll(user);
    } catch (err: any) {
      showToast(err.message, true);
    }
  }
</script>

<SchoolShell
  title={tr('Hostel, Mess & Canteen', 'హాస్టల్, మెస్ & క్యాంటీన్')}
  eyebrow="Residential Wing · Kakatiya & Rudrama Blocks · Telangana Mess"
  onUser={loadAll}
>
  {#snippet children(user)}
    {@const canManage = canAccess(user, 'Principal', 'Staff', 'Teacher')}
    {@const isWardenOrAdmin = canAccess(user, 'Principal', 'Staff')}
    {@const canTopup = canAccess(user, 'Principal', 'Staff', 'Accountant', 'Parent')}

    {#if loadError && !loading}
      <ErrorState message={loadError} onRetry={() => loadAll(user)} />
    {/if}

    <section class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-label">{tr('Hostel Occupancy', 'హాస్టల్ గదులు')}</div>
        <div class="kpi-value">{summary.occupiedBeds}/{summary.totalBeds}</div>
        <div class="kpi-sub">{rooms.length} residential rooms</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">{tr('Active Outpasses', 'అవుట్‌పాస్‌లు')}</div>
        <div class="kpi-value">{summary.activeOutpasses}</div>
        <div class="kpi-sub">OTP-verified gate pickup</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">{tr('Today Roll-Calls', 'నేటి హాజరు')}</div>
        <div class="kpi-value">{summary.todayRollcalls}</div>
        <div class="kpi-sub">Morning &amp; Night checks</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">{tr('Canteen Wallet Pool', 'క్యాంటీన్ బ్యాలెన్స్')}</div>
        <div class="kpi-value">{inr(summary.canteenFloatInr)}</div>
        <div class="kpi-sub">{wallets.length} active student wallets</div>
      </div>
    </section>

    {#if canAccess(user, 'Principal', 'Staff', 'Accountant')}
      <div style="margin-bottom: 16px;">
        <CampusOpsQueue {user} />
      </div>
    {/if}

    <section class="card">
      <div class="tabs">
        {#if canManage}
          <button type="button" class={`tab-btn ${tab === 'rollcall' ? 'active' : ''}`} onclick={() => (tab = 'rollcall')}>
            {tr('Night & Morning Roll-Call', 'హాస్టల్ హాజరు')}
          </button>
        {/if}
        <button type="button" class={`tab-btn ${tab === 'menu' ? 'active' : ''}`} onclick={() => (tab = 'menu')}>
          {tr('Telangana Mess Menu', 'వారపు మెస్ మెనూ')}
        </button>
        <button type="button" class={`tab-btn ${tab === 'outpass' ? 'active' : ''}`} onclick={() => (tab = 'outpass')}>
          {tr('Outing & Home-Pass OTP', 'అవుట్‌పాస్ OTP')}
        </button>
        <button type="button" class={`tab-btn ${tab === 'canteen' ? 'active' : ''}`} onclick={() => (tab = 'canteen')}>
          {tr('Canteen Wallet (₹)', 'క్యాంటీన్ వాలెట్ (₹)')}
        </button>
        <button type="button" class={`tab-btn ${tab === 'rooms' ? 'active' : ''}`} onclick={() => (tab = 'rooms')}>
          {tr('Rooms & Beds', 'గదులు & బెడ్లు')}
        </button>
      </div>

      {#key tab}
        <div class="tab-stage">
          {#if tab === 'rollcall' && canManage}
            <div class="card-header">
              <div>
                <h3>{rollSession} Hostel Attendance ({allocations.length} boarders)</h3>
                <small>Tap status chips per boarder — marking Absent triggers instant parent alert</small>
              </div>
              <div class="chip-row">
                <button type="button" class={`chip ${rollSession === 'Morning' ? 'active' : ''}`} onclick={() => (rollSession = 'Morning')}>Morning</button>
                <button type="button" class={`chip ${rollSession === 'Night' ? 'active' : ''}`} onclick={() => (rollSession = 'Night')}>Night</button>
                <button type="button" class="btn btn-primary btn-sm" onclick={() => submitRollCall(user)}>Save Roll-Call →</button>
              </div>
            </div>
            {#if allocations.length}
              <div class="task-grid" style="margin-bottom: 14px;">
                {#each allocations as a}
                  {@const cur = rollStatusMap[a.studentId] || 'present'}
                  <div class="list-item" style="flex-direction: column; align-items: stretch;">
                    <div style="display: flex; justify-content: space-between; align-items: center;">
                      <div>
                        <strong>{a.studentName}</strong>
                        <small>{a.studentId} · {a.roomNo} ({a.bedNo})</small>
                      </div>
                      <span class={`badge ${cur === 'present' ? 'good' : cur === 'absent' ? 'bad' : 'warn'}`}>{cur}</span>
                    </div>
                    <div class="chip-row" style="margin-top: 6px;">
                      {#each ['present', 'absent', 'outing', 'on-leave'] as st}
                        <button
                          type="button"
                          class={`chip ${cur === st ? 'active' : ''}`}
                          onclick={() => (rollStatusMap = { ...rollStatusMap, [a.studentId]: st })}
                        >
                          {st}
                        </button>
                      {/each}
                    </div>
                  </div>
                {/each}
              </div>
            {:else}
              <EmptyState title="No active hostel allocations" hint="Allocate rooms in the Rooms & Beds tab first." />
            {/if}

            {#if rollcalls.length}
              <h4 style="margin: 10px 0 8px;">Recent Roll-Call Log</h4>
              <div class="list-stack">
                {#each rollcalls.slice(0, 8) as r}
                  <div class="list-item">
                    <div><strong>{r.studentName} ({r.studentId})</strong><small>{r.blockName} · {r.rollDate} · {r.session} · By {r.markedBy}</small></div>
                    <span class={`badge ${r.status === 'present' ? 'good' : r.status === 'absent' ? 'bad' : 'warn'}`}>{r.status}</span>
                  </div>
                {/each}
              </div>
            {/if}
          {:else if tab === 'rooms'}
            <div class="card-header">
              <div><h3>Hostel Blocks &amp; Bed Occupancy</h3><small>Kakatiya Boys Block &amp; Rudrama Girls Block</small></div>
              {#if isWardenOrAdmin}
                <div class="chip-row">
                  <button class="btn btn-soft btn-sm" type="button" onclick={() => (roomOpen = true)}>+ Add Room</button>
                  <button class="btn btn-primary btn-sm" type="button" onclick={() => { if (!allocForm.roomId && rooms[0]) allocForm.roomId = String(rooms[0].id); allocOpen = true; }}>+ Assign Bed</button>
                </div>
              {/if}
            </div>
            <div class="task-grid" style="margin-bottom: 16px;">
              {#each rooms as rm}
                <div class="card" style="padding: 14px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                    <strong>{rm.roomNo} · {rm.blockName}</strong>
                    <span class={`badge ${rm.status === 'Full' ? 'warn' : 'good'}`}>{rm.occupied}/{rm.capacity} Beds</span>
                  </div>
                  <small style="color: var(--muted); display: block; margin-bottom: 8px;">{rm.wing} Wing · {rm.floorLabel} · Warden: {rm.wardenName}</small>
                  <div class="prog-track"><div class="prog-fill" style={`width: ${Math.round((rm.occupied / rm.capacity) * 100)}%`}></div></div>
                </div>
              {/each}
            </div>
            <h4 style="margin: 0 0 8px;">Assigned Boarders</h4>
            <div class="list-stack">
              {#if allocations.length}
                {#each allocations as al}
                  <div class="list-item">
                    <div>
                      <strong>{al.studentName} ({al.studentId})</strong>
                      <small>{al.classGrade} · {al.blockName} {al.roomNo} · {al.bedNo} · Warden: {al.wardenName}</small>
                    </div>
                    {#if al.guardianPhone && canManage}
                      <a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href={whatsappShareUrl(`Namaste! Hostel update for ${al.studentName} (${al.roomNo}, ${al.bedNo}) at Jananvarta Hanamkonda.`, al.guardianPhone)}>
                        WhatsApp Guardian
                      </a>
                    {/if}
                  </div>
                {/each}
              {:else}
                <EmptyState title="No room allocations visible" hint="Boarders assigned to your account will appear here." />
              {/if}
            </div>
          {:else if tab === 'outpass'}
            <div class="card-header">
              <div>
                <h3>Outing &amp; Home-Pass (OTP Verified Gate Pickup)</h3>
                <small>Every approved outpass generates a 6-digit pickup OTP verified at the school gate</small>
              </div>
              <button class="btn btn-primary btn-sm" type="button" onclick={() => (outpassOpen = true)}>+ Request Outpass</button>
            </div>
            <div class="list-stack">
              {#if outpasses.length}
                {#each outpasses as op}
                  <div class="list-item">
                    <div style="display: flex; align-items: center; gap: 12px;">
                      <QrSvg value={`HOSTEL-PASS:${op.id}:${op.studentId}:${op.otpCode}`} size={62} />
                      <div>
                        <strong>{op.studentName} ({op.studentId}) · {op.reason}</strong>
                        <small>To: {op.destination} · {op.leaveFrom} → {op.returnBy}</small>
                        <small style="display: block;">Pickup: {op.pickupPerson} · Gate OTP: <code class="mono">{op.otpCode}</code></small>
                      </div>
                    </div>
                    <div class="chip-row">
                      <span class={`badge ${op.status === 'Approved' || op.status === 'Returned' ? 'good' : op.status === 'Rejected' ? 'bad' : 'warn'}`}>{op.status}</span>
                      {#if op.status === 'Pending' && canAccess(user, 'Principal', 'Staff', 'Parent')}
                        <button class="btn btn-primary btn-sm" type="button" onclick={() => updateOutpass(op.id, 'Approved', user)}>Approve</button>
                      {/if}
                      {#if op.status === 'Approved' && isWardenOrAdmin}
                        <button class="btn btn-soft btn-sm" type="button" onclick={() => updateOutpass(op.id, 'Checked Out', user)}>Check Out</button>
                      {/if}
                      {#if op.status === 'Checked Out' && isWardenOrAdmin}
                        <button class="btn btn-soft btn-sm" type="button" onclick={() => updateOutpass(op.id, 'Returned', user)}>Mark Returned</button>
                      {/if}
                      <a class="btn btn-sm" target="_blank" rel="noopener" href={whatsappShareUrl(`Jananvarta Hostel Gate Pass #${op.id} for ${op.studentName}: Status ${op.status}. Pickup OTP: ${op.otpCode} (${op.leaveFrom} to ${op.returnBy}).`)}>
                        WhatsApp Pass
                      </a>
                    </div>
                  </div>
                {/each}
              {:else}
                <EmptyState title="No outpass requests" hint="Request a weekend home-pass or outing pass above." />
              {/if}
            </div>
          {:else if tab === 'menu'}
            <div class="card-header">
              <div><h3>Weekly Telangana Mess Menu</h3><small>Fresh balanced meals across Breakfast, Lunch, Evening Snacks &amp; Dinner</small></div>
            </div>
            <div class="grid-2" style="margin-bottom: 18px;">
              {#each menu as m}
                <div class="card" style="padding: 14px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                    <strong>{m.dayOfWeek}</strong>
                    {#if isWardenOrAdmin}
                      <button
                        class="btn btn-sm"
                        type="button"
                        onclick={() => {
                          menuEditDay = m.dayOfWeek;
                          menuForm = { breakfast: m.breakfast, lunch: m.lunch, snacks: m.snacks, dinner: m.dinner, specialNote: m.specialNote || '' };
                        }}
                      >Edit</button>
                    {/if}
                  </div>
                  <div class="list-stack" style="gap: 4px; font-size: 0.82rem;">
                    <div><strong>Breakfast:</strong> {m.breakfast}</div>
                    <div><strong>Lunch:</strong> {m.lunch}</div>
                    <div><strong>Snacks:</strong> {m.snacks}</div>
                    <div><strong>Dinner:</strong> {m.dinner}</div>
                    {#if m.specialNote}<small style="color: var(--primary);">★ {m.specialNote}</small>{/if}
                  </div>
                </div>
              {/each}
            </div>

            <div class="grid-2">
              <form
                class="card list-stack"
                style="padding: 14px;"
                onsubmit={async (e) => {
                  e.preventDefault();
                  try {
                    await apiFetch('/api/hostel/mess/feedback', { method: 'POST', body: JSON.stringify(fbForm) });
                    fbForm.comment = '';
                    showToast('Mess feedback submitted');
                    loadAll(user);
                  } catch (err: any) {
                    showToast(err.message, true);
                  }
                }}
              >
                <h4 style="margin: 0;">Rate Today’s Meal</h4>
                <div class="form-row">
                  <label class="field">Meal<select bind:value={fbForm.mealType}><option>Breakfast</option><option>Lunch</option><option>Snacks</option><option>Dinner</option></select></label>
                  <label class="field">Rating (1–5)<input type="number" min="1" max="5" bind:value={fbForm.rating} /></label>
                </div>
                <label class="field">Note<input bind:value={fbForm.comment} placeholder="e.g. Mudda pappu & avakaya was fresh!" /></label>
                <button class="btn btn-primary btn-sm" type="submit">Submit Meal Rating</button>
              </form>

              <div class="card list-stack" style="padding: 14px;">
                <h4 style="margin: 0;">Recent Mess Reviews</h4>
                {#if feedback.length}
                  {#each feedback.slice(0, 5) as f}
                    <div class="list-item">
                      <div><strong>{f.mealType} · {'★'.repeat(f.rating)}</strong><small>{f.comment || 'Rated meal'} — {f.studentName}</small></div>
                    </div>
                  {/each}
                {:else}
                  <small style="color: var(--muted);">No reviews yet today.</small>
                {/if}
              </div>
            </div>
          {:else}
            <div class="card-header">
              <div><h3>Student Canteen Wallets (₹)</h3><small>Cashless daily-capped snack &amp; milk counter</small></div>
              {#if canTopup}
                <button class="btn btn-primary btn-sm" type="button" onclick={() => (topupOpen = true)}>+ Top-Up Wallet (₹)</button>
              {/if}
            </div>
            <div class="grid-2">
              <div class="list-stack">
                {#each wallets as w}
                  <div class="list-item">
                    <div>
                      <strong>{w.studentName} ({w.studentId})</strong>
                      <small>Daily cap: {inr(w.dailyLimit)}</small>
                    </div>
                    <div class="chip-row">
                      <span class="badge good">{inr(w.balance)}</span>
                      {#if isWardenOrAdmin || user.role === 'Accountant'}
                        <button
                          class="btn btn-soft btn-sm"
                          type="button"
                          onclick={async () => {
                            try {
                              await apiFetch('/api/hostel/canteen/wallets/charge', {
                                method: 'POST',
                                body: JSON.stringify({ studentId: w.studentId, amount: chargeForm.amount, itemNote: chargeForm.itemNote })
                              });
                              showToast(`Deducted ${inr(chargeForm.amount)} from ${w.studentName}`);
                              loadAll(user);
                            } catch (err: any) {
                              showToast(err.message, true);
                            }
                          }}
                        >
                          Charge {inr(chargeForm.amount)}
                        </button>
                      {/if}
                    </div>
                  </div>
                {/each}
              </div>

              <div class="card list-stack" style="padding: 14px;">
                <h4 style="margin: 0;">Recent Canteen Ledger</h4>
                {#if transactions.length}
                  {#each transactions.slice(0, 8) as tx}
                    <div class="list-item">
                      <div><strong>{tx.studentId} · {tx.itemNote}</strong><small>{tx.txType} · By {tx.actor}</small></div>
                      <span class={`badge ${tx.txType === 'topup' ? 'good' : 'info'}`}>{tx.txType === 'topup' ? '+' : '-'}{inr(tx.amount)}</span>
                    </div>
                  {/each}
                {:else}
                  <small style="color: var(--muted);">No canteen transactions yet.</small>
                {/if}
              </div>
            </div>
          {/if}
        </div>
      {/key}
    </section>

    <Drawer open={roomOpen} title="Add Hostel Room" onClose={() => (roomOpen = false)}>
      <form class="list-stack" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/hostel/rooms', { method: 'POST', body: JSON.stringify(roomForm) }); roomOpen = false; showToast('Room added'); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field">Block Name<input required bind:value={roomForm.blockName} /></label>
        <div class="form-row">
          <label class="field">Room No<input required bind:value={roomForm.roomNo} placeholder="KB-103" /></label>
          <label class="field">Wing<select bind:value={roomForm.wing}><option>Boys</option><option>Girls</option><option>Staff</option></select></label>
        </div>
        <div class="form-row">
          <label class="field">Capacity<input type="number" min="1" max="20" bind:value={roomForm.capacity} /></label>
          <label class="field">Warden<input bind:value={roomForm.wardenName} /></label>
        </div>
        <button class="btn btn-primary" type="submit">Save Room</button>
      </form>
    </Drawer>

    <Drawer open={allocOpen} title="Assign Hostel Bed" onClose={() => (allocOpen = false)}>
      <form class="list-stack" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/hostel/allocations', { method: 'POST', body: JSON.stringify(allocForm) }); allocOpen = false; showToast('Bed assigned'); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
        <div class="form-row">
          <label class="field">Student ID<input required bind:value={allocForm.studentId} placeholder="STU-901" /></label>
          <label class="field">Student Name<input required bind:value={allocForm.studentName} /></label>
        </div>
        <div class="form-row">
          <label class="field">Room<select bind:value={allocForm.roomId}>{#each rooms as r}<option value={String(r.id)}>{r.roomNo} ({r.occupied}/{r.capacity})</option>{/each}</select></label>
          <label class="field">Bed No<input required bind:value={allocForm.bedNo} /></label>
        </div>
        <label class="field">Guardian Phone<input bind:value={allocForm.guardianPhone} /></label>
        <button class="btn btn-primary" type="submit">Assign Bed</button>
      </form>
    </Drawer>

    <Drawer open={outpassOpen} title="Request Hostel Outpass" onClose={() => (outpassOpen = false)}>
      <form class="list-stack" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/hostel/outpasses', { method: 'POST', body: JSON.stringify(outpassForm) }); outpassOpen = false; showToast('Outpass submitted with OTP'); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
        <div class="form-row">
          <label class="field">Student ID<input required bind:value={outpassForm.studentId} placeholder="STU-901" /></label>
          <label class="field">Student Name<input required bind:value={outpassForm.studentName} placeholder="Aarav Kumar" /></label>
        </div>
        <label class="field">Reason<input required bind:value={outpassForm.reason} placeholder="Weekend Home Visit / Medical" /></label>
        <label class="field">Destination<input required bind:value={outpassForm.destination} /></label>
        <div class="form-row">
          <label class="field">Leave From<input required bind:value={outpassForm.leaveFrom} placeholder="2026-12-20 16:00" /></label>
          <label class="field">Return By<input required bind:value={outpassForm.returnBy} placeholder="2026-12-21 19:00" /></label>
        </div>
        <label class="field">Authorized Pickup Person<input required bind:value={outpassForm.pickupPerson} /></label>
        <button class="btn btn-primary" type="submit">Generate OTP Outpass</button>
      </form>
    </Drawer>

    <Drawer open={topupOpen} title="Canteen Wallet Top-Up (₹)" onClose={() => (topupOpen = false)}>
      <form class="list-stack" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch('/api/hostel/canteen/wallets/topup', { method: 'POST', body: JSON.stringify(topupForm) }); topupOpen = false; showToast(`Added ${inr(topupForm.amount)} to wallet`); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
        <div class="form-row">
          <label class="field">Student ID<input required bind:value={topupForm.studentId} placeholder="STU-901" /></label>
          <label class="field">Amount (₹)<input type="number" min="10" required bind:value={topupForm.amount} /></label>
        </div>
        <label class="field">Note<input bind:value={topupForm.note} /></label>
        <div style="display:flex;align-items:center;gap:12px;padding:10px;border:1px solid var(--border);border-radius:10px;">
          <QrSvg value={`upi://pay?pa=jananvarta.canteen@sbi&pn=Jananvarta%20Canteen&am=${topupForm.amount}&cu=INR&tn=${topupForm.studentId}`} size={74} />
          <small style="color: var(--muted);">Scan with PhonePe / GPay / Paytm or confirm counter recharge.</small>
        </div>
        <button class="btn btn-primary" type="submit">Credit Canteen Wallet</button>
      </form>
    </Drawer>

    <Drawer open={Boolean(menuEditDay)} title={`Edit Mess Menu · ${menuEditDay}`} onClose={() => (menuEditDay = '')}>
      <form class="list-stack" onsubmit={async (e) => { e.preventDefault(); try { await apiFetch(`/api/hostel/mess/menu/${encodeURIComponent(menuEditDay)}`, { method: 'PUT', body: JSON.stringify(menuForm) }); menuEditDay = ''; showToast('Mess menu updated'); loadAll(user); } catch (err: any) { showToast(err.message, true); } }}>
        <label class="field">Breakfast<input required bind:value={menuForm.breakfast} /></label>
        <label class="field">Lunch<input required bind:value={menuForm.lunch} /></label>
        <label class="field">Snacks<input required bind:value={menuForm.snacks} /></label>
        <label class="field">Dinner<input required bind:value={menuForm.dinner} /></label>
        <label class="field">Special Note<input bind:value={menuForm.specialNote} /></label>
        <button class="btn btn-primary" type="submit">Save Menu</button>
      </form>
    </Drawer>
  {/snippet}
</SchoolShell>
