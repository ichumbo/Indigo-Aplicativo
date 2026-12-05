import React from 'react';

export interface DevstepCreditProps {
  className?: string;
}

/**
 * Assinatura oficial Devstep ("CRIADO POR [LOGO DEVSTEP]").
 * Estilos em src/devstep-credit.css; logo em public/brand/devstep-logo.png.
 */
export const DevstepCredit: React.FC<DevstepCreditProps> = ({ className = '' }) => (
  <a
    className={`devstep-credit ${className}`.trim()}
    href="https://devstep.com.br/"
    target="_blank"
    rel="noopener noreferrer"
    aria-label="Criado por Devstep"
  >
    <span className="devstep-credit__text">CRIADO POR</span>
    <img
      className="devstep-credit__logo"
      src="/brand/devstep-logo.png"
      width={608}
      height={142}
      alt="Devstep"
      loading="lazy"
      decoding="async"
    />
  </a>
);
