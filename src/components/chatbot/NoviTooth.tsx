export function NoviTooth({ size = 30, className }: { size?: number; className?: string }) {
  return <svg aria-hidden="true" className={className} width={size} height={size} viewBox="4 4 56 56" fill="none">
    <path d="M16 11c-6 2-8 9-6 18l6 20c1 4 5 6 8 2l5-12c1-3 5-3 6 0l5 12c2 4 7 2 8-2l6-20c2-9 0-16-6-18-5-2-9 1-16 2-7-1-11-4-16-2Z"
      fill="#FAF6E9" stroke="#94B6F5" strokeWidth="1.6" strokeLinejoin="round" />
    <g fill="#163A76">
      <circle cx="24" cy="24" r="2.5" /><circle cx="40" cy="24" r="2.5" />
    </g>
    <path d="M25 31q7 8 14 0" stroke="#163A76" strokeWidth="3.3" strokeLinecap="round" />
    <path d="M16 29h3m26 0h3" stroke="#F5A69A" strokeWidth="3" strokeLinecap="round" />
  </svg>
}
