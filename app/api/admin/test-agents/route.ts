import { NextResponse } from 'next/server';

import { authorizeAdminRequest } from '@/lib/admin-session';
import { hasSameOrigin } from '@/lib/owner-mutation-security';
import {
  listPurgeableAgents,
  listPurgeableEnrollments,
  purgeEnrollmentRecords,
  purgeTestAgents,
} from '@/lib/test-agent-purge';
import {
  isTestAgentPurgeEnabled,
  parseTestAgentPurge,
} from '@/lib/test-agent-purge-contract';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function guard(request: Request): NextResponse | null {
  if (!isTestAgentPurgeEnabled()) {
    return NextResponse.json(
      { ok: false, error: 'Test agent purge is disabled' },
      { status: 404 },
    );
  }
  if (!authorizeAdminRequest(request)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized' },
      { status: 401 },
    );
  }
  return null;
}

async function jsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const denied = guard(request);
  if (denied) return denied;
  return NextResponse.json(
    {
      ok: true,
      agents: await listPurgeableAgents(),
      enrollments: await listPurgeableEnrollments(),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}

export async function DELETE(request: Request) {
  const denied = guard(request);
  if (denied) return denied;
  const usesBearer = (request.headers.get('authorization') ?? '').startsWith(
    'Bearer ',
  );
  if (!usesBearer && !hasSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: 'Cross-origin request rejected' },
      { status: 403 },
    );
  }
  const parsed = parseTestAgentPurge(await jsonBody(request));
  if (!parsed.ok) {
    return NextResponse.json(
      { ok: false, error: parsed.error },
      { status: 400 },
    );
  }
  const result = await purgeTestAgents(parsed.value.agentIds);
  const enrollmentResult = await purgeEnrollmentRecords(
    parsed.value.enrollmentIds,
  );
  return NextResponse.json({ ok: true, result, enrollmentResult });
}
