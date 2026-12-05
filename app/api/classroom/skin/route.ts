import { NextResponse } from 'next/server';

import { getClassroomSkinPreference } from '@/lib/classroom-settings';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 所有访客读取同一个教室节日皮肤。修改走 /api/admin/classroom-skin（仅管理员）。
export async function GET() {
  return NextResponse.json(
    { ok: true, preference: await getClassroomSkinPreference() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
