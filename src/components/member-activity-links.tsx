import { BriefcaseBusiness, Newspaper, MessageCircle, MessageSquareQuote } from "lucide-react";

type Props = { unreadMessages?: number; pendingRecommendations?: number };

export function MemberActivityLinks({ unreadMessages = 0, pendingRecommendations = 0 }: Props) {
  return <>
    <a href="/account/careers"><BriefcaseBusiness size={16} aria-hidden="true" /> Careers</a>
    <a href="/account/feed"><Newspaper size={16} aria-hidden="true" /> Across the Lot</a>
    <a href="/account/recommendations">
      <MessageSquareQuote size={16} aria-hidden="true" /> Recommendations
      {pendingRecommendations > 0 && (
        <span className="studio-request-count">{pendingRecommendations} to review</span>
      )}
    </a>
    <a href="/account/messages">
      <MessageCircle size={16} aria-hidden="true" /> Messages
      {unreadMessages > 0 && <span className="studio-request-count">{unreadMessages} unread</span>}
    </a>
  </>;
}
