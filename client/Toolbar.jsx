import { useEffect, useState } from 'react';

// Uses document.execCommand: deprecated, but supported by current browsers and
// enough for this feature set. See ARCHITECTURE.md for the tradeoff.
const GROUPS = [
  [
    { label: 'B', title: 'Bold (Ctrl/⌘+B)', command: 'bold', className: 'bold' },
    { label: 'I', title: 'Italic (Ctrl/⌘+I)', command: 'italic', className: 'italic' },
    { label: 'U', title: 'Underline (Ctrl/⌘+U)', command: 'underline', className: 'underline' },
  ],
  [
    { label: 'Text', title: 'Normal text', block: 'p' },
    { label: 'H1', title: 'Heading 1', block: 'h1' },
    { label: 'H2', title: 'Heading 2', block: 'h2' },
    { label: 'H3', title: 'Heading 3', block: 'h3' },
  ],
  [
    { label: '• List', title: 'Bulleted list', command: 'insertUnorderedList' },
    { label: '1. List', title: 'Numbered list', command: 'insertOrderedList' },
  ],
  [
    { label: 'Undo', title: 'Undo', command: 'undo' },
    { label: 'Redo', title: 'Redo', command: 'redo' },
  ],
];

const isActive = (item) => {
  if (item.block) return document.queryCommandValue('formatBlock').toLowerCase() === item.block;
  return !['undo', 'redo'].includes(item.command) && document.queryCommandState(item.command);
};

export function Toolbar({ target, onChange }) {
  const [, setTick] = useState(0);
  const refresh = () => setTick((n) => n + 1);

  useEffect(() => {
    document.addEventListener('selectionchange', refresh);
    return () => document.removeEventListener('selectionchange', refresh);
  }, []);

  const apply = (item) => {
    target.current.focus();
    if (item.block) document.execCommand('formatBlock', false, item.block);
    else document.execCommand(item.command);
    onChange();
    refresh();
  };

  const focused = target.current?.contains(document.getSelection()?.anchorNode);

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      {GROUPS.map((group, index) => (
        <span className="group" key={index}>
          {group.map((item) => (
            <button
              key={item.title}
              title={item.title}
              aria-label={item.title}
              aria-pressed={focused ? isActive(item) : false}
              className={item.className}
              onMouseDown={(e) => e.preventDefault()} // keep the text selection
              onClick={() => apply(item)}
            >
              {item.label}
            </button>
          ))}
        </span>
      ))}
    </div>
  );
}
