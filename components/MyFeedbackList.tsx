'use client';

import { useCallback, useEffect, useState } from 'react';

import FeedbackButton from '@/components/FeedbackButton';
import FeedbackScreenshots from '@/components/FeedbackScreenshots';
import { FEEDBACK_STATUS_LABELS } from '@/lib/parent-feedback-contract';
import type { FeedbackScreenshot, FeedbackStatus } from '@/lib/parent-feedback-contract';
import { notifyError } from '@/components/ActionToast';

interface FeedbackItem {
  id: string;
  categoryLabel: string;
  agentName: string | null;
  message: string;
  screenshots: FeedbackScreenshot[];
  status: FeedbackStatus;
  teacherReply: string | null;
  createdAt: string;
  repliedAt: string | null;
}

function formatTime(value: string): string {
  return new Date(value).toLocaleString('zh-CN', { hour12: false });
}

/** 家庭页「我的反馈」：家长看到处理状态与老师写给家长的回复（看不到内部备注）。 */
export default function MyFeedbackList() {
  const [items, setItems] = useState<FeedbackItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch('/api/feedback', { cache: 'no-store' });
      const body = await response.json();
      if (!response.ok || !body.ok) throw new Error(body.error ?? '加载失败');
      setItems(body.feedback);
      setError(null);
    } catch (caught) {
      setError(notifyError(caught, '加载失败'));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <section className="familySection" id="my-feedback" aria-labelledby="my-feedback-title">
      <div className="familySectionHeading">
        <div>
          <p className="eyebrow">Feedback</p>
          <h2 id="my-feedback-title">我的反馈</h2>
        </div>
        <FeedbackButton className="parentPrimaryAction" onSubmitted={() => void load()} />
      </div>
      {error ? <p className="feedbackError">{error}</p> : null}
      {items === null && !error ? <p>正在加载…</p> : null}
      {items && items.length === 0 ? (
        <p className="familyEmptyState">还没有反馈。遇到问题时点「告诉老师」，老师会在这里回复你。</p>
      ) : null}
      {items && items.length > 0 ? (
        <ul className="myFeedbackList">
          {items.map((item) => (
            <li key={item.id} className="myFeedbackItem">
              <div className="myFeedbackMeta">
                <span className={`feedbackStatus status-${item.status}`}>
                  {FEEDBACK_STATUS_LABELS[item.status]}
                </span>
                <strong>{item.categoryLabel}</strong>
                {item.agentName ? <span>· {item.agentName}</span> : null}
                <time dateTime={item.createdAt}>{formatTime(item.createdAt)}</time>
              </div>
              <p className="myFeedbackMessage">{item.message}</p>
              <FeedbackScreenshots shots={item.screenshots} />
              {item.teacherReply ? (
                <div className="feedbackReply">
                  <strong>老师回复</strong>
                  {item.repliedAt ? <time dateTime={item.repliedAt}>{formatTime(item.repliedAt)}</time> : null}
                  <p>{item.teacherReply}</p>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
