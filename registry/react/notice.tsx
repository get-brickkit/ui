import type { ReactNode } from "react";
import { revealHidden } from "../core/format";
import { cx, noticeClass, skeletonClass } from "../core/styles";

/** Says that there is nothing here, or that something failed. */
export function Notice({
  title,
  text,
  action,
  alert = false,
}: {
  title: string;
  text?: string | undefined;
  action?: ReactNode;
  alert?: boolean;
}) {
  return (
    <div className={noticeClass.root} role={alert ? "alert" : undefined}>
      <p className={noticeClass.title}>{revealHidden(title)}</p>
      {text ? <p className={noticeClass.text}>{revealHidden(text)}</p> : null}
      {action}
    </div>
  );
}

const WIDTHS = ["w-2/3", "w-full", "w-5/6", "w-1/2", "w-3/4"];

export function Loading({ label, rows = 4 }: { label: string; rows?: number }) {
  return (
    <div role="status" className="flex flex-col gap-3 p-4">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className={cx(skeletonClass, "h-5", WIDTHS[index % WIDTHS.length])}
        />
      ))}
    </div>
  );
}
