<script lang="ts">
  import QRCode from 'qrcode';

  let { value = 'JANANVARTA', size = 104 }: { value?: string; size?: number } = $props();
  let svgHtml = $state('');

  $effect(() => {
    const text = String(value || 'JANANVARTA');
    let cancelled = false;
    QRCode.toString(text, {
      type: 'svg',
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#191510', light: '#ffffff' }
    })
      .then((svg) => {
        if (!cancelled) svgHtml = svg;
      })
      .catch(() => {
        if (!cancelled) svgHtml = '';
      });
    return () => {
      cancelled = true;
    };
  });
</script>

<div
  class="qr-frame"
  style={`width:${size}px;height:${size}px;display:inline-flex;align-items:center;justify-content:center;background:#fff;padding:6px;border-radius:var(--radius-sm);border:1px solid var(--border);overflow:hidden;flex-shrink:0;`}
  role="img"
  aria-label={`Scannable QR code for ${value}`}
>
  {#if svgHtml}
    {@html svgHtml}
  {:else}
    <span style="font-size:0.65rem;color:var(--muted);">QR</span>
  {/if}
</div>

<style>
  .qr-frame :global(svg) {
    width: 100%;
    height: 100%;
    display: block;
  }
</style>
