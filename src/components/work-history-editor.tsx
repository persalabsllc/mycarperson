import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { includesCurrentRole, maximumPositions, positionDates, samePositionIdentity, type WorkPosition } from "@/lib/work-history";
import styles from "./work-history.module.css";

type Props = {
  positions: WorkPosition[];
  publishedPositions?: WorkPosition[];
  errors: Record<string, string | undefined>;
  onChange: (positions: WorkPosition[]) => void;
  currentRole: string;
  currentWorkplace: string;
};

export function WorkHistoryEditor({ positions, publishedPositions = [], errors, onChange, currentRole, currentWorkplace }: Props) {
  const section = useRef<HTMLElement>(null);
  const [newId, setNewId] = useState("");
  useEffect(() => {
    if (!newId) return;
    const entry = section.current?.querySelector<HTMLDetailsElement>(`[data-entry="${newId}"]`);
    if (entry) {
      entry.open = true;
      entry.querySelector("input")?.focus();
    }
  }, [newId]);

  function add(useCurrent: boolean) {
    const id = crypto.randomUUID();
    onChange([...positions, {
      id, title: useCurrent ? currentRole : "", company: useCurrent ? currentWorkplace : "",
      start: "", end: "", current: useCurrent, description: "",
    }]);
    setNewId(id);
  }
  function change(id: string, changes: Partial<WorkPosition>) {
    onChange(positions.map(position => position.id === id ? { ...position, ...changes } : position));
  }
  const published = new Map(publishedPositions.map(position => [position.id, position]));
  const archivesRecommendations = publishedPositions.some(old => {
    const next = positions.find(job => job.id === old.id);
    return !next || !samePositionIdentity(old, next);
  });

  return <section id="work-history" className="studio-section" ref={section} aria-labelledby="work-history-heading">
    <div className="section-title"><h2 id="work-history-heading">Work history</h2></div>
    <p className="dialog-intro">Add the dealerships and roles you want customers and colleagues to see. Your current workplace already appears on your profile.</p>
    {positions.map((position, index) => {
      const saved = published.get(position.id);
      const path = `workHistory-${index}`;
      function field(name: "title" | "company" | "start" | "end", label: string, type = "text", maxLength?: number) {
        const key = path + "-" + name;
        const id = "draft-" + key;
        return <div className="form-field">
          <label htmlFor={id}>{label}</label>
          <input id={id} type={type} value={position[name]} maxLength={maxLength} required
            min={name === "end" ? position.start || undefined : undefined}
            aria-invalid={Boolean(errors[key])} aria-describedby={errors[key] ? id + "-error" : undefined}
            onChange={event => change(position.id, { [name]: event.target.value })} />
          {errors[key] && <span className="field-error" id={id + "-error"}>{errors[key]}</span>}
        </div>;
      }
      return <details key={position.id} className={styles.entry} data-entry={position.id}>
        <summary>
          <span>
            <strong>{position.title || "New position"}</strong>
            <small>{[position.company, positionDates(position)].filter(Boolean).join(" · ")}</small>
          </span>
          <ChevronDown size={17} aria-hidden />
        </summary>
        <div className={styles.fields}>
          <div className="form-grid">
            {field("title", "Job title", "text", 100)}
            {field("company", "Dealership or employer", "text", 120)}
          </div>
          <label className={styles.current}>
            <input type="checkbox" checked={position.current} onChange={event => {
              const current = event.target.checked;
              change(position.id, current ? { current, end: "" } : { current });
            }} />
            I currently work in this role
          </label>
          <div className="form-grid">
            {field("start", "Start month", "month")}
            {!position.current && field("end", "End month", "month")}
          </div>
          <div className="form-field">
            <label htmlFor={"draft-" + path + "-description"}>Description <small>(optional)</small></label>
            <textarea id={"draft-" + path + "-description"} rows={3} maxLength={600} value={position.description}
              onChange={event => change(position.id, { description: event.target.value })} />
          </div>
          {saved && samePositionIdentity(saved, position) && <p className={styles.recommendLink}>
            <a className="text-link" href={`/account/recommendations?job=${position.id}#request`}>Request a recommendation</a>
          </p>}
          <button type="button" className={styles.remove} onClick={() => onChange(positions.filter(row => row.id !== position.id))}>
            <Trash2 size={15} aria-hidden /> Remove position
          </button>
        </div>
      </details>;
    })}
    {archivesRecommendations && <p className={styles.archiveNote} role="status">Publishing these changes will archive any recommendation requests and responses attached to jobs you removed or whose title, employer or start month you changed.</p>}
    {errors.workHistory && <p className="field-error">{errors.workHistory}</p>}
    <div className={styles.actions}>
      <button type="button" id="draft-workHistory" className="button button-outline compact"
        disabled={positions.length >= maximumPositions} onClick={() => add(false)}><Plus size={16} /> Add position</button>
      {currentWorkplace.trim() && !includesCurrentRole(positions, currentRole, currentWorkplace) && positions.length < maximumPositions &&
        <button type="button" className="text-link" onClick={() => add(true)}>Add current role dates</button>}
    </div>
  </section>;
}
