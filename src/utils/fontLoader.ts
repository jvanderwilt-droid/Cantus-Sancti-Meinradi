import { useEffect, useState } from 'react';

export type FontLoadState = 'loading' | 'ready' | 'fallback';

/**
 * Ensures the Saint Meinrad TrueType font is fully loaded via the browser's
 * FontFace / CSS Font Loading API before engraving neumes, preventing fallback
 * ASCII flashes (FOUT) on slow connections or Android WebViews.
 */
export function useMeinradFontLoader(): FontLoadState {
  const [state, setState] = useState<FontLoadState>('loading');

  useEffect(() => {
    let active = true;

    async function loadFont() {
      if (typeof document === 'undefined' || !('fonts' in document)) {
        if (active) setState('ready');
        return;
      }

      try {
        const faces = await document.fonts.load('48px "Meinrad"');
        await document.fonts.ready;
        if (!active) return;

        const isLoaded =
          faces.some((f) => f.status === 'loaded') ||
          document.fonts.check('48px "Meinrad"');
        setState(isLoaded ? 'ready' : 'fallback');
      } catch {
        if (active) setState('fallback');
      }
    }

    void loadFont();
    return () => {
      active = false;
    };
  }, []);

  return state;
}
