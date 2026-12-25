<script lang="ts">
  import { Check, DoorOpen, Plus, Wallet, X } from '@lucide/svelte';
  import { apiFetch, inr, showToast, type UserProfile } from '#lib/school.svelte';

  interface OutpassItem {
    id: string | number;
    studentId: string;
    studentName: string;
    reason?: string;
    destination?: string;
    status: string;
    returnBy?: string;
  }

  interface WalletItem {
    studentId: string;
    studentName: string;
    balance: number;
  }

  let { user }: { user: UserProfile } = $props();

  let tab = $state<'outpasses' | 'wallets'>('outpasses');
  let loading = $state(false);
  let busyId = $state<string | null>(null);
  let outpasses = $state<OutpassItem[]>([]);
  let wallets = $state<WalletItem[]>([]);

  let canDecideOutpass = $derived(['Principal', 'Staff', 'Parent', 'Admin'].includes(user.role));
  let canTopupWallet = $derived(
    ['Principal', 'Staff', 'Accountant', 'Parent', 'Admin'].includes(user.role)
  );

  async function loadQueue(isCancelled: () => boolean) {
    loading = true;
    try {
      const [opRes, wRes] = await Promise.all([
        apiFetch<{ outpasses?: OutpassItem[] }>('/api/hostel/outpasses').catch(() => ({
          outpasses: []
        })),
        apiFetch<{ wallets?: WalletItem[] }>('/api/hostel/canteen/wallets').catch(() => ({
          wallets: []
        }))
      ]);
      if (isCancelled()) return;
      outpasses = Array.isArray(opRes.outpasses) ? opRes.outpasses : [];
      wallets = Array.isArray(wRes.wallets) ? wRes.wallets : [];
    } finally {
      if (!isCancelled()) loading = false;
    }
  }

  $effect(() => {
    let cancelled = false;
    loadQueue(() => cancelled);
    return () => {
      cancelled = true;
    };
  });

  async function updateOutpass(op: OutpassItem, status: 'Approved' | 'Rejected') {
    if (!canDecideOutpass || busyId) return;
    busyId = `op-${op.id}`;
    try {
      await apiFetch(`/api/hostel/outpasses/${encodeURIComponent(String(op.id))}`, {
        method: 'PATCH',
        body: JSON.stringify({ status })
      });
      outpasses = outpasses.map((item) => (item.id === op.id ? { ...item, status } : item));
      showToast(`Outpass ${status.toLowerCase()} for ${op.studentName}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not update outpass';
      showToast(msg, true);
    } finally {
      busyId = null;
    }
  }

  async function topupWallet(w: WalletItem, amount: number) {
    if (!canTopupWallet || busyId) return;
    busyId = `w-${w.studentId}-${amount}`;
    try {
      const res = await apiFetch<{ balance?: number }>('/api/hostel/canteen/wallets/topup', {
        method: 'POST',
        body: JSON.stringify({ studentId: w.studentId, amount, note: 'Quick OS Top-Up' })
      });
      const nextBalance =
        typeof res.balance === 'number' && Number.isFinite(res.balance)
          ? res.balance
          : Number(w.balance || 0) + amount;
      wallets = wallets.map((item) =>
        item.studentId === w.studentId ? { ...item, balance: nextBalance } : item
      );
      showToast(`Added ${inr(amount)} to ${w.studentName}'s wallet`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Wallet top-up failed';
      showToast(msg, true);
    } finally {
      busyId = null;
    }
  }

  function statusTone(status: string): string {
    if (/approved|returned/i.test(status)) return 'good';
    if (/rejected/i.test(status)) return 'bad';
    return 'warn';
  }
</script>

<section class="ops-card card" aria-label="Campus Operations Queue">
  <div class="ops-head">
    <h3 class="ops-title">Campus Ops Queue</h3>
    <div class="ops-tabs" role="tablist" aria-label="Operations queue sections">
      <button
        id="ops-tab-outpasses"
        type="button"
        role="tab"
        class="ops-tab"
        class:active={tab === 'outpasses'}
        aria-selected={tab === 'outpasses'}
        aria-controls="ops-panel-outpasses"
        onclick={() => (tab = 'outpasses')}
      >
        <DoorOpen size={13} aria-hidden="true" />
        Outpasses
        <span class="ops-count tabular">{outpasses.length}</span>
      </button>
      <button
        id="ops-tab-wallets"
        type="button"
        role="tab"
        class="ops-tab"
        class:active={tab === 'wallets'}
        aria-selected={tab === 'wallets'}
        aria-controls="ops-panel-wallets"
        onclick={() => (tab = 'wallets')}
      >
        <Wallet size={13} aria-hidden="true" />
        Canteen
        <span class="ops-count tabular">{wallets.length}</span>
      </button>
    </div>
  </div>

  {#if tab === 'outpasses'}
    <div
      id="ops-panel-outpasses"
      role="tabpanel"
      aria-labelledby="ops-tab-outpasses"
    >
      {#if loading}
        <div class="ops-empty">Syncing campus ops queue…</div>
      {:else if outpasses.length}
        <div class="ops-list">
          {#each outpasses as op (op.id)}
            <div class="ops-row">
              <div class="ops-main">
                <div class="ops-title-line">
                  <strong>{op.studentName}</strong>
                  <span class={`badge ${statusTone(op.status)}`}>{op.status}</span>
                </div>
                <small>
                  {op.destination || 'Local'}{op.reason ? ` · ${op.reason}` : ''}
                  {#if op.returnBy}
                    <span class="tabular"> · Return {op.returnBy}</span>
                  {/if}
                </small>
              </div>
              {#if canDecideOutpass && /pending/i.test(op.status)}
                <div class="ops-actions">
                  <button
                    type="button"
                    class="ops-act-btn is-approve"
                    disabled={busyId === `op-${op.id}`}
                    aria-label={`Approve outpass for ${op.studentName}`}
                    title="Approve outpass"
                    onclick={() => updateOutpass(op, 'Approved')}
                  >
                    <Check size={14} />
                  </button>
                  <button
                    type="button"
                    class="ops-act-btn is-reject"
                    disabled={busyId === `op-${op.id}`}
                    aria-label={`Reject outpass for ${op.studentName}`}
                    title="Reject outpass"
                    onclick={() => updateOutpass(op, 'Rejected')}
                  >
                    <X size={14} />
                  </button>
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {:else}
        <div class="ops-empty">No hostel outpass requests in queue.</div>
      {/if}
    </div>
  {:else}
    <div
      id="ops-panel-wallets"
      role="tabpanel"
      aria-labelledby="ops-tab-wallets"
    >
      {#if loading}
        <div class="ops-empty">Syncing canteen wallets…</div>
      {:else if wallets.length}
        <div class="ops-list">
          {#each wallets as w (w.studentId)}
            <div class="ops-row">
              <div class="ops-main">
                <strong>{w.studentName}</strong>
                <small class="tabular">
                  {w.studentId} · Balance: <span class="money-pos">{inr(w.balance)}</span>
                </small>
              </div>
              {#if canTopupWallet}
                <div class="ops-actions">
                  <button
                    type="button"
                    class="ops-topup-btn"
                    disabled={busyId === `w-${w.studentId}-100`}
                    onclick={() => topupWallet(w, 100)}
                  >
                    <Plus size={11} />
                    ₹100
                  </button>
                  <button
                    type="button"
                    class="ops-topup-btn is-accent"
                    disabled={busyId === `w-${w.studentId}-500`}
                    onclick={() => topupWallet(w, 500)}
                  >
                    <Plus size={11} />
                    ₹500
                  </button>
                </div>
              {/if}
            </div>
          {/each}
        </div>
      {:else}
        <div class="ops-empty">No canteen wallets found.</div>
      {/if}
    </div>
  {/if}
</section>

<style>
  .ops-card {
    padding: 0;
    overflow: hidden;
    border-radius: var(--radius-panel);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-raised-sm);
  }

  .ops-head {
    display: flex;
    flex-direction: column;
    gap: 0.625rem;
    padding: 0.875rem 1rem 0.75rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .ops-title {
    margin: 0;
    font-family: var(--font-display);
    font-size: var(--text-h3);
    font-weight: 600;
    letter-spacing: -0.015em;
    color: var(--ink-primary);
  }

  .ops-tabs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.25rem;
    padding: 0.25rem;
    border-radius: var(--radius-control);
    background-color: var(--bg-subtle);
    border: 1px solid transparent;
    box-shadow: var(--shadow-inset-sm);
  }

  .ops-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
    height: 1.75rem;
    padding: 0 0.625rem;
    border-radius: calc(var(--radius-control) - 3px);
    border: 1px solid transparent;
    background: transparent;
    color: var(--ink-secondary);
    font-family: var(--font-sans);
    font-size: 0.78rem;
    font-weight: 500;
    cursor: pointer;
    transition:
      background-color var(--dur-ui) var(--ease-os),
      color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .ops-tab:hover {
    color: var(--ink-primary);
    background-color: color-mix(in srgb, var(--bg-surface) 55%, transparent);
  }

  .ops-tab.active {
    background-color: var(--bg-surface);
    border-color: var(--border-subtle);
    color: var(--ink-primary);
    font-weight: 600;
    box-shadow: var(--shadow-raised-xs);
  }

  .ops-tab.active:hover:not(:active) {
    transform: translateY(-1px);
    box-shadow: var(--shadow-raised-sm);
  }

  .ops-tab:active {
    transform: translateY(0);
    box-shadow: var(--shadow-inset-sm);
    transition-duration: var(--dur-press);
  }

  .ops-count {
    padding: 0 0.3125rem;
    border-radius: var(--radius-tag);
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    font-family: var(--font-mono);
    font-size: 0.68rem;
    color: var(--ink-muted);
  }

  .ops-list {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    max-height: 20rem;
    margin: 0.75rem;
    padding: 0.375rem;
    border-radius: var(--radius-panel);
    border: 1px solid transparent;
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    overflow-y: auto;
  }

  .ops-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.625rem 0.75rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-raised-xs);
    transition:
      box-shadow var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .ops-row:hover {
    transform: translateY(-1px);
    box-shadow: var(--shadow-raised-sm);
  }

  .ops-main {
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
    min-width: 0;
  }

  .ops-title-line {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4375rem;
  }

  .ops-main strong {
    font-size: var(--text-sm);
    font-weight: 500;
    color: var(--ink-primary);
  }

  .ops-main small {
    font-size: 0.73rem;
    color: var(--ink-muted);
  }

  .ops-actions {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    flex-shrink: 0;
  }

  .ops-act-btn {
    width: 1.75rem;
    height: 1.75rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-raised-xs);
    display: inline-grid;
    place-items: center;
    cursor: pointer;
    transition:
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .ops-act-btn.is-approve {
    color: var(--status-ok);
  }

  .ops-act-btn.is-approve:hover:not(:disabled) {
    background-color: var(--status-ok-wash);
    border-color: color-mix(in srgb, var(--status-ok) 32%, transparent);
  }

  .ops-act-btn.is-reject {
    color: var(--status-danger);
  }

  .ops-act-btn.is-reject:hover:not(:disabled) {
    background-color: var(--status-danger-wash);
    border-color: color-mix(in srgb, var(--status-danger) 32%, transparent);
  }

  .ops-act-btn:hover:not(:disabled),
  .ops-topup-btn:hover:not(:disabled) {
    transform: translateY(-1px);
    box-shadow: var(--shadow-raised-sm);
  }

  .ops-act-btn:active:not(:disabled),
  .ops-topup-btn:active:not(:disabled) {
    transform: translateY(0);
    box-shadow: var(--shadow-inset-sm);
    transition-duration: var(--dur-press);
  }

  .ops-act-btn:disabled,
  .ops-topup-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
    box-shadow: var(--shadow-inset-sm);
  }

  .ops-topup-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.1875rem;
    height: 1.75rem;
    padding: 0 0.5625rem;
    border-radius: var(--radius-control);
    border: 1px solid var(--border-subtle);
    background-color: var(--bg-surface);
    color: var(--ink-primary);
    font-family: var(--font-mono);
    font-size: 0.72rem;
    font-weight: 500;
    cursor: pointer;
    box-shadow: var(--shadow-raised-xs);
    transition:
      background-color var(--dur-ui) var(--ease-os),
      border-color var(--dur-ui) var(--ease-os),
      box-shadow var(--dur-ui) var(--ease-os),
      transform var(--dur-press) var(--ease-os);
  }

  .ops-topup-btn:hover:not(:disabled) {
    background-color: var(--bg-elevated);
  }

  .ops-topup-btn.is-accent {
    border-color: color-mix(in srgb, var(--accent-signal) 24%, transparent);
    background-color: var(--accent-wash);
    color: var(--accent-signal);
  }

  .ops-topup-btn.is-accent:hover:not(:disabled) {
    border-color: color-mix(in srgb, var(--accent-signal) 45%, transparent);
    background-color: var(--accent-wash);
  }

  .ops-empty {
    margin: 0.75rem;
    padding: 1.5rem 1rem;
    border-radius: var(--radius-panel);
    border: 1px solid transparent;
    background-color: var(--bg-subtle);
    box-shadow: var(--shadow-inset-sm);
    text-align: center;
    font-family: var(--font-mono);
    font-size: 0.76rem;
    color: var(--ink-muted);
  }
</style>
