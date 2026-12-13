# MyCarPerson

MyCarPerson gives automotive professionals a permanent public profile with customer reviews, a shareable QR code and a downloadable contact card. Members keep their handle and reviews when they change dealerships.

## Start

Use Node.js 24 and set `DATABASE_URL` to a dedicated PostgreSQL database. The role needs permission to create and update its tables, indexes, views, functions and triggers on first use. Vercel production uses Neon. Point local development and previews at separate databases and keep their credentials outside Git.

```sh
npm ci
npm run dev
npm test
npm run typecheck
npm run build
```

## Member and customer flows

- On ordinary sign-in, published members land on Across the Lot and unpublished members land in Profile Studio. A sign-in started from a supported member link resumes that destination.
- At `/account?mode=register`, claim a handle, create a password and save the one-time recovery code. The founder handle `kyle` requires a private claim code whose SHA-256 hex digest is configured in the production variable `MYCARPERSON_KYLE_CLAIM_SHA256`.
- The **My profile** shortcut in the header opens the signed-in member’s published profile. Members preparing their first profile land in the studio.
- At `/studio`, edit a profile, add a photo, preview changes and publish. Existing local drafts can be imported. A published handle is permanent. Use Work history to record positions, dates and optional descriptions. Reopen the studio to change a workplace, contact information or photo.
- At `/:handle`, visitors can share a profile, download its QR code or vCard, read reviews and report inappropriate content. Published people appear in the directory at `/`. Fictional examples are isolated under `/examples` and their existing profile URLs.
- At `/account/network`, published professionals can manage incoming and sent requests and accepted connections. Open another published member’s profile to connect. Professional connections persist across devices, and customer bookmarks stay on the device where they were saved.
- A published member can create a single-use colleague invitation in My network. The link identifies its sender, expires after 14 days, and can be revoked. A colleague can register, publish, and then accept it.
- At `/account/activity`, each member sees their own replies, messages, reviews, hiring updates, introductions and invitations. Opening an item returns to its source. Across the Lot shows the unread count.
- At `/:handle/intro`, a prospective customer chooses how the professional can reach them and consents to contact. The recipient can track or delete the request at `/account/customer-intros`.
- At `/account/break-rooms`, a member can create a private room and invite current connections. Accepted participants can chat, attach photos and files, and share posts or openings. A private feed post keeps its original audience inside a room. Leaving revokes access to room attachments. Ownership passes to the longest-standing remaining participant.
- At `/account/recommendations`, choose a published work-history position and ask an accepted connection for a recommendation, or copy a private invitation for a colleague outside MyCarPerson. A response starts private. The member can show or hide it under the selected job; the author can withdraw it.
- At `/account/messages`, accepted connections can exchange private messages and see unread conversations. Disconnecting hides their shared history until those same accounts reconnect. Closing either account deletes the shared messages.
- At `/account/careers`, browse dealership openings with pay plans and schedules. Published members can post and share openings. Job responses and hiring replies stay between the applicant and the poster.
- At `/account/careers/referrals`, a colleague can accept, decline or withdraw a suggested introduction. Only accepted introductions appear on the hiring member’s job dashboard.
- At `/account/feed`, Across the Lot shows updates, open jobs and shares from current connections. Members can attach one photo to an update, with or without text. A profile’s Feed tab shows its owner’s activity newest first to the owner and current connections, including posts written before connecting. A reshared private update is visible to the common connections of the author and the sharer. Photos attached to updates require current access to the original post. Open Comments on a feed item to join its conversation or reply to a comment. Across the Lot and the author’s profile show the same thread. Each reshare has its own thread and audience.
- In the published profile’s studio, generate one invitation per customer and share the full link, including the fragment. Invitations expire after 30 days and can be revoked before use. Each accepts one review. Only the token digest is stored. The profile QR always points to the public profile.
- At `/moderation`, the founder or an account designated by `REVIEW_MODERATOR_ACCOUNT_ID` can resolve reported reviews. A report does not automatically change a rating. See `/privacy` for public data handling and guidelines.
- At `/moderation/pilot`, moderators can see aggregate activation, week-four participation and introduction outcomes. Set the private `MYCARPERSON_PILOT_HANDLES` environment variable to up to 20 comma-separated pilot handles. Without it, the baseline uses the first 20 currently published profiles.
- At `/account`, sign out, replace a lost recovery code using the current password, or close an account. Closed handles stay retired. Sharing contact cards outside the app creates independent copies.

## Desk tents

Members request a US mailing kit at `/account/desk-tent`. The moderator queue at `/moderation/desk-tents` issues batches of up to 1,000, assigns stock, and prints numbered tent sheets and matching private inserts in ranges of up to 40 kits. Mail the insert separately from the assembled display in the same kit. Marking a request shipped or canceled erases its mailing address from the request.

Each standing tent has a permanent `/t/<public-code>` URL. The separate insert has a one-time private activation code that a published professional must explicitly use. A tent reserved for an account can only be claimed by that account. An active scan opens the member's profile with Save contact and Leave a review. A member can permanently deactivate a lost tent. The initial two pilot kits have separately delivered private inserts and support public-sheet reprints.

For the pilot, professionals issue individual 24-hour review codes in **My desk tent**. A visitor may publicly review a firsthand interaction without purchasing or creating an account. The app labels the source of desk reviews and uses the same reporting and moderation tools as invited reviews.

Email confirmation is optional. To enable it later, configure a verified `DESK_REVIEW_FROM_EMAIL` and the matching server-only `RESEND_API_KEY`. Local end-to-end tests can set `NEXT_PUBLIC_SITE_URL` to a loopback origin and `DESK_REVIEW_TEST_OUTBOX` to an absolute temporary directory. The file inbox is unavailable on hosted deployments.

## Deployment

The production branch is `main` in `persalabsllc/mycarperson`. Its Vercel project has the stable alias `mycarperson.vercel.app`. Once a custom domain is connected and verified in Vercel, `NEXT_PUBLIC_SITE_URL` can optionally set the preferred origin for new shares. Keep the original alias and domain mapping active for QR codes already in circulation.

The application stores member records in individual Postgres rows, with unique indexes for account handles, published handles and review redemptions. Claims, profile updates, review submissions and account closure run inside transactions. Photos are resized and re-encoded as JPEG before storage. A published profile must reference a photo before the public image route serves it.
