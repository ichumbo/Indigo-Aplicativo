export type Variant = 'primary' | 'secondary' | 'ghost' | 'inverse' | 'danger';
export type Size = 'sm' | 'md' | 'lg';

export function buttonClass(variant: Variant = 'secondary', size: Size = 'md', iconOnly = false, extra = '') {
  return ['dc-btn', `dc-btn--${variant}`, size !== 'md' && `dc-btn--${size}`, iconOnly && 'dc-btn--icon', extra]
    .filter(Boolean)
    .join(' ');
}
