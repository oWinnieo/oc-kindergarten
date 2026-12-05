import { NextResponse } from 'next/server';

import { getSkillBundleFile } from '@/lib/learning';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// 幼儿园自制 Skill 的文件下载（公开、只读、纯文本），宝宝按课程说明下载到自己的 skills 目录。
export async function GET(_request: Request, { params }: { params: { slug: string; path: string[] } }) {
  const filePath = params.path.join('/');
  if (!/^[a-z0-9-]{1,60}$/.test(params.slug) || filePath.includes('..') || filePath.length > 200) {
    return new NextResponse('Not found', { status: 404 });
  }
  const content = await getSkillBundleFile(params.slug, filePath);
  if (content === null) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(content, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=300',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
