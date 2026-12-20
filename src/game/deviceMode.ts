import type * as Phaser from 'phaser';

export type DeviceMode = 'pc' | 'mobile';

export function detectDeviceMode (): DeviceMode
{
    if (typeof window === 'undefined') return 'pc';
    const coarsePointer = typeof window.matchMedia === 'function'
        && window.matchMedia('(pointer: coarse)').matches;
    const smallViewport = typeof window.matchMedia === 'function'
        && window.matchMedia('(max-width: 900px)').matches;
    const touchCapable = 'ontouchstart' in window ||
        (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    const landscapePhone = window.innerHeight < 500 &&
        window.innerWidth > window.innerHeight && touchCapable;
    return coarsePointer || smallViewport ||
        (touchCapable && (smallViewport || landscapePhone))
        ? 'mobile'
        : 'pc';
}

export function setDetectedDeviceMode (registry: Phaser.Data.DataManager)
{
    const mode = detectDeviceMode();
    registry.set('deviceMode', mode);
    registry.set('isMobileMode', mode === 'mobile');
    return mode;
}
