'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { submissionAnswerReference } = require('../database/submission-answer-reference');

const source = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data.json'), 'utf8'));
const schema = fs.readFileSync(path.join(__dirname, '..', 'migrations', '001_friend_quiz_mysql.sql'), 'utf8');
assert.match(schema, /quiz_id VARCHAR\(191\) NULL,\s+answer_order INT UNSIGNED NOT NULL,\s+question_id VARCHAR\(191\) NULL/);
assert.match(schema, /FOREIGN KEY \(quiz_id, question_id\) REFERENCES quiz_questions\s*\(quiz_id, quiz_question_id\).*?ON DELETE SET NULL/s);
const questionsByQuiz = new Map(source.quizzes.map(quiz => [
  String(quiz.id), new Set((quiz.questions || []).map(question => String(question.id)))
]));
let checked = 0;

for (const submission of source.board) {
  for (const answer of submission.answers || []) {
    const reference = submissionAnswerReference(submission, answer, questionsByQuiz);
    assert.strictEqual(reference.quizId, String(submission.quizId));
    assert.strictEqual(reference.questionId, String(answer.qid));
    assert(questionsByQuiz.get(reference.quizId).has(reference.questionId), `qid ${answer.qid} belongs to submission quiz ${submission.quizId}`);
    checked++;
  }
}

assert.strictEqual(checked, 53, 'all existing source answers must be checked');
for (const submission of source.board.filter(item => !item.quizId)) {
  assert.strictEqual((submission.answers || []).length, 0, 'legacy submissions without quiz IDs have no answers');
}

const legacy = submissionAnswerReference({ id: 'legacy', quizId: null }, { qid: 'old-question' });
assert.deepStrictEqual(legacy, { quizId: null, questionId: 'old-question' });
const removedSnapshot = submissionAnswerReference(
  { quizId: 'quiz-1' },
  { qid: 'removed-question' },
  new Map([['quiz-1', new Set()]])
);
assert.deepStrictEqual(removedSnapshot, { quizId: 'quiz-1', questionId: null });

console.log(`Submission answer reference checks passed (${checked} source answers plus legacy lifecycle cases).`);
