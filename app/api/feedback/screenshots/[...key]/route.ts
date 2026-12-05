import { NextResponse } from 'next/server';

import { authorizeAdminRequest } from '@/lib/admin-session';
import { feedbackUploadOwner } from '@/lib/parent-feedback-contract';
import { authenticatedParentUserId } from '@/lib/parent-session';
import { getPrivateObject, R2Error } from '@/lib/r2-storage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 查看反馈截图：只有老师（管理员）和上传它的家长本人能看。
export async function GET(
  request: Request,
  { params }: { params: { key: string[] } },
) {
  const key = (params.key ?? []).map((part) => decodeURIComponent(part)).join('/');
  const owner = feedbackUploadOwner(key);
  if (!owner) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
  let allowed = authorizeAdminRequest(request);
  if (!allowed) {
    const parentUserId = await authenticatedParentUserId();
    allowed = Boolean(parentUserId && parentUserId.toLowerCase() === owner);
  }
  if (!allowed) {
    return NextResponse.json({ ok: false, error: 'Not found' }, { status: 404 });
  }
  try {
    const object = await getPrivateObject(key);
    const contentType = /^image\/(?:png|jpeg|webp|gif)$/.test(object.contentType)
      ? object.contentType
      : 'application/octet-stream';
    return new NextResponse(object.body, {
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=3600',
        'Content-Disposition': 'inline',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
      },
    });
  } catch (error) {
    if (error instanceof R2Error) {
      const status =
        error.code === 'R2_NOT_FOUND' ? 404 : error.code === 'R2_NOT_CONFIGURED' ? 501 : 502;
      return NextResponse.json({ ok: false, error: error.message }, { status });
    }
    throw error;
  }
}
