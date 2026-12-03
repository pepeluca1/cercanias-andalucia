import type {NextConfig} from 'next';

const securityHeaders = [
  {key: 'Strict-Transport-Security', value: 'max-age=63072000'},
  {key: 'X-Content-Type-Options', value: 'nosniff'},
  {key: 'X-Frame-Options', value: 'SAMEORIGIN'},
  {key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin'},
  {key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)'}
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Los JSON de data/ se leen con fs en las rutas /api: hay que incluirlos en el despliegue.
  outputFileTracingIncludes: {'/api/**/*': ['./data/**/*']},
  async headers() {
    return [{source: '/(.*)', headers: securityHeaders}];
  }
};

// next.config.js
module.exports = {
  allowedDevOrigins: ['192.168.81.1'],
}

export default nextConfig;
