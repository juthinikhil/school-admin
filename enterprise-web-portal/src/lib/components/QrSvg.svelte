<script lang="ts">
  import QRCode from "qrcode";

  let { value = "", size = 96, margin = 1 }: { value?: string; size?: number; margin?: number } = $props();

  let svgMarkup = $state("");

  $effect(() => {
    const payload = value.trim();
    if (!payload) {
      svgMarkup = "";
      return;
    }

    let cancelled = false;
    QRCode.toString(payload, {
      type: "svg",
      width: size,
      margin,
      color: {
        dark: "#181A18",
        light: "#FCF9F2"
      }
    })
      .then((svg) => {
        if (!cancelled) svgMarkup = svg;
      })
      .catch(() => {
        if (!cancelled) svgMarkup = "";
      });

    return () => {
      cancelled = true;
    };
  });
</script>

<div
  class="df-qr-frame"
  style:width={`${size + 12}px`}
  style:height={`${size + 12}px`}
  role="img"
  aria-label={value ? `Verification QR code for ${value}` : "Verification QR code"}
>
  {#if svgMarkup}
    <div class="df-qr-svg" style:width={`${size}px`} style:height={`${size}px`}>
      {@html svgMarkup}
    </div>
  {:else}
    <div class="df-qr-empty" style:width={`${size}px`} style:height={`${size}px`}>
      <span>QR</span>
    </div>
  {/if}
</div>

<style>
  .df-qr-frame {
    position: relative;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0.375rem;
    background-color: #FCF9F2;
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-control);
    box-shadow: var(--shadow-raised-xs);
    flex-shrink: 0;
  }

  .df-qr-frame::before {
    content: "";
    position: absolute;
    inset: -0.1875rem;
    pointer-events: none;
    background:
      linear-gradient(to right, var(--accent-brass) 7px, transparent 7px) 0 0,
      linear-gradient(to bottom, var(--accent-brass) 7px, transparent 7px) 0 0,
      linear-gradient(to left, var(--accent-brass) 7px, transparent 7px) 100% 0,
      linear-gradient(to bottom, var(--accent-brass) 7px, transparent 7px) 100% 0,
      linear-gradient(to right, var(--accent-brass) 7px, transparent 7px) 0 100%,
      linear-gradient(to top, var(--accent-brass) 7px, transparent 7px) 0 100%,
      linear-gradient(to left, var(--accent-brass) 7px, transparent 7px) 100% 100%,
      linear-gradient(to top, var(--accent-brass) 7px, transparent 7px) 100% 100%;
    background-repeat: no-repeat;
    background-size: 7px 1.5px, 1.5px 7px;
  }

  .df-qr-svg :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }

  .df-qr-empty {
    display: flex;
    align-items: center;
    justify-content: center;
    border: 1px dashed var(--rule-strong);
    font-family: var(--font-mono);
    font-size: 0.7rem;
    color: var(--ink-muted);
  }
</style>
