"use client";

import { useActionState, type ReactNode } from "react";
import { updateFulfillment } from "./actions";
import styles from "./desk-tents.module.css";

type Props = {
  label: string; operation: "batch" | "assign" | "mail" | "void";
  values?: Record<string, string>; children?: ReactNode;
};

export function FulfillForm({ label, operation, values = {}, children }: Props) {
  const [state, action, pending] = useActionState(updateFulfillment, {});
  return <form action={action} className={styles.action}>
    <input type="hidden" name="operation" value={operation} />
    {Object.entries(values).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
    {children}
    <button type="submit" className={"button compact " + (operation === "void" ? "button-outline" : "button-dark")} disabled={pending}>
      {pending ? "Saving…" : label}
    </button>
    {state.error && <p role="alert" className={styles.error}>{state.error}</p>}
  </form>;
}
