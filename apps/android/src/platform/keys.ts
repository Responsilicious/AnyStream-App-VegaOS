import type { TVKeyEvent } from '@anystream/core';

/** Phones and tablets have no remote: the mobile interface uses touch, and the player handles keyboard keys itself. */
export function useTVEventHandler(_handler: (event: TVKeyEvent) => void): void {}
