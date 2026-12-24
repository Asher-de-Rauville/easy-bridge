// Checks and scores a finished hand against the computer, then awards XP.
// Body: { handId: string, actions: HandAction[], undoUsed?: boolean }
// Reply: { result, match, xp, practice, profile }
// The server replays every move: calls and cards must be legal, and each computer move
// must be the one the computer makes with this deal's seed.
import {
  HandAction, HandConfig, Hands, MatchState, SoloCheckError, SoloOptions, isSoloPractice, replaySoloHand, scoreSoloHand, soloOtherTable,
} from '../_shared/engine.js';
import { Problem, admin, caller, json, serve } from '../_shared/common.ts';

serve(async (req, body) => {
  const db = admin();
  const user = await caller(req, db);
  const handId = typeof body.handId === 'string' ? body.handId : '';
  if (!handId || !Array.isArray(body.actions)) throw new Problem(400, 'bad-request', 'Missing the hand or its moves.');

  const { data: row, error } = await db
    .from('solo_hands')
    .select('id, session_id, ai_seed, config, hands, status, solo_sessions(options, match)')
    .eq('id', handId)
    .eq('user_id', user.id)
    .maybeSingle();
  if (error) throw error;
  if (!row) throw new Problem(404, 'no-hand', 'That hand was not found.');
  if (row.status !== 'playing') throw new Problem(409, 'already-finished', 'This hand has already been scored.');

  const session = (Array.isArray(row.solo_sessions) ? row.solo_sessions[0] : row.solo_sessions) as { options: SoloOptions; match: MatchState };
  const deal = { config: (row.config as { config: HandConfig }).config, hands: row.hands as Hands };

  let final;
  try {
    final = replaySoloHand(deal, body.actions as HandAction[], row.ai_seed as string, session.options.difficulty);
  } catch (e) {
    if (e instanceof SoloCheckError) throw new Problem(422, e.code, 'This hand could not be checked, so it was not scored.');
    throw e;
  }

  const other = session.match.scoring === 'duplicate' ? soloOtherTable(deal, row.ai_seed as string, session.options.difficulty) : undefined;
  const practice = isSoloPractice(session.options) || body.undoUsed === true;
  const outcome = scoreSoloHand(session.match, final, practice, other);

  // Claim the hand first, so the same hand can never be scored twice.
  const { data: claimed, error: claimError } = await db
    .from('solo_hands')
    .update({ status: 'finished', finished_at: new Date().toISOString(), result: { result: outcome.result, xp: outcome.xp, practice } })
    .eq('id', handId)
    .eq('status', 'playing')
    .select('id');
  if (claimError) throw claimError;
  if (!claimed?.length) throw new Problem(409, 'already-finished', 'This hand has already been scored.');

  const { error: sessionError } = await db.from('solo_sessions').update({ match: outcome.match, updated_at: new Date().toISOString() }).eq('id', row.session_id);
  if (sessionError) throw sessionError;

  let profile;
  if (outcome.xp) {
    const { data, error: awardError } = await db.rpc('award_hand', { p_user: user.id, p_xp: outcome.xp.total, p_won: outcome.xp.won });
    if (awardError) throw awardError;
    profile = data;
  } else {
    const { data, error: profileError } = await db.from('profiles').select('*').eq('id', user.id).single();
    if (profileError) throw profileError;
    profile = data;
  }

  return json({ result: outcome.result, match: outcome.match, xp: outcome.xp, practice, profile });
});
