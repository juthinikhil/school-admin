<script lang="ts">
  import { fly } from "svelte/transition";
  import { toastData } from "#lib/school.svelte";

  let toast = $derived(toastData.value);
  let isError = $derived(toast?.isError ?? false);
</script>

{#if toast}
  <div class="df-toast-host">
    <div
      class={`df-toast ${isError ? "is-error" : "is-notice"}`}
      role={isError ? "alert" : "status"}
      aria-live={isError ? "assertive" : "polite"}
      transition:fly={{ y: 12, duration: 200 }}
    >
      <span class="df-toast-kicker">{isError ? "ERROR" : "NOTICE"}</span>
      <span class="df-toast-msg">{toast.message}</span>
    </div>
  </div>
{/if}

<style>
  .df-toast-host {
    position: fixed;
    right: 1.25rem;
    bottom: 1.25rem;
    z-index: 90;
    pointer-events: none;
  }

  .df-toast {
    pointer-events: auto;
    display: flex;
    flex-direction: column;
    gap: 0.1875rem;
    min-width: 16.25rem;
    max-width: 22.5rem;
    padding: 0.75rem 1rem;
    background-color: var(--bg-chalk);
    color: var(--ink-on-chalk);
    border: 1px solid var(--rule-strong);
    border-left: 3px solid var(--accent-brass);
    border-radius: var(--radius-control);
    box-shadow: var(--shadow-overlay);
  }

  .df-toast.is-error {
    border-left-color: var(--status-danger);
  }

  .df-toast-kicker {
    font-family: var(--font-mono);
    font-size: 0.65rem;
    font-weight: 600;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--accent-brass);
  }

  .df-toast.is-error .df-toast-kicker {
    color: var(--status-danger);
  }

  .df-toast-msg {
    font-size: var(--text-sm);
    line-height: 1.4;
    color: var(--ink-on-chalk);
  }

  @media (max-width: 720px) {
    .df-toast-host {
      left: 0.875rem;
      right: 0.875rem;
      bottom: calc(var(--dock-height) + 0.875rem);
    }

    .df-toast {
      max-width: 100%;
    }
  }
</style>
