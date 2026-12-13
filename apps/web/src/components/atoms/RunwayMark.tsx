import React from 'react';

/** QuickLend mark: the three-zone runway with a position marker. Decorative unless labelled. */
export const RunwayMark: React.FC<{ size?: number; className?: string }> = ({ size = 28, className }) => (
    <svg
        aria-hidden="true"
        width={Math.round((size * 34) / 28)}
        height={size}
        viewBox="0 0 34 28"
        className={className}
    >
        <rect x="1" y="10" width="6" height="8" rx="2" fill="#E5484D" stroke="#101814" />
        <rect x="9" y="10" width="8" height="8" rx="2" fill="#F5A623" stroke="#101814" />
        <rect x="19" y="10" width="14" height="8" rx="2" fill="#C8F250" stroke="#101814" />
        <rect x="23" y="3" width="3" height="22" rx="1.5" fill="#101814" />
    </svg>
);
