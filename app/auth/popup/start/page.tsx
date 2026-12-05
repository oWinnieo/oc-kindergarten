'use client';

import { useEffect, useState } from 'react';
import { signIn } from 'next-auth/react';

import { AUTH_POPUP_DONE_PATH } from '@/lib/auth-popup';

export default function AuthPopupStartPage() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    signIn('casdoor', { callbackUrl: AUTH_POPUP_DONE_PATH }).catch(() => setFailed(true));
  }, []);

  return (
    <main className="authPopupPage">
      <div className="authPopupCard">
        <span className="authPopupMascot" aria-hidden="true">🏫</span>
        {failed ? (
          <>
            <h1>没能打开登录页</h1>
            <p>请关闭这个小窗口，回到幼儿园页面再试一次。</p>
          </>
        ) : (
          <>
            <h1>正在打开登录页…</h1>
            <p>马上就好，请稍等。</p>
          </>
        )}
      </div>
    </main>
  );
}
