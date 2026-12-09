import { APIRequestContext, expect } from '@playwright/test';

export const VALID_USER = { username: 'emilys', password: 'emilyspass' };

export async function login(request: APIRequestContext, expiresInMins?: number) {
  const res = await request.post('/auth/login', {
    data: { ...VALID_USER, ...(expiresInMins ? { expiresInMins } : {}) },
  });
  expect(res.status()).toBe(200);
  return res.json();
}
