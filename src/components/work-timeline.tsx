import Link from "next/link";
import type { TimelineEntry } from "@/lib/work-history";
import type { PublicRecommendation } from "@/lib/recommendation-types";
import styles from "./work-history.module.css";
import recommendationsStyles from "./recommendations.module.css";

export function WorkTimeline({ entries, recommendations = [], own = false }: {
  entries: TimelineEntry[]; recommendations?: PublicRecommendation[]; own?: boolean;
}) {
  const byJob = new Map<string, PublicRecommendation[]>();
  for (const recommendation of recommendations) {
    const group = byJob.get(recommendation.jobId);
    if (group) group.push(recommendation);
    else byJob.set(recommendation.jobId, [recommendation]);
  }
  return <div>{entries.map(item => {
    const group = item.id && byJob.get(item.id);
    return <div className="timeline-item" key={item.id ?? item.title + item.company + item.dates}>
      <h3>{item.title}</h3>
      <p>{item.company}</p>
      {item.dates && <span>{item.dates}</span>}
      {item.description && <p className={styles.description}>{item.description}</p>}
      {group && group.length > 0 && <div className={recommendationsStyles.publicGroup}>
        <h4>Coworker recommendations</h4>
        {group.map(rec => <figure key={rec.id}>
          <blockquote className={recommendationsStyles.publicQuote}>{rec.text}</blockquote>
          <figcaption className={recommendationsStyles.publicAuthor}>
            {rec.memberHandle ? <Link href={`/${rec.memberHandle}`}>{rec.name}</Link> : rec.name} · {rec.role}{!rec.memberHandle && " · Invited contributor"}
          </figcaption>
        </figure>)}
      </div>}
      {own && <Link className={`text-link ${recommendationsStyles.requestLink}`}
        href={item.id ? `/account/recommendations?job=${item.id}#request` : "/studio#work-history"}>
        {item.id ? "Request a recommendation" : "Add current role dates to request a recommendation"}
      </Link>}
    </div>;
  })}</div>;
}
