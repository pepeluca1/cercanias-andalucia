import {betterAuth} from 'better-auth';
import {drizzleAdapter} from 'better-auth/adapters/drizzle';
import {nextCookies} from 'better-auth/next-js';
import {twoFactor} from 'better-auth/plugins';
import {getDb, schema} from '@/db';
import {TRUST_DEVICE_WEEKS} from './auth-config';

/**
 * Autenticación del back-office: un único administrador, correo + contraseña + 2FA TOTP.
 * El registro público está desactivado; el usuario se crea con `npm run admin:create`.
 */
export function buildAuth(opts: {allowSignUp?: boolean; inNext?: boolean} = {}) {
  const prod = process.env.NODE_ENV === 'production';
  return betterAuth({
    appName: 'Muévete por Andalucía',
    baseURL: process.env.BETTER_AUTH_URL ?? process.env.NEXT_PUBLIC_SITE_URL,
    database: drizzleAdapter(getDb(), {provider: 'pg', schema}),
    emailAndPassword: {enabled: true, disableSignUp: !opts.allowSignUp, minPasswordLength: 12, maxPasswordLength: 128},
    session: {expiresIn: 60 * 60 * 8, updateAge: 60 * 30},
    rateLimit: {
      enabled: true,
      storage: 'database',
      window: 60,
      max: 60,
      customRules: {
        '/sign-in/email': {window: 300, max: 5},
        '/two-factor/verify-totp': {window: 300, max: 5},
        '/two-factor/verify-backup-code': {window: 300, max: 5}
      }
    },
    advanced: {useSecureCookies: prod},
    plugins: [twoFactor({issuer: 'Muévete por Andalucía', trustDeviceMaxAge: TRUST_DEVICE_WEEKS * 7 * 24 * 3600}), ...(opts.inNext === false ? [] : [nextCookies()])]
  });
}

let instance: ReturnType<typeof buildAuth> | undefined;
export function getAuth() {
  return (instance ??= buildAuth({inNext: true}));
}
