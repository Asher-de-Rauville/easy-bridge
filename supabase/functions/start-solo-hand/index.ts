// Deals the next hand of a game against the computer.
// Body: { sessionId?: string, options?: SoloOptions }  (options are needed to start a new game)
// Reply: { sessionId, handId, aiSeed, options, match, deal }
// The deal's seed stays on the server; the phone gets the cards and the seed for the computer players.
import { MatchState, SoloOptions, newSeed, newSoloMatch, parseSoloOptions, prepareSoloHand } from '../_shared/engine.js';
import { Problem, admin, caller, json, serve } from '../_shared/common.ts';

serve(async (req, body) => {
  const db = admin();
  const user = await caller(req, db);

  let sessionId = typeof body.sessionId === 'string' ? body.sessionId : null;
  let options: SoloOptions;
  let match: MatchState;

  if (sessionId) {
    const { data, error } = await db.from('solo_sessions').select('options, match').eq('id', sessionId).eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    if (!data) throw new Problem(404, 'no-session', 'That game was not found. Start a new one.');
    options = data.options as SoloOptions;
    match = data.match as MatchState;
  } else {
    try {
      options = parseSoloOptions(body.options);
    } catch {
      throw new Problem(400, 'bad-options', 'Those game settings are not valid.');
    }
    match = newSoloMatch(options);
    const { data, error } = await db.from('solo_sessions').insert({ user_id: user.id, options, match }).select('id').single();
    if (error) throw error;
    sessionId = data.id as string;
  }

  const seed = newSeed();
  const aiSeed = newSeed();
  const deal = prepareSoloHand(match, options, seed);
  const { data: hand, error } = await db
    .from('solo_hands')
    .insert({ session_id: sessionId, user_id: user.id, seed, ai_seed: aiSeed, config: { ...deal, hands: undefined }, hands: deal.hands })
    .select('id')
    .single();
  if (error) throw error;

  return json({ sessionId, handId: hand.id, aiSeed, options, match, deal });
});
