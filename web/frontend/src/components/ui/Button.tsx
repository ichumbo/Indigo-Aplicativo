import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { buttonClass, type Size, type Variant } from './buttonClass';


export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  iconOnly?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

export function Button({ variant = 'secondary', size = 'md', icon, iconOnly, className, children, type = 'button', ...rest }: ButtonProps) {
  return (
    <button type={type} className={buttonClass(variant, size, iconOnly, className)} {...rest}>
      {icon}
      {children}
    </button>
  );
}
