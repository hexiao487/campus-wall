/** 投票 / 问卷：统一存放于 app_config，无需建表 */
import { readJson, writeJson } from '@/lib/store';

export const POLL_KEY = 'polls';
export const SURVEY_KEY = 'surveys';

/** 结果可见方式：投完就看 / 结束后才能看 / 谁都看不到（发布者除外） */
export const RESULT_MODES = ['after_vote', 'after_end', 'never'];
export const RESULT_MODE_LABEL = {
  after_vote: '投完就能看结果',
  after_end: '结束后才能看结果',
  never: '不向参与者展示结果'
};

export function uid(prefix = '') {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}

export function isClosed(item) {
  if (!item) return true;
  if (item.closed) return true;
  if (!item.deadline) return false;
  const t = new Date(item.deadline).getTime();
  return Number.isFinite(t) && t <= Date.now();
}

export function resultVisible(item, { isPublisher, participated }) {
  if (isPublisher) return true;
  const mode = RESULT_MODES.includes(item?.resultMode) ? item.resultMode : 'after_vote';
  if (mode === 'never') return false;
  if (mode === 'after_vote') return Boolean(participated);
  if (mode === 'after_end') return isClosed(item);
  return false;
}

export async function readAll(supabase, key) {
  const raw = await readJson(supabase, key, []);
  return Array.isArray(raw) ? raw : [];
}

export async function writeAll(supabase, key, list) {
  await writeJson(supabase, key, list.slice(0, 200));
}

export function cleanText(raw, max) {
  return String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim().slice(0, max);
}

export function cleanMultiText(raw, max) {
  return String(raw == null ? '' : raw)
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, max);
}

/** 选项配图：只接受 http(s) 或站内 / 开头的地址 */
export function cleanImage(raw) {
  const v = String(raw == null ? '' : raw).trim();
  if (!v) return '';
  if (!/^(https?:\/\/|\/)/.test(v)) return '';
  return v.slice(0, 600);
}

export function parseDeadline(raw) {
  if (!raw) return null;
  const t = new Date(raw).getTime();
  if (!Number.isFinite(t)) return null;
  return new Date(t).toISOString();
}

export function deadlineText(raw) {
  if (!raw) return '不设截止';
  const d = new Date(raw);
  if (!Number.isFinite(d.getTime())) return '不设截止';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 投票：把原始记录整理成前端视图 */
export function pollView(item, viewer) {
  const votes = item.votes && typeof item.votes === 'object' ? item.votes : {};
  const entries = Object.entries(votes);
  const myVote = viewer?.id ? votes[viewer.id] || null : null;
  const isPublisher = Boolean(viewer?.id) && (viewer.id === item.creator?.id || viewer.role === 'admin');
  const visible = resultVisible(item, { isPublisher, participated: Boolean(myVote) });
  const counts = {};
  for (const o of item.options || []) counts[o.id] = 0;
  for (const [, optId] of entries) if (counts[optId] != null) counts[optId] += 1;

  return {
    id: item.id,
    kind: 'poll',
    title: item.title,
    desc: item.desc || '',
    options: (item.options || []).map((o) => ({ id: o.id, text: o.text, image: o.image || '' })),
    deadline: item.deadline || null,
    deadlineText: deadlineText(item.deadline),
    resultMode: item.resultMode,
    resultModeLabel: RESULT_MODE_LABEL[item.resultMode] || '',
    closed: isClosed(item),
    creator: item.creator || null,
    createdAt: item.createdAt,
    editedAt: item.editedAt || null,
    total: entries.length,
    myVote,
    voted: Boolean(myVote),
    isPublisher,
    resultVisible: visible,
    counts: visible ? counts : null,
    countsArr: visible
      ? (item.options || []).map((o) => ({ id: o.id, text: o.text, image: o.image || '', count: counts[o.id] || 0 }))
      : null
  };
}

/** 问卷：把原始记录整理成前端视图（不向参与者暴露别人的答案） */
export function surveyView(item, viewer) {
  const answers = item.answers && typeof item.answers === 'object' ? item.answers : {};
  const entries = Object.entries(answers);
  const mine = viewer?.id ? answers[viewer.id] || null : null;
  const isPublisher = Boolean(viewer?.id) && (viewer.id === item.creator?.id || viewer.role === 'admin');
  const visible = resultVisible(item, { isPublisher, participated: Boolean(mine) });

  const questions = (item.questions || []).map((q) => {
    const base = {
      id: q.id,
      text: q.text,
      image: q.image || '',
      options: (q.options || []).map((o) => ({ id: o.id, text: o.text, image: o.image || '' }))
    };
    if (!visible) return base;
    const counts = {};
    for (const o of base.options) counts[o.id] = 0;
    for (const [, ans] of entries) {
      const pick = ans && ans[q.id];
      if (pick && counts[pick] != null) counts[pick] += 1;
    }
    return {
      ...base,
      counts,
      countsArr: base.options.map((o) => ({ id: o.id, text: o.text, image: o.image || '', count: counts[o.id] || 0 }))
    };
  });

  return {
    id: item.id,
    kind: 'survey',
    title: item.title,
    desc: item.desc || '',
    questions,
    deadline: item.deadline || null,
    deadlineText: deadlineText(item.deadline),
    resultMode: item.resultMode,
    resultModeLabel: RESULT_MODE_LABEL[item.resultMode] || '',
    closed: isClosed(item),
    creator: item.creator || null,
    createdAt: item.createdAt,
    editedAt: item.editedAt || null,
    total: entries.length,
    myAnswer: mine,
    voted: Boolean(mine),
    isPublisher,
    resultVisible: visible,
    /** 发布者才能看到的逐份答卷数量（只有份数，不下发内容） */
    submissionCount: isPublisher ? entries.length : undefined
  };
}
