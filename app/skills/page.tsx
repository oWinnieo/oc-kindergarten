import type { Metadata } from 'next';

import LearningTopbar from '@/components/LearningTopbar';
import SkillLikeButton from '@/components/SkillLikeButton';
import { listPublishedSkills } from '@/lib/learning';
import { SKILL_ORIGIN_LABELS } from '@/lib/learning-labels';
import { authenticatedParentUserId } from '@/lib/parent-session';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Skill 分享区 · OC Kindergarten',
  description: '程序员在 GitHub 上用的好本领，小白也能一键让宝宝学会。',
};

export default async function SkillsPage({ searchParams }: { searchParams: { q?: string } }) {
  const query = typeof searchParams.q === 'string' ? searchParams.q.trim().slice(0, 40) : '';
  const parentUserId = await authenticatedParentUserId();
  const skillList = await listPublishedSkills(query, parentUserId);

  return (
    <main className="learnShell">
      <LearningTopbar signedIn={Boolean(parentUserId)} active="skills" callbackUrl="/skills" />
      <section className="learnIntro" aria-labelledby="skills-title">
        <p className="eyebrow">Skill 分享区</p>
        <h1 id="skills-title">给宝宝挑一项新本领</h1>
        <p>
          这里的 Skill 大多来自 GitHub，原本是程序员才会用的东西。每个 Skill 都配了一门短课，
          宝宝学完就能自己装上，你只需要做决定和验收。
        </p>
        <form className="learnSearch" action="/skills" role="search">
          <input
            type="search"
            name="q"
            defaultValue={query}
            maxLength={40}
            placeholder="搜一搜：文档、报错、写作……"
            aria-label="搜索 Skill"
          />
          <button type="submit" className="parentPrimaryAction">
            搜索
          </button>
          {query ? (
            <a className="parentSecondaryAction" href="/skills">
              清除
            </a>
          ) : null}
        </form>
      </section>

      {skillList.length === 0 ? (
        <p className="learnEmpty">
          {query ? `没有找到和「${query}」有关的 Skill。` : 'Skill 正在准备中。'}
          {' '}
          <a href="/learn">去新手学习区看看</a>
        </p>
      ) : (
        <ul className="learnCourseGrid">
          {skillList.map((skill) => (
            <li key={skill.slug} className="skillCard">
              <a className="learnCourseCard" href={`/skills/${skill.slug}`}>
                <span className="learnKindBadge is-skill">{SKILL_ORIGIN_LABELS[skill.origin] ?? skill.origin}</span>
                <strong>{skill.name}</strong>
                <span className="learnCourseSummary">{skill.summary}</span>
                <span className="learnCourseMeta">
                  作者：{skill.author} · 许可：{skill.license}
                </span>
                {skill.tags.length > 0 ? (
                  <span className="learnTags">
                    {skill.tags.map((tag) => (
                      <span key={tag}>#{tag}</span>
                    ))}
                  </span>
                ) : null}
              </a>
              <SkillLikeButton
                skillSlug={skill.slug}
                signedIn={Boolean(parentUserId)}
                initialCount={skill.likeCount}
                initialLiked={skill.likedByMe}
              />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
