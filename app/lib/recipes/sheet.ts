// app/lib/recipes/sheet.ts
// 한 장으로 그린 레시피 그림을 완성 사진 1개 + 단계 그림 6개로 자른다 (서버 전용)
// 위쪽 약 37%는 완성 사진, 아래쪽은 2열 x 3줄 단계 칸이고 사이는 흰 줄이다 (generateImage.sheetPrompt)
// AI가 흰 줄 위치와 줄 높이를 똑같이 맞추지 않아, 흰 줄을 찾아 자르고 못 찾으면 고정 비율로 자른다
// 칸이 폰 화면 폭보다 작아 브라우저가 늘리면 흐려진다. 자를 때 미리 키우고 선명하게 한 번 다듬는다

import sharp from 'sharp';

export interface SheetPiece {
  // 0 = 완성 사진, 1~6 = 단계
  slot: number;
  mime: string;
  content: Buffer;
}

// 밝기가 이 값보다 큰 화소를 흰색으로 본다
const WHITE = 235;
// 한 줄의 97% 이상이 흰색이면 흰 줄로 본다
const WHITE_SHARE = 0.97;
// 3px 이상 이어진 흰 줄만 칸 사이로 본다 (그림 안의 흰 그릇 테두리 같은 것을 피한다)
const MIN_GUTTER = 3;
// 칸 경계에서 이만큼 안쪽으로 잘라 흐린 띠를 피한다
const INSET = 4;
// 칸 안쪽 가장자리 근처의 흰 줄은 칸 사이가 아니다
const EDGE = 100;
// 단계 칸 배치
const COLS = 2;
const ROWS = 3;
// 완성 사진 아래 흰 줄을 찾는 높이 범위. 완성 사진은 약 37%, 단계 첫 줄 아래 흰 줄은 약 58%
const HERO_SEARCH: [number, number] = [0.25, 0.5];
// 흰 줄을 못 찾았을 때 완성 사진 높이
const HERO_SHARE = 0.375;
// 자른 그림을 이 폭까지 키운다 (폰 화면 폭 x 화면 배율 정도)
const TARGET_WIDTH = 1024;

interface Gutter {
  start: number;
  end: number;
}

// 흰 줄 구간을 찾는다. isWhite(i)는 i번째 줄이 흰 줄인지
function findGutters(
  from: number,
  to: number,
  isWhite: (index: number) => boolean,
): Gutter[] {
  const gutters: Gutter[] = [];
  let start = -1;
  for (let i = from; i <= to; i++) {
    const white = i < to && isWhite(i);
    if (white && start < 0) start = i;
    if (!white && start >= 0) {
      if (i - start >= MIN_GUTTER) gutters.push({ start, end: i - 1 });
      start = -1;
    }
  }
  return gutters;
}

export interface SheetLayout {
  // 완성 사진 아래 끝 (흰 줄 시작)
  heroEnd: number;
  // 단계 칸 영역 시작 (흰 줄 끝 다음)
  gridTop: number;
  // 단계 칸 줄 사이 흰 줄 (ROWS - 1개)
  rowGaps: Gutter[];
  // 단계 칸 열 사이 흰 줄 (COLS - 1개)
  colGaps: Gutter[];
  // 흰 줄을 못 찾아 고정 비율을 썼는지
  fallback: boolean;
}

// 위치 하나에 폭 0인 경계
const cut = (at: number): Gutter => ({ start: at, end: at - 1 });

// 흰 줄을 못 찾으면 고정 비율로 자른다 (완성 사진 37.5%, 단계는 2등분 x 3등분). 그림이 안 나오는 일이 없게
// 완성 사진 경계는 찾았으면 그것을 쓴다
function fixedLayout(
  width: number,
  height: number,
  heroEnd = Math.round(height * HERO_SHARE),
  gridTop = heroEnd,
): SheetLayout {
  const rowHeight = (height - gridTop) / ROWS;
  return {
    heroEnd,
    gridTop,
    rowGaps: Array.from({ length: ROWS - 1 }, (_, i) =>
      cut(Math.round(gridTop + rowHeight * (i + 1))),
    ),
    colGaps: Array.from({ length: COLS - 1 }, (_, i) =>
      cut(Math.round((width * (i + 1)) / COLS)),
    ),
    fallback: true,
  };
}

