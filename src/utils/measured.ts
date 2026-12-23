import type { JarallaxInstance } from '../types';

type OwnMethod = ((...args: never[]) => unknown) & { jarallaxOwn?: unknown };

export interface MeasuredRects {
  item: DOMRect;
  container?: DOMRect;
}

let current: (MeasuredRects & { instance: JarallaxInstance }) | undefined;

// Marks a method as the library's own. The video extension ships as a separate bundle, so the mark
// lives on the function, and a wrapper is as trusted as the method it wraps. The mark is the function
// itself, so it says nothing about a page's wrapper that copies or forwards it.
export function markOwn(method: OwnMethod, wrapped: OwnMethod = method): void {
  method.jarallaxOwn = wrapped === method || isOwn(wrapped) ? method : undefined;
}

function isOwn(method: OwnMethod): boolean {
  return method.jarallaxOwn === method;
}

// Page code can replace these methods, and may move the block when it does.
function runsOwnMethods(instance: JarallaxInstance): boolean {
  const { css, isVisible, onResize, coverImage, onScroll } = instance as Record<string, OwnMethod>;

  return isOwn(css) && isOwn(isVisible) && isOwn(onResize) && isOwn(coverImage) && isOwn(onScroll);
}

// Whether an update of this instance moves nothing but its own image.
export function keepsLayout(instance: JarallaxInstance): boolean {
  const { onCoverImage, onScroll } = instance.options;
  const { $item } = instance.image;

  return (
    runsOwnMethods(instance) &&
    !onCoverImage &&
    !onScroll &&
    !instance.video &&
    // Any element can be the image, also one with another block inside that moves along. An image
    // off screen stays where it is.
    !(
      instance.isElementInViewport &&
      $item?.childElementCount &&
      $item.querySelector('[id^="jarallax-container-"]')
    )
  );
}

/**
 * Lets the instance position its image from rects that are already read. Reading them again after
 * a style write makes the browser recalculate styles and layout.
 */
export function withMeasured(
  instance: JarallaxInstance,
  rects: MeasuredRects,
  update: () => void
): void {
  if (runsOwnMethods(instance) && !instance.options.onCoverImage) {
    current = { ...rects, instance };
  }

  try {
    update();
  } finally {
    current = undefined;
  }
}

export function takeMeasured(
  instance: JarallaxInstance,
  key: keyof MeasuredRects
): DOMRect | undefined {
  if (current?.instance !== instance) {
    return undefined;
  }

  const rect = current[key];

  // A callback may move the block and call the method again, so a rect is good for one use.
  delete current[key];

  return rect;
}
