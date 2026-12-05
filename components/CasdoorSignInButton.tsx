'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { signIn } from 'next-auth/react';

import {
  AUTH_POPUP_CHANNEL,
  AUTH_POPUP_START_PATH,
  AUTH_POPUP_WINDOW_NAME,
  authPopupFeatures,
  isAuthPopupDoneMessage,
} from '@/lib/auth-popup';

interface CasdoorSignInButtonProps {
  callbackUrl: string;
  /** dialog：先弹出幼儿园风格的登录框；inline：已在弹框里时直接打开登录小窗口 */
  variant?: 'dialog' | 'inline';
  label?: string;
  /** 触发按钮的样式类，默认 parentPrimaryAction */
  className?: string;
}

type Phase = 'idle' | 'waiting' | 'blocked' | 'done';

export default function CasdoorSignInButton({
  callbackUrl,
  variant = 'dialog',
  label = '登录 / 注册',
  className = 'parentPrimaryAction',
}: CasdoorSignInButtonProps) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [redirecting, setRedirecting] = useState(false);
  const popupRef = useRef<Window | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!dialogOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDialogOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [dialogOpen]);

  const finish = useCallback(() => {
    setPhase('done');
    popupRef.current = null;
    window.setTimeout(() => window.location.reload(), 700);
  }, []);

  useEffect(() => {
    if (phase !== 'waiting') return;
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (isAuthPopupDoneMessage(event.data)) finish();
    };
    window.addEventListener('message', onMessage);
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(AUTH_POPUP_CHANNEL);
      channel.onmessage = (event) => {
        if (isAuthPopupDoneMessage(event.data)) finish();
      };
    } catch {
      channel = null;
    }
    const poll = window.setInterval(() => {
      if (popupRef.current?.closed) {
        popupRef.current = null;
        setPhase((current) => (current === 'waiting' ? 'idle' : current));
      }
    }, 800);
    return () => {
      window.removeEventListener('message', onMessage);
      channel?.close();
      window.clearInterval(poll);
    };
  }, [phase, finish]);

  const openPopup = () => {
    const existing = popupRef.current;
    if (existing && !existing.closed) {
      existing.focus();
      setPhase('waiting');
      return;
    }
    const popup = window.open(
      AUTH_POPUP_START_PATH,
      AUTH_POPUP_WINDOW_NAME,
      authPopupFeatures(),
    );
    if (!popup) {
      setPhase('blocked');
      return;
    }
    popupRef.current = popup;
    popup.focus();
    setPhase('waiting');
  };

  const redirectSignIn = async () => {
    setRedirecting(true);
    try {
      await signIn('casdoor', { callbackUrl });
    } finally {
      setRedirecting(false);
    }
  };

  const closeDialog = () => {
    setDialogOpen(false);
    if (phase !== 'done') setPhase('idle');
  };

  const status = (
    <>
      {phase === 'waiting' && (
        <p className="authLoginStatus" role="status">
          ⏳ 请在弹出的小窗口里完成登录，完成后这里会自动更新。
          <button type="button" className="authLoginLink" onClick={openPopup}>
            没看到小窗口？再打开一次
          </button>
        </p>
      )}
      {phase === 'blocked' && (
        <p className="authLoginStatus authLoginStatusWarn" role="alert">
          浏览器拦下了登录小窗口。可以允许本站弹出窗口后再试，或者
          <button
            type="button"
            className="authLoginLink"
            disabled={redirecting}
            onClick={() => void redirectSignIn()}
          >
            直接跳转到登录页
          </button>
          。
        </p>
      )}
      {phase === 'done' && (
        <p className="authLoginStatus authLoginStatusDone" role="status">
          🎉 登录成功，正在刷新…
        </p>
      )}
    </>
  );

  if (variant === 'inline') {
    return (
      <div className="authLoginInline">
        <button
          className="parentPrimaryAction"
          type="button"
          disabled={phase === 'done'}
          onClick={openPopup}
        >
          {label}
        </button>
        {status}
      </div>
    );
  }

  return (
    <>
      <button
        className={className}
        type="button"
        onClick={() => setDialogOpen(true)}
      >
        {label}
      </button>
      {mounted && dialogOpen
        ? createPortal(
            <div className="authLoginBackdrop" role="presentation" onClick={closeDialog}>
              <div
                className="authLoginDialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="auth-login-title"
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  className="authLoginClose"
                  onClick={closeDialog}
                  aria-label="关闭"
                >
                  ×
                </button>
                <div className="authLoginHero" aria-hidden="true">
                  <span>🏫</span>
                  <span>🐣</span>
                  <span>🎒</span>
                </div>
                <h2 id="auth-login-title">欢迎来到 AI 幼儿园</h2>
                <p className="authLoginLead">
                  登录后就能给宝宝办入园、管理你的宝宝团。还没有账号的话，在登录页里点「注册」就行。
                </p>
                <ul className="authLoginPoints">
                  <li>会打开一个小窗口，用 Rococo 统一账号登录，不用离开当前页面。</li>
                  <li>密码只在 Rococo 账号的登录页里输入，幼儿园看不到你的密码。</li>
                  <li>
                    登录即表示你已了解我们的
                    <a href="/privacy" target="_blank" rel="noreferrer">隐私政策</a>。
                  </li>
                </ul>
                <div className="authLoginActions">
                  <button
                    className="parentPrimaryAction authLoginPrimary"
                    type="button"
                    disabled={phase === 'done'}
                    onClick={openPopup}
                  >
                    {phase === 'waiting' ? '小窗口已打开' : '打开登录小窗口'}
                  </button>
                  <button
                    className="parentSecondaryAction"
                    type="button"
                    disabled={redirecting || phase === 'done'}
                    onClick={() => void redirectSignIn()}
                  >
                    {redirecting ? '正在跳转…' : '在本页跳转登录'}
                  </button>
                </div>
                {status}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
