<script lang="ts">
  let { pct, color = "var(--accent-primary)" }: { pct: number; color?: string } = $props();

  const size = 112;
  const center = size / 2;
  const radius = 40;
  const circumference = 2 * Math.PI * radius;

  let clamped = $derived(Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0)));
  let dashOffset = $derived(circumference * (1 - clamped / 100));
</script>

<div
  class="df-donut"
  role="img"
  aria-label={`${Math.round(clamped)} percent`}
>
  <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} aria-hidden="true">
    <!-- Subtle inner track -->
    <circle
      cx={center}
      cy={center}
      r={radius}
      fill="none"
      stroke="var(--bg-subtle)"
      stroke-width="11"
    />
    <circle
      cx={center}
      cy={center}
      r={radius}
      fill="none"
      stroke="var(--border-subtle)"
      stroke-width="1"
    />

    <!-- Rounded tactile progress arc -->
    <circle
      class="df-donut-arc"
      cx={center}
      cy={center}
      r={radius}
      fill="none"
      stroke={color}
      stroke-width="11"
      stroke-linecap="round"
      stroke-dasharray={circumference}
      stroke-dashoffset={dashOffset}
      transform={`rotate(-90 ${center} ${center})`}
    />
  </svg>

  <div class="df-donut-center tabular">
    <span class="df-donut-num">{Math.round(clamped)}</span>
    <span class="df-donut-unit">%</span>
  </div>
</div>

<style>
  .df-donut {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: 7rem;
    height: 7rem;
    flex-shrink: 0;
    border-radius: 50%;
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-raised-sm);
    border: 1px solid var(--border-subtle);
  }

  .df-donut::after {
    content: "";
    position: absolute;
    inset: 1.5rem;
    border-radius: 50%;
    background-color: var(--bg-surface);
    box-shadow: var(--shadow-inset-sm);
    pointer-events: none;
  }

  .df-donut svg {
    position: relative;
    z-index: 1;
    display: block;
    overflow: visible;
  }

  .df-donut-arc {
    transition: stroke-dashoffset 320ms var(--ease-os);
  }

  .df-donut-center {
    position: absolute;
    inset: 0;
    z-index: 2;
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 0.0625rem;
    padding-top: 2.65rem;
    pointer-events: none;
  }

  .df-donut-num {
    font-family: var(--font-display);
    font-optical-sizing: auto;
    font-variation-settings: "SOFT" 30, "WONK" 0;
    font-size: 1.5rem;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.03em;
    color: var(--ink-primary);
  }

  .df-donut-unit {
    font-family: var(--font-mono);
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--ink-muted);
  }
</style>
