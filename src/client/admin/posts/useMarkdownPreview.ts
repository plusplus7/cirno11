import type { PreviewState } from '../types';
import { useEffect, useRef, useState } from 'react';
import { api } from '../../api';

// The article workspace retains its preview while signed out; Lab clears it
// outside Markdown mode. Both retain their existing request-generation rules.
export function useMarkdownPreview(
  markdown: string,
  enabled: boolean,
  retainWhenDisabled = false,
  activationKey: unknown = enabled,
) {
  const [preview, setPreview] = useState('');
  const [previewState, setPreviewState] = useState<PreviewState>('idle');
  const generation = useRef(0);
  useEffect(() => {
    if (!enabled) {
      if (!retainWhenDisabled) {
        setPreview('');
        setPreviewState('idle');
      }
      return;
    }
    const requestId = ++generation.current;
    if (!markdown.trim()) {
      setPreview('');
      setPreviewState('idle');
      return;
    }
    setPreviewState('loading');
    const timer = window.setTimeout(() => {
      void api
        .preview(markdown)
        .then((result) => {
          if (generation.current !== requestId) return;
          setPreview(result.html);
          setPreviewState('idle');
        })
        .catch(() => {
          if (generation.current === requestId) setPreviewState('error');
        });
    }, 400);
    return () => window.clearTimeout(timer);
  }, [markdown, enabled, retainWhenDisabled, activationKey]);
  return { preview, previewState };
}
