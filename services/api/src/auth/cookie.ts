import { CookieOptions } from 'express';

export const AUTH_COOKIE = 'brigether_token';
const isProd = process.env.NODE_ENV === 'production';

// In production the web app (brigether.cc.cd) and the API (Render) are on
// different sites, so the cookie must be SameSite=None + Secure to be sent.
export const authCookieOptions: CookieOptions = {
  httpOnly: true,
  sameSite: isProd ? 'none' : 'lax',
  secure: isProd,
  maxAge: 1000 * 60 * 60 * 24 * 7,
  path: '/',
};

export function clearCookieOptions(): CookieOptions {
  const { maxAge, ...rest } = authCookieOptions;
  return rest;
}
