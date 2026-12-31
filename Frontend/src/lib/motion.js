/**
 * Centralized Framer Motion configuration matching Loopsii's crisp,
 * art-directed motion language. All transforms use GPU-only properties
 * (transform, opacity) and respect <MotionConfig reducedMotion="user">.
 */

export const MOTION_EASE = {
  primary: [0.22, 1, 0.36, 1],
  snappy: [0.16, 1, 0.3, 1],
  smooth: [0.4, 0, 0.2, 1],
};

export const MOTION_DURATION = {
  fast: 0.2,
  normal: 0.45,
  slow: 0.75,
  hero: 0.9,
};

export const VIEWPORT_CONFIG = {
  once: true,
  amount: 0.15,
};

export const fadeUpVariant = {
  hidden: { opacity: 0, y: 20 },
  visible: (delay = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: MOTION_DURATION.slow,
      delay,
      ease: MOTION_EASE.primary,
    },
  }),
};

export const staggerContainerVariant = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
      delayChildren: 0.05,
    },
  },
};

export const cardHoverProps = {
  whileHover: {
    y: -4,
    transition: { duration: MOTION_DURATION.fast, ease: MOTION_EASE.snappy },
  },
  whileTap: {
    scale: 0.99,
    transition: { duration: 0.12 },
  },
};

export const pillButtonMotion = {
  whileHover: {
    scale: 1.02,
    transition: { duration: MOTION_DURATION.fast, ease: MOTION_EASE.snappy },
  },
  whileTap: {
    scale: 0.97,
    transition: { duration: 0.1 },
  },
};
