import type { InputHTMLAttributes, Ref } from 'react';
import { Search } from 'lucide-react';

interface SearchInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  shortcut?: string;
  ref?: Ref<HTMLInputElement>;
  label: string;
}

export function SearchInput({ shortcut, label, className, ...rest }: SearchInputProps) {
  return (
    <div className={['dc-search', className].filter(Boolean).join(' ')}>
      <Search size={16} aria-hidden="true" />
      <input type="search" aria-label={label} autoComplete="off" spellCheck={false} {...rest} />
      {shortcut ? <kbd className="dc-kbd">{shortcut}</kbd> : null}
    </div>
  );
}
