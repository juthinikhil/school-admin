<script lang="ts">
  import { page } from '$app/state';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import CampusOpsQueue from '#lib/components/os/CampusOpsQueue.svelte';
  import ConfirmDialog from '#lib/components/ConfirmDialog.svelte';
  import Drawer from '#lib/components/Drawer.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import QrSvg from '#lib/components/QrSvg.svelte';
  import { getActiveUrl, readTabParam, selectTab } from '#lib/tabs.svelte';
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
  let canteenItems = $state<any[]>([]);

  let rollSession = $state<'Morning' | 'Night'>('Night');
  let rollStatusMap = $state<Record<string, string>>({});

  let roomOpen = $state(false);
  let editingRoomId = $state<number | null>(null);
  let deleteRoomTarget = $state<any | null>(null);
  let roomForm = $state({ blockName: 'Kakatiya Boys Block', roomNo: '', floorLabel: '2nd Floor', wing: 'Boys', capacity: 4, wardenName: 'Sri Venkat Rao', status: 'Available' });
  let allocOpen = $state(false);
  let vacateTarget = $state<any | null>(null);
  let allocForm = $state({ studentId: '', studentName: '', classGrade: 'Class 9', roomId: '', bedNo: 'Bed-A', guardianPhone: '+91-98490-' });
  let outpassOpen = $state(false);
  let outpassForm = $state({ studentId: '', studentName: '', reason: '', destination: 'Subedari, Hanamkonda', leaveFrom: '', returnBy: '', pickupPerson: 'Parent / Guardian' });
  let checkoutTarget = $state<any | null>(null);
  let checkoutOtp = $state('');
  let topupOpen = $state(false);
  let topupForm = $state({ studentId: '', studentName: '', amount: 200, note: 'UPI Canteen Recharge' });
  let chargeForm = $state({ studentId: '', amount: 30, itemNote: 'Evening Milk & Snacks' });
  let itemOpen = $state(false);
  let editingItemId = $state<number | null>(null);
  let deleteItemTarget = $state<any | null>(null);
  let itemForm = $state({ name: '', category: 'Snacks', price: 20, available: true });
  let fbForm = $state({ mealType: 'Lunch', rating: 5, comment: '' });
  let menuEditDay = $state('');
  let menuForm = $state({ breakfast: '', lunch: '', snacks: '', dinner: '', specialNote: '' });

  const HOSTEL_TABS = ['rollcall', 'rooms', 'outpass', 'menu', 'canteen'] as const;
  let defaultTab = $state<'rollcall' | 'menu'>('menu');

  $effect(() => {
    const t = readTabParam(HOSTEL_TABS, defaultTab);
    if (t) tab = t;
  });

  function loadAll(u?: UserProfile) {
    loading = true;
    loadError = '';
    if (u) {
      defaultTab = canAccess(u, 'Principal', 'Teacher', 'Staff') ? 'rollcall' : 'menu';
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
      apiFetch('/api/hostel/canteen/wallets'),
      apiFetch('/api/hostel/canteen/menu').catch(() => ({ items: [] }))
    ])
      .then(([sRes, rmRes, alRes, rcRes, opRes, mnRes, fbRes, cwRes, cmRes]) => {
        summary = sRes;
        rooms = rmRes.rooms || [];
        allocations = alRes.allocations || [];
        rollcalls = rcRes.rollcalls || [];
        outpasses = opRes.outpasses || [];
        menu = mnRes.menu || [];
        feedback = fbRes.feedback || [];
        wallets = cwRes.wallets || [];
        transactions = cwRes.transactions || [];
        canteenItems = cmRes.items || [];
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

  async function updateOutpass(id: number, status: string, user: UserProfile, otpCode?: string) {
    try {
      const payload: Record<string, any> = { status };
      if (otpCode) payload.otpCode = otpCode.trim();
      await apiFetch(`/api/hostel/outpasses/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload)
      });
      showToast(`Outpass #${id} marked ${status}`);
      checkoutTarget = null;
      checkoutOtp = '';
      loadAll(user);
    } catch (err: any) {
      showToast(err.message, true);
    }
  }
</script>

<SchoolShell
  title={tr('Hostel & Mess', 'హాస్టల్ & మెస్')}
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
          <button type="button" class={`tab-btn ${tab === 'rollcall' ? 'active' : ''}`} onclick={() => selectTab('rollcall', defaultTab)}>
            {tr('Night & Morning Roll-Call', 'హాస్టల్ హాజరు')}
          </button>
        {/if}
        <button type="button" class={`tab-btn ${tab === 'menu' ? 'active' : ''}`} onclick={() => selectTab('menu', defaultTab)}>
          {tr('Telangana Mess Menu', 'వారపు మెస్ మెనూ')}
        </button>
        <button type="button" class={`tab-btn ${tab === 'outpass' ? 'active' : ''}`} onclick={() => selectTab('outpass', defaultTab)}>
          {tr('Outing & Home-Pass OTP', 'అవుట్‌పాస్ OTP')}
        </button>
        <button type="button" class={`tab-btn ${tab === 'canteen' ? 'active' : ''}`} onclick={() => selectTab('canteen', defaultTab)}>
          {tr('Canteen & Wallet (₹)', 'క్యాంటీన్ & వాలెట్ (₹)')}
        </button>
        <button type="button" class={`tab-btn ${tab === 'rooms' ? 'active' : ''}`} onclick={() => selectTab('rooms', defaultTab)}>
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
                  <button
                    class="btn btn-soft btn-sm"
                    type="button"
                    onclick={() => {
                      editingRoomId = null;
                      roomForm = { blockName: 'Kakatiya Boys Block', roomNo: '', floorLabel: '2nd Floor', wing: 'Boys', capacity: 4, wardenName: 'Sri Venkat Rao', status: 'Available' };
                      roomOpen = true;
                    }}
                  >+ Add Room</button>
                  <button class="btn btn-primary btn-sm" type="button" onclick={() => { if (!allocForm.roomId && rooms[0]) allocForm.roomId = String(rooms[0].id); allocOpen = true; }}>+ Assign Bed</button>
                </div>
              {/if}
            </div>
            <div class="task-grid" style="margin-bottom: 16px;">
              {#each rooms as rm}
                <div class="card" style="padding: 14px;">
                  <div style="display: flex; justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 6px;">
                    <strong>{rm.roomNo} · {rm.blockName}</strong>
                    <span class={`badge ${rm.status === 'Full' ? 'warn' : rm.status === 'Maintenance' ? 'bad' : 'good'}`}>{rm.occupied}/{rm.capacity} Beds</span>
                  </div>
                  <small style="color: var(--muted); display: block; margin-bottom: 8px;">{rm.wing} Wing · {rm.floorLabel} · Warden: {rm.wardenName}</small>
                  <div class="prog-track"><div class="prog-fill" style={`width: ${Math.round((rm.occupied / Math.max(1, rm.capacity)) * 100)}%`}></div></div>
                  {#if isWardenOrAdmin}
                    <div class="chip-row" style="margin-top: 10px;">
                      <button
                        class="btn btn-sm"
                        type="button"
                        onclick={() => {
                          editingRoomId = rm.id;
                          roomForm = { blockName: rm.blockName, roomNo: rm.roomNo, floorLabel: rm.floorLabel || '1st Floor', wing: rm.wing || 'Boys', capacity: Number(rm.capacity || 4), wardenName: rm.wardenName || '', status: rm.status || 'Available' };
                          roomOpen = true;
                        }}
                      >Edit</button>
                      <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteRoomTarget = rm)}>Delete</button>
                    </div>
                  {/if}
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
                    <div class="chip-row">
                      {#if al.guardianPhone && canManage}
                        <a class="btn btn-soft btn-sm" target="_blank" rel="noopener" href={whatsappShareUrl(`Namaste! Hostel update for ${al.studentName} (${al.roomNo}, ${al.bedNo}) at Jananvarta Hanamkonda.`, al.guardianPhone)}>
                          WhatsApp Guardian
                        </a>
                      {/if}
                      {#if isWardenOrAdmin}
                        <button class="btn btn-danger btn-sm" type="button" onclick={() => (vacateTarget = al)}>Vacate</button>
                      {/if}
                    </div>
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
                        <button class="btn btn-danger btn-sm" type="button" onclick={() => updateOutpass(op.id, 'Rejected', user)}>Reject</button>
                      {/if}
                      {#if op.status === 'Approved' && isWardenOrAdmin}
                        <button class="btn btn-soft btn-sm" type="button" onclick={() => { checkoutTarget = op; checkoutOtp = ''; }}>Verify OTP &amp; Check Out</button>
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
            {@const canCanteenAdmin = isWardenOrAdmin || user.role === 'Accountant'}
            <div class="card-header">
              <div><h3>Canteen Menu &amp; Student Wallets (₹)</h3><small>Cashless daily-capped snack &amp; milk counter with live item menu</small></div>
              <div class="chip-row">
                {#if canCanteenAdmin}
                  <button
                    class="btn btn-soft btn-sm"
                    type="button"
                    onclick={() => {
                      editingItemId = null;
                      itemForm = { name: '', category: 'Snacks', price: 20, available: true };
                      itemOpen = true;
                    }}
                  >+ Add Menu Item</button>
                {/if}
                {#if canTopup}
                  <button class="btn btn-primary btn-sm" type="button" onclick={() => (topupOpen = true)}>+ Top-Up Wallet (₹)</button>
                {/if}
              </div>
            </div>

            <div class="soft-panel" style="margin-bottom: 16px;">
              <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
                <div>
                  <strong>Today’s Canteen Menu ({canteenItems.length})</strong>
                  <small>Tap any item below to load it into the quick wallet charge bar.</small>
                </div>
                {#if canCanteenAdmin}
                  <div class="chip-row">
                    <label class="field" style="flex-direction:row;align-items:center;gap:6px;margin:0;">
                      <span style="font-size:0.72rem;white-space:nowrap;">Item</span>
                      <input style="width:11rem;height:2rem;" bind:value={chargeForm.itemNote} placeholder="Snack / drink" />
                    </label>
                    <label class="field" style="flex-direction:row;align-items:center;gap:6px;margin:0;">
                      <span style="font-size:0.72rem;">₹</span>
                      <input style="width:5.25rem;height:2rem;" type="number" min="1" bind:value={chargeForm.amount} />
                    </label>
                  </div>
                {/if}
              </div>
              {#if canteenItems.length}
                <div class="task-grid">
                  {#each canteenItems as item (item.id)}
                    <div class="card" style="padding: 12px;">
                      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
                        <div>
                          <strong>{item.name}</strong>
                          <small>{item.category} · {item.available ? 'Available' : 'Sold Out'}</small>
                        </div>
                        <span class={`badge ${item.available ? 'good' : 'warn'}`}>{inr(item.price)}</span>
                      </div>
                      <div class="chip-row" style="margin-top: 8px;">
                        {#if canCanteenAdmin && item.available}
                          <button
                            class={`chip ${chargeForm.itemNote === item.name ? 'active' : ''}`}
                            type="button"
                            onclick={() => (chargeForm = { ...chargeForm, amount: Number(item.price), itemNote: item.name })}
                          >Select</button>
                        {/if}
                        {#if canCanteenAdmin}
                          <button
                            class="btn btn-sm"
                            type="button"
                            onclick={() => {
                              editingItemId = item.id;
                              itemForm = { name: item.name, category: item.category || 'Snacks', price: Number(item.price), available: Boolean(item.available) };
                              itemOpen = true;
                            }}
                          >Edit</button>
                          <button class="btn btn-danger btn-sm" type="button" onclick={() => (deleteItemTarget = item)}>Delete</button>
                        {/if}
                      </div>
                    </div>
                  {/each}
                </div>
              {:else}
                <EmptyState title="No canteen menu items yet" hint="Add snacks, drinks, and healthy bowls to charge student wallets in one tap." />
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
                      {#if canCanteenAdmin}
                        <button
                          class="btn btn-soft btn-sm"
                          type="button"
                          onclick={async () => {
                            try {
                              await apiFetch('/api/hostel/canteen/wallets/charge', {
                                method: 'POST',
                                body: JSON.stringify({ studentId: w.studentId, amount: Number(chargeForm.amount), itemNote: chargeForm.itemNote })
                              });
                              showToast(`Deducted ${inr(chargeForm.amount)} (${chargeForm.itemNote}) from ${w.studentName}`);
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

    <Drawer open={roomOpen} title={editingRoomId ? 'Edit Hostel Room' : 'Add Hostel Room'} onClose={() => (roomOpen = false)}>
      <form
        class="list-stack"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            if (editingRoomId) {
              await apiFetch(`/api/hostel/rooms/${editingRoomId}`, { method: 'PATCH', body: JSON.stringify(roomForm) });
              showToast('Room updated');
            } else {
              await apiFetch('/api/hostel/rooms', { method: 'POST', body: JSON.stringify(roomForm) });
              showToast('Room added');
            }
            roomOpen = false;
            editingRoomId = null;
            loadAll(user);
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field">Block Name<input required bind:value={roomForm.blockName} /></label>
        <div class="form-row">
          <label class="field">Room No<input required bind:value={roomForm.roomNo} placeholder="KB-103" /></label>
          <label class="field">Floor<input bind:value={roomForm.floorLabel} placeholder="2nd Floor" /></label>
        </div>
        <div class="form-row">
          <label class="field">Wing<select bind:value={roomForm.wing}><option>Boys</option><option>Girls</option><option>Staff</option></select></label>
          <label class="field">Capacity<input type="number" min="1" max="20" bind:value={roomForm.capacity} /></label>
        </div>
        <div class="form-row">
          <label class="field">Warden<input bind:value={roomForm.wardenName} /></label>
          {#if editingRoomId}
            <label class="field">Status<select bind:value={roomForm.status}><option>Available</option><option>Full</option><option>Maintenance</option></select></label>
          {/if}
        </div>
        <button class="btn btn-primary" type="submit">{editingRoomId ? 'Update Room' : 'Save Room'}</button>
      </form>
    </Drawer>

    <Drawer open={itemOpen} title={editingItemId ? 'Edit Canteen Menu Item' : 'Add Canteen Menu Item'} onClose={() => (itemOpen = false)}>
      <form
        class="list-stack"
        onsubmit={async (e) => {
          e.preventDefault();
          try {
            if (editingItemId) {
              await apiFetch(`/api/hostel/canteen/menu/${editingItemId}`, { method: 'PATCH', body: JSON.stringify(itemForm) });
              showToast('Menu item updated');
            } else {
              await apiFetch('/api/hostel/canteen/menu', { method: 'POST', body: JSON.stringify(itemForm) });
              showToast('Menu item added');
            }
            itemOpen = false;
            editingItemId = null;
            loadAll(user);
          } catch (err: any) {
            showToast(err.message, true);
          }
        }}
      >
        <label class="field">Item Name<input required bind:value={itemForm.name} placeholder="e.g. Hot Badam Milk" /></label>
        <div class="form-row">
          <label class="field">Category<select bind:value={itemForm.category}><option>Snacks</option><option>Drinks</option><option>Healthy</option><option>Tiffin</option><option>Stationery</option></select></label>
          <label class="field">Price (₹)<input type="number" min="1" step="1" required bind:value={itemForm.price} /></label>
        </div>
        <label class="remember-row" style="display:flex;align-items:center;gap:8px;">
          <input type="checkbox" bind:checked={itemForm.available} />
          <span>Available at counter today</span>
        </label>
        <button class="btn btn-primary" type="submit">{editingItemId ? 'Update Item' : 'Add Item'}</button>
      </form>
    </Drawer>

    <Drawer open={checkoutTarget !== null} title={checkoutTarget ? `Verify Gate OTP · ${checkoutTarget.studentName}` : 'Verify Gate OTP'} onClose={() => (checkoutTarget = null)}>
      {#if checkoutTarget}
        <form
          class="list-stack"
          onsubmit={(e) => {
            e.preventDefault();
            updateOutpass(checkoutTarget.id, 'Checked Out', user, checkoutOtp);
          }}
        >
          <small style="color: var(--muted);">Confirm the 6-digit pickup OTP shown on the guardian’s WhatsApp pass before releasing {checkoutTarget.studentName}.</small>
          <label class="field">
            6-Digit Gate OTP
            <input required maxlength={6} pattern="[0-9]&#123;6&#125;" placeholder="Enter 6-digit OTP" bind:value={checkoutOtp} />
          </label>
          <button class="btn btn-primary" type="submit">Confirm OTP &amp; Check Out</button>
        </form>
      {/if}
    </Drawer>

    <ConfirmDialog
      open={deleteRoomTarget !== null}
      title={deleteRoomTarget ? `Delete room ${deleteRoomTarget.roomNo}?` : 'Delete room'}
      message={deleteRoomTarget ? `Removes ${deleteRoomTarget.blockName} ${deleteRoomTarget.roomNo}. Occupied rooms must be vacated first.` : ''}
      confirmLabel="Delete Room"
      danger
      onCancel={() => (deleteRoomTarget = null)}
      onConfirm={async () => {
        if (!deleteRoomTarget) return;
        try {
          await apiFetch(`/api/hostel/rooms/${deleteRoomTarget.id}`, { method: 'DELETE' });
          showToast(`Deleted room ${deleteRoomTarget.roomNo}`);
          deleteRoomTarget = null;
          loadAll(user);
        } catch (err: any) {
          showToast(err.message, true);
        }
      }}
    />

    <ConfirmDialog
      open={vacateTarget !== null}
      title={vacateTarget ? `Vacate bed for ${vacateTarget.studentName}?` : 'Vacate bed'}
      message={vacateTarget ? `Marks ${vacateTarget.studentName} as vacated from ${vacateTarget.roomNo} (${vacateTarget.bedNo}) and frees the bed.` : ''}
      confirmLabel="Vacate Bed"
      danger
      onCancel={() => (vacateTarget = null)}
      onConfirm={async () => {
        if (!vacateTarget) return;
        try {
          await apiFetch(`/api/hostel/allocations/${vacateTarget.id}`, { method: 'DELETE' });
          showToast(`Vacated bed for ${vacateTarget.studentName}`);
          vacateTarget = null;
          loadAll(user);
        } catch (err: any) {
          showToast(err.message, true);
        }
      }}
    />

    <ConfirmDialog
      open={deleteItemTarget !== null}
      title={deleteItemTarget ? `Delete "${deleteItemTarget.name}"?` : 'Delete menu item'}
      message="Removes this item from the canteen counter menu."
      confirmLabel="Delete Item"
      danger
      onCancel={() => (deleteItemTarget = null)}
      onConfirm={async () => {
        if (!deleteItemTarget) return;
        try {
          await apiFetch(`/api/hostel/canteen/menu/${deleteItemTarget.id}`, { method: 'DELETE' });
          showToast(`Deleted ${deleteItemTarget.name}`);
          deleteItemTarget = null;
          loadAll(user);
        } catch (err: any) {
          showToast(err.message, true);
        }
      }}
    />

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
