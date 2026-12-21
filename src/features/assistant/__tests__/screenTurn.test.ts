import { inUserTurn, markSent, readTurnEvent, resetTurn, setCurrentQuestion } from '../screen/turn';

// Kora may save for the user only in a turn the user started (AK21, ASK-ACT-21).
describe('whose turn it is', () => {
  beforeEach(resetTurn);

  it('is the user’s when the run answers a question the app sent', () => {
    markSent('q1');
    setCurrentQuestion(readTurnEvent({ question_id: 'q1', user_started: true }));
    expect(inUserTurn()).toBe(true);
  });

  it('is not the user’s for a question the app never sent', () => {
    markSent('q1');
    setCurrentQuestion('from-a-page');
    expect(inUserTurn()).toBe(false);
  });

  it('is not the user’s before any run has said what it answers', () => {
    markSent('q1');
    expect(inUserTurn()).toBe(false);
    expect(readTurnEvent({ user_started: true })).toBeNull();
  });
});
