import { cookies } from 'next/headers';

import ClassroomSimulation from '@/components/ClassroomSimulation';
import { ADMIN_SESSION_COOKIE, isAdminSession } from '@/lib/admin-session';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: '管理后台 · OC Kindergarten',
};

export default function AdminClassroomPage() {
  const initialIsAdmin = isAdminSession(
    cookies().get(ADMIN_SESSION_COOKIE)?.value,
  );
  return (
    <main className="appShell canvasApp adminConsoleApp">
      <ClassroomSimulation initialIsAdmin={initialIsAdmin} mode="admin" />
    </main>
  );
}
