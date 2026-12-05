import { NextResponse } from 'next/server';

import { guardAdminRequest, readJsonBody } from '@/lib/admin-request-guard';
import { setClassroomSkinPreference } from '@/lib/classroom-settings';
import { parseSkinPreferenceInput } from '@/lib/classroom-skins';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 只有管理员能切换全站教室节日皮肤。
export async function PUT(request: Request) {
  const rejected = guardAdminRequest(request, { mutation: true });
  if (rejected) return rejected;
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = parseSkinPreferenceInput(body.value);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  const preference = await setClassroomSkinPreference(parsed.preference);
  return NextResponse.json(
    { ok: true, preference },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
