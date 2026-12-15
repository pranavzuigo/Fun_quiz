'use strict';

function submissionAnswerReference(submission, answer, questionIdsByQuiz = null) {
  const quizId = submission && submission.quizId != null && submission.quizId !== ''
    ? String(submission.quizId)
    : null;
  const questionId = answer && answer.qid != null && answer.qid !== ''
    ? String(answer.qid)
    : null;

  if (quizId && questionId && questionIdsByQuiz && !questionIdsByQuiz.get(quizId)?.has(questionId)) {
    return { quizId, questionId: null };
  }
  return { quizId, questionId };
}

module.exports = { submissionAnswerReference };
