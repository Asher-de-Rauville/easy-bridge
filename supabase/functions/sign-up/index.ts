// Creates an account from a name, a phone number and a password. No text message is sent:
// the phone number is the login, so the account works straight away and the app then logs in.
// The number is kept with the login only (not in the profile other players can read).
// Body: { name, phone, password }   phone in international form, e.g. "+27821234567"
import { Problem, admin, json, serve } from '../_shared/common.ts';
import { checkPhone, checkPlayerName, checkPlayerPassword, normalizePhone, phoneToEmail, tidyName } from '../_shared/engine.js';

serve(async (_req, body) => {
  const name = typeof body.name === 'string' ? tidyName(body.name) : '';
  const rawPhone = typeof body.phone === 'string' ? body.phone : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const problem =
    (checkPlayerName(name) && ['bad-name', checkPlayerName(name)]) ||
    (checkPhone(rawPhone) && ['bad-phone', checkPhone(rawPhone)]) ||
    (checkPlayerPassword(password) && ['bad-password', checkPlayerPassword(password)]);
  if (problem) throw new Problem(400, problem[0] as string, problem[1] as string);
  const phone = normalizePhone(rawPhone)!;

  const { error } = await admin().auth.admin.createUser({
    email: phoneToEmail(phone),
    password,
    email_confirm: true,
    user_metadata: { name, surname: '', phone },
  });
  if (error) {
    const m = (error.message ?? '').toLowerCase();
    if (error.status === 422 || m.includes('already') || m.includes('exists')) {
      throw new Problem(409, 'phone-taken', 'There is already an account with that phone number. Log in instead.');
    }
    if (m.includes('password')) throw new Problem(400, 'bad-password', error.message);
    throw error;
  }
  return json({ created: true }, 201);
});
