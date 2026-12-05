import { screenshotViewUrl } from '@/lib/parent-feedback-contract';
import type { FeedbackScreenshot } from '@/lib/parent-feedback-contract';

/** 反馈截图：上传的显示缩略图（经本站鉴权接口），外部链接只显示为链接，不直接加载。 */
export default function FeedbackScreenshots({ shots }: { shots: FeedbackScreenshot[] }) {
  if (shots.length === 0) return null;
  return (
    <ul className="feedbackShotThumbs">
      {shots.map((shot, index) =>
        shot.kind === 'upload' ? (
          <li key={shot.key}>
            <a href={screenshotViewUrl(shot.key)} target="_blank" rel="noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={screenshotViewUrl(shot.key)} alt={`截图 ${index + 1}`} loading="lazy" />
            </a>
          </li>
        ) : (
          <li key={shot.url}>
            <a href={shot.url} target="_blank" rel="noreferrer noopener">
              截图链接 {index + 1}
            </a>
          </li>
        ),
      )}
    </ul>
  );
}
