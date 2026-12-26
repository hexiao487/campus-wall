'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';

export default function HomePage() {
  const [me, setMe] = useState(null);
  const [pinned, setPinned] = useState([]);
  const [activePolls, setActivePolls] = useState([]);
  const [activeSurveys, setActiveSurveys] = useState([]);
  const [notice, setNotice] = useState('');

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

  useEffect(() => {
    (async () => {
      await loadMe();

      try {
        const pinRes = await fetch('/api/pinned', { cache: 'no-store' });
        const pin = await pinRes.json();
        setPinned(pin.posts || []);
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
  }, [loadMe]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMe(null);
  }

  return (
    <>
      <SiteHeader me={me} onLogout={handleLogout} />

      <main className="shell">
        <div className="hero">
          <h1>
            回<span>声</span>
            <span className="ver-badge hero-ver">V5.52beta</span>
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

        <Link href="/wall" className="hub-wall">
          <span className="hub-wall-main">
            <b>墙上的内容</b>
            <i>所有帖子都在这里，按时间往下排</i>
          </span>
          <span className="hub-wall-go">去看看 →</span>
        </Link>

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
