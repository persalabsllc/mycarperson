import Link from "next/link";

export const metadata = { title: "Privacy and community guidelines" };

export default function PrivacyPage() {
  return <article className="page-width" style={{ maxWidth: 780, paddingTop: 44, paddingBottom: 70 }}>
    <h1>Privacy and community guidelines</h1>
    <section className="profile-content-section"><h2>Your public profile</h2>
      <p>Visitors can search published profiles, share their links, and save contact cards. Publishing makes your name, workplace, work history, photo and the contact details you choose visible to the public and search engines. Use contact details you are comfortable sharing. You can update your profile in the studio when your workplace changes.</p>
    </section>
    <section className="profile-content-section"><h2>Account and device data</h2>
      <p>MyCarPerson stores member records, photos, reviews, recommendations, invitations and messages in its own Postgres database. Vercel hosts the site and Neon hosts the database. Passwords and recovery codes are stored as hashes. A sign-in cookie keeps your session on this device. The app also keeps short-lived records of sign-in attempts to limit abuse.</p>
      <p>Saved people and unpublished local drafts stay in your browser. On a shared device, clear the site’s browser data after use to remove local copies. Keep any exported contact cards and profile backups somewhere appropriate for the information they contain.</p>
    </section>
    <section className="profile-content-section"><h2>Professional connections</h2>
      <p>Sending a connection request shows your profile to the other member. An accepted connection appears in both members’ private network lists. You can cancel an outgoing request, decline an incoming one or remove a connection. Customer bookmarks stay in the browser where they were saved.</p>
    </section>
    <section className="profile-content-section"><h2>Coworker recommendations</h2>
      <p>A professional can ask a colleague for a recommendation about a particular position in their work history. A colleague can respond through their member account or a private invitation link. Share an external invitation only with the intended writer. The writer supplies their name and professional details when using that link.</p>
      <p>Recommendations are private when submitted. The profile owner chooses which to show beneath that job and can hide them later. The writer can withdraw their recommendation. Public recommendations include the writer’s attribution, so include only information you are comfortable sharing publicly.</p>
    </section>
    <section className="profile-content-section"><h2>Private messages</h2>
      <p>Only accepted connections can open their shared conversation and exchange messages in MyCarPerson. Removing a connection hides the thread from both members and stops new messages. If the same accounts reconnect, their previous conversation becomes available again. Closing either account deletes that shared message history.</p>
    </section>
    <section className="profile-content-section"><h2>Customer reviews</h2>
      <p>Use a personal invitation to describe your own experience with the professional. Your display name, rating, review and submission date become public when you submit. An invitation shows that someone received a review link. MyCarPerson does not independently verify a purchase or employment relationship.</p>
      <p>Positive and negative feedback are welcome. Keep account numbers, financial information, private contact details, threats, harassment and spam out of reviews. Members should invite customers without conditioning an invitation or incentive on the rating. Use “Report” on a review to flag a concern for a site moderator. Moderators can remove reviews from public view for violations.</p>
    </section>
    <section className="profile-content-section"><h2>Account closure</h2>
      <p>Closing your account removes its published profile, customer reviews, invitations, professional connections, recommendations, message history and active sessions. The old handle stays retired so an existing QR code cannot send customers to another person. Copies already saved by visitors remain with them.</p>
      <Link className="text-button" href="/account">Manage your account</Link>
    </section>
  </article>;
}
