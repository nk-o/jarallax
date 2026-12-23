import global from './global';
import getWindowSize from './getWindowSize';
import { keepsLayout, withMeasured, type MeasuredRects } from './measured';
import type { JarallaxInstance } from '../types';

interface ObserverData {
  instance: JarallaxInstance;
  oldData?: {
    width: number;
    height: number;
    top: number;
    bottom: number;
    wndW: number;
    wndH: number;
  };
}

// All active instances share a single animation-frame loop so scroll/resize work stays centralized.
const jarallaxList: ObserverData[] = [];

let frame = 0;

function isResized(
  { oldData }: ObserverData,
  { width, height }: DOMRect,
  wnd: { width: number; height: number }
): boolean {
  return (
    !oldData ||
    oldData.wndW !== wnd.width ||
    oldData.wndH !== wnd.height ||
    oldData.width !== width ||
    oldData.height !== height
  );
}

function updateParallax(): void {
  frame = 0;

  if (!jarallaxList.length) {
    return;
  }

  const wnd = getWindowSize();
  const measure = (data: ObserverData): MeasuredRects => {
    const { $item, image } = data.instance;
    const item = $item.getBoundingClientRect();

    return {
      item,
      container: isResized(data, item, wnd) ? image.$container?.getBoundingClientRect() : undefined,
    };
  };

  let measured = new Map<ObserverData, MeasuredRects>();

  // Read the blocks together before moving their images: a read after a write recalculates styles.
  // Stop at a block whose update can move the ones after it.
  const measureFrom = (first: ObserverData) => {
    measured = new Map();

    for (const data of jarallaxList.slice(jarallaxList.indexOf(first))) {
      if (data === first || data.instance.isElementInViewport) {
        measured.set(data, measure(data));

        if (!keepsLayout(data.instance)) {
          break;
        }
      }
    }
  };

  const update = (instance: JarallaxInstance, callback: () => void) => {
    const isMeasuredValid = keepsLayout(instance);

    callback();

    if (!isMeasuredValid) {
      measured.clear();
    }
  };

  jarallaxList.forEach((data) => {
    const { instance, oldData } = data;

    if (!instance.isVisible()) {
      if (oldData) {
        data.oldData = undefined;
        update(instance, () => instance.onScroll());
      }
      return;
    }

    if (!measured.has(data)) {
      measureFrom(data);
    }

    const rects = measured.get(data)!;
    const { width, height, top, bottom } = rects.item;
    const resized = isResized(data, rects.item, wnd);

    data.oldData = { width, height, top, bottom, wndW: wnd.width, wndH: wnd.height };

    if (resized || oldData?.top !== top || oldData.bottom !== bottom) {
      update(instance, () =>
        withMeasured(instance, rects, () => {
          if (resized) {
            instance.onResize();
          }

          instance.onScroll();
        })
      );
    }
  });

  if (!frame) {
    frame = global.requestAnimationFrame(updateParallax);
  }
}

const visibilityObserver =
  global.IntersectionObserver &&
  new global.IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        const target = entry.target as HTMLElement & { jarallax?: JarallaxInstance };

        if (target.jarallax) {
          // Mark viewport visibility ahead of time so init/onScroll can cheaply skip offscreen work.
          target.jarallax.isElementInViewport = entry.isIntersecting;
        }
      });
    },
    {
      // Start work slightly before the block enters the viewport to reduce visible jumps.
      rootMargin: '50px',
    }
  );

export function addObserver(instance: JarallaxInstance): void {
  jarallaxList.push({
    instance,
  });

  if (!frame) {
    frame = global.requestAnimationFrame(updateParallax);
  }

  visibilityObserver?.observe(instance.options.elementInViewport || instance.$item);
}

export function removeObserver(instance: JarallaxInstance): void {
  jarallaxList.forEach((data, key) => {
    if (data.instance.instanceID === instance.instanceID) {
      jarallaxList.splice(key, 1);
    }
  });

  if (!jarallaxList.length && frame) {
    global.cancelAnimationFrame(frame);
    frame = 0;
  }

  visibilityObserver?.unobserve(instance.options.elementInViewport || instance.$item);
}
