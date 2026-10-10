interface LogoProps {
  size?: number;
  className?: string;
}

// adaptive docengine vector logo
export default function Logo({ size = 26, className = "" }: LogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* main stroke follows primary text color */}
      <path
        d="M 32 16 L 32 144"
        stroke="currentColor"
        strokeWidth="24"
        strokeLinecap="butt"
      />
      <path
        d="M 32 240 L 32 208 C 32 160 64 126 96 92"
        stroke="currentColor"
        strokeWidth="24"
        strokeLinecap="butt"
      />
      <path
        d="M 96 44 L 96 190"
        stroke="currentColor"
        strokeWidth="24"
        strokeLinecap="butt"
      />
      <path
        d="M 88 52 H 144 C 188 52 216 86 216 122 C 216 158 188 190 144 190 H 88"
        stroke="currentColor"
        strokeWidth="24"
        strokeLinecap="butt"
      />
      {/* terracotta data nodes */}
      <circle cx="96" cy="190" r="24" fill="#D98F56" />
      <circle cx="216" cy="122" r="24" fill="#D98F56" />
    </svg>
  );
}
