'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import ShareBar from '@/components/ShareBar';
import OptionImage from '@/components/OptionImage';

const MODES = [
  { key: 'never', label: '填写者看不到结果' },
  { key: 'after_end', label: '结束后填写者才能看汇总' },
  { key: 'after_vote', label: '填完就能看汇总' }
];

function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function SurveyDetailPage({ params }) {
  const id = params.id;
  const [me, setMe] = useState(null);
  const [survey, setSurvey] = useState(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [answers, setAnswers] = useState({});
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ title: '', desc: '', questions: [], deadline: '', resultMode: 'never' });

  const applySurvey = useCallback((s) => {
    setSurvey(s);
    setAnswers(s.myAnswer ? { ...s.myAnswer } : {});
    setForm({
      title: s.title,
      desc: s.desc || '',
      questions: s.questions.map((q) => ({
        id: q.id,
        text: q.text,
        image: q.image || '',
        options: q.options.map((o) => ({ ...o }))
      })),
      deadline: toLocalInput(s.deadline),
      resultMode: s.resultMode
    });
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/surveys/${id}`, { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '加载失败');
      applySurvey(data.survey);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }, [id, applySurvey]);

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

  async function submit() {
    if (!me) {
      window.location.href = '/login';
      return;
    }
    if (survey.closed) {
      setErr('问卷已截止，不能再填了');
      return;
    }
    setBusy(true);
    setErr('');
    try {
      const res = await fetch(`/api/surveys/${id}/vote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '提交失败');
      applySurvey(data.survey);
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
      const res = await fetch(`/api/surveys/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: form.title,
          desc: form.desc,
          questions: form.questions,
          deadline: form.deadline ? new Date(form.deadline).toISOString() : null,
          resultMode: form.resultMode
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '保存失败');
      applySurvey(data.survey);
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
      const res = await fetch(`/api/surveys/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ close: !survey.closed })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      applySurvey(data.survey);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('删除这份问卷？已填的答卷也会一起消失。')) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/surveys/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      window.location.href = '/surveys';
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
          <Link href="/surveys">← 全部问卷</Link>
        </div>

        {loading ? (
          <div className="empty">正在加载…</div>
        ) : !survey ? (
          <div className="empty">{err || '问卷不存在或已删除'}</div>
        ) : (
          <div className="card ballot-detail">
            <div className="ballot-head">
              <span className={`ballot-state ${survey.closed ? 'off' : 'on'}`}>
                {survey.closed ? '已截止' : '开放中'}
              </span>
              {survey.voted && <span className="ballot-state me">我填过</span>}
              {survey.isPublisher && <span className="ballot-state owner">我发起</span>}
            </div>
            <h2 className="ballot-detail-title">{survey.title}</h2>
            {survey.desc && <p className="ballot-detail-desc">{survey.desc}</p>}
            <div className="ballot-meta">
              发起人 {survey.creator?.name || '匿名'} · {survey.questions.length} 题 · {survey.total} 人已填 · 截止{' '}
              {survey.deadlineText}
              {survey.editedAt ? ' · 已修改过' : ''}
            </div>

            <ShareBar title={`${survey.title}｜回声问卷`} path={`/surveys/${survey.id}`} />

            {survey.questions.map((q, qi) => (
              <div className="q-block" key={q.id}>
                <div className="q-title">
                  {qi + 1}. {q.text}
                </div>
                {q.image && <img className="q-img" src={q.image} alt={q.text} loading="lazy" />}
                <div className="vote-list">
                  {q.options.map((o) => {
                    const picked = answers[q.id] === o.id;
                    const count = q.counts ? q.counts[o.id] || 0 : null;
                    const pct = q.counts && survey.total ? Math.round((count / survey.total) * 100) : 0;
                    return (
                      <button
                        key={o.id}
                        className={`vote-option small ${picked ? 'mine' : ''} ${o.image ? 'has-img' : ''} ${
                          q.counts ? 'with-bar' : ''
                        }`}
                        onClick={() =>
                          !survey.closed && setAnswers((prev) => ({ ...prev, [q.id]: o.id }))
                        }
                        disabled={survey.closed}
                      >
                        <span className="vote-dot">{picked ? '●' : '○'}</span>
                        <span className="vote-body">
                          {o.image && <img className="vote-img" src={o.image} alt={o.text} loading="lazy" />}
                          <span className="vote-text">{o.text}</span>
                        </span>
                        {q.counts && (
                          <>
                            <span className="vote-count">
                              {count} 人 · {pct}%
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
              </div>
            ))}

            <div className="ballot-tip">
              {survey.closed
                ? '问卷已截止，不能再填写或修改。'
                : survey.voted
                ? '已经提交过啦，可以改答案再提交一次。'
                : '每题选一个，填完点提交。填写者之间互相看不到答案。'}
              {!survey.resultVisible && ' 汇总结果只有发布者能看。'}
            </div>

            {err && <div className="alert">{err}</div>}

            {!survey.closed && (
              <button className="btn btn-primary" onClick={submit} disabled={busy} style={{ marginTop: 12 }}>
                {busy ? '提交中…' : survey.voted ? '保存我的修改' : '提交问卷'}
              </button>
            )}

            {survey.isPublisher && (
              <div className="owner-panel">
                <div className="section-title">发布者操作</div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className="btn btn-ghost btn-mini" onClick={() => setEditing((v) => !v)}>
                    {editing ? '收起编辑' : '修改问卷'}
                  </button>
                  <button className="btn btn-ghost btn-mini" onClick={toggleClose} disabled={busy}>
                    {survey.closed ? '重新开放' : '立即截止'}
                  </button>
                  <button className="btn btn-danger btn-mini" onClick={remove} disabled={busy}>
                    删除
                  </button>
                </div>

                <div className="owner-stats">当前 {survey.total} 人提交（只有你能看汇总）</div>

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

                    {form.questions.map((q, qi) => (
                      <div className="q-edit" key={q.id || qi}>
                        <div className="q-edit-head">
                          <span>第 {qi + 1} 题</span>
                          {form.questions.length > 1 && (
                            <button
                              className="btn btn-ghost btn-mini"
                              onClick={() =>
                                setForm((f) => ({ ...f, questions: f.questions.filter((_, j) => j !== qi) }))
                              }
                            >
                              删除这题
                            </button>
                          )}
                        </div>
                        <div className="opt-row-main">
                          <input
                            className="report-input"
                            value={q.text}
                            onChange={(e) =>
                              setForm((f) => ({
                                ...f,
                                questions: f.questions.map((x, j) => (j === qi ? { ...x, text: e.target.value } : x))
                              }))
                            }
                            maxLength={80}
                          />
                          <OptionImage
                            value={q.image || ''}
                            label="题目配图"
                            onChange={(url) =>
                              setForm((f) => ({
                                ...f,
                                questions: f.questions.map((x, j) => (j === qi ? { ...x, image: url } : x))
                              }))
                            }
                          />
                        </div>
                        {q.options.map((o, oi) => (
                          <div key={o.id || oi} className="opt-row-main" style={{ marginTop: 8 }}>
                            <input
                              className="report-input"
                              value={o.text}
                              onChange={(e) =>
                                setForm((f) => ({
                                  ...f,
                                  questions: f.questions.map((x, j) =>
                                    j === qi
                                      ? {
                                          ...x,
                                          options: x.options.map((y, k) =>
                                            k === oi ? { ...y, text: e.target.value } : y
                                          )
                                        }
                                      : x
                                  )
                                }))
                              }
                              maxLength={60}
                            />
                            <OptionImage
                              value={o.image || ''}
                              onChange={(url) =>
                                setForm((f) => ({
                                  ...f,
                                  questions: f.questions.map((x, j) =>
                                    j === qi
                                      ? {
                                          ...x,
                                          options: x.options.map((y, k) =>
                                            k === oi ? { ...y, image: url } : y
                                          )
                                        }
                                      : x
                                  )
                                }))
                              }
                            />
                            {q.options.length > 2 && (
                              <button
                                className="btn btn-ghost btn-mini"
                                onClick={() =>
                                  setForm((f) => ({
                                    ...f,
                                    questions: f.questions.map((x, j) =>
                                      j === qi ? { ...x, options: x.options.filter((_, k) => k !== oi) } : x
                                    )
                                  }))
                                }
                              >
                                删除
                              </button>
                            )}
                          </div>
                        ))}
                        {q.options.length < 8 && (
                          <button
                            className="btn btn-ghost btn-mini"
                            style={{ marginTop: 8 }}
                            onClick={() =>
                              setForm((f) => ({
                                ...f,
                                questions: f.questions.map((x, j) =>
                                  j === qi ? { ...x, options: [...x.options, { id: '', text: '' }] } : x
                                )
                              }))
                            }
                          >
                            + 加一个选项
                          </button>
                        )}
                      </div>
                    ))}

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
              </div>
            )}
          </div>
        )}
      </main>
    </>
  );
}
