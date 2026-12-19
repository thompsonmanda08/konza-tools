'use client';

import { createContext } from 'react';

/** True inside a tool that has `isFree` in the registry. `ToolPage` sets it. */
export const FreeTool = createContext(false);

/**
 * Uses up the payment for the result on the page. False means: do not give the
 * file, the gate says why. Null where nothing was paid.
 */
export const ClaimPayment = createContext<(() => Promise<boolean>) | null>(
  null,
);
