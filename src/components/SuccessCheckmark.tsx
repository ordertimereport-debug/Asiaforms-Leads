import React from 'react';
import { motion, MotionConfig } from 'motion/react';

const BURST_ANGLES = [0, 60, 120, 180, 240, 300];

export const SuccessCheckmark: React.FC = () => {
  return (
    <MotionConfig reducedMotion="user">
      <div
        className="relative mx-auto mb-5 flex h-24 w-24 items-center justify-center"
        aria-hidden="true"
      >
        {/* Expanding pulse halo */}
        <motion.div
          initial={{ scale: 0.55, opacity: 0.55 }}
          animate={{ scale: 1.45, opacity: 0 }}
          transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
          className="absolute inset-2 rounded-full bg-[#25D366]/30"
        />

        {/* Subtle radial spark ticks */}
        <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full overflow-visible">
          {BURST_ANGLES.map((angle, idx) => {
            const rad = (angle * Math.PI) / 180;
            const x1 = 50 + Math.cos(rad) * 38;
            const y1 = 50 + Math.sin(rad) * 38;
            const x2 = 50 + Math.cos(rad) * 46;
            const y2 = 50 + Math.sin(rad) * 46;
            return (
              <motion.line
                key={angle}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke="#00A884"
                strokeWidth="2.5"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0 }}
                animate={{ pathLength: [0, 1, 0], opacity: [0, 1, 0] }}
                transition={{
                  duration: 0.55,
                  delay: 0.25 + idx * 0.02,
                  ease: 'easeOut',
                }}
              />
            );
          })}
        </svg>

        {/* Main Animated Circle + Checkmark */}
        <svg viewBox="0 0 80 80" className="relative h-20 w-20">
          {/* Outer drawn progress ring */}
          <motion.circle
            cx="40"
            cy="40"
            r="36"
            fill="none"
            stroke="#008069"
            strokeWidth="3"
            strokeLinecap="round"
            initial={{ pathLength: 0, rotate: -90 }}
            animate={{ pathLength: 1, rotate: -90 }}
            style={{ originX: '40px', originY: '40px' }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          />

          {/* Solid emerald fill circle */}
          <motion.circle
            cx="40"
            cy="40"
            r="32"
            fill="#008069"
            initial={{ scale: 0.35, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            style={{ originX: '40px', originY: '40px' }}
            transition={{
              type: 'spring',
              stiffness: 360,
              damping: 22,
              delay: 0.14,
            }}
          />

          {/* Drawn checkmark */}
          <motion.path
            d="M26 41.5 L35.5 51 L55 30.5"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            initial={{ pathLength: 0, opacity: 0 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{
              pathLength: { duration: 0.34, delay: 0.3, ease: [0.22, 1, 0.36, 1] },
              opacity: { duration: 0.1, delay: 0.28 },
            }}
          />
        </svg>
      </div>
    </MotionConfig>
  );
};
