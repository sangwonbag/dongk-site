// Pass only variable names and file paths into these predicates. Never log values.
export function internalOnly(name) {
  return /^VITE_/i.test(name) && /(?:^|_)(?:SERVICE_ROLE|SECRET|PRIVATE|PASSWORD|PASSWD|ACCESS_TOKEN|REFRESH_TOKEN|DATABASE_URL|DB_URL|OPENAI_API_KEY|ADMIN_KEY|SIGNING_KEY|CLIENT_SECRET|API_SECRET|WEBHOOK_SECRET)(?:_|$)/i.test(name);
}
export function privateArtifact(filename) {
  const name = filename.replaceAll('\\','/').split('/').pop();
  return /^(?:\.env(?:\..*)?|\.npmrc|\.netrc|.*\.(?:p12|pfx|key))$/i.test(name);
}
export function checkBrowserEnv(env) {
  if (Object.keys(env).some(name => internalOnly(name) && String(env[name] ?? '').trim())) {
    throw new Error('Remove server-only values from the public Vite environment.');
  }
}
export function publicBuildGuard() {
  return {
    name: 'store-public-build-policy',
    configResolved(config) { checkBrowserEnv(config.env); },
    generateBundle(_options,bundle) {
      if (Object.keys(bundle).some(privateArtifact)) this.error('Private configuration cannot be bundled.');
    }
  };
}
