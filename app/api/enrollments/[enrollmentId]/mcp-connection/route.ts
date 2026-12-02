import { NextResponse } from 'next/server';

import {
  AgentEnrollmentError,
  agentEnrollmentErrorStatus,
  issueMcpConnection,
} from '@/lib/agent-enrollments';
import {
  consumesOwnerMutationAllowance,
  hasSameOrigin,
} from '@/lib/owner-mutation-security';
import { authenticatedParentUserId } from '@/lib/parent-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(
  request: Request,
  context: { params: { enrollmentId: string } },
) {
  if (request.headers.get('origin') && !hasSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: '跨站请求被拒绝' },
      { status: 403 },
    );
  }
  const parentUserId = await authenticatedParentUserId();
  if (!parentUserId) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized' },
      { status: 401 },
    );
  }
  const allowance = consumesOwnerMutationAllowance(
    parentUserId,
    'mcp-connection',
  );
  if (!allowance.allowed) {
    return NextResponse.json(
      { ok: false, error: '凭证签发过于频繁，请稍后再试' },
      {
        status: 429,
        headers: { 'retry-after': String(allowance.retryAfterSeconds) },
      },
    );
  }
  try {
    const result = await issueMcpConnection(
      parentUserId,
      context.params.enrollmentId,
    );
    return NextResponse.json(
      { ok: true, ...result },
      {
        headers: {
          'cache-control': 'no-store',
          pragma: 'no-cache',
        },
      },
    );
  } catch (error) {
    if (error instanceof AgentEnrollmentError) {
      return NextResponse.json(
        { ok: false, error: error.message, code: error.code },
        { status: agentEnrollmentErrorStatus(error) },
      );
    }
    throw error;
  }
}
