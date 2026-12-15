import { test } from '@playwright/test';

/**
 * Which kind of device the current project emulates (playwright.config.ts). Call these inside a test or a hook: the
 * project is not known while a spec file is loaded.
 */

/** A touch screen (webkit-iphone, chromium-android): the app's `tapWord()` says "Tap" on any coarse pointer. */
export const isTouchProject = (): boolean => test.info().project.use.hasTouch === true;
/** Safari on an iPhone (paths that exist only there, such as the Add to Home Screen guide). */
export const isIphoneProject = (): boolean => test.info().project.name === 'webkit-iphone';
/** Chrome on an Android phone (Pixel 7). */
export const isAndroidProject = (): boolean => test.info().project.name === 'chromium-android';

export interface PhoneSize {
  width: number;
  height: number;
}

/**
 * The two phone sizes the phone specs run at. The iPhone and desktop projects use 390x844 and 375x667 (an iPhone 13
 * and an iPhone SE); chromium-android uses 412x839 (a Pixel 7) and 360x740 (the narrow common Android width) in their
 * place, so every spec keeps the same number of tests on every project. Each slot's title names both, since titles are
 * fixed when the spec file loads, before the project is known.
 */
export const PHONE_SIZES = [
  { title: '390x844 (Android 412x839)', iphone: { width: 390, height: 844 }, android: { width: 412, height: 839 } },
  { title: '375x667 (Android 360x740)', iphone: { width: 375, height: 667 }, android: { width: 360, height: 740 } },
] as const;
export type PhoneSizeSlot = (typeof PHONE_SIZES)[number];

/** The size of a slot on the current project. */
export const phoneSize = (slot: PhoneSizeSlot): PhoneSize => ({ ...(isAndroidProject() ? slot.android : slot.iphone) });
