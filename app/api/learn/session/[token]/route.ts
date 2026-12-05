import { NextResponse } from 'next/server';

import { buildAgentLessonDocument, isSessionTokenShape } from '@/lib/learning-contract';
import { openSessionByToken } from '@/lib/learning';
import { consumeLessonTokenAllowance, publicOrigin } from '@/lib/learning-route';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function text(body: string, status: number) {
  return new NextResponse(body, {
    status,
    headers: {
      'Content-Type': 'text/markdown; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    },
  });
}

// 宝宝读的课程文档（一次性上课地址）。打开即点亮「读到课程」。
export async function GET(request: Request, { params }: { params: { token: string } }) {
  const token = params.token;
  if (!isSessionTokenShape(token)) return text('# 上课地址无效\n\n请主人在网页上重新发上课口令。\n', 404);
  if (!consumeLessonTokenAllowance(`doc:${token}`)) return text('# 请求太频繁\n\n请稍后再打开。\n', 429);
  const opened = await openSessionByToken(token);
  if (!opened.ok) return text(`# 打不开这节课\n\n${opened.error}\n`, opened.status);
  return text(
    buildAgentLessonDocument({ origin: publicOrigin(request), token, ...opened.value }),
    200,
  );
}
