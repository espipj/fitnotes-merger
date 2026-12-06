import { useRef, useState, type ReactNode } from 'react';
import { UploadCloud } from 'lucide-react';

interface FileDropProps {
  onFiles: (files: FileList) => void;
  title: ReactNode;
  subtitle?: ReactNode;
  accept?: string;
  multiple?: boolean;
  compact?: boolean;
  disabled?: boolean;
}

/** Accessible drop zone: click, keyboard and drag-and-drop all open the picker. */
export function FileDrop({
  onFiles,
  title,
  subtitle,
  accept = '.fitnotes,application/octet-stream',
  multiple = false,
  compact = false,
  disabled = false,
}: FileDropProps) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const open = (): void => {
    if (!disabled) input.current?.click();
  };

  return (
    <section
      className={`dropzone${compact ? ' dropzone-compact' : ''}${dragging ? ' drag' : ''}${disabled ? ' is-disabled' : ''}`}
      tabIndex={disabled ? -1 : 0}
      role="button"
      aria-label={typeof title === 'string' ? title : 'Add a backup'}
      aria-disabled={disabled}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest('button')) return;
        open();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          open();
        }
      }}
      onDragEnter={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDragEnd={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!disabled && event.dataTransfer?.files.length) onFiles(event.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        type="file"
        accept={accept}
        multiple={multiple}
        hidden
        onChange={(event) => {
          if (event.target.files?.length) onFiles(event.target.files);
          event.target.value = '';
        }}
      />
      <div className="drop-inner">
        <div className="plate-icon" aria-hidden="true"><UploadCloud size={compact ? 26 : 34} /></div>
        <p className="drop-title"><strong>{title}</strong></p>
        {subtitle ? <p className="drop-sub">{subtitle}</p> : null}
        <button type="button" className="link" disabled={disabled} onClick={(event) => { event.stopPropagation(); open(); }}>
          browse your files
        </button>
      </div>
    </section>
  );
}
