const prefix = 'exam-quest:practice:v1:';
const memory = new Map();

export const sessionKey = (subject, mode, level, related = '') =>
  [subject, mode, Number.isNaN(level) ? '' : level ?? '', related].map(encodeURIComponent).join(':');

function fingerprint(q) {
  if (q.unavailable) return q.signature;
  const fields = [q.type, q.question, q.answer, q.options, q.korean?.transcript, q.rubric];
  if (q.circuit || q.graph || q.optionDiagrams || q.circuitDiagram) fields.push(q.circuit, q.graph, q.optionDiagrams, q.circuitDiagram);
  const content = JSON.stringify(fields);
  let hash = 2166136261;
  for (let i = 0; i < content.length; i++) hash = Math.imul(hash ^ content.charCodeAt(i), 16777619);
  return hash >>> 0;
}

const ref = q => ({ id: q.id, signature: fingerprint(q) });

export function persistSession(key, round) {
  const { questions, pool, wrong, retry, retries, responses, ...data } = round;
  const saved = {
    ...data, version: 1, updatedAt: Date.now(),
    questions: questions.map(ref), pool: pool.map(ref), wrong: wrong.map(ref),
    retry: retry ? ref(retry) : null, retries: retries.map(item => ({ due: item.due, question: ref(item.question) })),
    responses: responses.map(item => ({ q: ref(item.q), answer: item.answer })),
  };
  memory.set(key, saved);
  try {
    localStorage.setItem(prefix + key, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

export function restoreSession(key, bank) {
  let raw = memory.get(key);
  let stored;
  try { stored = localStorage.getItem(prefix + key); } catch { /* Use memory if storage is blocked. */ }
  if (stored !== null && stored !== undefined) {
    try {
      const record = JSON.parse(stored);
      if (!raw || record?.updatedAt >= raw.updatedAt) raw = record;
    } catch {
      if (!raw) return { corrupt: true };
    }
  }
  if (!raw) return null;
  if (raw.version !== 1 || raw.key !== key || !Array.isArray(raw.questions) ||
      !Array.isArray(raw.attempts) || !raw.orders || typeof raw.orders !== 'object' ||
      !Number.isInteger(raw.score) || !Number.isInteger(raw.wrongCount) ||
      (raw.phase === 'feedback' && !raw.feedback) ||
      !Number.isInteger(raw.index) || raw.index < 0 || raw.index > raw.questions.length ||
      !['question', 'self-grade', 'feedback', 'exam-answer', 'exam-submit', 'exam-grade', 'complete'].includes(raw.phase)) {
    return { corrupt: true };
  }
  const lookup = new Map(bank.map(q => [q.id, q]));
  function resolve(item) {
    if (typeof item?.id !== 'string') throw new Error('Invalid question reference');
    const q = lookup.get(item.id);
    if (q && fingerprint(q) === item.signature) return q;
    return { ...item, unavailable: true };
  }
  try {
    return {
      ...structuredClone(raw), questions: raw.questions.map(resolve), pool: raw.pool.map(resolve),
      wrong: raw.wrong.map(resolve).filter(q => !q.unavailable),
      retry: raw.retry ? resolve(raw.retry) : null,
      retries: raw.retries.map(item => ({ due: item.due, question: resolve(item.question) })),
      responses: raw.responses.map(item => ({ q: resolve(item.q), answer: item.answer })),
    };
  } catch {
    return { corrupt: true };
  }
}

export function removeSession(key) {
  memory.delete(key);
  try { localStorage.removeItem(prefix + key); } catch { /* Storage may be disabled. */ }
}
