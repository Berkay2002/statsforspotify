"use client";

import Image from "next/image";
import { useState } from "react";

/** Always whole, square, still and with nothing on top of it. A picture that is missing or fails becomes a plain square. */
export function Cover({ src, sizes = "110px", eager }: { src: string | null; sizes?: string; eager?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) return <span className="cover cover-none" />;
  return (
    <Image
      className="cover" src={src} alt="" width={300} height={300} sizes={sizes} loading={eager ? "eager" : "lazy"} fetchPriority="low" // the words and their fonts come first
      onError={() => setFailed(src)}
      ref={(image) => { if (image?.complete && !image.naturalWidth) setFailed(src); }} // it may have failed before React was there
    />
  );
}
