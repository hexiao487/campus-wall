'use client';

/**
 * 满级加号段位的金色小皇冠
 * tier 1（Lv6+）小皇冠；tier 2（Lv6++）加光晕；tier 3（Lv6+++）光晕更亮 + 闪光
 */
export default function LevelCrown({ tier = 0, size = 'sm' }) {
  if (!tier) return null;
  const t = Math.min(3, Math.max(1, Number(tier) || 1));
  return (
    <span className={`lv-crown crown-${t} crown-${size}`} aria-label={`Lv6${'+'.repeat(t)}`}>
      <svg viewBox="0 0 24 18" role="img" aria-hidden="true">
        <defs>
          <linearGradient id={`cg${t}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE9A8" />
            <stop offset="38%" stopColor="#F5C443" />
            <stop offset="72%" stopColor="#D79A16" />
            <stop offset="100%" stopColor="#A9740A" />
          </linearGradient>
        </defs>
        <path
          d="M2.6 14.4 L3.9 5.2 L7.9 9.2 L12 2.6 L16.1 9.2 L20.1 5.2 L21.4 14.4 Z"
          fill={`url(#cg${t})`}
          stroke="#B98511"
          strokeWidth="0.6"
          strokeLinejoin="round"
        />
        <rect x="2.6" y="14.7" width="18.8" height="2.1" rx="1" fill={`url(#cg${t})`} stroke="#B98511" strokeWidth="0.5" />
        <circle cx="12" cy="2.4" r="1" fill="#FFF3C9" />
        <circle cx="3.9" cy="5" r="0.75" fill="#FFF3C9" />
        <circle cx="20.1" cy="5" r="0.75" fill="#FFF3C9" />
      </svg>
      {t >= 2 && <i className="crown-spark sp-1" />}
      {t >= 3 && (
        <>
          <i className="crown-spark sp-2" />
          <i className="crown-spark sp-3" />
        </>
      )}
    </span>
  );
}
