import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'ember:isPublic';
export const ALLOW_UNVERIFIED = 'ember:allowUnverified';

/** The endpoint works without a session (SessionGuard skips it). */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Logged-in users whose email is not verified yet may call this endpoint (VerifiedGuard skips it). */
export const AllowUnverified = () => SetMetadata(ALLOW_UNVERIFIED, true);
