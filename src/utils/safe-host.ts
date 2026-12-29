/**
 * Keep a video player host only when it is an absolute `https` URL.
 *
 * The host option (for example `data-video-vimeo-host`) decides the origin of
 * the player embed iframe, so it must be a real `https` origin. Anything that
 * is not an `https` URL returns `undefined`, which lets video-worker keep its
 * own default host.
 *
 * @param {string | null | undefined} value - host option as provided.
 *
 * @returns {string | undefined} - the https host, or undefined.
 */
export default function safeHost(value: string | null | undefined): string | undefined {
  if (typeof value === 'string' && value) {
    try {
      const url = new URL(value);

      if (url.protocol === 'https:') {
        // Return the normalized origin, not the raw input, so a value such as
        // `https:host` or one with surrounding spaces becomes a real origin.
        return (url.origin + url.pathname).replace(/\/+$/, '');
      }
    } catch {
      // Not an absolute URL; let video-worker use its default host.
    }
  }

  return undefined;
}
