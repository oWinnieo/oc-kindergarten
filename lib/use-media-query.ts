'use client';

import { useEffect, useState } from 'react';

/** 订阅 CSS 媒体查询；服务端渲染时返回 false。 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const media = window.matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

export const MOBILE_CLASSROOM_QUERY = '(max-width: 760px)';
