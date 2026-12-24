// Deletes the signed-in player's account. Their profile, settings and games go with it.
// Body: { confirm: "DELETE" }
import { Problem, admin, caller, json, serve } from '../_shared/common.ts';

serve(async (req, body) => {
  if (body.confirm !== 'DELETE') throw new Problem(400, 'not-confirmed', 'Please confirm that you want to delete your account.');
  const db = admin();
  const user = await caller(req, db);
  const { error } = await db.auth.admin.deleteUser(user.id);
  if (error) throw error;
  return json({ deleted: true });
});
