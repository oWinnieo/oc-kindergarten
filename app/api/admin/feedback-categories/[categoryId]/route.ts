import { NextResponse } from 'next/server';

import { guardAdminRequest, readJsonBody } from '@/lib/admin-request-guard';
import {
  deleteFeedbackCategory,
  FeedbackError,
  updateFeedbackCategory,
} from '@/lib/parent-feedback';
import { isUuid, parseCategoryInput } from '@/lib/parent-feedback-contract';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function failure(error: unknown): NextResponse {
  if (error instanceof FeedbackError) {
    return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
  }
  throw error;
}

export async function PATCH(
  request: Request,
  { params }: { params: { categoryId: string } },
) {
  const rejected = guardAdminRequest(request, { mutation: true });
  if (rejected) return rejected;
  if (!isUuid(params.categoryId)) {
    return NextResponse.json({ ok: false, error: '问题类型不存在' }, { status: 404 });
  }
  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = parseCategoryInput(body.value, false);
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }
  try {
    await updateFeedbackCategory(params.categoryId.toLowerCase(), parsed.value);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: { categoryId: string } },
) {
  const rejected = guardAdminRequest(request, { mutation: true });
  if (rejected) return rejected;
  if (!isUuid(params.categoryId)) {
    return NextResponse.json({ ok: false, error: '问题类型不存在' }, { status: 404 });
  }
  try {
    await deleteFeedbackCategory(params.categoryId.toLowerCase());
    return NextResponse.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
