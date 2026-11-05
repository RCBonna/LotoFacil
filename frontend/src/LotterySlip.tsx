import type { ReactNode } from 'react';
export function LotterySlip({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`lottery-slip ${className}`}>
      <div className="slip-brand" aria-hidden="true">
        <svg className="slip-clover" viewBox="0 0 48 48" focusable="false">
          <path d="M22 22H11C3 22 3 12 10 11C9 3 21 3 22 10Z" />
          <path d="M22 22H11C3 22 3 12 10 11C9 3 21 3 22 10Z" transform="rotate(90 24 24)" />
          <path d="M22 22H11C3 22 3 12 10 11C9 3 21 3 22 10Z" transform="rotate(180 24 24)" />
          <path
            className="slip-clover-accent"
            d="M22 22H11C3 22 3 12 10 11C9 3 21 3 22 10Z"
            transform="rotate(270 24 24)"
          />
        </svg>
        <span>LOTOFÁCIL</span>
      </div>
      <div className="slip-registration" aria-hidden="true">
        {Array.from({ length: 5 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <div className="slip-number-area">{children}</div>
    </div>
  );
}
