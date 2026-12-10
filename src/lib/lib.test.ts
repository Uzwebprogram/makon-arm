import { describe, expect, it } from 'vitest';
import { actionLabel, actorLabel } from './audit';
import { errorField, reasonText } from './errors';
import { isHttps, parseHours, sharesError } from './hours';
import { mediaUrl } from './media';
import { canWrite } from './perm';

describe('canWrite', () => {
  it('lets ADMIN do everything', () => {
    expect(canWrite(['ADMIN'], 'plans')).toBe(true);
    expect(canWrite(['ADMIN'], 'settings')).toBe(true);
  });
  it('mirrors the API role checks', () => {
    expect(canWrite(['FINANCE'], 'plans')).toBe(true);
    expect(canWrite(['MARKETER'], 'plans')).toBe(false);
    expect(canWrite(['ANALYST'], 'districts')).toBe(true);
    expect(canWrite(['MODERATOR'], 'districts')).toBe(false);
    expect(canWrite(['MODERATOR', 'ANALYST'], 'districts')).toBe(true);
    expect(canWrite(['FINANCE'], 'settings')).toBe(false);
    expect(canWrite([], 'money')).toBe(false);
  });
});

describe('mediaUrl', () => {
  const base = 'https://api.example.uz/';
  it('prefixes API-relative paths', () => {
    expect(mediaUrl('/v1/img/abc.jpg', base)).toBe('https://api.example.uz/v1/img/abc.jpg');
    expect(mediaUrl('v1/img/abc.jpg', 'http://localhost:8000')).toBe('http://localhost:8000/v1/img/abc.jpg');
  });
  it('keeps absolute addresses', () => {
    expect(mediaUrl('https://cdn.x/a.png', base)).toBe('https://cdn.x/a.png');
    expect(mediaUrl('http://cdn.x/a.png', base)).toBe('http://cdn.x/a.png');
    expect(mediaUrl('data:image/png;base64,AA', base)).toBe('data:image/png;base64,AA');
    expect(mediaUrl('//cdn.x/a.png', base)).toBe('//cdn.x/a.png');
  });
  it('returns undefined for nothing', () => {
    expect(mediaUrl(null, base)).toBeUndefined();
    expect(mediaUrl('  ', base)).toBeUndefined();
  });
});

describe('parseHours', () => {
  it('accepts hours 0–23 and sorts them', () => {
    expect(parseHours('19, 9')).toEqual({ hours: [9, 19] });
    expect(parseHours('0 23')).toEqual({ hours: [0, 23] });
  });
  it('rejects junk, out of range and repeats', () => {
    expect(parseHours('abc')).toHaveProperty('error');
    expect(parseHours('9, abc')).toHaveProperty('error');
    expect(parseHours('99')).toHaveProperty('error');
    expect(parseHours('24')).toHaveProperty('error');
    expect(parseHours('9.5')).toHaveProperty('error');
    expect(parseHours('-1')).toHaveProperty('error');
    expect(parseHours('9, 9')).toHaveProperty('error');
    expect(parseHours('')).toHaveProperty('error');
  });
});

describe('sharesError / isHttps', () => {
  it('needs shares summing to 100', () => {
    expect(sharesError([50, 50])).toBeNull();
    expect(sharesError([34, 33, 33])).toBeNull();
    expect(sharesError([50, 60])).toMatch(/110/);
    expect(sharesError([0, 100])).not.toBeNull();
  });
  it('checks https links', () => {
    expect(isHttps('https://makon.uz/x')).toBe(true);
    expect(isHttps('http://makon.uz')).toBe(false);
    expect(isHttps('https://')).toBe(false);
  });
});

describe('errorField', () => {
  it('maps API validation details to a field and text', () => {
    expect(errorField({ code: 'VALIDATION_ERROR', details: { field: 'target', reason: 'https' } })).toEqual({ field: 'target', text: reasonText('https') });
    expect(errorField({ code: 'VALIDATION_ERROR', details: { field: 'x' } })?.text).toBe('Неверное значение');
    expect(errorField({ code: 'FORBIDDEN', details: {} })).toBeNull();
    expect(errorField(null)).toBeNull();
  });
});

describe('audit labels', () => {
  it('names known actions and falls back to the code', () => {
    expect(actionLabel('setting.update')).toBe('Изменил настройки');
    expect(actionLabel('something.new')).toBe('something.new');
  });
  it('shows staff, system and clients', () => {
    expect(actorLabel({ actor_id: 'x', actor_name: 'Анна' })).toEqual({ name: 'Анна', client: false });
    expect(actorLabel({ actor_id: 'system', actor_name: null }).name).toBe('Система');
    expect(actorLabel({ actor_id: 'abc-123', actor_name: null }, { 'abc-123': 'Иван' })).toEqual({ name: 'Иван', client: true });
  });
});
