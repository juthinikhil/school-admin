<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import SchoolShell from '$lib/components/SchoolShell.svelte';
  import { appHref } from '$lib/school.svelte';

  $effect(() => {
    const cid = page.url.searchParams.get('classId');
    const target = cid ? `/attendance?classId=${encodeURIComponent(cid)}` : '/attendance';
    goto(appHref(target), { replaceState: true });
  });
</script>

<SchoolShell title="Attendance" eyebrow="Redirecting to Class Attendance" onUser={() => {}}>
  {#snippet children(_user)}
    <section class="card">
      <p>Opening Attendance &amp; Class Register…</p>
      <a class="btn btn-primary btn-sm" href={appHref('/attendance')}>Go to Attendance →</a>
    </section>
  {/snippet}
</SchoolShell>
