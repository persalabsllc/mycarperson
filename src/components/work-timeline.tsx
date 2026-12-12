import type { TimelineEntry } from "@/lib/work-history";
import styles from "./work-history.module.css";

export function WorkTimeline({ entries }: { entries: TimelineEntry[] }) {
  return <div>{entries.map(item =>
    <div className="timeline-item" key={item.id ?? item.title + item.company + item.dates}>
      <h3>{item.title}</h3>
      <p>{item.company}</p>
      {item.dates && <span>{item.dates}</span>}
      {item.description && <p className={styles.description}>{item.description}</p>}
    </div>
  )}</div>;
}
