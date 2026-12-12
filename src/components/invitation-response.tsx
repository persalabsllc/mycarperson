"use client";

import { useActionState } from "react";
import { respondToInvite } from "@/app/invite/actions";

export function InvitationResponse({ token, revision, unpublished }: { token: string; revision: string; unpublished: boolean }) {
  const [result, action, pending] = useActionState(respondToInvite,{});
  return <form action={action}>
    <input type="hidden" name="ref" value={token} /><input type="hidden" name="revision" value={revision} />
    <div className="studio-section-links">
      <button type="submit" name="action" value={unpublished ? "publish" : "accept"} disabled={pending} className="button button-blue">
        {unpublished ? "Build my profile" : "Accept invitation"}
      </button>
      {!unpublished && <button type="submit" name="action" value="decline" disabled={pending} className="button button-outline">Decline</button>}
    </div>
    {result.error && <p role="alert" className="notice error">{result.error}</p>}
  </form>;
}
