/** Custom branded Ionity lightning bolt — replaces the flat ⚡ emoji. */
export default function Bolt({
  size = 18,
  className,
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
      style={{ display: "inline-block", verticalAlign: "-0.15em" }}
    >
      <defs>
        <linearGradient id="ion-bolt" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#cdf6ff" />
          <stop offset="45%" stopColor="#00d2ff" />
          <stop offset="100%" stopColor="#1d6fe0" />
        </linearGradient>
        <filter id="ion-bolt-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feDropShadow dx="0" dy="0" stdDeviation="1.1" floodColor="#00d2ff" floodOpacity="0.85" />
        </filter>
      </defs>
      <path
        d="M13.9 2.2 5.2 13.1c-.3.4 0 1 .5 1h4.3l-1.4 7.1c-.1.6.7 1 1.1.5l8.9-11.2c.3-.4 0-1-.5-1h-4.4l1.6-6.3c.2-.6-.6-1-1-.5Z"
        fill="url(#ion-bolt)"
        stroke="#e9fbff"
        strokeWidth="0.5"
        strokeLinejoin="round"
        filter="url(#ion-bolt-glow)"
      />
    </svg>
  );
}
