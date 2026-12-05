import { NextResponse } from 'next/server';

import { hasSameOrigin } from '@/lib/owner-mutation-security';
import {
  createParentFeedback,
  FeedbackError,
  listFeedbackCategories,
  listOwnedAgentChoices,
  listParentFeedback,
} from '@/lib/parent-feedback';
import { parseFeedbackSubmission } from '@/lib/parent-feedback-contract';
import { authenticatedParentUserId } from '@/lib/parent-session';
import { isR2Configured } from '@/lib/r2-storage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NO_STORE = { 'Cache-Control': 'no-store' };

// 反馈弹窗与「我的反馈」：问题类型、可选的自家宝宝、自己的反馈记录。
export async function GET() {
  const parentUserId = await authenticatedParentUserId();
  if (!parentUserId) {
    return NextResponse.json(
      { ok: false, loginRequired: true, error: '登录后才能反馈' },
      { status: 401, headers: NO_STORE },
    );
  }
  const [categories, agents, feedback] = await Promise.all([
    listFeedbackCategories(),
    listOwnedAgentChoices(parentUserId),
    listParentFeedback(parentUserId),
  ]);
  return NextResponse.json(
    { ok: true, categories, agents, feedback, uploadEnabled: isR2Configured() },
    { headers: NO_STORE },
  );
}

export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }
  const parentUserId = await authenticatedParentUserId();
  if (!parentUserId) {
    return NextResponse.json(
      { ok: false, loginRequired: true, error: '登录后才能反馈' },
      { status: 401 },
    );
  }
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: '请求体必须是 JSON' }, { status: 400 });
  }
  const parsed = parseFeedbackSubmission(input, parentUserId);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  try {
    const result = await createParentFeedback(parentUserId, parsed.value);
    return NextResponse.json({ ok: true, id: result.id }, { status: 201 });
  } catch (error) {
    if (error instanceof FeedbackError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    throw error;
  }
}
