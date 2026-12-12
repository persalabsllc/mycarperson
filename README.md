# MyCarPerson

MyCarPerson gives automotive professionals a permanent public profile with customer reviews, a shareable QR code and a downloadable contact card. Members keep their handle and reviews when they change dealerships.

## Start

Use Node.js 24 and set `DATABASE_URL` to a dedicated PostgreSQL database. The role needs permission to create the app tables and indexes on first use. Vercel production uses Neon. Point local development and previews at separate databases and keep their credentials outside Git.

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
- At `/account/recommendations`, choose a published work-history position and ask an accepted connection for a recommendation, or copy a private invitation for a colleague outside MyCarPerson. A response starts private. The member can show or hide it under the selected job; the author can withdraw it.
- At `/account/messages`, accepted connections can exchange private messages and see unread conversations. Disconnecting hides their shared history until those same accounts reconnect. Closing either account deletes the shared messages.
- At `/account/careers`, browse dealership openings with pay plans and schedules. Published members can post and share openings. Job responses and hiring replies stay between the applicant and the poster.
- At `/account/careers/referrals`, a colleague can accept, decline or withdraw a suggested introduction. Only accepted introductions appear on the hiring member’s job dashboard.
- At `/account/feed`, Across the Lot shows updates, open jobs and shares from current connections. Members can attach one photo to an update, with or without text. A profile’s Feed tab shows its owner’s activity newest first to the owner and current connections, including posts written before connecting. A reshared private update is visible to the common connections of the author and the sharer. Photos attached to updates require current access to the original post. Open Comments on a feed item to join its conversation or reply to a comment. Across the Lot and the author’s profile show the same thread. Each reshare has its own thread and audience.
- In the published profile’s studio, generate one invitation per customer and share the full link, including the fragment. Invitations expire after 30 days and can be revoked before use. Each accepts one review. Only the token digest is stored. The profile QR always points to the public profile.
- At `/moderation`, the founder or an account designated by `REVIEW_MODERATOR_ACCOUNT_ID` can resolve reported reviews. A report does not automatically change a rating. See `/privacy` for public data handling and guidelines.
- At `/account`, sign out, replace a lost recovery code using the current password, or close an account. Closed handles stay retired. Sharing contact cards outside the app creates independent copies.

## Deployment

The production branch is `main` in `persalabsllc/mycarperson`. Its Vercel project has the stable alias `mycarperson.vercel.app`. Once a custom domain is connected and verified in Vercel, `NEXT_PUBLIC_SITE_URL` can optionally set the preferred origin for new shares. Keep the original alias and domain mapping active for QR codes already in circulation.

The application stores member records in individual Postgres rows, with unique indexes for account handles, published handles and review redemptions. Claims, profile updates, review submissions and account closure run inside transactions. Photos are resized and re-encoded as JPEG before storage. A published profile must reference a photo before the public image route serves it.
