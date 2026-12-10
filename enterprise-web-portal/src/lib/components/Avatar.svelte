<script lang="ts">
  import { avatarInitials } from '#lib/school.svelte';

  let { name = 'JS' }: { name?: string } = $props();
</script>

<span class="avatar-circle">{avatarInitials(name)}</span>
