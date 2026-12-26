<script lang="ts">
  import { untrack } from 'svelte';
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import AdminCloudPanel from '#lib/components/home/AdminCloudPanel.svelte';
  import BrowserAiStrip from '#lib/components/os/BrowserAiStrip.svelte';
  import CampusPulseBar from '#lib/components/os/CampusPulseBar.svelte';
  import CampusOpsQueue from '#lib/components/os/CampusOpsQueue.svelte';
  import PrincipalToday from '#lib/components/home/PrincipalToday.svelte';
  import TeacherToday from '#lib/components/home/TeacherToday.svelte';
  import ParentToday from '#lib/components/home/ParentToday.svelte';
  import StudentToday from '#lib/components/home/StudentToday.svelte';
  import AccountantCounter from '#lib/components/home/AccountantCounter.svelte';
  import ClerkToday from '#lib/components/home/ClerkToday.svelte';
  import { apiFetch, getActiveTenantId, tr, type UserProfile } from '#lib/school.svelte';

  let aiInvoices = $state<any[]>([]);
  let aiEnquiries = $state<any[]>([]);
  let aiTenant = $state(getActiveTenantId());
  let loadedAiKey = '';

  async function loadOverviewAiData(u: UserProfile) {
    if (u.role !== 'Admin' && u.role !== 'Principal') return;
    const tid = getActiveTenantId();
    const key = `${u.username}:${tid}`;
    if (key === loadedAiKey) return;
    loadedAiKey = key;
    aiTenant = tid;
    const [invRes, enqRes] = await Promise.all([
      apiFetch<{ invoices?: any[] }>('/api/billing/invoices').catch(() => ({ invoices: [] })),
      apiFetch<{ enquiries?: any[] }>('/api/admissions/enquiries').catch(() => ({ enquiries: [] }))
    ]);
    untrack(() => {
      aiInvoices = Array.isArray(invRes?.invoices) ? invRes.invoices : [];
      aiEnquiries = Array.isArray(enqRes?.enquiries) ? enqRes.enquiries : [];
    });
  }
</script>

<SchoolShell
  title={tr("Today's Overview", 'నేటి అవలోకనం')}
  eyebrow={tr('Action queue & daily register tailored to your role.', 'మీ పాత్రకు తగిన రోజువారీ పనులు మరియు వివరాలు.')}
  onUser={loadOverviewAiData}
>
  {#snippet children(user)}
    {#if user.role === 'Admin'}
      <div class="os-overview-stack">
        <AdminCloudPanel {user} compact={true} />
        <BrowserAiStrip
          context="overview"
          tenantId={aiTenant}
          invoices={aiInvoices}
          enquiries={aiEnquiries}
        />
        <CampusPulseBar {user} />
        <CampusOpsQueue {user} />
        <div><PrincipalToday {user} /></div>
      </div>
    {:else if user.role === 'Principal'}
      <div class="os-overview-stack">
        <BrowserAiStrip
          context="overview"
          tenantId={aiTenant}
          invoices={aiInvoices}
          enquiries={aiEnquiries}
        />
        <CampusPulseBar {user} />
        <CampusOpsQueue {user} />
        <div><PrincipalToday {user} /></div>
      </div>
    {:else if user.role === 'Teacher'}
      <TeacherToday {user} />
    {:else if user.role === 'Parent'}
      <ParentToday {user} />
    {:else if user.role === 'Student'}
      <StudentToday {user} />
    {:else if user.role === 'Accountant'}
      <AccountantCounter {user} />
    {:else}
      <ClerkToday {user} />
    {/if}
  {/snippet}
</SchoolShell>

<style>
  .os-overview-stack {
    display: flex;
    flex-direction: column;
    gap: 0.875rem;
  }
</style>
