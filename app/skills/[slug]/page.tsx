import type { Metadata } from 'next';
import { notFound } from 'next/navigation';

import LearningTopbar from '@/components/LearningTopbar';
import MarkdownView from '@/components/MarkdownView';
import SkillLikeButton from '@/components/SkillLikeButton';
import { getPublishedSkill } from '@/lib/learning';
import { SKILL_ORIGIN_LABELS } from '@/lib/learning-labels';
import { authenticatedParentUserId } from '@/lib/parent-session';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const skill = await getPublishedSkill(params.slug, null);
  return skill
    ? { title: `${skill.name} · Skill 分享区`, description: skill.summary }
    : { title: '找不到这个 Skill · OC Kindergarten' };
}

export default async function SkillPage({ params }: { params: { slug: string } }) {
  const parentUserId = await authenticatedParentUserId();
  const skill = await getPublishedSkill(params.slug, parentUserId);
  if (!skill) notFound();
  const firstCourse = skill.courses[0];

  return (
    <main className="learnShell">
      <LearningTopbar signedIn={Boolean(parentUserId)} active="skills" callbackUrl={`/skills/${skill.slug}`} />
      <article className="learnCourse" aria-labelledby="skill-title">
        <header className="learnCourseHeader">
          <a className="learnBack" href="/skills">
            ← Skill 分享区
          </a>
          <span className="learnKindBadge is-skill">{SKILL_ORIGIN_LABELS[skill.origin] ?? skill.origin}</span>
          <h1 id="skill-title">{skill.name}</h1>
          <p>{skill.summary}</p>
          <div className="learnActionRow">
            {firstCourse ? (
              <a className="parentPrimaryAction" href={`/learn/${firstCourse.slug}`}>
                让宝宝学会它：去上「{firstCourse.title}」
              </a>
            ) : null}
            <SkillLikeButton
              skillSlug={skill.slug}
              signedIn={Boolean(parentUserId)}
              initialCount={skill.likeCount}
              initialLiked={skill.likedByMe}
            />
          </div>
        </header>

        <div className="learnCourseBody">
          {skill.description ? <MarkdownView source={skill.description} className="learnOwnerView" /> : null}
          <dl className="skillFacts">
            <dt>来源</dt>
            <dd>
              {skill.files.length > 0 ? (
                <>
                  由 AI 幼儿园提供：
                  {skill.files.map((file, index) => (
                    <span key={file}>
                      {index > 0 ? '、' : ''}
                      <a href={`/api/skills/${skill.slug}/files/${file}`} target="_blank" rel="noopener noreferrer">
                        {file}
                      </a>
                    </span>
                  ))}
                </>
              ) : (
                <a href={skill.sourceUrl} target="_blank" rel="noopener noreferrer">
                  {skill.sourceUrl.replace('https://github.com/', 'github.com/')}
                </a>
              )}
              {skill.sourceCommit ? <span className="skillCommit">（版本 {skill.sourceCommit.slice(0, 7)}）</span> : null}
            </dd>
            <dt>作者</dt>
            <dd>
              {skill.authorUrl ? (
                <a href={skill.authorUrl} target="_blank" rel="noopener noreferrer">
                  {skill.author}
                </a>
              ) : (
                skill.author
              )}
            </dd>
            <dt>许可</dt>
            <dd>
              {skill.license}
              {skill.licenseNote ? <p className="skillLicenseNote">{skill.licenseNote}</p> : null}
            </dd>
            {skill.suitableAgents.length > 0 ? (
              <>
                <dt>适合的宝宝</dt>
                <dd>{skill.suitableAgents.join('、')}</dd>
              </>
            ) : null}
            {skill.courses.length > 0 ? (
              <>
                <dt>配套课程</dt>
                <dd>
                  {skill.courses.map((course, index) => (
                    <span key={course.slug}>
                      {index > 0 ? '、' : ''}
                      <a href={`/learn/${course.slug}`}>{course.title}</a>
                    </span>
                  ))}
                </dd>
              </>
            ) : null}
          </dl>
          <p className="skillSafety">
            🔒 Skill 只从上面的原始来源安装。装上以后它不会自动拿到你的文件或账号权限；需要用到时，宝宝会先问你。
          </p>
        </div>
      </article>
    </main>
  );
}
