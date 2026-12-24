import { describe, expect, it } from 'vitest';
import { checkPhone, checkPlayerName, checkPlayerPassword, normalizePhone, phoneToEmail } from '../src';

describe('phone numbers', () => {
  it('turns local and international ways of typing into one form', () => {
    for (const raw of ['082 123 4567', '0821234567', '+27 82 123 4567', '0027821234567', '(082) 123-4567', '82 123 4567'])
      expect(normalizePhone(raw, '27')).toBe('+27821234567');
    expect(normalizePhone('+44 7700 900123', '27')).toBe('+447700900123');
    expect(normalizePhone('07700 900123', '+44')).toBe('+447700900123');
  });
  it('rejects things that are not phone numbers', () => {
    expect(normalizePhone('12345', '27')).toBeNull();
    expect(normalizePhone('+0123456789')).toBeNull();
    expect(normalizePhone('0821234567', '')).toBeNull();
    expect(normalizePhone('+1234567890123456')).toBeNull();
    expect(checkPhone('', '27')).toMatch(/enter/);
    expect(checkPhone('082 abc', '27')).toMatch(/numbers/);
    expect(checkPhone('0821234567', '')).toMatch(/country code/);
    expect(checkPhone('082 123 4567', '27')).toBeNull();
  });
  it('gives one hidden address per number', () => {
    expect(phoneToEmail('+27821234567')).toBe('p27821234567@players.easybridge.invalid');
  });
});

describe('names and passwords', () => {
  it('checks names', () => {
    for (const n of ['Asher', 'Asher de Rauville', 'Zoë', "O'Neil", 'Mary-Ann']) expect(checkPlayerName(n)).toBeNull();
    expect(checkPlayerName('')).toMatch(/enter/);
    expect(checkPlayerName('A')).toMatch(/at least/);
    expect(checkPlayerName('Ash3r')).toMatch(/letters/);
  });
  it('checks passwords', () => {
    expect(checkPlayerPassword('secret12')).toBeNull();
    expect(checkPlayerPassword('short1')).toMatch(/8/);
    expect(checkPlayerPassword('password')).toMatch(/number/);
  });
});
