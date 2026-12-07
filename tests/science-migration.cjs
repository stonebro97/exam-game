const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { randomUUID } = require('node:crypto');
const { PGlite } = require('@electric-sql/pglite');
const migrations = [
  '202612060001_cloud_saves.sql',
  '202612060002_four_subject_cloud_saves.sql',
  '202612060003_expanded_question_ids.sql',
  '202612070004_science_cloud_progress.sql',
];
const blank = {
  xp: 0,
  attempts: 0,
  correct: 0,
  stars: {},
  last: {},
  boss: null,
};
const bank = require(process.cwd() + '/site/data/questions.json').filter(
  (q) => q.subject === 'science',
);
(async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated;');
    for (const migration of migrations.slice(0, 3))
      await db.exec(
        await fs.readFile('supabase/migrations/' + migration, 'utf8'),
      );
    const oldCode = '91'.repeat(32);
    const original = {
      'chinese-history': blank,
      english: {
        ...blank,
        xp: 10,
        attempts: 1,
        correct: 1,
        last: { 'e-039': true },
      },
      ces: blank,
      korean: blank,
    };
    const request = async (code, initial, ops) =>
      (
        await db.query(
          'select public.exam_quest_sync($1,$2::jsonb,$3::jsonb) as save',
          [code, initial ? JSON.stringify(initial) : null, JSON.stringify(ops)],
        )
      ).rows[0].save;
    const old = await request(oldCode, original, []);
    assert(!old.science);
    await db.exec(
      await fs.readFile('supabase/migrations/' + migrations[3], 'utf8'),
    );
    await db.exec('set role anon;');
    const upgraded = await request(oldCode, null, []);
    assert.deepEqual(upgraded.english, old.english);
    assert.deepEqual(upgraded.science.progress, blank);
    const imports = [
      {
        xp: 25,
        attempts: 3,
        correct: 2,
        stars: { 1: 2 },
        last: { [bank[0].id]: true, [bank[1].id]: false },
        boss: null,
      },
      {
        xp: 10,
        attempts: 2,
        correct: 1,
        stars: { 1: 3, 2: 0 },
        last: { [bank[0].id]: false, [bank[2].id]: true },
        boss: null,
      },
    ].map((progress) => ({
      id: randomUUID(),
      generation: 0,
      subject: 'science',
      kind: 'import-science',
      progress,
    }));
    await request(oldCode, null, imports.slice(0, 1));
    const merged = await request(oldCode, null, [
      imports[0],
      imports[1],
      imports[1],
    ]);
    assert.equal(merged.science.progress.attempts, 5);
    assert.equal(merged.science.progress.xp, 35);
    assert.equal(merged.science.progress.correct, 3);
    assert.deepEqual(merged.science.progress.stars, { 1: 3, 2: 0 });
    assert.equal(merged.science.progress.last[bank[0].id], false);
    const answers = bank.map((q) => ({
      id: randomUUID(),
      kind: 'answer',
      subject: 'science',
      question: q.id,
      generation: 0,
      xp: 10,
      correct: true,
      chapter: q.level,
      rating: 3,
    }));
    for (let i = 0; i < answers.length; i += 50)
      await request(oldCode, null, answers.slice(i, i + 50));
    const answered = await request(oldCode, null, [answers[0]]);
    assert.equal(answered.science.progress.attempts, 5 + bank.length);
    assert.equal(answered.science.progress.stars[13], 3);
    const reset = {
      id: randomUUID(),
      kind: 'reset',
      subject: 'science',
      generation: 0,
    };
    const cleared = await request(oldCode, null, [
      reset,
      { ...imports[0], id: randomUUID() },
      { ...answers[0], id: randomUUID() },
    ]);
    assert.equal(cleared.science.generation, 1);
    assert.deepEqual(cleared.science.progress, blank);
    assert.deepEqual(cleared.english, old.english);
    const newer = await request(oldCode, null, [
      { ...answers[0], id: randomUUID(), generation: 1 },
    ]);
    assert.equal(newer.science.progress.attempts, 1);
    const fresh = await request('92'.repeat(32), original, []);
    assert.deepEqual(Object.keys(fresh).sort(), [
      'ces',
      'chinese-history',
      'english',
      'korean',
      'science',
    ]);
    const fullProgress = Object.fromEntries(
      Object.keys(fresh).map((subject) => {
        const questions = require('../site/data/questions.json').filter(
          (q) => q.subject === subject,
        );
        return [
          subject,
          {
            ...blank,
            xp: questions.length * 10,
            attempts: questions.length,
            correct: questions.length,
            last: Object.fromEntries(questions.map((q) => [q.id, true])),
          },
        ];
      }),
    );
    const populated = await request('93'.repeat(32), fullProgress, []);
    for (const [subject, progress] of Object.entries(fullProgress)) {
      assert.deepEqual(populated[subject].progress, progress);
    }
    console.log(
      'PASS: four-to-five subject migration, old codes, new save, idempotent local imports from two origins, conflict-safe mistakes/stars, all ' +
        bank.length +
        ' Science IDs, retry, generation-safe reset, subject isolation.',
    );
  } finally {
    await db.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
