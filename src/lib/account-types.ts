export interface Account {
  id: string;
  handle: string;
  passwordHash: string;
  recoveryHash: string;
  createdAt: string;
}

export interface Session {
  accountId: string;
  tokenHash: string;
  expiresAt: number;
}

export interface AuthAttempt {
  key: string;
  count: number;
  resetsAt: number;
}

export type SignedInAccount = Pick<Account, "id" | "handle">;
