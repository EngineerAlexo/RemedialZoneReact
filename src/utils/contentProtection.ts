const PROTECTION_SNIPPET = `
<style id="rz-content-protection">
  html, body, body * {
    -webkit-user-select: none !important;
    user-select: none !important;
    -webkit-touch-callout: none !important;
  }
  @media print {
    html, body {
      display: none !important;
      visibility: hidden !important;
    }
  }
</style>
<script>
  (function () {
    try {
      window.print = function () {};
    } catch (_) {}
    try {
      if (typeof navigator !== 'undefined' && 'share' in navigator) {
        Object.defineProperty(navigator, 'share', {
          value: undefined,
          configurable: true,
        });
      }
    } catch (_) {}
    var blockEvent = function (e) {
      e.preventDefault();
      e.stopPropagation();
      return false;
    };
    ['contextmenu', 'copy', 'cut', 'dragstart', 'beforeprint'].forEach(function (evt) {
      document.addEventListener(evt, blockEvent, true);
      window.addEventListener(evt, blockEvent, true);
    });
    document.addEventListener(
      'keydown',
      function (e) {
        if ((e.ctrlKey || e.metaKey) && ['p', 's', 'c', 'u'].indexOf(String(e.key).toLowerCase()) !== -1) {
          blockEvent(e);
        }
      },
      true,
    );
  })();
</script>
`;

/**
 * Injects copy, print, context-menu, and Web Share protections into in-app HTML content.
 */
export function hardenHtmlForInAppViewing(html: string): string {
  if (!html) return '';
  if (html.includes('id="rz-content-protection"')) return html;

  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${PROTECTION_SNIPPET}</head>`);
  }
  if (/<\/body>/i.test(html)) {
    return html.replace(/<\/body>/i, `${PROTECTION_SNIPPET}</body>`);
  }
  return `${PROTECTION_SNIPPET}${html}`;
}
