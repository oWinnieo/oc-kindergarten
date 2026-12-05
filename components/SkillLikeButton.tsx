'use client';

import { useState } from 'react';

import CasdoorSignInButton from '@/components/CasdoorSignInButton';

// 给好用的 Skill 点赞；未登录时点按钮先登录。
export default function SkillLikeButton({
  skillSlug,
  signedIn,
  initialCount,
  initialLiked,
}: {
  skillSlug: string;
  signedIn: boolean;
  initialCount: number;
  initialLiked: boolean;
}) {
  const [count, setCount] = useState(initialCount);
  const [liked, setLiked] = useState(initialLiked);
  const [busy, setBusy] = useState(false);
  if (!signedIn) {
    return (
      <CasdoorSignInButton
        callbackUrl={`/skills/${skillSlug}`}
        label={`👍 ${count}`}
        className="skillLikeButton"
      />
    );
  }
  const toggle = async () => {
    setBusy(true);
    try {
      const response = await fetch(`/api/skills/${encodeURIComponent(skillSlug)}/like`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ liked: !liked }),
      });
      const body = await response.json();
      if (response.ok && body.ok) {
        setCount(body.likeCount);
        setLiked(body.likedByMe);
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      className={`skillLikeButton${liked ? ' isLiked' : ''}`}
      aria-pressed={liked}
      aria-label={liked ? '取消点赞' : '点赞'}
      disabled={busy}
      onClick={() => void toggle()}
    >
      👍 {count}
    </button>
  );
}
