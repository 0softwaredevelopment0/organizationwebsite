import { DefaultSession, DefaultUser } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: string;
      /** Granular permission keys resolved from the DB on every request */
      permissions?: string[];
      /** Display suffix (e.g. "Owner") and its HEX frame color */
      suffix?: string;
      suffixColor?: string;
      priority?: number;
      /** Current login session id (used to mark the active session in the monitor) */
      sessionId?: string;
      /** ms since epoch when this session was first issued (sign-in time) */
      authTime?: number;
    } & DefaultSession["user"];
  }

  interface User extends DefaultUser {
    role: string;
    loginEventId?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    role: string;
    permissions?: string[];
    suffix?: string;
    suffixColor?: string;
    priority?: number;
    sid?: string;
    revoked?: boolean;
    authTime?: number;
  }
}
