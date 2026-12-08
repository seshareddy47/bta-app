import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  id: string;
  value: string;
  options: readonly string[];
  placeholder: string;
  suggestionsEnabled?: boolean;
  onChange: (value: string) => void;
}

export function AutocompleteInput({ id, value, options, placeholder, suggestionsEnabled = true, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0, width: 0, maxHeight: 224 });
  const inputRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const suggestions = suggestionsEnabled
    ? options.filter((option) => option.toLowerCase().includes(value.trim().toLowerCase()))
    : [];
  const menuOpen = suggestionsEnabled && open;

  useEffect(() => {
    if (!menuOpen) return;

    function updatePosition() {
      const rect = inputRef.current?.getBoundingClientRect();
      if (!rect) return;
      const estimatedHeight = Math.min(224, Math.max(1, suggestions.length) * 36 + 10);
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const spaceAbove = rect.top - 8;
      const placeAbove = spaceBelow < estimatedHeight && spaceAbove > spaceBelow;
      const maxHeight = Math.max(48, Math.min(224, placeAbove ? spaceAbove : spaceBelow));
      setMenuPosition({
        top: placeAbove ? rect.top - Math.min(estimatedHeight, maxHeight) - 4 : rect.bottom + 4,
        left: rect.left,
        width: rect.width,
        maxHeight,
      });
    }

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [menuOpen, suggestions.length]);

  function choose(value: string) {
    onChange(value);
    setOpen(false);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!suggestions.length) return;
      event.preventDefault();
      if (!menuOpen) {
        setHighlightedIndex(0);
        setOpen(true);
        return;
      }
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const next = (highlightedIndex + direction + suggestions.length) % suggestions.length;
      setHighlightedIndex(next);
      menuRef.current?.children[next]?.scrollIntoView({ block: 'nearest' });
    } else if (event.key === 'Enter' && menuOpen && suggestions[highlightedIndex]) {
      event.preventDefault();
      choose(suggestions[highlightedIndex]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  return (
    <>
      <input
        aria-activedescendant={menuOpen && suggestions[highlightedIndex] ? `${id}-option-${highlightedIndex}` : undefined}
        aria-autocomplete="list"
        aria-controls={menuOpen ? `${id}-listbox` : undefined}
        aria-expanded={menuOpen}
        autoComplete="off"
        className="form-input"
        id={id}
        onBlur={() => setOpen(false)}
        onChange={(event) => {
          onChange(event.target.value);
          setHighlightedIndex(0);
          setOpen(true);
        }}
        onFocus={() => {
          setHighlightedIndex(0);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        ref={inputRef}
        role="combobox"
        type="text"
        value={value}
      />
      {menuOpen && typeof document !== 'undefined' && createPortal(
        <div
          className="custom-select__menu"
          id={`${id}-listbox`}
          ref={menuRef}
          role="listbox"
          style={menuPosition}
        >
          {suggestions.length ? suggestions.map((option, index) => (
            <div
              aria-selected={option === value}
              className={`custom-select__option${index === highlightedIndex ? ' custom-select__option--highlighted' : ''}`}
              id={`${id}-option-${index}`}
              key={option}
              onClick={() => choose(option)}
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setHighlightedIndex(index)}
              role="option"
            >
              {option}
            </div>
          )) : (
            <div className="custom-select__option" role="presentation">No matching suggestions</div>
          )}
        </div>,
        document.body,
      )}
    </>
  );
}
