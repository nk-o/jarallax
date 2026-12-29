import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createJarallaxBlock, stubElementRect } from './test-helpers.js';

const videoWorkerState = vi.hoisted(() => ({
  instances: [],
}));

vi.mock('video-worker', () => {
  function parseVideoID(source) {
    if (source.startsWith('mp4:')) {
      return {
        mp4: '../demo/video/local-video.mp4',
        webm: '../demo/video/local-video.webm',
        ogg: '../demo/video/local-video.ogv',
      };
    }

    if (source.includes('vimeo.com')) {
      return '235212527';
    }

    return 'mru3Q5m4lkY';
  }

  class FakeVideoWorker {
    constructor(source, options) {
      this.source = source;
      this.options = options;
      this.handlers = new Map();
      this.type = source.startsWith('mp4:')
        ? 'local'
        : source.includes('vimeo.com')
          ? 'vimeo'
          : 'youtube';
      this.videoID = parseVideoID(source);
      this.videoWidth = 1280;
      this.videoHeight = 720;
      videoWorkerState.instances.push(this);
    }

    isValid() {
      return true;
    }

    on(event, callback) {
      this.handlers.set(event, callback);
    }

    emit(event) {
      this.handlers.get(event)?.();
    }

    getImageURL(callback) {
      callback('https://via.placeholder.com/1280x720');
    }

    getVideo(callback) {
      const wrapper = document.createElement('div');
      const element = document.createElement(this.type === 'local' ? 'video' : 'iframe');

      wrapper.appendChild(element);
      document.body.appendChild(wrapper);
      callback(element);
      this.emit('ready');
      if (this.options.autoplay) {
        this.emit('started');
      }
    }

    play = vi.fn();

    pause = vi.fn();
  }

  return {
    default: FakeVideoWorker,
  };
});

