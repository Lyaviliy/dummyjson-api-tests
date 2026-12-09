import { test, expect } from '@playwright/test';
import { VALID_USER, login } from '../helpers/auth';

test.describe('POST /auth/login', () => {
  test('успешный логин возвращает токены и данные пользователя', async ({ request }) => {
    const res = await request.post('/auth/login', { data: VALID_USER });
    expect(res.status()).toBe(200);

    const body = await res.json();
    expect(body).toMatchObject({
      id: expect.any(Number),
      username: VALID_USER.username,
      email: expect.stringContaining('@'),
      firstName: expect.any(String),
      lastName: expect.any(String),
    });
    // JWT: три части, разделённые точками
    expect(body.accessToken).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(body.refreshToken).toMatch(/^[\w-]+\.[\w-]+\.[\w-]+$/);
  });

  test('неверный пароль -> 400 Invalid credentials', async ({ request }) => {
    const res = await request.post('/auth/login', {
      data: { username: VALID_USER.username, password: 'wrong-password' },
    });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ message: 'Invalid credentials' });
  });

  test('несуществующий пользователь -> 400 Invalid credentials', async ({ request }) => {
    const res = await request.post('/auth/login', {
      data: { username: 'no_such_user_xyz', password: 'whatever' },
    });
    expect(res.status()).toBe(400);
    expect(await res.json()).toEqual({ message: 'Invalid credentials' });
  });

  for (const [name, data] of [
    ['пустое тело', {}],
    ['нет пароля', { username: VALID_USER.username }],
    ['нет username', { password: VALID_USER.password }],
  ] as const) {
    test(`${name} -> 400 Username and password required`, async ({ request }) => {
      const res = await request.post('/auth/login', { data });
      expect(res.status()).toBe(400);
      expect(await res.json()).toEqual({ message: 'Username and password required' });
    });
  }

  test('expiresInMins управляет временем жизни access-токена', async ({ request }) => {
    const { accessToken } = await login(request, 1);
    const payload = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString());
    expect(payload.exp - payload.iat).toBe(60);
  });
});

test.describe('GET /auth/me', () => {
  test('с валидным токеном возвращает текущего пользователя', async ({ request }) => {
    const { accessToken, id } = await login(request);
    const res = await request.get('/auth/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.id).toBe(id);
    expect(body.username).toBe(VALID_USER.username);
  });

  test('без токена -> 401', async ({ request }) => {
    const res = await request.get('/auth/me');
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ message: 'Access Token is required' });
  });

  test('строка, не похожая на JWT -> 401', async ({ request }) => {
    const res = await request.get('/auth/me', {
      headers: { Authorization: 'Bearer not-a-jwt' },
    });
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ message: 'Invalid/Expired Token!' });
  });

  // Известный баг API: JWT с испорченной подписью / структурой даёт 500 вместо 401.
  // test.fail() фиксирует ожидаемое падение; когда баг починят, тест сам просигналит.
  test('токен с испорченной подписью -> 401 (известный баг: приходит 500)', async ({ request }) => {
    test.fail();
    const { accessToken } = await login(request);
    const tampered = accessToken.slice(0, -4) + 'AAAA';
    const res = await request.get('/auth/me', {
      headers: { Authorization: `Bearer ${tampered}` },
    });
    expect(res.status()).toBe(401);
  });
});

test.describe('POST /auth/refresh', () => {
  test('валидный refreshToken выдаёт новую пару токенов', async ({ request }) => {
    const { refreshToken } = await login(request);
    const res = await request.post('/auth/refresh', { data: { refreshToken } });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.accessToken).toBeTruthy();
    expect(body.refreshToken).toBeTruthy();

    // новый access-токен работает
    const me = await request.get('/auth/me', {
      headers: { Authorization: `Bearer ${body.accessToken}` },
    });
    expect(me.status()).toBe(200);
  });

  test('без refreshToken -> 401', async ({ request }) => {
    const res = await request.post('/auth/refresh', { data: {} });
    expect(res.status()).toBe(401);
    expect(await res.json()).toEqual({ message: 'Refresh token required' });
  });

  test('невалидный refreshToken -> 403', async ({ request }) => {
    const res = await request.post('/auth/refresh', { data: { refreshToken: 'garbage' } });
    expect(res.status()).toBe(403);
    expect(await res.json()).toEqual({ message: 'Invalid refresh token' });
  });
});
