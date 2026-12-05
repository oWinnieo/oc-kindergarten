'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { FeedbackDialog } from '@/components/FeedbackButton';
import { copyTextToClipboard } from '@/lib/clipboard';
import { describeError } from '@/lib/user-facing-error';

/**
 * 全站统一的「操作结果」提示条：成功、提醒、失败都会在屏幕底部弹出，
 * 不会因为提示文字在页面别处而看不到。失败且不容易看懂时提供「告诉老师」入口。
 */

export type ActionToastKind = 'success' | 'info' | 'warning' | 'error';

interface ActionToastPayload {
  kind: ActionToastKind;
  message: string;
  /** 失败时：脱敏后的原始错误，会显示成小字并随反馈一起发给老师。 */
  detail?: string | null;
  /** 失败时：是否提供「告诉老师」入口。 */
  reportable?: boolean;
  /** 家长当时在做的操作，例如「复制入园消息」。 */
  action?: string;
}

interface ActionToastItem extends ActionToastPayload {
  id: number;
  at: number;
}

const TOAST_EVENT = 'oc-kindergarten:action-toast';
const MAX_TOASTS = 3;
const DURATION_MS: Record<ActionToastKind, number> = {
  success: 2800,
  info: 4500,
  warning: 6500,
  error: 9000,
};

function emit(payload: ActionToastPayload) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<ActionToastPayload>(TOAST_EVENT, { detail: payload }));
}

export function notifySuccess(message: string) {
  emit({ kind: 'success', message });
}

export function notifyInfo(message: string) {
  emit({ kind: 'info', message });
}

/** 家长可以自己处理的提醒（例如没填必填项、浏览器不让自动复制）。 */
export function notifyWarning(message: string) {
  emit({ kind: 'warning', message });
}

/**
 * 弹出失败提示，并返回同一句通俗提示，方便调用方同时写进页面内的提示区。
 * @param fallback 操作失败时的默认说法，例如「生成入园消息失败」。
 * @param action 家长在做的操作（随反馈发给老师），默认用 fallback。
 */
export function notifyError(error: unknown, fallback: string, action?: string): string {
  const friendly = describeError(error, fallback);
  emit({
    kind: 'error',
    message: friendly.message,
    detail: friendly.detail,
    reportable: friendly.reportable,
    action: action ?? fallback.replace(/(失败|出错)$/u, ''),
  });
  return friendly.message;
}

/**
 * 复制文字并提示结果。
 * @param label 复制的内容名称，例如「入园消息」。
 * @param manualHint 自动复制失败时告诉家长怎么手动复制。
 */
export async function copyWithFeedback(
  text: string,
  label: string,
  options: { successHint?: string; manualHint?: string } = {},
): Promise<boolean> {
  const ok = await copyTextToClipboard(text);
  if (ok) {
    notifySuccess(`✅ ${label}已复制${options.successHint ? `，${options.successHint}` : '。'}`);
  } else {
    notifyWarning(
      `${label}没能自动复制（浏览器不允许）。${options.manualHint ?? '请手动选中文字后复制。'}`,
    );
  }
  return ok;
}

const ICONS: Record<ActionToastKind, string> = {
  success: '✅',
  info: 'ℹ️',
  warning: '⚠️',
  error: '❗',
};

export default function ActionToastHost() {
  const [toasts, setToasts] = useState<ActionToastItem[]>([]);
  const [reporting, setReporting] = useState<ActionToastItem | null>(null);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, number>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const schedule = useCallback(
    (toast: ActionToastItem) => {
      const existing = timers.current.get(toast.id);
      if (existing) window.clearTimeout(existing);
      // 需要「告诉老师」的失败提示不自动消失，等家长自己关掉。
      if (toast.kind === 'error' && toast.reportable) return;
      timers.current.set(
        toast.id,
        window.setTimeout(() => dismiss(toast.id), DURATION_MS[toast.kind]),
      );
    },
    [dismiss],
  );

  useEffect(() => {
    const onToast = (event: Event) => {
      const payload = (event as CustomEvent<ActionToastPayload>).detail;
      if (!payload?.message) return;
      const now = Date.now();
      setToasts((current) => {
        // 同一句提示短时间内重复出现时只保留一条，并重新计时。
        const duplicate = current.find(
          (toast) => toast.message === payload.message && now - toast.at < 6000,
        );
        if (duplicate) {
          const refreshed = { ...duplicate, at: now };
          schedule(refreshed);
          return current.map((toast) => (toast.id === duplicate.id ? refreshed : toast));
        }
        const item: ActionToastItem = { ...payload, id: nextId.current++, at: now };
        schedule(item);
        const next = [...current, item];
        const overflow = next.slice(0, Math.max(0, next.length - MAX_TOASTS));
        overflow.forEach((toast) => {
          const timer = timers.current.get(toast.id);
          if (timer) window.clearTimeout(timer);
          timers.current.delete(toast.id);
        });
        return next.slice(-MAX_TOASTS);
      });
    };
    window.addEventListener(TOAST_EVENT, onToast);
    const activeTimers = timers.current;
    return () => {
      window.removeEventListener(TOAST_EVENT, onToast);
      activeTimers.forEach((timer) => window.clearTimeout(timer));
      activeTimers.clear();
    };
  }, [schedule]);

  return (
    <>
      <div className="actionToastStack" aria-live="polite" aria-atomic="false">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`actionToast actionToast-${toast.kind}`}
            role={toast.kind === 'error' || toast.kind === 'warning' ? 'alert' : 'status'}
          >
            <span className="actionToastIcon" aria-hidden="true">{ICONS[toast.kind]}</span>
            <div className="actionToastBody">
              <p className="actionToastMessage">{toast.message.replace(/^✅\s*/u, '')}</p>
              {toast.kind === 'error' && toast.reportable ? (
                <>
                  {toast.detail ? (
                    <p className="actionToastDetail">错误信息：{toast.detail}</p>
                  ) : null}
                  <p className="actionToastHint">
                    如果一直这样，可以
                    <button
                      type="button"
                      className="actionToastReport"
                      onClick={() => {
                        setReporting(toast);
                        dismiss(toast.id);
                      }}
                    >
                      告诉老师
                    </button>
                    。可以顺便说明一下你当时在做什么，需要的话也可以截图一起发给老师。
                  </p>
                </>
              ) : null}
            </div>
            <button
              type="button"
              className="actionToastClose"
              aria-label="关闭提示"
              onClick={() => dismiss(toast.id)}
            >
              ×
            </button>
          </div>
        ))}
      </div>
      {reporting ? (
        <FeedbackDialog
          context={{
            action: reporting.action,
            errorDetail: reporting.detail ?? undefined,
          }}
          initialMessage={`我在「${reporting.action ?? '操作'}」时遇到问题，页面提示：${reporting.message}\n（可以在这里补充你当时在做什么）`}
          onClose={() => setReporting(null)}
        />
      ) : null}
    </>
  );
}