describe('jarallax video DOM integration', () => {
  beforeEach(() => {
    vi.resetModules();
    videoWorkerState.instances.length = 0;
  });

  it.each([
    ['https://youtu.be/mru3Q5m4lkY', 'iframe', 'jarallax-video-youtube'],
    ['https://vimeo.com/235212527', 'iframe', 'jarallax-video-vimeo'],
    [
      'mp4:../demo/video/local-video.mp4,webm:../demo/video/local-video.webm,ogv:../demo/video/local-video.ogv',
      'video',
      'jarallax-video-local',
    ],
  ])('inserts a %s node for %s sources', async (videoSrc, tagName, className) => {
    const { default: jarallax } = await import('../src/core.ts');
    const { default: jarallaxVideo } = await import('../src/ext-video.ts');
    const block = createJarallaxBlock({ mode: 'img' });
    const onVideoInsert = vi.fn();
    const onVideoWorkerInit = vi.fn();

    jarallaxVideo(jarallax);
    jarallax(block, {
      videoSrc,
      onVideoInsert,
      onVideoWorkerInit,
    });

    block.jarallax.isElementInViewport = true;
    jarallax(block, 'onScroll');

    const inserted = block.querySelector(tagName);

    expect(inserted).toBeTruthy();
    expect(inserted.className).toContain(className);
    expect(onVideoInsert).toHaveBeenCalledTimes(1);
    expect(onVideoWorkerInit).toHaveBeenCalledTimes(1);

    if (tagName === 'video') {
      expect(inserted.getAttribute('poster')).toContain('https://via.placeholder.com/100x50');
    }
  });

  it.each([
    true,
    false,
  ])('updates playback on viewport changes with autoplay=%s', async (autoplay) => {
    let notify;

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback) {
          notify = callback;
        }

        observe() {}
      }
    );

    const { default: jarallax } = await import('../src/core.ts');
    const { default: jarallaxVideo } = await import('../src/ext-video.ts');
    const block = createJarallaxBlock({ mode: 'img' });

    jarallaxVideo(jarallax);
    jarallax(block, { videoSrc: 'mp4:video.mp4', videoAutoplay: autoplay });
    const [worker] = videoWorkerState.instances;
    const frame = () => vi.mocked(requestAnimationFrame).mock.lastCall[0](0);

    notify([{ target: block, isIntersecting: true }]);
    frame();

    if (autoplay) {
      expect(worker.play).toHaveBeenCalled();
    } else {
      expect(worker.play).not.toHaveBeenCalled();
    }
    worker.play.mockClear();

    notify([{ target: block, isIntersecting: false }]);
    frame();
    frame();

    expect(worker.pause).toHaveBeenCalledTimes(1);

    notify([{ target: block, isIntersecting: true }]);
    frame();

    expect(worker.play).toHaveBeenCalledTimes(autoplay ? 1 : 0);
    expect(block.jarallax.image.$item.tagName).toBe(autoplay ? 'VIDEO' : 'IMG');
  });

  it.each([
    ['data attribute', true],
    ['JavaScript option', false],
  ])('only starts playback manually with autoplay disabled by %s', async (source, onlyVisible) => {
    const { default: jarallax } = await import('../src/core.ts');
    const { default: jarallaxVideo } = await import('../src/ext-video.ts');
    const block = createJarallaxBlock({ mode: 'img' });
    const options = {
      videoSrc: 'mp4:video.mp4',
      videoPlayOnlyVisible: onlyVisible,
    };

    if (source === 'data attribute') {
      block.dataset.videoAutoplay = 'false';
    } else {
      options.videoAutoplay = false;
    }

    jarallaxVideo(jarallax);
    jarallax(block, options);
    const instance = block.jarallax;
    const [worker] = videoWorkerState.instances;

    instance.isElementInViewport = true;
    instance.onScroll();
    instance.onScroll();

    expect(worker.options.autoplay).toBe(false);
    expect(worker.play).not.toHaveBeenCalled();
    expect(instance.image.$item.tagName).toBe('IMG');

    instance.video.play();
    worker.emit('started');
    instance.isElementInViewport = false;
    instance.onScroll();
    instance.isElementInViewport = true;
    instance.onScroll();

    expect(instance.image.$item.tagName).toBe('VIDEO');
    expect(worker.play).toHaveBeenCalledTimes(1);
    expect(worker.pause).toHaveBeenCalledTimes(onlyVisible ? 1 : 0);
  });

  it.each([
    [undefined, -30, -45, '50% 50%'],
    ['0% 0%', 0, 0, '0% 0%'],
    ['100% 100%', -60, -90, '100% 100%'],
    ['BOTTOM RIGHT', -60, -90, '100% 100%'],
    ['top', -30, 0, '50% 0%'],
    ['25%', -15, -45, '25% 50%'],
    ['bottom 25% right 50%', -30, -67.5, '50% 75%'],
    ['left 0% bottom', -30, -45, '50% 50%'],
    ['true', -30, -45, '50% 50%'],
  ])('positions a covered video with data-video-position=%s', async (position, x, y, crop) => {
    const { default: jarallax } = await import('../src/core.ts');
    const { default: jarallaxVideo } = await import('../src/ext-video.ts');

    jarallaxVideo(jarallax);

    const insert = (videoSrc) => {
      const block = createJarallaxBlock({ mode: 'img' });
      if (position !== undefined) {
        block.dataset.videoPosition = position;
      }

      jarallax(block, { type: 'opacity', imgPosition: 'right bottom', videoSrc });
      const instance = block.jarallax;
      const resize = stubElementRect(instance.image.$container, { width: 100, height: 90 });
      instance.isElementInViewport = true;
      instance.onScroll();

      return { instance, resize, style: instance.$video.style };
    };
    const local = insert('mp4:video.mp4');

    expect(local.style.objectFit).toBe('cover');
    expect(local.style.objectPosition).toBe(crop);

    // The player's box is 400px taller to hide its controls, 200px of it above the crop.
    const player = insert('https://youtu.be/mru3Q5m4lkY');

    expect(player.style.marginLeft).toBe(`${x}px`);
    expect(player.style.marginTop).toBe('-200px');

    player.resize({ width: 320, height: 90 });
    player.instance.onResize();

    expect(player.style.marginLeft).toBe('0px');
    expect(player.style.marginTop).toBe(`${y - 200}px`);
  });

  it.each([
    'mp4:video.mp4',
    'https://youtu.be/mru3Q5m4lkY',
  ])('keeps the box of %s when playback starts', async (videoSrc) => {
    const { default: jarallax } = await import('../src/core.ts');
    const { default: jarallaxVideo } = await import('../src/ext-video.ts');
    const block = createJarallaxBlock({ mode: 'img' });

    jarallaxVideo(jarallax);
    jarallax(block, {
      speed: 0.5,
      videoSrc,
      videoAutoplay: false,
      onVideoInsert() {
        this.$video.style.opacity = '0';
      },
    });
    const instance = block.jarallax;
    const [worker] = videoWorkerState.instances;
    if (worker.type === 'local') {
      // The size of a self-hosted file is known only once it plays.
      worker.videoWidth = undefined;
      worker.videoHeight = undefined;
    }

    stubElementRect(block, { top: 40, left: 10, width: 100, height: 90 });
    stubElementRect(instance.image.$container, { top: 40, left: 10, width: 100, height: 90 });
    instance.isElementInViewport = true;
    instance.onResize();
    instance.onScroll();
    instance.onScroll();
    const box = () => {
      const { left, width, height, margin, transform } = instance.$video.style;
      return { left, width, height, margin, transform };
    };
    const before = box();

    worker.videoWidth = worker.type === 'local' ? 640 : 1280;
    worker.videoHeight = worker.type === 'local' ? 640 : 720;
    worker.emit('started');

    expect(instance.image.$item).toBe(instance.$video);
    expect(before.transform).toContain('translate3d');
    expect(box()).toEqual(before);
    // A page can hide the video until it plays.
    expect(instance.$video.style.opacity).toBe('0');
  });

  // https://github.com/nk-o/jarallax/issues/227
  it.each([
    ['0', true],
    ['30', false],
  ])('mutes based on the numeric value of data-video-volume="%s"', async (attr, expectedMute) => {
    const { default: jarallax } = await import('../src/core.ts');
    const { default: jarallaxVideo } = await import('../src/ext-video.ts');
    const block = createJarallaxBlock({ mode: 'img' });
    block.setAttribute('data-video-src', 'https://youtu.be/mru3Q5m4lkY');
    block.setAttribute('data-video-volume', attr);

    jarallaxVideo(jarallax);
    jarallax(block);

    const [worker] = videoWorkerState.instances;

    expect(worker.options.mute).toBe(expectedMute);
    expect(worker.options.volume).toBe(Number(attr));
  });

  it('forwards the player host options and leaves them undefined when unset', async () => {
    const { default: jarallax } = await import('../src/core.ts');
    const { default: jarallaxVideo } = await import('../src/ext-video.ts');
    const block = createJarallaxBlock({ mode: 'img' });
    const other = createJarallaxBlock({ mode: 'img' });

    jarallaxVideo(jarallax);
    jarallax(block, {
      videoSrc: 'https://youtu.be/mru3Q5m4lkY',
      videoYoutubeHost: 'https://www.youtube-nocookie.com',
    });
    jarallax(other, { videoSrc: 'https://youtu.be/mru3Q5m4lkY' });

    const [withHost, withoutHost] = videoWorkerState.instances;

    expect(withHost.options.youtubeHost).toBe('https://www.youtube-nocookie.com');
    expect(withoutHost.options.youtubeHost).toBeUndefined();
    expect(withoutHost.options.vimeoHost).toBeUndefined();
  });

  it.each([
    ['http://www.youtube-nocookie.com'],
    ['//www.youtube-nocookie.com'],
    ['www.youtube-nocookie.com'],
  ])('forwards a non-https player host as undefined (%s)', async (host) => {
    const { default: jarallax } = await import('../src/core.ts');
    const { default: jarallaxVideo } = await import('../src/ext-video.ts');
    const block = createJarallaxBlock({ mode: 'img' });

    jarallaxVideo(jarallax);
    jarallax(block, {
      videoSrc: 'https://youtu.be/mru3Q5m4lkY',
      videoYoutubeHost: host,
      videoVimeoHost: host,
    });

    const [worker] = videoWorkerState.instances;

    expect(worker.options.youtubeHost).toBeUndefined();
    expect(worker.options.vimeoHost).toBeUndefined();
  });

  it.each([
    ['https:yt.example.com'],
    [' https://yt.example.com '],
    ['https://yt.example.com/'],
    ['https://yt.example.com/?a=1#b'],
  ])('forwards an https player host normalized (%s)', async (host) => {
    const { default: jarallax } = await import('../src/core.ts');
    const { default: jarallaxVideo } = await import('../src/ext-video.ts');
    const block = createJarallaxBlock({ mode: 'img' });

    jarallaxVideo(jarallax);
    jarallax(block, {
      videoSrc: 'https://youtu.be/mru3Q5m4lkY',
      videoYoutubeHost: host,
      videoVimeoHost: host,
    });

    const [worker] = videoWorkerState.instances;

    expect(worker.options.youtubeHost).toBe('https://yt.example.com');
    expect(worker.options.vimeoHost).toBe('https://yt.example.com');
  });
});
