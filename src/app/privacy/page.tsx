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
    <section className="profile-content-section"><h2>Colleague invitations</h2>
      <p>A personal invitation shows the inviter’s published name and workplace. Send it directly to the intended colleague. The first eligible member to accept or decline uses the link. The inviter can revoke it and unused links expire after 14 days.</p>
    </section>
    <section className="profile-content-section"><h2>Customer introductions</h2>
      <p>Anyone can share a professional’s introduction link. The prospective customer enters their own contact details and chooses how that professional may reach them. Only the selected professional sees the request and can mark it contacted or resolved, or delete it. Introductions expire after 90 days. Expired records are cleared when introductions are processed.</p>
    </section>
    <section className="profile-content-section"><h2>Break Rooms and activity</h2>
      <p>The room owner invites accepted connections. People who join can read the room’s history and share messages, photos, documents and job openings. A shared Across the Lot post keeps its original audience. Leaving or being removed ends access to the room and its attachments. Participants may have already saved a copy.</p>
      <p>If the owner leaves, the longest-standing remaining member becomes the owner. The last member’s departure closes the room. Your private activity inbox shows replies, requests and invitations relevant to you. Marking an item read only changes your own inbox.</p>
    </section>
    <section className="profile-content-section"><h2>Coworker recommendations</h2>
      <p>A professional can ask a colleague for a recommendation about a particular position in their work history. A colleague can respond through their member account or a private invitation link. Share an external invitation only with the intended writer. The writer supplies their name and professional details when using that link.</p>
      <p>Recommendations are private when submitted. The profile owner chooses which to show beneath that job and can hide them later. The writer can withdraw their recommendation. Public recommendations include the writer’s attribution, so include only information you are comfortable sharing publicly.</p>
    </section>
    <section className="profile-content-section"><h2>Private messages</h2>
      <p>Only accepted connections can open their shared conversation and exchange messages in MyCarPerson. Removing a connection hides the thread from both members and stops new messages. If the same accounts reconnect, their previous conversation becomes available again. Closing either account deletes that shared message history.</p>
    </section>
    <section className="profile-content-section"><h2>Jobs and introductions</h2>
      <p>Job postings can be opened and shared by link. The posting includes the hiring member’s public profile, the workplace, pay plan, schedule and details they enter. A job response and the hiring member’s reply are visible only to those two members.</p>
      <p>When a connection suggests someone for an opening, that colleague sees the suggestion first. Accepting shares their profile, the referrer’s note and their optional reply with the hiring member. The colleague can decline privately or withdraw an accepted introduction from the hiring member’s view.</p>
    </section>
    <section className="profile-content-section"><h2>Across the Lot</h2>
      <p>Your profile’s Feed tab shows your updates, photos and shares to you and your current connections, newest first. When a new connection is accepted, that person can see earlier posts too. Removing the connection ends their access to your updates and photos in MyCarPerson. Sharing another member’s update reaches people connected to both of you. Your connections can also see the openings you post and jobs you share with a note. Closing an opening takes it out of the active feed.</p>
      <p>Anyone who can see a feed item can read and join its conversation. Your name and comment are visible to that audience, including people who connect later. A shared post has its own conversation. If you lose access to the post, your comments are hidden too.</p>
      <p>You can remove your own comments and replies. If other people have replied to a comment you remove, their replies stay in the conversation.</p>
      <p>Private messages, job responses and introductions stay out of the feed. Members can delete their own updates and shares. Removing an original update also removes its reshares from view.</p>
    </section>
    <section className="profile-content-section"><h2>Desk tents</h2>
      <p>When you request a tent, your mailing information is visible to you and the fulfillment team. The app clears the address when the request is shipped or canceled. Only give the private activation insert to the intended professional.</p>
      <p>Once claimed, the public QR code opens the owner’s published profile. The owner can retire a misplaced tent. Receipts for desk reviews identify which tent collected the review so moderators can measure how the pilot is being used.</p>
    </section>
    <section className="profile-content-section"><h2>Customer reviews</h2>
      <p>Share your own experience through a personal invitation or a professional’s active desk card. Invited reviews publish when you submit. To leave a desk review, enter the single-use code provided by the professional. When email confirmation is offered, you can choose it instead. Email reviews stay private until you open the link and choose to publish. A valid desk code publishes the review you explicitly submit, without collecting an email. Your display name, rating, review, date and collection method appear publicly. The professional never receives your confirmation email address. Email confirmation shows access to a mailbox. A purchase is not required or independently verified.</p>
      <p>Desk confirmation links expire after 24 hours. Unconfirmed names, ratings and review text become inaccessible at expiry and are cleared during the next desk-review cleanup. The app uses short-lived keyed fingerprints to limit repeated emails and reviews, and erases the confirmation secret’s digest when the review publishes. Your email provider and our delivery provider process the address to deliver the link.</p>
      <p>Positive and negative feedback are welcome. Keep account numbers, financial information, private contact details, threats, harassment and spam out of reviews. Members should invite customers without conditioning an invitation or incentive on the rating. Use “Report” on a review to flag a concern for a site moderator. Moderators can remove reviews from public view for violations.</p>
    </section>
    <section className="profile-content-section"><h2>Account closure</h2>
      <p>Closing your account removes its published profile, customer reviews, invitations, professional connections, recommendations, message history, jobs, responses, introductions, network posts, comments and active sessions. The old handle stays retired so an existing QR code cannot send customers to another person. Copies already saved by visitors remain with them.</p>
      <Link className="text-button" href="/account">Manage your account</Link>
    </section>
  </article>;
}
