import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChevronRight } from 'lucide-react';

export type ContextMenuItem =
  | { type: 'separator' }
  | { type: 'label'; label: string }
  | {
      type?: 'item';
      label: string;
      shortcut?: string;
      disabled?: boolean;
      danger?: boolean;
      checked?: boolean;
      onClick?: () => void;
      children?: ContextMenuItem[];
    };

export interface ContextMenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
}

interface ContextMenuProps {
  menu: ContextMenuState | null;
  onClose: () => void;
}

const MenuList: React.FC<{
  items: ContextMenuItem[];
  onClose: () => void;
}> = ({ items, onClose }) => {
  const [openSubIdx, setOpenSubIdx] = useState<number | null>(null);

  return (
    <>
      {items.map((item, idx) => {
        if (item.type === 'separator') {
          return <div key={`sep-${idx}`} className="ctx-menu-sep" />;
        }
        if (item.type === 'label') {
          return (
            <div key={`lbl-${idx}`} className="ctx-menu-label">
              {item.label}
            </div>
          );
        }
        const hasSub = Boolean(item.children && item.children.length > 0);
        return (
          <div
            key={`${item.label}-${idx}`}
            className="ctx-menu-item-wrap"
            onMouseEnter={() => setOpenSubIdx(hasSub ? idx : null)}
          >
            <button
              type="button"
              className={`ctx-menu-item ${item.danger ? 'danger' : ''}`}
              disabled={item.disabled}
              onClick={(e) => {
                e.stopPropagation();
                if (item.disabled || hasSub) return;
                onClose();
                item.onClick?.();
              }}
            >
              <span className="ctx-menu-item-left">
                {item.checked !== undefined && (
                  <span className="ctx-menu-check">{item.checked ? '✓' : ''}</span>
                )}
                <span>{item.label}</span>
              </span>
              {hasSub ? (
                <ChevronRight size={12} style={{ opacity: 0.7 }} />
              ) : item.shortcut ? (
                <span className="ctx-menu-shortcut">{item.shortcut}</span>
              ) : null}
            </button>

            {hasSub && openSubIdx === idx && item.children && (
              <div className="ctx-submenu">
                <MenuList items={item.children} onClose={onClose} />
              </div>
            )}
          </div>
        );
      })}
    </>
  );
};

export const ContextMenu: React.FC<ContextMenuProps> = ({ menu, onClose }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; y: number }>({
    x: menu?.x ?? 0,
    y: menu?.y ?? 0,
  });

  useLayoutEffect(() => {
    if (!menu) return;
    const el = ref.current;
    const mw = el?.offsetWidth || 210;
    const mh = el?.offsetHeight || 220;
    const x = Math.max(6, Math.min(window.innerWidth - mw - 8, menu.x));
    const y = Math.max(6, Math.min(window.innerHeight - mh - 8, menu.y));
    setPos({ x, y });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onBlur = () => onClose();

    window.addEventListener('mousedown', onDown, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('blur', onBlur);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  return (
    <div
      ref={ref}
      className="ctx-menu"
      style={{ left: pos.x, top: pos.y }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <MenuList items={menu.items} onClose={onClose} />
    </div>
  );
};
