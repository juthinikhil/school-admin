<script lang="ts">
  import { page } from '$app/state';
  import SchoolShell from '$lib/components/SchoolShell.svelte';
  import { apiFetch, appHref } from '$lib/school.svelte';

  let target = $state('');
  let records = $state<any[]>([]);
  let initialized = $state(false);

  $effect(() => {
    const qClass = new URLSearchParams(page.url.search).get('classId') || '';
    if (initialized && qClass && qClass !== target) {
      loadClass(qClass);
    }
  });

  async function loadClass(overrideId?: string) {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    let id = overrideId || params.get('classId') || '';
    try {
      if (!id) {
        const cRes = await apiFetch('/api/attendance/classes');
        id = cRes.classes?.[0]?.classId || 'cls9-math';
      }
      target = id;
      initialized = true;
      const res = await apiFetch(`/api/attendance/attendance/${encodeURIComponent(id)}`);
      records = res.records || [];
    } catch {}
  }
</script>

<SchoolShell title="Class Register" eyebrow="Class Attendance" onUser={() => loadClass()}>
  {#snippet children(_user)}
    <section class="card">
      <div class="card-header">
        <h3>Class {target} Register</h3>
        <a class="btn btn-sm" href={appHref('/attendance')}>← All Classes</a>
      </div>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Student</th><th>ID</th><th>Status</th><th>Date</th><th>Marked By</th></tr></thead>
          <tbody>
            {#if records.length}
              {#each records as r}
                <tr>
                  <td><strong>{r.studentName || r.studentId}</strong></td>
                  <td><code>{r.studentId}</code></td>
                  <td><span class={`badge ${r.status === 'present' ? 'good' : r.status === 'absent' ? 'bad' : 'warn'}`}>{r.status}</span></td>
                  <td>{r.date}</td>
                  <td>{r.markedBy || 'staff'}</td>
                </tr>
              {/each}
            {:else}
              <tr><td colspan={5}>No records found.</td></tr>
            {/if}
          </tbody>
        </table>
      </div>
    </section>
  {/snippet}
</SchoolShell>
