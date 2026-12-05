import { cookies } from 'next/headers';

import ClassroomSimulation from '@/components/ClassroomSimulation';
import { ADMIN_SESSION_COOKIE, isAdminSession } from '@/lib/admin-session';
import { parseWelcomeAgentId } from '@/lib/classroom-welcome';
import { listOwnedActiveAgentIds } from '@/lib/durable-agent-store';
import { authenticatedParentUserId } from '@/lib/parent-session';
import { parseStressRunId } from '@/lib/stress-test-contract';

export default async function HomePage({
  searchParams,
}: {
  searchParams?: {
    stressRun?: string | string[];
    welcomeAgent?: string | string[];
  };
}) {
  const initialIsAdmin = isAdminSession(
    cookies().get(ADMIN_SESSION_COOKIE)?.value,
  );
  let initialOwnedAgentIds: string[] = [];
  let initialSignedIn = false;
  try {
    const parentUserId = await authenticatedParentUserId();
    if (parentUserId) {
      initialSignedIn = true;
      initialOwnedAgentIds = await listOwnedActiveAgentIds(parentUserId);
    }
  } catch {
    initialOwnedAgentIds = [];
  }
  const stressCandidate = Array.isArray(searchParams?.stressRun)
    ? searchParams?.stressRun[0]
    : searchParams?.stressRun;
  const parsedStressRun = parseStressRunId(stressCandidate);
  const welcomeAgentId = parseWelcomeAgentId(searchParams?.welcomeAgent);

  return (
    <main className="appShell canvasApp classroomHomeApp">
      <ClassroomSimulation
        initialIsAdmin={initialIsAdmin}
        initialOwnedAgentIds={initialOwnedAgentIds}
        initialSignedIn={initialSignedIn}
        stressRunId={parsedStressRun.ok ? parsedStressRun.value : undefined}
        welcomeAgentId={welcomeAgentId}
      />
    </main>
  );
}
