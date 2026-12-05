'use client';

import { useEffect, useState } from 'react';

import { AUTH_POPUP_CHANNEL, AUTH_POPUP_DONE_MESSAGE } from '@/lib/auth-popup';

export default function AuthPopupDonePage() {
  const [stillOpen, setStillOpen] = useState(false);

  useEffect(() => {
    const message = { type: AUTH_POPUP_DONE_MESSAGE };
    try {
      const channel = new BroadcastChannel(AUTH_POPUP_CHANNEL);
      channel.postMessage(message);
      channel.close();
    } catch {
      // BroadcastChannel 不可用时只依赖 opener
    }
    try {
      window.opener?.postMessage(message, window.location.origin);
    } catch {
      // opener 已不可用
    }
    const timer = window.setTimeout(() => {
      window.close();
      window.setTimeout(() => setStillOpen(true), 400);
    }, 600);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="authPopupPage">
      <div className="authPopupCard">
        <span className="authPopupMascot" aria-hidden="true">🎉</span>
        <h1>登录成功！</h1>
        {stillOpen ? (
          <>
            <p>可以关掉这个窗口，回到刚才的幼儿园页面了。</p>
            <a className="parentPrimaryAction" href="/family">去我的宝宝团</a>
          </>
        ) : (
          <p>这个小窗口马上会自己关上。</p>
        )}
      </div>
    </main>
  );
}
