import type { JarallaxInstance } from '../types';
type OwnMethod = ((...args: never[]) => unknown) & {
    jarallaxOwn?: unknown;
};
export interface MeasuredRects {
    item: DOMRect;
    container?: DOMRect;
}
export declare function markOwn(method: OwnMethod, wrapped?: OwnMethod): void;
export declare function keepsLayout(instance: JarallaxInstance): boolean;
/**
 * Lets the instance position its image from rects that are already read. Reading them again after
 * a style write makes the browser recalculate styles and layout.
 */
export declare function withMeasured(instance: JarallaxInstance, rects: MeasuredRects, update: () => void): void;
export declare function takeMeasured(instance: JarallaxInstance, key: keyof MeasuredRects): DOMRect | undefined;
export {};
//# sourceMappingURL=measured.d.ts.map