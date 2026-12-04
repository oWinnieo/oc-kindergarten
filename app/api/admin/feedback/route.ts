import { NextResponse } from 'next/server';

import { guardAdminRequest } from '@/lib/admin-request-guard';
import { listAdminFeedback, listFeedbackCategories } from '@/lib/parent-feedback';
import { FEEDBACK_STATUSES } from '@/lib/parent-feedback-contract';
import type { FeedbackStatus } from '@/lib/parent-feedback-contract';
import { isR2Configured } from '@/lib/r2-storage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const rejected = guardAdminRequest(request, { mutation: false });
  if (rejected) return rejected;
  const statusParam = new URL(request.url).searchParams.get('status');
  const status = (FEEDBACK_STATUSES as readonly string[]).includes(statusParam ?? '')
    ? (statusParam as FeedbackStatus)
    : null;
  const [feedback, categories] = await Promise.all([
    listAdminFeedback(status),
    listFeedbackCategories({ includeDisabled: true, withUsage: true }),
  ]);
  return NextResponse.json(
    { ok: true, ...feedback, categories, uploadEnabled: isR2Configured() },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
