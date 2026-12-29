import VideoWorker from 'video-worker';

import type { JarallaxCoverImageData, JarallaxInstance, JarallaxStatic } from './types';
import global from './utils/global';
import { markOwn } from './utils/measured';
import prefersReducedMotion from './utils/prefersReducedMotion';
import safeHost from './utils/safe-host';

const horizontalEdge = /^(left|right)$/;
const verticalEdge = /^(top|bottom)$/;
const percentage = /^[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?%$/;

function percentageFraction(value: string): number {
  return percentage.test(value) ? Number.parseFloat(value) / 100 : Number.NaN;
}

function positionFraction(value: string, start: string, end: string): number {
  if (value === start) {
    return 0;
  }
  if (value === end) {
    return 1;
  }
  if (value === 'center') {
    return 0.5;
  }
  return percentageFraction(value);
}

function parseVideoPosition(value: string): [number, number] {
  const tokens = String(value).trim().toLowerCase().split(/\s+/);
  let [x, y = 'center'] = tokens;
  let horizontal = Number.NaN;
  let vertical = Number.NaN;

  if (tokens.length === 4) {
    const [xEdge, xOffset, yEdge, yOffset] = verticalEdge.test(x)
      ? [tokens[2], tokens[3], x, y]
      : tokens;

    if (horizontalEdge.test(xEdge) && verticalEdge.test(yEdge)) {
      const fromXEdge = percentageFraction(xOffset);
      const fromYEdge = percentageFraction(yOffset);
      horizontal = xEdge === 'right' ? 1 - fromXEdge : fromXEdge;
      vertical = yEdge === 'bottom' ? 1 - fromYEdge : fromYEdge;
    }
  } else if (tokens.length <= 2) {
    if (
      (verticalEdge.test(x) && (horizontalEdge.test(y) || y === 'center')) ||
      (x === 'center' && horizontalEdge.test(y))
    ) {
      [x, y] = [y, x];
    }

    horizontal = positionFraction(x, 'left', 'right');
    vertical = positionFraction(y, 'top', 'bottom');
  }

  return Number.isFinite(horizontal) && Number.isFinite(vertical)
    ? [horizontal, vertical]
    : [0.5, 0.5];
}

// Under reduced motion a provider iframe buys nothing — its thumbnail is already painted as the
// background — but a self-hosted video with no fallback image is the only thing that element has
// to show, so it is inserted paused and the browser paints its first frame.
function isPosterOnlyVideo(instance: JarallaxInstance): boolean {
  return (
    prefersReducedMotion() && instance.video?.type === 'local' && !instance.defaultInitImgResult
  );
}

// The video sits over the image until playback starts, so it moves the same way.
function followImage(instance: JarallaxInstance): void {
  const { $video } = instance;
  const { $item } = instance.image;

  if ($video && $item && $item !== $video) {
    instance.css($video, { transform: $item.style.transform });
  }
}

function jarallaxVideo(jarallax: JarallaxStatic | undefined = global.jarallax): void {
  if (typeof jarallax === 'undefined') {
    return;
  }

  const Jarallax = jarallax.constructor;
  const defOnScroll = Jarallax.prototype.onScroll;

  // Video DOM is inserted lazily once the instance becomes eligible, which preserves the old lazy-loading behavior.
  Jarallax.prototype.onScroll = function onScrollWithVideo(this: JarallaxInstance): void {
    defOnScroll.apply(this);
    followImage(this);

    const posterOnly = isPosterOnlyVideo(this);
    const isReady =
      !this.isVideoInserted &&
      this.video &&
      (!this.options.videoLazyLoading || this.isElementInViewport) &&
      !this.options.disableVideo() &&
      (!prefersReducedMotion() || posterOnly);

    if (!isReady) {
      return;
    }

    this.isVideoInserted = true;
    this.video?.getVideo((video: HTMLElement) => {
      const insertedVideo = video as HTMLIFrameElement | HTMLVideoElement;
      const parent = insertedVideo.parentNode as HTMLElement | null;

      this.css(insertedVideo, {
        position: this.image.position,
        top: '0px',
        left: '0px',
        right: '0px',
        bottom: '0px',
        width: '100%',
        height: '100%',
        maxWidth: 'none',
        maxHeight: 'none',
        pointerEvents: 'none',
        transformStyle: 'preserve-3d',
        backfaceVisibility: 'hidden',
        margin: 0,
        zIndex: -1,
      });
      this.$video = insertedVideo;

      // Self-hosted video should keep using the image as a poster, just like the legacy extension did.
      // In the poster-only case that image is the transparent placeholder, and setting it would
      // cover the very frame this element was inserted to show, so it is left off.
      if (this.video?.type === 'local' && !posterOnly) {
        if (this.image.src) {
          insertedVideo.setAttribute('poster', this.image.src);
        } else if (this.image.$item?.tagName === 'IMG') {
          insertedVideo.setAttribute('poster', (this.image.$item as HTMLImageElement).src);
        }
      }

      if (this.options.videoClass) {
        insertedVideo.setAttribute(
          'class',
          `${this.options.videoClass} ${this.options.videoClass}-${this.video?.type}`
        );
      }

      this.image.$container?.appendChild(insertedVideo);
      parent?.parentNode?.removeChild(parent);

      // The video takes its final box now: browsers count a box that changes when playback
      // starts as a layout shift.
      this.coverImage();
      followImage(this);

      this.options.onVideoInsert?.call(this);
    });
  };

  const defCoverImage = Jarallax.prototype.coverImage;

  // Reuse the core cover logic, then resize the actual video element to match the computed image box.
  Jarallax.prototype.coverImage = function coverVideo(
    this: JarallaxInstance
  ): JarallaxCoverImageData | true | undefined {
    const imageData = defCoverImage.apply(this) as JarallaxCoverImageData | true | undefined;
    const { $video } = this;

    if (!imageData || imageData === true || !this.video || !$video) {
      return imageData;
    }

    const [x, y] = parseVideoPosition(this.options.videoPosition);

    // The browser crops a self-hosted video, whose size is unknown until its metadata loads.
    if ($video.nodeName === 'VIDEO') {
      this.css($video, {
        left: this.image.$item?.style.left || '0',
        width: `${imageData.container.width}px`,
        height: `${imageData.image.height}px`,
        marginTop: `${imageData.image.marginTop}px`,
        objectFit: 'cover',
        objectPosition: `${x * 100}% ${y * 100}%`,
      });

      return imageData;
    }

    const videoWidth = this.video.videoWidth || 1280;
    const videoHeight = this.video.videoHeight || 720;
    let h = imageData.image.height;
    let w = (h * videoWidth) / videoHeight;

    if (imageData.container.width > w) {
      w = imageData.container.width;
      h = (w * videoHeight) / videoWidth;
    }

    const ml = (imageData.container.width - w) * x;
    const mt = imageData.image.marginTop + (imageData.image.height - h) * y;

    // Iframes need extra vertical overscan to hide native player controls outside the visible crop.
    this.css($video, {
      left: this.image.$item?.style.left || '0',
      width: `${w}px`,
      marginLeft: `${ml}px`,
      height: `${h + 400}px`,
      marginTop: `${mt - 200}px`,
    });

    return imageData;
  };

  markOwn(Jarallax.prototype.onScroll, defOnScroll);
  markOwn(Jarallax.prototype.coverImage, defCoverImage);

  const defInitImg = Jarallax.prototype.initImg;

  // The video extension can bootstrap from `data-jarallax-video` even when no option object was passed in.
  Jarallax.prototype.initImg = function initVideoImage(this: JarallaxInstance): boolean {
    const defaultResult = defInitImg.apply(this) as boolean;

    if (!this.options.videoSrc) {
      this.options.videoSrc = this.$item.getAttribute('data-jarallax-video') || null;
    }

    if (this.options.videoSrc) {
      this.defaultInitImgResult = defaultResult;
      return true;
    }

    return defaultResult;
  };

  const defCanInitParallax = Jarallax.prototype.canInitParallax;

  // Video setup happens inside canInitParallax() so the extension can decide between real parallax and static fallback.
  Jarallax.prototype.canInitParallax = function canInitVideoParallax(
    this: JarallaxInstance
  ): boolean {
    let defaultResult = defCanInitParallax.apply(this) as boolean;

    if (!this.options.videoSrc) {
      return defaultResult;
    }

    const { videoAutoplay } = this.options;
    const video = new VideoWorker(this.options.videoSrc, {
      autoplay: videoAutoplay && !prefersReducedMotion(),
      loop: this.options.videoLoop,
      showControls: false,
      accessibilityHidden: true,
      startTime: Number(this.options.videoStartTime || 0),
      endTime: Number(this.options.videoEndTime || 0),
      // `data-video-volume` reaches us as a string, and "0" is truthy. Compare the number.
      mute: !Number(this.options.videoVolume),
      volume: Number(this.options.videoVolume || 0),
      // The host decides the origin of the embed iframe, so only an https
      // host is forwarded; anything else stays undefined and video-worker
      // keeps its own default host.
      youtubeHost: safeHost(this.options.videoYoutubeHost),
      vimeoHost: safeHost(this.options.videoVimeoHost),
    });

    this.options.onVideoWorkerInit?.call(this, video);

    const resetDefaultImage = () => {
      // Errors or completed non-looping videos fall back to the original image element.
      if (this.image.$default_item) {
        this.image.$item = this.image.$default_item;
        this.image.$item.style.display = 'block';
        this.coverImage();
        this.onScroll();
      }
    };

    if (!video.isValid()) {
      return defaultResult;
    }

    // Video support must still work even when parallax is disabled on mobile/user-agent checks.
    if (this.options.disableParallax()) {
      defaultResult = true;
      this.image.position = 'absolute';
      this.options.type = 'scroll';
      this.options.speed = 1;
    }

    if (!defaultResult) {
      // If the instance cannot initialize parallax, keep the historical behavior of swapping in a thumbnail background.
      if (!this.defaultInitImgResult) {
        video.getImageURL((url) => {
          const currentStyle = this.$item.getAttribute('style');

          if (currentStyle) {
            this.$item.setAttribute('data-jarallax-original-styles', currentStyle);
          }

          this.css(this.$item, {
            backgroundImage: `url("${url}")`,
            backgroundPosition: 'center',
            backgroundSize: 'cover',
          });
        });
      }

      return defaultResult;
    }

    video.on('ready', () => {
      // Nothing starts on its own under reduced motion, so the visibility hook is never installed.
      if (prefersReducedMotion()) {
        return;
      }

      // Visibility-driven play/pause is applied by wrapping the existing onScroll implementation.
      if (this.options.videoPlayOnlyVisible) {
        const oldOnScroll = this.onScroll;

        this.onScroll = function onScrollPlayVideo(this: JarallaxInstance): void {
          oldOnScroll.apply(this);

          if (
            !this.videoError &&
            (this.options.videoLoop || (!this.options.videoLoop && !this.videoEnded))
          ) {
            if (!this.isVisible()) {
              video.pause();
            } else if (videoAutoplay) {
              video.play();
            }
          }
        };
      } else if (videoAutoplay) {
        video.play();
      }
    });

    video.on('started', () => {
      // Once the real video starts, it becomes the active visual source used by core sizing logic.
      this.image.$default_item = this.image.$item;
      this.image.$item = this.$video as HTMLElement;
      this.image.width = this.video?.videoWidth || 1280;
      this.image.height = this.video?.videoHeight || 720;
      this.coverImage();
      this.onScroll();

      if (this.image.$default_item) {
        this.image.$default_item.style.display = 'none';
      }
    });

    video.on('ended', () => {
      this.videoEnded = true;

      if (!this.options.videoLoop) {
        resetDefaultImage();
      }
    });

    video.on('error', () => {
      this.videoError = true;
      resetDefaultImage();
    });

    this.video = video;

    if (!this.defaultInitImgResult) {
      // Remote providers need an async thumbnail first; local videos can initialize immediately.
      this.image.src =
        'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';

      if (video.type !== 'local') {
        video.getImageURL((url) => {
          this.image.bgImage = `url("${url}")`;
          this.init();
        });

        return false;
      }
    }

    return defaultResult;
  };

  const defDestroy = Jarallax.prototype.destroy;

  // Restore the original image reference before core destroy() tears down the DOM.
  Jarallax.prototype.destroy = function destroyVideo(this: JarallaxInstance): void {
    if (this.image.$default_item) {
      this.image.$item = this.image.$default_item;
      delete this.image.$default_item;
    }

    defDestroy.apply(this);
  };
}

export default jarallaxVideo;
