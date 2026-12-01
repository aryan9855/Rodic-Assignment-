import { getDb } from '../src/db';
import { ALLOWED_TRANSITIONS } from '../src/grievances/grievances.service';

describe('State Machine & Transition Rules', () => {
  it('defines valid transitions according to specification', () => {
    // Submitted -> Acknowledged
    expect(ALLOWED_TRANSITIONS['Submitted']['Acknowledged']).toContain('OFFICER_L1');
    expect(ALLOWED_TRANSITIONS['Submitted']['Acknowledged']).not.toContain('CONTRACTOR');

    // Acknowledged -> UnderReview
    expect(ALLOWED_TRANSITIONS['Acknowledged']['UnderReview']).toContain('OFFICER_L1');

    // UnderReview -> AwaitingContractor and Resolved
    expect(ALLOWED_TRANSITIONS['UnderReview']['AwaitingContractor']).toContain('OFFICER_L1');
    expect(ALLOWED_TRANSITIONS['UnderReview']['Resolved']).toContain('OFFICER_L1');
    expect(ALLOWED_TRANSITIONS['UnderReview']['AwaitingContractor']).not.toContain('CONTRACTOR');

    // AwaitingContractor -> UnderReview (Only Contractor & Admin)
    expect(ALLOWED_TRANSITIONS['AwaitingContractor']['UnderReview']).toContain('CONTRACTOR');
    expect(ALLOWED_TRANSITIONS['AwaitingContractor']['UnderReview']).not.toContain('OFFICER_L1');

    // Resolved -> Closed or Reopened (Contractor & Admin)
    expect(ALLOWED_TRANSITIONS['Resolved']['Closed']).toContain('CONTRACTOR');
    expect(ALLOWED_TRANSITIONS['Resolved']['Reopened']).toContain('CONTRACTOR');
    expect(ALLOWED_TRANSITIONS['Resolved']['Closed']).not.toContain('OFFICER_L1');
  });

  it('prohibits invalid illegal state jumps', () => {
    // Cannot jump from Submitted straight to Resolved
    expect(ALLOWED_TRANSITIONS['Submitted']['Resolved']).toBeUndefined();

    // Cannot jump from Submitted straight to Closed
    expect(ALLOWED_TRANSITIONS['Submitted']['Closed']).toBeUndefined();

    // Cannot jump from AwaitingContractor straight to Resolved
    expect(ALLOWED_TRANSITIONS['AwaitingContractor']['Resolved']).toBeUndefined();

    // Closed is a terminal state with no outbound transitions
    expect(ALLOWED_TRANSITIONS['Closed']).toBeUndefined();
  });
});
