export const AUTH_POPUP_CHANNEL = 'oc-kindergarten-auth';
export const AUTH_POPUP_DONE_MESSAGE = 'oc-kindergarten:auth-done';
export const AUTH_POPUP_START_PATH = '/auth/popup/start';
export const AUTH_POPUP_DONE_PATH = '/auth/popup/done';
export const AUTH_POPUP_WINDOW_NAME = 'oc-kindergarten-login';

export function authPopupFeatures(width = 480, height = 720): string {
  if (typeof window === 'undefined') return '';
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  return `popup=yes,width=${width},height=${height},left=${left},top=${top}`;
}

export function isAuthPopupDoneMessage(data: unknown): boolean {
  return (
    typeof data === 'object' &&
    data !== null &&
    (data as { type?: unknown }).type === AUTH_POPUP_DONE_MESSAGE
  );
}
