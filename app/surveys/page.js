'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import SiteHeader from '@/components/SiteHeader';
import OptionImage from '@/components/OptionImage';

const MODES = [
  { key: 'never', label: '填写者看不到结果' },
  { key: 'after_end', label: '结束后填写者才能看汇总' },
  { key: 'after_vote', label: '填完就能看汇总' }
];

// options 是 [{text, image}]，题目本身也可带一张图
const emptyQuestion = () => ({ text: '', image: '', options: [{ text: '', image: '' }, { text: '', image: '' }] });

export default function SurveysPage() {
  const [me, setMe] = useState(null);
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [questions, setQuestions] = useState([emptyQuestion()]);
  const [deadline, setDeadline] = useState('');
  const [resultMode, setResultMode] = useState('never');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/surveys', { cache: 'no-store' });
      const data = await res.json();
      setList(data.surveys || []);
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

  function patchQuestion(i, patch) {
    setQuestions((prev) => prev.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  }

  async function create() {
    setBusy(true);
    setErr('');
    try {
      const res = await fetch('/api/surveys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          desc,
          questions,
          deadline: deadline ? new Date(deadline).toISOString() : null,
          resultMode
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '发起失败');
      window.location.href = `/surveys/${data.survey.id}`;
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
            问<span>卷</span>
          </h1>
          <p>发给全站的同学，到点收卷，填写者之间互相看不到答案。</p>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <button
            className="btn btn-primary"
            onClick={() => (me ? setOpen((v) => !v) : (window.location.href = '/login'))}
          >
            {open ? '收起' : '发起问卷'}
          </button>
          <Link className="btn btn-ghost" href="/polls">
            去投票 →
          </Link>
        </div>

        {open && me && (
          <div className="card ballot-compose">
            <div className="report-label">问卷标题</div>
            <input
              className="report-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：这学期你最想要的自习室改造"
              maxLength={60}
            />
            <div className="report-label" style={{ marginTop: 14 }}>
              说明（选填）
            </div>
            <textarea
              className="report-textarea"
              value={desc}
              onChange={(e) => setDesc(e.target.value)}
              rows={2}
              maxLength={300}
            />

            <div className="report-label" style={{ marginTop: 16 }}>
              题目（每题单选，1–8 题）
            </div>
            {questions.map((q, qi) => (
              <div className="q-edit" key={qi}>
                <div className="q-edit-head">
                  <span>第 {qi + 1} 题</span>
                  {questions.length > 1 && (
                    <button
                      className="btn btn-ghost btn-mini"
                      onClick={() => setQuestions((prev) => prev.filter((_, j) => j !== qi))}
                    >
                      删除这题
                    </button>
                  )}
                </div>
                <div className="opt-row-main">
                  <input
                    className="report-input"
                    value={q.text}
                    onChange={(e) => patchQuestion(qi, { text: e.target.value })}
                    placeholder="题目内容"
                    maxLength={80}
                  />
                  <OptionImage
                    value={q.image || ''}
                    label="题目配图"
                    onChange={(url) => patchQuestion(qi, { image: url })}
                  />
                </div>
                {q.options.map((o, oi) => (
                  <div key={oi} className="opt-row-main" style={{ marginTop: 8 }}>
                    <input
                      className="report-input"
                      value={o.text}
                      onChange={(e) =>
                        patchQuestion(qi, {
                          options: q.options.map((x, j) => (j === oi ? { ...x, text: e.target.value } : x))
                        })
                      }
                      placeholder={o.image ? `选项 ${oi + 1}（图片问卷，可留空）` : `选项 ${oi + 1}`}
                      maxLength={60}
                    />
                    <OptionImage
                      value={o.image}
                      onChange={(url) =>
                        patchQuestion(qi, {
                          options: q.options.map((x, j) => (j === oi ? { ...x, image: url } : x))
                        })
                      }
                    />
                    {q.options.length > 2 && (
                      <button
                        className="btn btn-ghost btn-mini"
                        onClick={() =>
                          patchQuestion(qi, { options: q.options.filter((_, j) => j !== oi) })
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
                    onClick={() => patchQuestion(qi, { options: [...q.options, { text: '', image: '' }] })}
                  >
                    + 加一个选项
                  </button>
                )}
              </div>
            ))}
            {questions.length < 8 && (
              <button
                className="btn btn-ghost btn-mini"
                onClick={() => setQuestions((prev) => [...prev, emptyQuestion()])}
              >
                + 再加一题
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
              {busy ? '发布中…' : '发布问卷'}
            </button>
          </div>
        )}

        {loading ? (
          <div className="empty">正在加载问卷…</div>
        ) : list.length === 0 ? (
          <div className="empty">还没有问卷，来发起第一份吧</div>
        ) : (
          list.map((s) => (
            <Link className="card ballot-item" href={`/surveys/${s.id}`} key={s.id}>
              <div className="ballot-head">
                <span className={`ballot-state ${s.closed ? 'off' : 'on'}`}>{s.closed ? '已截止' : '开放中'}</span>
                {s.voted && <span className="ballot-state me">我填过</span>}
                {s.isPublisher && <span className="ballot-state owner">我发起</span>}
              </div>
              <div className="ballot-title">{s.title}</div>
              {s.desc && <div className="ballot-desc">{s.desc}</div>}
              <div className="ballot-meta">
                {s.questions.length} 题 · {s.total} 人已填 · {s.deadlineText}
              </div>
              {(() => {
                const imgs = [];
                s.questions.forEach((q) => {
                  if (q.image) imgs.push(q.image);
                  (q.options || []).forEach((o) => {
                    if (o.image && imgs.length < 4) imgs.push(o.image);
                  });
                });
                if (!imgs.length) return null;
                return (
                  <div className="opt-thumbs">
                    {imgs.slice(0, 4).map((src, k) => (
                      <img key={k} src={src} alt="" />
                    ))}
                  </div>
                );
              })()}
            </Link>
          ))
        )}
      </main>
    </>
  );
}
