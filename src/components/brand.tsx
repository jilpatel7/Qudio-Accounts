export function QudioMark({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      width="30"
      height="30"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M25 15.5a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0Z"
        stroke="currentColor"
        strokeWidth="6"
      />
      <path
        d="m18.5 19 8 8"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function Brand() {
  return (
    <a className="brand" href="#top" aria-label="Qudio Accounts home">
      <QudioMark />
      <span>
        Qudio <span className="brand-light">Accounts</span>
      </span>
    </a>
  );
}
