import { NextResponse } from 'next/server';

import { hasSameOrigin } from '@/lib/owner-mutation-security';
import {
  FEEDBACK_SCREENSHOT_MAX_BYTES,
  feedbackUploadPrefix,
  screenshotViewUrl,
  sniffImageType,
} from '@/lib/parent-feedback-contract';
import { authenticatedParentUserId } from '@/lib/parent-session';
import { isR2Configured, putPrivateObject, R2Error } from '@/lib/r2-storage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 家长上传反馈截图到私有 R2：按文件头校验类型，key 落在该家长自己的前缀下。
export async function POST(request: Request) {
  if (!hasSameOrigin(request)) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }
  const parentUserId = await authenticatedParentUserId();
  if (!parentUserId) {
    return NextResponse.json({ ok: false, error: '登录后才能上传截图' }, { status: 401 });
  }
  if (!isR2Configured()) {
    return NextResponse.json(
      { ok: false, code: 'R2_NOT_CONFIGURED', error: '暂时不能上传截图，可以改为粘贴截图链接' },
      { status: 501 },
    );
  }
  const declaredLength = Number(request.headers.get('content-length') ?? '0');
  if (declaredLength > FEEDBACK_SCREENSHOT_MAX_BYTES + 64 * 1024) {
    return NextResponse.json({ ok: false, error: '截图不能超过 5MB' }, { status: 413 });
  }
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get('file');
  } catch {
    return NextResponse.json({ ok: false, error: '上传格式不正确' }, { status: 400 });
  }
  if (!file || typeof file === 'string') {
    return NextResponse.json({ ok: false, error: '没有收到截图文件' }, { status: 400 });
  }
  if (file.size === 0 || file.size > FEEDBACK_SCREENSHOT_MAX_BYTES) {
    return NextResponse.json({ ok: false, error: '截图不能超过 5MB' }, { status: 413 });
  }
  const body = Buffer.from(await file.arrayBuffer());
  const type = sniffImageType(body);
  if (!type) {
    return NextResponse.json(
      { ok: false, error: '只支持 PNG、JPG、WEBP、GIF 图片' },
      { status: 400 },
    );
  }
  try {
    const key = await putPrivateObject({
      prefix: feedbackUploadPrefix(parentUserId),
      extension: type.extension,
      contentType: type.contentType,
      body,
    });
    return NextResponse.json({ ok: true, key, viewUrl: screenshotViewUrl(key) }, { status: 201 });
  } catch (error) {
    if (error instanceof R2Error) {
      return NextResponse.json({ ok: false, error: error.message }, { status: 502 });
    }
    throw error;
  }
}