// 흑백 화소(한 화소 1바이트)에서 칸 경계를 찾는다
export function findLayout(
  gray: Uint8Array,
  width: number,
  height: number,
): SheetLayout {
  const rowWhite = (y: number, x0 = 0, x1 = width) => {
    let white = 0;
    for (let x = x0; x < x1; x++) if (gray[y * width + x] > WHITE) white++;
    return white >= (x1 - x0) * WHITE_SHARE;
  };
  const colWhite = (x: number, y0: number, y1: number) => {
    let white = 0;
    for (let y = y0; y < y1; y++) if (gray[y * width + x] > WHITE) white++;
    return white >= (y1 - y0) * WHITE_SHARE;
  };

  // 완성 사진과 단계 칸의 경계: HERO_SEARCH 높이 범위의 첫 흰 가로줄
  const split = findGutters(
    Math.round(height * HERO_SEARCH[0]),
    Math.round(height * HERO_SEARCH[1]),
    y => rowWhite(y),
  )[0];
  if (!split) return fixedLayout(width, height);
  const heroEnd = split.start;
  const gridTop = split.end + 1;

  // 줄 사이: 단계 영역 위 +100 ~ 아래 -100 사이 흰 가로줄
  const rowGaps = findGutters(gridTop + EDGE, height - EDGE, y => rowWhite(y));
  // 열 사이: 단계 영역에서 x 100 ~ 폭-100 사이 흰 세로줄
  const colGaps = findGutters(EDGE, width - EDGE, x =>
    colWhite(x, gridTop, height),
  );
  if (rowGaps.length !== ROWS - 1 || colGaps.length !== COLS - 1) {
    return fixedLayout(width, height, heroEnd, gridTop);
  }
  return { heroEnd, gridTop, rowGaps, colGaps, fallback: false };
}

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

// 경계 사이 칸 위치. 흰 줄에서 INSET만큼 안쪽으로 들어간다
function cellBoxes(layout: SheetLayout, width: number, height: number): Box[] {
  const box = (x0: number, y0: number, x1: number, y1: number): Box => ({
    left: x0,
    top: y0,
    width: Math.max(1, x1 - x0),
    height: Math.max(1, y1 - y0),
  });
  // 경계 목록 사이사이 구간. 처음과 끝은 그림 가장자리
  const spans = (gaps: Gutter[], from: number, to: number) => {
    const starts = [from, ...gaps.map(g => g.end + 1 + INSET)];
    const ends = [...gaps.map(g => g.start - INSET), to];
    return starts.map((start, i): [number, number] => [start, ends[i]]);
  };
  const xs = spans(layout.colGaps, 0, width);
  const ys = spans(layout.rowGaps, layout.gridTop + INSET, height);
  const hero = box(0, 0, width, layout.heroEnd - INSET);
  const steps = ys.flatMap(([y0, y1]) =>
    xs.map(([x0, x1]) => box(x0, y0, x1, y1)),
  );
  return [hero, ...steps];
}

// 한 장을 잘라 완성 사진(slot 0)과 단계 그림(slot 1~stepCount)을 webp로 돌려준다
// 빈 칸(stepCount 뒤)은 버린다. 압축은 여기서 한 번만 한다 (두 번 압축하면 흐려진다)
export async function cutSheet(
  image: Buffer,
  stepCount: number,
): Promise<SheetPiece[]> {
  const { data, info } = await sharp(image)
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const layout = findLayout(new Uint8Array(data), info.width, info.height);
  if (layout.fallback)
    console.warn('레시피 그림 흰 줄을 못 찾아 고정 비율로 자름');
  const boxes = cellBoxes(layout, info.width, info.height).slice(
    0,
    1 + stepCount,
  );
  return Promise.all(
    boxes.map(async (box, slot) => ({
      slot,
      mime: 'image/webp',
      content: await sharp(image)
        .extract(box)
        // 작은 칸은 TARGET_WIDTH까지 키우고(lanczos), 늘리며 무뎌진 경계를 살짝 살린다
        .resize(
          box.width < TARGET_WIDTH
            ? { width: TARGET_WIDTH, kernel: 'lanczos3' }
            : undefined,
        )
        .sharpen({ sigma: 0.8 })
        .webp({ quality: 85, smartSubsample: true })
        .toBuffer(),
    })),
  );
}
