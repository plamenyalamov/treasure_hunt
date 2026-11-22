import { useEffect, useId, useRef, useState } from "react";
import "./Menu.css";

/**
 * Dropdown menu.
 * Props:
 *   label    – text on the trigger button
 *   items    – [{ id, label, hint? }]
 *   onSelect – called with the chosen item
 * Keyboard: Arrow keys / Home / End move, Enter or Space selects, Esc closes.
 */
export default function Menu({ label = "Menu", items, onSelect }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef(null);
  const triggerRef = useRef(null);
  const itemRefs = useRef([]);
  const menuId = useId();

  // Close when clicking outside.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  // Keep focus on the active item while open.
  useEffect(() => {
    if (open) itemRefs.current[active]?.focus();
  }, [open, active]);

  const close = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const openAt = (index) => {
    setActive(index);
    setOpen(true);
  };

  const onTriggerKeyDown = (e) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      openAt(0);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      openAt(items.length - 1);
    }
  };

  const onMenuKeyDown = (e) => {
    const last = items.length - 1;
    const next = {
      ArrowDown: active === last ? 0 : active + 1,
      ArrowUp: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    };
    if (e.key in next) {
      e.preventDefault();
      setActive(next[e.key]);
    } else if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  const choose = (item) => {
    onSelect?.(item);
    close();
  };

  const iconFor = (id) => {
    const icons = {
      quest: (
        <path d="M3 5.5h6v5H3zM5 3.5h2v2H5zm0 7h2v2H5zM1.5 7.5h1.5M9 7.5h1.5" />
      ),
      map: (
        <path d="m2 3 3-1 4 1 3-1v7l-3 1-4-1-3 1zm3-1v7m4-6v7" />
      ),
      inventory: (
        <path d="M3 4h6v7H3zm1-2h4l1 2H3zm0 4h4m-4 2h4" />
      ),
      settings: (
        <path d="M6 3.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 1v2m0 6v2M1 6h2m6 0h2M2.5 2.5l1.4 1.4m4.2 4.2 1.4 1.4m0-7-1.4 1.4m-4.2 4.2-1.4 1.4" />
      ),
    };
    return icons[id] || <path d="M3 6h6M6 3v6" />;
  };

  return (
    <div className={`menu ${open ? "is-open" : ""}`} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className="menu-trigger"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => (open ? close() : openAt(0))}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="menu-trigger-icon" aria-hidden="true">
          <svg viewBox="0 0 12 12"><path d="M2 3h8v1H2zm0 3h8v1H2zm0 3h8v1H2z" /></svg>
        </span>
        <span className="menu-trigger-copy">
          <span className="menu-trigger-kicker">Explorer</span>
          <span className="menu-trigger-label">{label}</span>
        </span>
        <span className="menu-chevron" aria-hidden="true">◆</span>
      </button>

      {open && (
        <>
          <button
            type="button"
            className="menu-backdrop"
            aria-label="Close game menu"
            onClick={close}
          />
          <ul id={menuId} className="menu-list" role="menu" onKeyDown={onMenuKeyDown}>
            <li className="menu-heading" role="presentation">
              <span>Choose action</span>
              <span className="menu-heading-rune">✦</span>
            </li>
            {items.map((item, i) => (
              <li key={item.id} role="none">
                <button
                  ref={(el) => (itemRefs.current[i] = el)}
                  type="button"
                  role="menuitem"
                  className="menu-item"
                  tabIndex={i === active ? 0 : -1}
                  onClick={() => choose(item)}
                  onMouseEnter={() => setActive(i)}
                >
                  <span className="menu-item-icon" aria-hidden="true">
                    <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.05" strokeLinecap="round" strokeLinejoin="round">
                      {iconFor(item.id)}
                    </svg>
                  </span>
                  <span className="menu-item-copy">
                    <span className="menu-item-label">{item.label}</span>
                    {item.hint && <span className="menu-item-hint">{item.hint}</span>}
                  </span>
                  <span className="menu-item-arrow" aria-hidden="true">›</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
