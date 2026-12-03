/** Environment for API tests. DATABASE_URL is replaced by the Testcontainers URL in integration tests. */
export const testEnv = {
  NODE_ENV: 'test',
  PORT: '8080',
  DATABASE_URL: 'postgres://ember:ember@localhost:5433/ember_test',
  APP_BASE_URL: 'http://localhost:3000',
  MAIL_HOST: 'localhost',
  MAIL_PORT: '1025',
  MAIL_FROM: 'Ember <no-reply@ember.test>',
  // The auth tests cover the full flow; `email-verification-off.int.test.ts` covers `off`.
  EMAIL_VERIFICATION: 'required',
};
