import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export interface SelectOption {
  value: string;
  label: string;
}

interface Props {
  id: string;
  labelledBy: string;
  value: string;
  options: SelectOption[];
  placeholder?: string;
  onChange: (value: string) => void;
}

export function CustomSelect({ id, labelledBy, value, options, placeholder, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: 224 });
  const selectedOption = options.find((option) => option.value === value);

  useEffect(() => {
    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) setOpen(false);
    }

    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, []);

  useEffect(() => {
    if (!open) return;

    function updateMenuPosition() {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const estimatedHeight = Math.min(224, options.length * 36 + 10);
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const spaceAbove = rect.top - 8;
      const placeAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
      const availableSpace = placeAbove ? spaceAbove : spaceBelow;
      const maxHeight = Math.max(48, Math.min(224, availableSpace));

      setMenuPosition({
        top: placeAbove ? rect.top - Math.min(estimatedHeight, maxHeight) - 4 : rect.bottom + 4,
        left: rect.left,
        width: rect.width,
        maxHeight,
      });
    }

    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [open, options.length]);

  function openMenu() {
    const selectedIndex = options.findIndex((option) => option.value === value);
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }

  function chooseOption(option: SelectOption) {
    onChange(option.value);
    setOpen(false);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openMenu();
        return;
      }
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setHighlightedIndex((index) => (index + direction + options.length) % options.length);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) openMenu();
      else if (options[highlightedIndex]) chooseOption(options[highlightedIndex]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setHighlightedIndex(0);
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setHighlightedIndex(options.length - 1);
    }
  }

  return (
    <div className={`custom-select${open ? ' custom-select--open' : ''}`} ref={rootRef}>
      <button
        aria-activedescendant={open ? `${id}-option-${highlightedIndex}` : undefined}
        aria-controls={`${id}-listbox`}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-labelledby={labelledBy}
        className="custom-select__trigger"
        id={id}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onBlur={() => setOpen(false)}
        onKeyDown={handleKeyDown}
        ref={triggerRef}
        role="combobox"
        type="button"
      >
        <span className={selectedOption ? undefined : 'custom-select__placeholder'}>
          {selectedOption?.label ?? placeholder ?? ''}
        </span>
        <span aria-hidden="true" className="custom-select__arrow" />
      </button>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          className="custom-select__menu"
          id={`${id}-listbox`}
          ref={menuRef}
          role="listbox"
          style={{
            top: menuPosition.top,
            left: menuPosition.left,
            width: menuPosition.width,
            maxHeight: menuPosition.maxHeight,
          }}
        >
          {options.map((option, index) => (
            <div
              aria-selected={option.value === value}
              className={`custom-select__option${index === highlightedIndex ? ' custom-select__option--highlighted' : ''}`}
              id={`${id}-option-${index}`}
              key={option.value}
              onClick={() => chooseOption(option)}
              onMouseEnter={() => setHighlightedIndex(index)}
              onMouseDown={(event) => event.preventDefault()}
              role="option"
            >
              {option.label}
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  );
}