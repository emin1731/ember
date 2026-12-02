/** The logged-in user, as loaded by SessionGuard for every authenticated request. */
export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  timezone: string;
  emailVerified: boolean;
}

export interface SessionContext {
  sessionId: string;
  user: AuthUser;
}

declare global {
  // Express merges this global interface into its Request type.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by SessionGuard when the request carries a valid session cookie. */
      auth?: SessionContext;
    }
  }
}
