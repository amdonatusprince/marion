import { describe, expect, it } from 'vitest';
import { answerTo } from '../client/src/voice.ts';

describe('a spoken answer to a waiting order', () => {
  it.each([['Confirm.', 'yes'], ['confirmed, go ahead', 'yes'], ['Yes, do it.', 'yes'], ['Affirmative', 'yes'], ['No, cancel that', 'no'], ['Don’t confirm yet', 'no'], ['Wait, hold on', 'no'], ['yes... actually no', 'no'], ['What does that mean?', null], ['How long will it take?', null]])('%s', (said, answer) => expect(answerTo(said)).toBe(answer));
});
