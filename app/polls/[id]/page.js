'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import ShareBar from '@/components/ShareBar';
import OptionImage from '@/components/OptionImage';

const MODES = [
  { key: 'after_vote', label: '投完就能看结果' },
  { key: 'after_end', label: '结束后才能看结果' },
  { key: 'never', label: '不向参与者展示结果' }
];

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function PollDetailPage({ params }) {
  const id = params.id;
  const [me, setMe] = useState(null);
  const [poll, setPoll] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ title: '', desc: '', options: [], deadline: '', resultMode: 'after_vote' });

  const applyPoll = useCallback((p) => {
    setPoll(p);
    setForm({
      title: p.title,
      desc: p.desc || '',
      options: p.options.map((o) => ({ ...o })),
      deadline: toLocalInput(p.deadline),
      resultMode: p.resultMode
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/polls/${id}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '加载失败');
      applyPoll(data.poll);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [id, applyPoll]);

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

  async function vote(optionId) {
    if (!me) {
      window.location.href = '/login';
      return;
    }
    if (poll.closed) {
      setErr('投票已截止，不能再投了');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`/api/polls/${id}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ optionId })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '投票失败');
      applyPoll(data.poll);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveEdit() {
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`/api/polls/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title,
          desc: form.desc,
          options: form.options,
          deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
          resultMode: form.resultMode
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '保存失败');
      applyPoll(data.poll);
      setEditing(false);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleClose() {
    setBusy(true);
    try {
      const res = await fetch(`/api/polls/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ close: !poll.closed })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      applyPoll(data.poll);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('删除这个投票？投过的票也会一起消失。')) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/polls/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      window.location.href = '/polls';
    } catch (e) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader me={me} onLogout={handleLogout} />
      <main className="shell">
        <div className="crumb">
          <Link href="/polls">← 全部投票</Link>
        </div>

        {loading ? (
          <div className="empty">正在加载…</div>
        ) : !poll ? (
          <div className="empty">{err || '投票不存在或已删除'}</div>
        ) : (
          <>
            <div className="card ballot-detail">
              <div className="ballot-head">
                <span className={`ballot-state ${poll.closed ? 'off' : 'on'}`}>{poll.closed ? '已截止' : '进行中'}</span>
                {poll.isPublisher && <span className="ballot-state owner">我发起</span>}
              </div>
              <h2 className="ballot-detail-title">{poll.title}</h2>
              {poll.desc && <p className="ballot-detail-desc">{poll.desc}</p>}
              <div className="ballot-meta">
                发起人 {poll.creator?.name || '匿名'} · {poll.total} 人已投 · 截止 {poll.deadlineText} ·{' '}
                {poll.resultModeLabel}
                {poll.editedAt ? ' · 已修改过' : ''}
              </div>

              <ShareBar title={`${poll.title}｜回声投票`} path={`/polls/${poll.id}`} />

              <div className="vote-list">
                {poll.options.map((o) => {
                  const count = poll.counts ? poll.counts[o.id] || 0 : 0;
                  const pct = poll.total ? Math.round((count / poll.total) * 100) : 0;
                  const mine = poll.myVote === o.id;
                  return (
                    <button
                      key={o.id}
                      className={`vote-option ${mine ? 'mine' : ''} ${o.image ? 'has-img' : ''} ${
                        poll.resultVisible ? 'with-bar' : ''
                      }`}
                      onClick={() => vote(o.id)}
                      disabled={busy || poll.closed}
                    >
                      <span className="vote-dot">{mine ? '●' : '○'}</span>
                      <span className="vote-body">
                        {o.image && <img className="vote-img" src={o.image} alt={o.text} loading="lazy" />}
                        <span className="vote-text">{o.text}</span>
                      </span>
                      {poll.resultVisible && (
                        <>
                          <span className="vote-count">
                            {count} 票 · {pct}%
                          </span>
                          <span className="vote-bar">
                            <i style={{ width: `${pct}%` }} />
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="ballot-tip">
                {poll.closed
                  ? '投票已截止，结果按发布者的设置展示。'
                  : poll.voted
                  ? '已经投过啦，点别的选项可以改票，再点自己那一项就是取消。'
                  : '点一个选项就是投票，截止前都可以改。'}
                {!poll.resultVisible && !poll.closed && !poll.isPublisher && ' 结果暂时看不到，按发布者的设置来。'}
              </div>

              {err && <div className="alert">{err}</div>}

              {poll.isPublisher && (
                <div className="owner-panel">
                  <div className="section-title">发布者操作</div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-ghost btn-mini" onClick={() => setEditing((v) => !v)}>
                      {editing ? '收起编辑' : '修改投票'}
                    </button>
                    <button className="btn btn-ghost btn-mini" onClick={toggleClose} disabled={busy}>
                      {poll.closed ? '重新开放' : '立即截止'}
                    </button>
                    <button className="btn btn-danger btn-mini" onClick={remove} disabled={busy}>
                      删除
                    </button>
                  </div>

                  {editing && (
                    <div className="ballot-compose" style={{ marginTop: 14 }}>
                      <div className="report-label">标题</div>
                      <input
                        className="report-input"
                        value={form.title}
                        onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                        maxLength={60}
                      />
                      <div className="report-label" style={{ marginTop: 12 }}>
                        说明
                      </div>
                      <textarea
                        className="report-textarea"
                        value={form.desc}
                        onChange={(e) => setForm((f) => ({ ...f, desc: e.target.value }))}
                        rows={2}
                        maxLength={300}
                      />
                      <div className="report-label" style={{ marginTop: 12 }}>
                        选项（删掉的选项票数也会一起清掉）
                      </div>
                      {form.options.map((o, i) => (
                        <div key={o.id || i} className="opt-row-main" style={{ marginBottom: 8 }}>
                          <input
                            className="report-input"
                            value={o.text}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                options: f.options.map((x, j) => (j === i ? { ...x, text: e.target.value } : x))
                              }))
                            }
                            maxLength={60}
                          />
                          <OptionImage
                            value={o.image || ''}
                            onChange={(url) =>
                              setForm((f) => ({
                                ...f,
                                options: f.options.map((x, j) => (j === i ? { ...x, image: url } : x))
                              }))
                            }
                          />
                          {form.options.length > 2 && (
                            <button
                              className="btn btn-ghost btn-mini"
                              onClick={() =>
                                setForm((f) => ({ ...f, options: f.options.filter((_, j) => j !== i) }))
                              }
                            >
                              删除
                            </button>
                          )}
                        </div>
                      ))}
                      {form.options.length < 10 && (
                        <button
                          className="btn btn-ghost btn-mini"
                          onClick={() =>
                            setForm((f) => ({ ...f, options: [...f.options, { id: '', text: '' }] }))
                          }
                        >
                          + 加一个选项
                        </button>
                      )}

                      <div className="ballot-two">
                        <div>
                          <div className="report-label" style={{ marginTop: 12 }}>
                            截止时间
                          </div>
                          <input
                            type="datetime-local"
                            className="report-input"
                            value={form.deadline}
                            onChange={(e) => setForm((f) => ({ ...f, deadline: e.target.value }))}
                          />
                        </div>
                        <div>
                          <div className="report-label" style={{ marginTop: 12 }}>
                            结果怎么公开
                          </div>
                          <div className="seg">
                            {MODES.map((m) => (
                              <button
                                key={m.key}
                                type="button"
                                className={`seg-item ${form.resultMode === m.key ? 'on' : ''}`}
                                onClick={() => setForm((f) => ({ ...f, resultMode: m.key }))}
                              >
                                {m.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <button className="btn btn-primary" onClick={saveEdit} disabled={busy} style={{ marginTop: 14 }}>
                        {busy ? '保存中…' : '保存修改'}
                      </button>
                    </div>
                  )}

                  <div className="owner-stats">
                    当前 {poll.total} 人参与
                    {poll.countsArr && (
                      <span>
                        {' '}
                        · 最高票：{poll.countsArr.slice().sort((a, b) => b.count - a.count)[0]?.text || '—'}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </main>
    </>
  );
}
