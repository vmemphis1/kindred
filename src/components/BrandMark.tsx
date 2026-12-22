interface BrandMarkProps {
  className?: string;
}

export function BrandMark({ className = 'h-6 w-6 text-rose' }: BrandMarkProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path d="M12 20.2C11.4 20.2 3.5 14.9 3.5 9.1C3.5 6.05 5.9 3.8 8.75 3.8C10.45 3.8 11.45 4.65 12 5.95C12.55 4.65 13.55 3.8 15.25 3.8C18.1 3.8 20.5 6.05 20.5 9.1C20.5 14.9 12.6 20.2 12 20.2Z" />
    </svg>
  );
}
