import { useCallback, useEffect, useLayoutEffect, useState } from "react";

/**
 * Shared anchored-popover positioning, outside-click, Escape, and route-change dismissal.
 */
const useAnchoredPopover = ({
  openMenu,
  setOpenMenu,
  anchorRef,
  popoverRef,
  pathname,
  popoverWidth = 280,
  horizontalOffset = 0,
  verticalGap = 10,
  returnFocusOnEscape = null,
}) => {
  const [coords, setCoords] = useState({ left: 16, bottom: 80, maxWidth: popoverWidth });

  const updatePosition = useCallback(() => {
    if (!openMenu || !anchorRef.current || typeof window === "undefined") return;
    const rect = anchorRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const safeWidth = Math.min(popoverWidth, vw - 16);
    const rawLeft = rect.left + horizontalOffset;
    const clampedLeft = Math.max(8, Math.min(rawLeft, vw - safeWidth - 8));
    const bottom = Math.max(8, vh - rect.top + verticalGap);

    setCoords({
      left: clampedLeft,
      bottom,
      maxWidth: safeWidth,
    });
  }, [openMenu, anchorRef, popoverWidth, horizontalOffset, verticalGap]);

  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition]);

  useEffect(() => {
    if (!openMenu) return undefined;

    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [openMenu, updatePosition]);

  // Close on route change
  useEffect(() => {
    setOpenMenu(null);
  }, [pathname, setOpenMenu]);

  // Outside click & Escape key dismissal
  useEffect(() => {
    if (!openMenu) return undefined;

    const handlePointerDown = (event) => {
      const target = event.target;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpenMenu(null);
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        const closingMenu = openMenu;
        setOpenMenu(null);
        returnFocusOnEscape?.(closingMenu);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu, setOpenMenu, anchorRef, popoverRef, returnFocusOnEscape]);

  return coords;
};

export default useAnchoredPopover;
