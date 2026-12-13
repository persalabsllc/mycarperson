import "server-only";
import postgres from "postgres";
import { ensureCareerSchema } from "./career-schema";
import { ensureReferralSchema } from "./referral-schema";
import { ensureCommentSchema } from "./comment-schema";
import { ensureFeedSchema } from "./feed-schema";
import { ensureMessageSchema } from "./message-schema";
import { ensureRecommendationSchema } from "./recommendation-schema";

import { ensureCustomerIntroSchema } from "./customer-intro-schema";
import { ensureNetworkInviteSchema } from "./network-invite-schema";
import { ensureActivitySchema } from "./activity-schema";
import { ensureDeskTentSchema } from "./desk-tent-schema";
import { ensureDeskReviewSchema } from "./desk-review-schema";
import { provisionDeskTentPilot } from "./desk-tent-pilot";
import { breakRoomSchema } from "./break-room-schema";

let connection: ReturnType<typeof postgres> | undefined;
let initialized: Promise<void> | undefined;

export async function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Connect the MyCarPerson Postgres database before starting the app.");
  const sql = connection ??= postgres(url, {
    max: 3, idle_timeout: 20, connect_timeout: 12, prepare: false,
    onnotice: () => {},
  });
  if (!initialized) {
    initialized = sql.begin(async tx => {
      await tx`SELECT pg_advisory_xact_lock(601429021)`;
      await tx`CREATE TABLE IF NOT EXISTS mcp_records (
        collection text NOT NULL, record_key text NOT NULL, document jsonb NOT NULL,
        PRIMARY KEY (collection, record_key)
      )`;
      await tx`CREATE UNIQUE INDEX IF NOT EXISTS mcp_account_handle
        ON mcp_records ((document->>'handle')) WHERE collection='accounts'`;
      await tx`CREATE UNIQUE INDEX IF NOT EXISTS mcp_profile_handle
        ON mcp_records ((document->>'handle')) WHERE collection='profiles'`;
      await tx`CREATE UNIQUE INDEX IF NOT EXISTS mcp_invitation_review
        ON mcp_records ((document->>'invitationId')) WHERE collection='reviews'`;
      await tx`CREATE INDEX IF NOT EXISTS mcp_record_owner
        ON mcp_records (collection, (document->>'accountId'))`;
      // Account foreign keys remove both sides' requests and connections on account closure.
      await tx`CREATE TABLE IF NOT EXISTS mcp_connections (
        pair_key text PRIMARY KEY, sender text COLLATE "C" NOT NULL, recipient text COLLATE "C" NOT NULL,
        account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
        status text NOT NULL CHECK (status IN ('pending','connected','declined')),
        revision uuid NOT NULL, changed_at timestamptz NOT NULL,
        CHECK (sender <> recipient),
        CHECK (pair_key = least(sender, recipient) || ':' || greatest(sender, recipient)),
        FOREIGN KEY (account_collection, sender) REFERENCES mcp_records(collection, record_key) ON DELETE CASCADE,
        FOREIGN KEY (account_collection, recipient) REFERENCES mcp_records(collection, record_key) ON DELETE CASCADE
      )`;
      await tx`CREATE INDEX IF NOT EXISTS mcp_connection_sender ON mcp_connections(sender, status)`;
      await tx`CREATE INDEX IF NOT EXISTS mcp_connection_recipient ON mcp_connections(recipient, status)`;
      await tx`CREATE TABLE IF NOT EXISTS mcp_connection_limits (
        member_id text PRIMARY KEY, since timestamptz NOT NULL, requests integer NOT NULL,
        account_collection text GENERATED ALWAYS AS ('accounts'::text) STORED,
        FOREIGN KEY (account_collection, member_id) REFERENCES mcp_records(collection, record_key) ON DELETE CASCADE
      )`;
      await ensureCareerSchema(tx);
      await ensureReferralSchema(tx);
      await ensureFeedSchema(tx);
      await ensureCommentSchema(tx);
      await ensureMessageSchema(tx);
      await ensureRecommendationSchema(tx);
      await ensureNetworkInviteSchema(tx);
      await ensureCustomerIntroSchema(tx);
      await breakRoomSchema(tx);
      await ensureActivitySchema(tx);
      await ensureDeskTentSchema(tx);
      await ensureDeskReviewSchema(tx);
      await provisionDeskTentPilot(tx);
      await tx`CREATE TABLE IF NOT EXISTS mcp_photos (
        digest text PRIMARY KEY, jpeg bytea NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
      )`;
    }).then(() => undefined).catch(error => { initialized = undefined; throw error; });
  }
  await initialized;
  return sql;
}
