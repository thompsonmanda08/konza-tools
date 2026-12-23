'use client';

import { useCallback } from 'react';

/** A picture on the page. The page shows through its white parts. */
export function PhotoMark({ picture }: { picture: Blob }) {
  const show = useCallback(
    (image: HTMLImageElement) => {
      const url = URL.createObjectURL(picture);

      image.src = url;

      return () => URL.revokeObjectURL(url);
    },
    [picture],
  );

  return (
    // eslint-disable-next-line @next/next/no-img-element -- local object URL
    <img
      ref={show}
      alt=""
      className="size-full mix-blend-multiply"
      draggable={false}
    />
  );
}
