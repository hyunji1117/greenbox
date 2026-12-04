// @vitest-environment node
// app/lib/recipes/sheet.test.ts

import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { cutSheet, findLayout } from './sheet';

const W = 1024;
const H = 1536;

// 시험 그림(2026-12-05, 2열 x 3줄)과 같은 자리에 흰 줄이 있는 흑백 그림을 만든다
// 완성 사진 0~508, 흰 줄 509~515, 단계 칸 줄 사이 835~840 / 1159~1165, 두 열 사이 509~515
function grayWithGutters(): Uint8Array {
  const gray = new Uint8Array(W * H).fill(90);
  const fillRows = (y0: number, y1: number) => {
    for (let y = y0; y <= y1; y++) gray.fill(255, y * W, (y + 1) * W);
  };
  const fillCols = (x0: number, x1: number, y0: number) => {
    for (let y = y0; y < H; y++)
      for (let x = x0; x <= x1; x++) gray[y * W + x] = 255;
  };
  fillRows(509, 515);
  fillRows(835, 840);
  fillRows(1159, 1165);
  fillCols(509, 515, 516);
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
      heroEnd: 509,
      gridTop: 516,
      rowGaps: [
        { start: 835, end: 840 },
        { start: 1159, end: 1165 },
      ],
      colGaps: [{ start: 509, end: 515 }],
      fallback: false,
    });
  });

  it('흰 줄이 없으면 고정 비율로 자른다', () => {
    const layout = findLayout(new Uint8Array(W * H).fill(90), W, H);
    expect(layout.fallback).toBe(true);
    expect(layout.heroEnd).toBe(Math.round(H * 0.375));
    expect(layout.rowGaps).toHaveLength(2);
    expect(layout.colGaps.map(g => g.start)).toEqual([W / 2]);
  });
});

describe('cutSheet', () => {
  it('완성 사진과 단계 6칸을 webp로 잘라 내고, 단계 칸은 폭 1024까지 키운다', async () => {
    const pieces = await cutSheet(await pngFrom(grayWithGutters()), 6);
    expect(pieces.map(p => p.slot)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const sizes = await Promise.all(
      pieces.map(async p => {
        const meta = await sharp(p.content).metadata();
        return [meta.format, meta.width, meta.height];
      }),
    );
    // 경계에서 4px 안쪽으로 자른다. 완성 사진은 이미 폭 1024라 그대로
    expect(sizes[0]).toEqual(['webp', 1024, 505]);
    // 단계 칸(505 x 311, 504 x 311 ...)은 비율을 지켜 폭 1024로
    expect(sizes[1]).toEqual(['webp', 1024, 631]);
    expect(sizes[2]).toEqual(['webp', 1024, 632]);
    expect(sizes[6]).toEqual(['webp', 1024, 744]);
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
