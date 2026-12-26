'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import PostCard from '@/components/PostCard';

export default function HomePage() {
  const [me, setMe] = useState(null);
  const [posts, setPosts] = useState([]);
  const [liked, setLiked] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [notice, setNotice] = useState('');
  const [savedIds, setSavedIds] = useState([]);
  const [pinned, setPinned] = useState([]);
  const [activePolls, setActivePolls] = useState([]);
  const [activeSurveys, setActiveSurveys] = useState([]);

  const loadMe = useCallback(async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const data = await res.json();
      setMe(data.user || null);
      return data.user || null;
    } catch {
      setMe(null);
      return null;
    }
  }, []);

  const loadPosts = useCallback(async (nextCursor) => {
    try {
      const url = nextCursor ? `/api/posts?cursor=${encodeURIComponent(nextCursor)}` : '/api/posts';
      const res = await fetch(url, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '加载失败');
      setPosts((prev) => (nextCursor ? [...prev, ...data.posts] : data.posts));
      setLiked((prev) => (nextCursor ? [...prev, ...(data.likedIds || [])] : data.likedIds || []));
      setCursor(data.nextCursor || null);
    } catch (e) {
      setNotice(e.message);
    }
  }, []);

  useEffect(() => {
    (async () => {
      const user = await loadMe();
      await loadPosts(null);
      setLoading(false);

      try {
        const pinRes = await fetch('/api/pinned', { cache: 'no-store' });
        const pin = await pinRes.json();
        setPinned(pin.posts || []);
      } catch {
        /* 忽略 */
      }

      try {
        const sv = await fetch('/api/saved', { cache: 'no-store' });
        if (sv.ok) {
          const d = await sv.json();
          setSavedIds(d.ids || []);
        }
      } catch {
        /* 忽略 */
      }

      try {
        const [pl, sv] = await Promise.all([
          fetch('/api/polls', { cache: 'no-store' }).then((r) => r.json()),
          fetch('/api/surveys', { cache: 'no-store' }).then((r) => r.json())
        ]);
        setActivePolls((pl.polls || []).filter((p) => !p.closed).slice(0, 3));
        setActiveSurveys((sv.surveys || []).filter((s) => !s.closed).slice(0, 3));
      } catch {
        /* 忽略 */
      }
    })();
  }, [loadMe, loadPosts]);

  async function handleLike(post) {
    if (!me) {
      window.location.href = '/login';
      return;
    }
    const wasLiked = liked.includes(post.id);
    // 乐观更新
    setLiked((prev) => (wasLiked ? prev.filter((id) => id !== post.id) : [...prev, post.id]));
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id ? { ...p, like_count: Math.max(0, (p.like_count || 0) + (wasLiked ? -1 : 1)) } : p
      )
    );

    try {
      const res = await fetch(`/api/posts/${post.id}/like`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '点赞失败');
      setLiked((prev) =>
        data.liked ? [...new Set([...prev, post.id])] : prev.filter((id) => id !== post.id)
      );
      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, like_count: data.likeCount } : p))
      );
    } catch (e) {
      // 回滚
      setLiked((prev) => (wasLiked ? [...new Set([...prev, post.id])] : prev.filter((id) => id !== post.id)));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? { ...p, like_count: Math.max(0, (p.like_count || 0) + (wasLiked ? 1 : -1)) }
            : p
        )
      );
      setNotice(e.message);
    }
  }

  async function handleDelete(post) {
    if (!window.confirm('确定删除这条帖子吗？删除后无法恢复。')) return;
    try {
      const res = await fetch(`/api/posts/${post.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '删除失败');
      setPosts((prev) => prev.filter((p) => p.id !== post.id));
    } catch (e) {
      setNotice(e.message);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMe(null);
    setLiked([]);
    await loadPosts(null);
  }

  function handlePublished(post) {
    setPosts((prev) => [post, ...prev]);
  }

  function handleCommentAdded(postId) {
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, comment_count: (p.comment_count || 0) + 1 } : p))
    );
  }

  function handleCommentDeleted(postId) {
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, comment_count: Math.max(0, (p.comment_count || 0) - 1) } : p
      )
    );
  }

  async function toggleSave(post) {
    if (!me) {
      window.location.href = '/login';
      return;
    }
    try {
      const res = await fetch('/api/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId: post.id })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '收藏失败');
      setSavedIds(data.ids || []);
      setNotice(data.saved ? '已加入收藏，去「我的收藏」看看' : '已取消收藏');
    } catch (e) {
      setNotice(e.message);
    }
  }

  async function reportPost(post) {
    if (!me) {
      window.location.href = '/login';
      return;
    }
    const label = `帖子：${(post.content || post.author_name || '（图片帖）').slice(0, 60)}`;
    window.location.href = `/report?postId=${encodeURIComponent(post.id)}&label=${encodeURIComponent(label)}`;
  }

  async function togglePin(post) {
    try {
      const res = await fetch('/api/pinned', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId: post.id })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '置顶失败');
      const pin = await fetch('/api/pinned', { cache: 'no-store' });
      const pd = await pin.json();
      setPinned(pd.posts || []);
      setNotice(data.pinned ? '已置顶为公告' : '已取消置顶');
    } catch (e) {
      setNotice(e.message);
    }
  }

  async function loadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    await loadPosts(cursor);
    setLoadingMore(false);
  }

  return (
    <>
      <SiteHeader me={me} onLogout={handleLogout} />

      <main className="shell">
        <div className="hero">
          <h1>
            回<span>声</span>
            <span className="ver-badge hero-ver">V5.51beta</span>
          </h1>
          <p>把想说的话贴上来，会有人听见。</p>
        </div>

        <div className="hub-grid">
          <Link href="/report" className="hub-card">
            <span className="hub-ico">!</span>
            <span className="hub-title">举报 · 投诉</span>
            <span className="hub-sub">直达管理员邮箱与私信</span>
          </Link>
          <Link href="/polls" className="hub-card">
            <span className="hub-ico">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <path d="M5 19V11M12 19V5M19 19v-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </svg>
            </span>
            <span className="hub-title">投票</span>
            <span className="hub-sub">
              {activePolls.length > 0 ? `${activePolls.length} 个进行中` : '发起或参与一个投票'}
            </span>
          </Link>
          <Link href="/surveys" className="hub-card">
            <span className="hub-ico">
              <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
                <rect x="5" y="3.5" width="14" height="17" rx="2.5" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M8.6 8.5h6.8M8.6 12h6.8M8.6 15.5h4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </span>
            <span className="hub-title">问卷</span>
            <span className="hub-sub">
              {activeSurveys.length > 0 ? `${activeSurveys.length} 份开放中` : '发起或填写一份问卷'}
            </span>
          </Link>
        </div>

        {(activePolls.length > 0 || activeSurveys.length > 0) && (
          <div className="ballot-strip">
            <div className="section-title">正在收集意见</div>
            {activePolls.map((p) => (
              <Link className="ballot-row" href={`/polls/${p.id}`} key={p.id}>
                <span className="ballot-tag">投票</span>
                <span className="ballot-row-main">
                  <b>{p.title}</b>
                  <i>
                    {p.total} 人已投 · {p.deadlineText}
                  </i>
                </span>
                <span className="ballot-row-go">去投 →</span>
              </Link>
            ))}
            {activeSurveys.map((s) => (
              <Link className="ballot-row" href={`/surveys/${s.id}`} key={s.id}>
                <span className="ballot-tag">问卷</span>
                <span className="ballot-row-main">
                  <b>{s.title}</b>
                  <i>
                    {s.questions.length} 题 · {s.total} 人已填 · {s.deadlineText}
                  </i>
                </span>
                <span className="ballot-row-go">去填 →</span>
              </Link>
            ))}
          </div>
        )}

        {pinned.length > 0 && (
          <div className="pinned-box">
            <div className="pinned-title">📌 置顶公告</div>
            {pinned.map((p) => (
              <div className="pinned-item" key={p.id}>
                <span className="pinned-author">{p.author_name}</span>
                <span className="pinned-text">{p.content?.slice(0, 60) || '（图片公告）'}</span>
                <a className="pinned-link" href={`/p/${p.id}`}>查看</a>
              </div>
            ))}
          </div>
        )}

        {notice && (
          <div className="alert" onClick={() => setNotice('')} style={{ cursor: 'pointer' }}>
            {notice}（点击关闭）
          </div>
        )}

        {me?.role === 'admin' && (
          <div className="notice">
            你正以管理员身份浏览，可以发帖、评论，也可以删除任意帖子和评论；用户禁言请前往{' '}
            <Link href="/admin" style={{ color: 'var(--blue)', fontWeight: 600 }}>
              管理后台
            </Link>
            。
          </div>
        )}

        {loading ? (
          <div className="empty">正在加载墙上的内容…</div>
        ) : posts.length === 0 ? (
          <div className="empty">墙上还空空的，来做第一个留言的人吧 ✨</div>
        ) : (
          posts.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              liked={liked.includes(post.id)}
              saved={savedIds.includes(post.id)}
              pinned={pinned.some((p) => p.id === post.id)}
              me={me}
              onLike={handleLike}
              onDelete={handleDelete}
              onDeleteComment={handleCommentDeleted}
              onCommentAdded={handleCommentAdded}
              onToggleSave={toggleSave}
              onReport={reportPost}
              onTogglePin={togglePin}
            />
          ))
        )}

        {cursor && (
          <div style={{ textAlign: 'center', marginTop: 8 }}>
            <button className="btn btn-ghost" onClick={loadMore} disabled={loadingMore}>
              {loadingMore ? '加载中…' : '加载更多'}
            </button>
          </div>
        )}

        {!me && (
          <div style={{ textAlign: 'center', marginTop: 24, fontSize: 13, color: 'var(--ink-soft)' }}>
            <Link href="/admin">管理员入口</Link>
            <span style={{ margin: '0 8px', opacity: 0.4 }}>·</span>
            <a href="/downloads/campus-wall-v3.apk" download>
              下载 Android App
            </a>
          </div>
        )}
      </main>
    </>
  );
}
