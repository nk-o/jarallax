# Changelog

## [3.2.1] - Dec 24, 2026

- improved scroll performance on pages with several visible parallax blocks: their positions are now read together, so the browser no longer recalculates styles for each block
- fixed the page layout jumping when a background video starts playing
- fixed an extra animation loop left running each time the only block on a page is destroyed and created again

## [3.2.0] - Nov 26, 2026

- added a `videoAutoplay` option for starting background videos manually
- added a `videoPosition` option for aligning background videos within their crop
- fixed background videos continuing to play after leaving the viewport when playback is limited to visible videos
- fixed muted Vimeo backgrounds reporting that sound was on
- fixed playback errors when a self-hosted video is paused before it starts

## [3.1.0] - Aug 14, 2026

- added automatic `prefers-reduced-motion` support, which stops the parallax movement and background video playback, falling back to the provider thumbnail, the author's image, or the video's own first frame
- added `videoYoutubeHost` and `videoVimeoHost` options, passed through to video-worker
- updated `video-worker` to 3.1.0, which fixes Vimeo backgrounds playing muted in Chrome and moves YouTube off the nocookie host
- fixed `data-video-volume="0"` leaving the video unmuted, which blocked background autoplay on mobile

## [3.0.1] - Jun 9, 2026

- updated `video-worker` and dev dependencies

## [3.0.0] - Mar 17, 2026

- updated package metadata and TypeScript declarations while keeping existing public import paths available
- updated build/runtime toolchain and package dependencies, including `video-worker` v3, Rollup 4, TypeScript 5, Biome, Vitest, and jQuery 4
- added first-party React support via `jarallax/react` with `Jarallax`, `JarallaxImage`, `JarallaxVideo`, `useJarallax`, and `useJarallaxVideo`
- added SSR-safe runtime guards so the package root can be imported in SSR and Node toolchains without touching the DOM during module evaluation
- converted the source codebase fully to TypeScript and started publishing generated declaration files for the main package and React entry
- improved package import/docs coverage and refreshed examples for React, React Hooks, ES modules, plain JavaScript, HTML, jQuery, and Next.js App Router
- refreshed automated validation with a new CI workflow, Vitest-based integration coverage, and package artifact checks

## [2.2.1] - May 4, 2024

- added support for boolean in `disableParallax` and `disableVideo` options
- fixed `jarallaxVideo` support in typings (#224)

## [2.2.0] - Jan 27, 2024

- updated video worker:
  - added support for private Vimeo videos hash in URL
  - fixed `play` method play when `endTime` reached

## [2.1.4] - Aug 29, 2023

- added correct styles to support picture tag in jarallax.css
- added minified styles jarallax.min.css

## [2.1.3] - Dec 17, 2022

- updated VideoWorker
- fixed wrong mute option provided to the VideoWorker

## [2.1.0] - Dec 16, 2022

- added IntersectionObserver to detect element in viewport (increased performance)
- added support for Youtube Shorts
- added support for Vimeo high quality thumbnails
- added `containerClass` and `videoClass` options
- updated TS typings
- updated demo site
- fixed Vimeo unmute when initial volume is 0
- fixed Vimeo volume value (used range from 0 to 1)
- split some core script functions to separate files
- removed unused methods `clipContainer`, `addToParallaxList`, `removeFromParallaxList`

## [2.0.4] - Jul 17, 2022

- removed `will-change` usage

## [2.0.2] - Feb 17, 2022

- added VideoWorker globally in video extension since some project uses it
- added browserslist-config-nk
- updated eslint and prettier configs

## [2.0.1] - Feb 10, 2022

- dropped IE support (supported modern browsers only)
- added ESM, UMD, and CJS modules
- added new event callbacks to video extension: `onVideoInsert`, `onVideoWorkerInit`
- added usage examples (<https://github.com/nk-o/jarallax/tree/master/examples>)
- added prettier for code formatting
- removed `clipContainer` method, use modern clip-path styles instead
- removed check for transform with vendor prefixes
- changed gulp+webpack to rollup (less bundle size)
- changed simple-git-hooks to husky

## [1.12.8] - Oct 20, 2021

- include TS typings in dist (#199)
- changed standard position for mobile devices to 'fixed' (working smoother)

## [1.12.7] - May 12, 2021

- removed postinstall script

## [1.12.6] - May 12, 2021

- added accessibility attributes to background videos (tabindex, aria-hidden)

## [1.12.5] - Nov 28, 2020

- added GDPR compliance parameters to Youtube and Vimeo API calls (in video-workers library)
- updated dependencies

## [1.12.4] - Sep 13, 2020

- additional styles for video elements (prevent click on video blocks)
- fixed video loop and image reset problem

## [1.12.3] - Sep 22, 2020

- fixed bug with clip images in Safari v14 (#181)

## [1.12.2] - Aug 9, 2020

- updated dependencies
- updated video-worker script (resolves #178)
- slightly changed styles, applied to container and to parallaxed images

## [1.12.1] - Apr 28, 2020

- DEPRECATED Elements extension for Jarallax. Use `lax.js` instead <https://github.com/alexfoxy/lax.js>
- added support for video error event (display image when error)
- added poster attribute for self-hosted videos
- fixed video background playing when disabled parallax only
- removed `rafl` dependency. Use native requestAnimationFrame instead

## [1.12.0] - Oct 22, 2019

- added support for scrollable parents
- removed resize observer support (should work without it)
