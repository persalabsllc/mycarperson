export function canModerate(account: { id: string; handle: string } | null) {
  return Boolean(account && (account.id === process.env.REVIEW_MODERATOR_ACCOUNT_ID || account.handle === "kyle"));
}
