"use client";
import Link from "next/link";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./ui";

/**
 * A panel attached to a button, using the browser's own popover: it closes on Escape or an outside
 * click, returns focus, and sits above dialogs and scrolling areas.
 */
export function Popover({ button, children, className, align = "start", ...btn }: Omit<ComponentProps<"button">, "children"> & {
  button: ReactNode; children: (close: () => void) => ReactNode; align?: "start" | "end"; className?: string; panelClass?: string;
}) {
  const id = useId(), trigger = useRef<HTMLButtonElement>(null), panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const { panelClass, ...rest } = btn as typeof btn & { panelClass?: string };
  const close = () => panel.current?.hidePopover();
  const place = () => {
    const r = trigger.current!.getBoundingClientRect(), s = panel.current!.style, w = document.documentElement.clientWidth;
    // Lined up with the button, then pushed back inside the screen if it would run off either side.
    const width = panel.current!.offsetWidth, end = align === "end" || r.left > w * 0.6;
    s.left = `${Math.max(8, Math.min(w - width - 8, end ? r.right - width : r.left))}px`; s.right = "auto";
    const up = r.bottom > innerHeight * 0.62;
    s.top = up ? "auto" : `${r.bottom + 6}px`; s.bottom = up ? `${innerHeight - r.top + 6}px` : "auto";
    s.maxHeight = `${(up ? r.top : innerHeight - r.bottom) - 16}px`;
  };
  // The panel has no width until it is shown with its contents, so it is measured just before the first paint.
  useLayoutEffect(() => { if (!open) return; const f = requestAnimationFrame(place); return () => cancelAnimationFrame(f); });
  useEffect(() => {
    if (!open) return;
    const el = panel.current!;
    (el.querySelector<HTMLElement>("[data-autofocus]") ?? el.querySelector<HTMLElement>("button:not(:disabled), a, input"))?.focus({ preventScroll: true });
    // It follows its button while the page scrolls, and closes once the button is out of sight.
    const away = (e: Event) => {
      if (e.target instanceof Node && el.contains(e.target)) return;
      const r = trigger.current!.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) el.hidePopover(); else place();
    };
    addEventListener("scroll", away, true); addEventListener("resize", away);
    return () => { removeEventListener("scroll", away, true); removeEventListener("resize", away); };
  }, [open]);
  const arrows = (e: KeyboardEvent) => {
    if (!["ArrowDown", "ArrowUp"].includes(e.key) || (e.target as HTMLElement).matches("input, textarea, select")) return;
    const items = [...panel.current!.querySelectorAll<HTMLElement>("a, button:not(:disabled)")], i = items.indexOf(document.activeElement as HTMLElement);
    e.preventDefault(); items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };
  return (
    <>
      <button type="button" {...rest} ref={trigger} popoverTarget={id} aria-expanded={open} aria-haspopup="true" className={className} data-tip={open ? undefined : (rest as Record<string, unknown>)["data-tip"] as string}>{button}</button>
      <div ref={panel} id={id} popover="auto" onBeforeToggle={(e) => { if (e.target !== panel.current) return; if (e.newState === "open") place(); setOpen(e.newState === "open"); }} onKeyDown={arrows}
        className={cx("pop fixed m-0 min-w-44 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-lg bg-raised p-1.5 text-left text-sm font-normal whitespace-normal shadow-float", panelClass)}>
        {open && children(close)}
      </div>
    </>
  );
}
const ITEM = "flex min-h-9 w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left transition-colors hover:bg-sunk focus-visible:bg-sunk focus-visible:outline-none disabled:opacity-40";
export function MenuItem({ icon, danger, children, checked, ...p }: ComponentProps<"button"> & { icon?: ReactNode; danger?: boolean; checked?: boolean }) {
  return <button type="button" {...p} aria-pressed={checked} className={cx(ITEM, danger && "text-late")}><span className={cx("inline-flex w-4 justify-center", !danger && "text-soft")}>{icon}</span><span className="flex-1">{children}</span>{checked && <span aria-hidden className="size-1.5 rounded-full bg-accent" />}</button>;
}
export function MenuLink({ icon, children, ...p }: ComponentProps<typeof Link> & { icon?: ReactNode }) {
  return <Link {...p} className={ITEM}><span className="inline-flex w-4 justify-center text-soft">{icon}</span>{children}</Link>;
}
export const MenuRule = () => <hr className="mx-1 my-1.5 border-line" />;
