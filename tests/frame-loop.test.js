import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createJarallaxBlock, stubElementRect } from './test-helpers.js';

function stubFrames() {
  let queue = new Map();
  let id = 0;

  vi.stubGlobal('requestAnimationFrame', (callback) => {
    id += 1;
    queue.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (frameId) => queue.delete(frameId));

  return {
    pending: () => queue.size,
    run() {
      const callbacks = queue;
      queue = new Map();
      callbacks.forEach((callback) => {
        callback();
      });
    },
  };
}

const positionOf = (block) => block.jarallax.image.$item.style.transform;

describe('jarallax frame loop', () => {
  let frames;
  let jarallax;

  function createVisibleBlock(top, options) {
    const block = createJarallaxBlock({ mode: 'img' });
    const move = stubElementRect(block, { top });

    jarallax(block, options);
    block.jarallax.isElementInViewport = true;

    return { block, move };
  }

  beforeEach(async () => {
    vi.resetModules();
    frames = stubFrames();
    ({ default: jarallax } = await import('../src/core.ts'));
  });

  it('keeps one loop when the only block is created again', () => {
    const { block } = createVisibleBlock(100);

    for (let index = 0; index < 3; index += 1) {
      jarallax(block, 'destroy');
      jarallax(block);
      frames.run();
    }

    expect(frames.pending()).toBe(1);

    jarallax(block, 'destroy');
    frames.run();

    expect(frames.pending()).toBe(0);
  });

  it('reads no geometry after the first image has moved in a frame', () => {
    const first = createVisibleBlock(100);
    const second = createVisibleBlock(400);

    frames.run();
    first.move({ top: 90 });
    second.move({ top: 390 });

    const before = positionOf(first.block);
    const readsAfterMove = [];

    [first.block, second.block].forEach((block) => {
      const read = block.getBoundingClientRect;

      Object.defineProperty(block, 'getBoundingClientRect', {
        configurable: true,
        value: () => {
          if (positionOf(first.block) !== before) {
            readsAfterMove.push(block);
          }

          return read();
        },
      });
    });
    frames.run();

    expect(positionOf(first.block)).not.toBe(before);
    expect(readsAfterMove).toEqual([]);
  });

  it.each([
    ['an onScroll callback', (move) => ({ onScroll: move })],
    ['an onCoverImage callback', (move) => ({ onCoverImage: move })],
  ])('places a block from its new position when %s moves it', (_name, getOptions) => {
    let onUpdate = () => {};
    const first = createVisibleBlock(
      100,
      getOptions(() => onUpdate())
    );
    const second = createVisibleBlock(400);
    const expected = createVisibleBlock(250);

    frames.run();
    onUpdate = () => second.move({ top: 250 });
    first.move({ top: 90, height: 200 });
    frames.run();

    expect(positionOf(second.block)).toBe(positionOf(expected.block));
  });

  it.each([
    ['onScroll', 0],
    ['css', 0],
    ['isVisible', 1],
  ])('places a block from its new position when a replaced %s moves it', (method, owner) => {
    const first = createVisibleBlock(100);
    const second = createVisibleBlock(400);
    const expected = createVisibleBlock(250);
    const instance = [first, second][owner].block.jarallax;
    const original = instance[method];

    frames.run();
    instance[method] = Object.assign(function replaced(...args) {
      second.move({ top: 250 });
      return original.apply(this, args);
    }, original);
    first.move({ top: 90 });
    frames.run();

    expect(positionOf(second.block)).toBe(positionOf(expected.block));
  });

  it.each([
    'div',
    'picture',
  ])('places a block inside the %s image of another block after that image has moved', (tag) => {
    const layer = document.createElement(tag);
    const outer = createVisibleBlock(100, { imgElement: layer });
    const inner = createVisibleBlock(400);
    const expected = createVisibleBlock(250);

    layer.appendChild(inner.block);
    frames.run();

    const before = positionOf(outer.block);

    Object.defineProperty(inner.block, 'getBoundingClientRect', {
      configurable: true,
      value: () => (positionOf(outer.block) === before ? inner : expected).move({}),
    });
    outer.move({ top: 90 });
    frames.run();

    expect(positionOf(inner.block)).toBe(positionOf(expected.block));
  });
});
