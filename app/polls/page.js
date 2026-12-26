'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import OptionImage from '@/components/OptionImage';

const MODES = [
  { key: 'after_vote', label: '投完就能看结果' },
  { key: 'after_end', label: '结束后才能看结果' },
  { key: 'never', label: '不向参与者展示结果' }
];

export default function PollsPage() {
  const [me, setMe] = useState(null);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  // 每个选项是 {text, image}
  const [options, setOptions] = useState([{ text: '', image: '' }, { text: '', image: '' }]);
  const [deadline, setDeadline] = useState('');
  const [resultMode, setResultMode] = useState('after_vote');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/polls', { cache: 'no-store' });
      const data = await res.json();
      setList(data.polls || []);
    } catch {
      setList([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        const data = await res.json();
        setMe(data.user || null);
      } catch {
        setMe(null);
      }
      await load();
    })();
  }, [load]);

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    setMe(null);
  }

  async function create() {
    setBusy(true);
    setErr('');
    try {
      const res = await fetch('/api/polls', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          desc,
          options,
          deadline: deadline ? new Date(deadline).toISOString() : null,
          resultMode
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '发起失败');
      setTitle('');
      setDesc('');
      setOptions([{ text: '', image: '' }, { text: '', image: '' }]);
      setDeadline('');
      setResultMode('after_vote');
      setOpen(false);
      await load();
      window.location.href = `/polls/${data.poll.id}`;
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader me={me} onLogout={handleLogout} />
      <main className="shell">
        <div className="hero">
          <h1>
            投<span>票</span>
          </h1>
          <p>一个人一个问题，到点就收票，发布者随时能看结果。</p>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary"
            onClick={() => (me ? setOpen((v) => !v) : (window.location.href = '/login'))}
          >
            {open ? '收起' : '发起投票'}
          </button>
          <Link className="btn btn-ghost" href="/surveys">
            去问卷 →
          </Link>
        </div>

        {open && me && (
          <div className="card ballot-compose">
            <div className="report-label">标题</div>
            <input
              className="report-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：下周的班会开在周几？"
              maxLength={60}
            />

            <div className="report-label" style={{ marginTop: 14 }}>
              补充说明（选填）
            </div>
            <textarea
              className="report-textarea"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              placeholder="想让大家知道的前提、背景"
              maxLength={300}
              rows={2}
            />

            <div className="report-label" style={{ marginTop: 14 }}>
              选项（2–10 个）
            </div>
            {options.map((o, i) => (
              <div key={i} className="opt-row">
                <div className="opt-row-main">
                  <input
                    className="report-input"
                    value={o.text}
                    onChange={(e) =>
                      setOptions((prev) => prev.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))
                    }
                    placeholder={o.image ? `选项 ${i + 1}（图片投票，可留空）` : `选项 ${i + 1}`}
                    maxLength={60}
                  />
                  <OptionImage
                    value={o.image}
                    onChange={(url) =>
                      setOptions((prev) => prev.map((x, j) => (j === i ? { ...x, image: url } : x)))
                    }
                  />
                  {options.length > 2 && (
                    <button
                      className="btn btn-ghost btn-mini"
                      onClick={() => setOptions((prev) => prev.filter((_, j) => j !== i))}
                    >
                      删除
                    </button>
                  )}
                </div>
              </div>
            ))}
            {options.length < 10 && (
              <button
                className="btn btn-ghost btn-mini"
                onClick={() => setOptions((prev) => [...prev, { text: '', image: '' }])}
              >
                + 加一个选项
              </button>
            )}

            <div className="ballot-two">
              <div>
                <div className="report-label" style={{ marginTop: 14 }}>
                  截止时间（不填则一直开放）
                </div>
                <input
                  type="datetime-local"
                  className="report-input"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                />
              </div>
              <div>
                <div className="report-label" style={{ marginTop: 14 }}>
                  结果怎么公开
                </div>
                <div className="seg">
                  {MODES.map((m) => (
                    <button
                      key={m.key}
                      type="button"
                      className={`seg-item ${resultMode === m.key ? 'on' : ''}`}
                      onClick={() => setResultMode(m.key)}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {err && <div className="alert">{err}</div>}
            <button className="btn btn-primary" onClick={create} disabled={busy} style={{ marginTop: 16 }}>
              {busy ? '发布中…' : '发布投票'}
            </button>
          </div>
        )}

        {loading ? (
          <div className="empty">正在加载投票…</div>
        ) : list.length === 0 ? (
          <div className="empty">还没有投票，来发起第一个吧</div>
        ) : (
          list.map((p) => (
            <Link className="card ballot-item" href={`/polls/${p.id}`} key={p.id}>
              <div className="ballot-head">
                <span className={`ballot-state ${p.closed ? 'off' : 'on'}`}>{p.closed ? '已截止' : '进行中'}</span>
                {p.voted && <span className="ballot-state me">我投过</span>}
                {p.isPublisher && <span className="ballot-state owner">我发起</span>}
              </div>
              <div className="ballot-title">{p.title}</div>
              {p.desc && <div className="ballot-desc">{p.desc}</div>}
              <div className="ballot-meta">
                {p.options.length} 个选项 · {p.total} 人已投 · {p.deadlineText}
              </div>
              {p.options.some((o) => o.image) && (
                <div className="opt-thumbs">
                  {p.options
                    .filter((o) => o.image)
                    .slice(0, 4)
                    .map((o) => (
                      <img key={o.id} src={o.image} alt={o.text} />
                    ))}
                  {p.options.filter((o) => o.image).length > 4 && (
                    <span className="opt-thumbs-more">+{p.options.filter((o) => o.image).length - 4}</span>
                  )}
                </div>
              )}
              {p.resultVisible && p.countsArr && (
                <div className="ballot-bars">
                  {p.countsArr.map((c) => {
                    const pct = p.total ? Math.round((c.count / p.total) * 100) : 0;
                    return (
                      <div className="bar-line" key={c.id}>
                        <div className="bar-top">
                          <span>{c.text}</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="bar-track">
                          <i style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Link>
          ))
        )}
      </main>
    </>
  );
}
