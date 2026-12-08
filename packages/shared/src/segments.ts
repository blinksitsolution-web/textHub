const GSM7_BASIC = new Set(
  Array.from(
    '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞ ÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà',
  ),
);
const GSM7_EXT = new Set(Array.from('^{}\\[~]|€\f'));

export interface SegmentEstimate {
  encoding: 'gsm7' | 'ucs2';
  units: number;
  segments: number;
  unitsPerSegment: number;
}

/** GSM-7 / UCS-2 segment estimate for preview. Billing uses the same rules in a later phase. */
export function estimateSegments(text: string): SegmentEstimate {
  if (!text) {
    return { encoding: 'gsm7', units: 0, segments: 0, unitsPerSegment: 160 };
  }

  let septets = 0;
  for (const character of text) {
    if (GSM7_BASIC.has(character)) {
      septets += 1;
      continue;
    }
    if (GSM7_EXT.has(character)) {
      septets += 2;
      continue;
    }
    const units = Array.from(text).length;
    const single = units <= 70;
    return {
      encoding: 'ucs2',
      units,
      segments: single ? 1 : Math.ceil(units / 67),
      unitsPerSegment: single ? 70 : 67,
    };
  }

  const single = septets <= 160;
  return {
    encoding: 'gsm7',
    units: septets,
    segments: septets === 0 ? 0 : single ? 1 : Math.ceil(septets / 153),
    unitsPerSegment: single ? 160 : 153,
  };
}
