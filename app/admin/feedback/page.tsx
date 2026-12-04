import { cookies } from 'next/headers';

import AdminFeedbackBoard from '@/components/AdminFeedbackBoard';
import { ADMIN_SESSION_COOKIE, isAdminSession } from '@/lib/admin-session';

export const dynamic = 'force-dynamic';

export default function AdminFeedbackPage() {
  const isAdmin = isAdminSession(cookies().get(ADMIN_SESSION_COOKIE)?.value);
  return (
    <main className="familyShell adminFeedbackShell">
      <a className="parentBrand familyBrand" href="/">OC Kindergarten</a>
      {isAdmin ? (
        <AdminFeedbackBoard />
      ) : (
        <section className="familySection">
          <h1>家长反馈</h1>
          <p>
            这个页面只有老师（管理员）能看。请先回到<a href="/">首页</a>，点右下角的管理员按钮验证身份，再打开本页。
          </p>
        </section>
      )}
    </main>
  );
}
