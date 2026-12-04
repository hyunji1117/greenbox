// @vitest-environment node
// app/lib/recipes/sheet.test.ts

import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { cutSheet, findLayout } from './sheet';

const W = 1024;
const H = 1536;

// 시험 그림과 같은 자리에 흰 줄이 있는 흑백 그림을 만든다
// 완성 사진 0~662, 흰 줄 663~668, 단계 칸 두 줄 사이 1042~1049, 세 열 사이 340~346 / 679~686
function grayWithGutters(): Uint8Array {
  const gray = new Uint8Array(W * H).fill(90);
  const fillRows = (y0: number, y1: number) => {
    for (let y = y0; y <= y1; y++) gray.fill(255, y * W, (y + 1) * W);
  };
  const fillCols = (x0: number, x1: number, y0: number) => {
    for (let y = y0; y < H; y++)
      for (let x = x0; x <= x1; x++) gray[y * W + x] = 255;
  };
  fillRows(663, 668);
  fillRows(1042, 1049);
  fillCols(340, 346, 669);
  fillCols(679, 686, 669);
  // 그림 안의 짧은 흰 줄(흰 그릇 테두리 같은 것)은 칸 사이로 보지 않는다
  fillRows(300, 301);
  return gray;
}

async function pngFrom(gray: Uint8Array): Promise<Buffer> {
  return sharp(Buffer.from(gray), { raw: { width: W, height: H, channels: 1 } })
    .png()
    .toBuffer();
}

describe('findLayout', () => {
  it('흰 줄을 찾아 완성 사진과 단계 칸 경계를 정한다', () => {
    const layout = findLayout(grayWithGutters(), W, H);
    expect(layout).toEqual({
      heroEnd: 663,
      gridTop: 669,
      rowGap: { start: 1042, end: 1049 },
      colGaps: [
        { start: 340, end: 346 },
        { start: 679, end: 686 },
      ],
      fallback: false,
    });
  });

  it('흰 줄이 없으면 고정 비율로 자른다', () => {
    const layout = findLayout(new Uint8Array(W * H).fill(90), W, H);
    expect(layout.fallback).toBe(true);
    expect(layout.heroEnd).toBe(Math.round(H * 0.44));
    expect(layout.colGaps[0].start).toBe(Math.round(W / 3));
  });
});

describe('cutSheet', () => {
  it('완성 사진과 단계 6칸을 webp로 잘라 낸다', async () => {
    const pieces = await cutSheet(await pngFrom(grayWithGutters()), 6);
    expect(pieces.map(p => p.slot)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const sizes = await Promise.all(
      pieces.map(async p => {
        const meta = await sharp(p.content).metadata();
        return [meta.format, meta.width, meta.height];
      }),
    );
    // 경계에서 4px 안쪽으로 자른다
    expect(sizes[0]).toEqual(['webp', 1024, 659]);
    expect(sizes[1]).toEqual(['webp', 336, 365]);
    expect(sizes[2]).toEqual(['webp', 324, 365]);
    expect(sizes[6]).toEqual(['webp', 333, 482]);
  });

  it('단계가 적으면 남는 칸은 버린다', async () => {
    const pieces = await cutSheet(await pngFrom(grayWithGutters()), 3);
    expect(pieces.map(p => p.slot)).toEqual([0, 1, 2, 3]);
  });

  it('흰 줄이 없는 그림도 그림이 나온다', async () => {
    const pieces = await cutSheet(
      await pngFrom(new Uint8Array(W * H).fill(90)),
      6,
    );
    expect(pieces).toHaveLength(7);
    expect(pieces.every(p => p.content.length > 0)).toBe(true);
  });
});
