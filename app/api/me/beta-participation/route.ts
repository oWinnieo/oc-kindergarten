import { NextResponse } from 'next/server';

import {
  parseBetaParticipationInput,
  updateBetaParticipation,
} from '@/lib/beta-participation';
import { hasSameOrigin } from '@/lib/owner-mutation-security';
import { authenticatedParentUserId } from '@/lib/parent-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 宝宝团页单独保存「内测资料迁移」选择。
export async function PUT(request: Request) {
  if (request.headers.get('origin') && !hasSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: '跨站请求被拒绝' }, { status: 403 });
  }
  const parentUserId = await authenticatedParentUserId();
  if (!parentUserId) {
    return NextResponse.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
  }
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: '请求体必须是 JSON' }, { status: 400 });
  }
  const parsed = parseBetaParticipationInput(input);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const betaParticipation = await updateBetaParticipation(parentUserId, parsed.input);
  return NextResponse.json(
    { ok: true, betaParticipation },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
