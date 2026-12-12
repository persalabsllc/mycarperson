import type { PendingQuery, Row, Sql, TransactionSql } from "postgres";

type Query = Sql | TransactionSql;
type Value = PendingQuery<Row[]>;

// The activity view removes closed jobs, deleted posts and invalid shares.
// Each reader must also belong to the current audience of each contributing author.
export function feedAudience(sql: Query, reader: Value) {
  function connectedTo(author: Value) {
    return sql`(${reader}=${author} OR EXISTS (
      SELECT 1 FROM mcp_connections edge WHERE edge.status='connected'
      AND edge.pair_key=least(${reader} COLLATE "C",${author} COLLATE "C") || ':' ||
                        greatest(${reader} COLLATE "C",${author} COLLATE "C")
    ))`;
  }
  return sql`EXISTS (SELECT 1 FROM mcp_records viewer_profile WHERE viewer_profile.collection='profiles'
    AND viewer_profile.record_key=${reader})
    AND ${connectedTo(sql`a.author_id`)}
    AND (a.original_author_id IS NULL OR ${connectedTo(sql`a.original_author_id`)})`;
}
