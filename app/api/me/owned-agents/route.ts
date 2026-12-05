import { NextResponse } from 'next/server';

import { listOwnedActiveAgentIds } from '@/lib/durable-agent-store';
import { authenticatedParentUserId } from '@/lib/parent-session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 首页教室用它刷新「哪些宝宝是我的」：页面打开后才入园的宝宝也能被认作自己的。
export async function GET() {
  const parentUserId = await authenticatedParentUserId();
  if (!parentUserId) {
    return NextResponse.json(
      { ok: true, agentIds: [] },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }
  const agentIds = await listOwnedActiveAgentIds(parentUserId);
  return NextResponse.json(
    { ok: true, agentIds },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
