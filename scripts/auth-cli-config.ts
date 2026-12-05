// Solo para regenerar el esquema de Better Auth: npx @better-auth/cli generate --config scripts/auth-cli-config.ts --output src/db/auth-schema.ts
import {buildAuth} from '../src/lib/auth';
export const auth = buildAuth({inNext: false});
