import { Modality } from '@google/genai';
import { roleCard, type Memory } from './crew.ts';
import { budget, gemini, GeminiError, VOICE } from './gemini.ts';
import type { Scenario } from '../shared/scenario.ts';

/** Settings for one voice line. They are locked inside the token, so the browser can't change them. */
export function voiceConfig(s: Scenario, crewId: string, memory: Memory) {
  const me = s.crew.find((c) => c.id === crewId)!;
  const orders = s.orders.filter((o) => o.to === crewId);
  const earlier = memory.talk.slice(-10).map((t) => `${t.who === 'player' ? s.seat.job : 'You'}: ${t.text}`).join('\n');
  return {
    responseModalities: [Modality.AUDIO],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: me.voice } } },
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    // The player holds a button to talk, so the button decides when they have finished.
    realtimeInputConfig: { automaticActivityDetection: { disabled: true } },
    systemInstruction: `${roleCard(s, crewId, memory)}
8. Always speak English, whatever accent or language you hear. If you can't make out what was said, ask them to say it again.
${orders.length ? '9. When they give you one of the listed orders, call propose_order first and say nothing until it answers. Then always speak: do what "say" tells you, in your own voice.' : ''}
${earlier ? `\nWHAT YOU TWO HAVE SAID SO FAR\n${earlier}` : ''}`,
    ...(orders.length ? {
      tools: [{ functionDeclarations: [{
        name: 'propose_order',
        description: 'Use when the caller clearly orders you to do one of the listed orders. Not when they only ask about it.',
        parameters: { type: 'OBJECT', properties: { order_id: { type: 'STRING', enum: orders.map((o) => o.id) } }, required: ['order_id'] },
      }] }],
    } : {}),
  };
}

/** A one-use pass for one voice line. The browser gets this and never sees the real key. */
export async function voiceToken(s: Scenario, crewId: string, memory: Memory): Promise<{ token: string; model: string }> {
  if (!budget.open) throw Object.assign(new GeminiError('Today’s budget is used up'), { closed: true });
  const config = voiceConfig(s, crewId, memory);
  const now = Date.now();
  const made = await gemini().authTokens.create({
    config: {
      uses: 1,
      newSessionExpireTime: new Date(now + 60_000).toISOString(),
      expireTime: new Date(now + 5 * 60_000).toISOString(),
      liveConnectConstraints: { model: VOICE, config: config as any },
    },
  });
  if (!made.name) throw new Error('no token came back');
  // The browser talks to Gemini directly, so the cost isn't known here. This is two minutes of talk, which is more than most calls.
  budget.add(0.05);
  return { token: made.name, model: VOICE };
}
