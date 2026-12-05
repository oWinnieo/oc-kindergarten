/**
 * 主人自己的显示偏好：教室里要不要显示自家宝宝的对话气泡（以及主人消息通知）。
 * 只影响这个浏览器里的显示；内容本来就只推给主人自己，别人一直看不到。
 */
export const BUBBLE_PREFERENCE_STORAGE_KEY = 'oc-kindergarten:show-chat-bubbles-v1';
export const BUBBLE_PREFERENCE_CHANGE_EVENT = 'oc-kindergarten:show-chat-bubbles-change';

export function loadShowChatBubbles(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    return window.localStorage.getItem(BUBBLE_PREFERENCE_STORAGE_KEY) !== '0';
  } catch {
    return true;
  }
}

export function saveShowChatBubbles(show: boolean): boolean {
  if (typeof window === 'undefined') return show;
  try {
    window.localStorage.setItem(BUBBLE_PREFERENCE_STORAGE_KEY, show ? '1' : '0');
  } catch {
    // Ignore private-mode storage errors
  }
  window.dispatchEvent(new CustomEvent<boolean>(BUBBLE_PREFERENCE_CHANGE_EVENT, { detail: show }));
  return show;
}

/** 订阅显示偏好变化（同一标签页 + 其他标签页）。返回取消订阅函数。 */
export function subscribeShowChatBubbles(listener: (show: boolean) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const onCustom = (event: Event) => listener(Boolean((event as CustomEvent<unknown>).detail));
  const onStorage = (event: StorageEvent) => {
    if (event.key === BUBBLE_PREFERENCE_STORAGE_KEY) listener(loadShowChatBubbles());
  };
  window.addEventListener(BUBBLE_PREFERENCE_CHANGE_EVENT, onCustom);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(BUBBLE_PREFERENCE_CHANGE_EVENT, onCustom);
    window.removeEventListener('storage', onStorage);
  };
}
