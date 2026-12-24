<script lang="ts">
  import SchoolShell from '#lib/components/SchoolShell.svelte';
  import CampusPulseBar from '#lib/components/os/CampusPulseBar.svelte';
  import PowerActionsStrip from '#lib/components/os/PowerActionsStrip.svelte';
  import CampusOpsQueue from '#lib/components/os/CampusOpsQueue.svelte';
  import PrincipalToday from '#lib/components/home/PrincipalToday.svelte';
  import TeacherToday from '#lib/components/home/TeacherToday.svelte';
  import ParentToday from '#lib/components/home/ParentToday.svelte';
  import StudentToday from '#lib/components/home/StudentToday.svelte';
  import AccountantCounter from '#lib/components/home/AccountantCounter.svelte';
  import ClerkToday from '#lib/components/home/ClerkToday.svelte';
  import { tr } from '#lib/school.svelte';
</script>

<SchoolShell
  title={tr("Today's Overview", 'నేటి అవలోకనం')}
  eyebrow={tr('Action queue & daily register tailored to your role.', 'మీ పాత్రకు తగిన రోజువారీ పనులు మరియు వివరాలు.')}
>
  {#snippet children(user)}
    {#if user.role === 'Principal' || user.role === 'Admin'}
      <div class="os-overview-stack">
        <CampusPulseBar {user} />
        <PowerActionsStrip {user} compact />
        <div><PrincipalToday {user} /></div>
        <CampusOpsQueue {user} />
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
