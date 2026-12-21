'use client';

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';

type Variant = 'primary' | 'secondary' | 'danger';

interface ActionButtonProps {
  variant?: Variant;
  icon: LucideIcon;
  children: ReactNode;
  /** Sizing within the row, e.g. "w-full sm:flex-1" or "w-full sm:w-auto". */
  className?: string;
  onClick?: () => void;
  /** Renders a download link instead of a button. */
  href?: string;
  download?: string;
}

const BASE =
  "group py-3.5 px-5 rounded-xl text-center text-sm sm:text-base font-bold flex items-center justify-center gap-1.5 transition-colors select-none font-['Outfit'] cursor-pointer";

const VARIANTS: Record<Variant, { button: string; icon: string }> = {
  primary: {
    button: 'bg-[#5865f2] hover:bg-[#4752c4] active:bg-[#3c45a5] text-white',
    icon: 'w-5 h-5',
  },
  secondary: {
    button: 'bg-[#313338] hover:bg-[#383a40] active:bg-[#2b2d31] border border-[#3f4147] text-[#f2f3f5]',
    icon: 'w-5 h-5 text-[#949ba4]',
  },
  danger: {
    button:
      'bg-[#313338] hover:bg-[#392125] active:bg-[#2b2d31] border border-[#3f4147] hover:border-[#5c2d33] text-[#f2f3f5] hover:text-[#f23f43]',
    icon: 'w-5 h-5 text-[#949ba4] group-hover:text-[#f23f43] transition-colors',
  },
};

/** The large action button used at the bottom of cards, e.g. Download / Wumpress Another. */
export default function ActionButton({
  variant = 'primary',
  icon: Icon,
  children,
  className = '',
  onClick,
  href,
  download,
}: ActionButtonProps) {
  const styles = VARIANTS[variant];
  const classes = `${className} ${BASE} ${styles.button}`;
  const tap = { whileTap: { scale: 0.97 }, transition: { type: 'spring' as const, stiffness: 500, damping: 30 } };
  const content = (
    <>
      <Icon className={styles.icon} />
      <span>{children}</span>
    </>
  );

  if (href) {
    return (
      <motion.a href={href} download={download} onClick={onClick} className={classes} {...tap}>
        {content}
      </motion.a>
    );
  }
  return (
    <motion.button type="button" onClick={onClick} className={classes} {...tap}>
      {content}
    </motion.button>
  );
}
