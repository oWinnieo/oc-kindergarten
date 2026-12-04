import { NextResponse } from 'next/server';

import { guardAdminRequest, readJsonBody } from '@/lib/admin-request-guard';
import { FeedbackError, updateAdminFeedback } from '@/lib/parent-feedback';
import { isUuid, parseAdminFeedbackPatch } from '@/lib/parent-feedback-contract';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function PATCH(
  request: Request,
  { params }: { params: { feedbackId: string } },
) {
  const rejected = guardAdminRequest(request, { mutation: true });
  if (rejected) return rejected;
  if (!isUuid(params.feedbackId)) {
    return NextResponse.json({ ok: false, error: '反馈不存在' }, { status: 404 });
  }
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = parseAdminFeedbackPatch(body.value);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  try {
    await updateAdminFeedback(params.feedbackId.toLowerCase(), parsed.value);
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof FeedbackError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    throw error;
  }
}
