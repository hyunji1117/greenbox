// app/lib/recipes/generateImage.ts
// 레시피 그림을 OpenAI 이미지 API로 만든다 (서버 전용)
// 보내는 것은 요리 이름, 재료 이름, 단계 설명뿐이다. 누구의 냉장고인지는 보내지 않는다

// "빠른 일상 이미지 생성"용 모델
const MODEL = 'gpt-image-2.6-flare';

// 한 장에 그리는 단계 칸 수 (2열 x 3줄). 레시피 단계는 6개까지라 칸이 딱 맞는다
// 3열이면 칸 폭이 약 330px라 폰 화면에서 흐려 보여, 2열(약 500px)로 그린다 (2026-12-05)
export const SHEET_PANELS = 6;

export type ImageResult =
  | { status: 'ok'; mime: string; content: Buffer }
  | { status: 'unavailable' }
  | { status: 'failed' };

// 재료를 줄 맞춰 고르게 늘어놓으면 징그럽게 보여, 집에서 폰으로 찍은 평범한 요리 사진처럼 그린다 (2026-12-05)
const STYLE =
  'Candid smartphone photo taken by a home cook while cooking, like an everyday Korean recipe blog photo. Natural and imperfect: ingredients piled, overlapping and scattered unevenly, uneven cut sizes, food mixed together in the pan, a little sauce or oil, slightly off-center framing. Not styled, not symmetrical, never in neat rows or evenly spaced. Sharp focus, soft natural light, simple Korean home kitchen, no text, no words, no numbers, no letters, no logos, no people, no hands, no fingers';

// 완성 사진과 단계 그림을 세로로 긴 한 장에 함께 그린다 (서버에서 잘라 쓴다)
// 레시피 하나에 그림 호출이 1번으로 끝나 비용 상한이 생긴다 (0016)
// 단계가 6개보다 적으면 남는 칸은 빈 도마로 채우고, 자른 뒤 버린다
export function sheetPrompt(
  title: string,
  ingredientNames: string[],
  stepTexts: string[],
): string {
  const panels = Array.from({ length: SHEET_PANELS }, (_, index) => {
    const text = stepTexts[index] ?? 'plain empty cutting board';
    return `Panel ${index + 1}: ${text}`;
  });
  return [
    `${STYLE}.`,
    'One tall image split into a strict grid with straight, even white gutters about 16px wide. All 6 bottom panels have exactly the same size. Same kitchen, cookware and light in every part.',
    `TOP PART, full width, wide landscape 16:9, about the top 37% of the image: the finished dish "${title}" served casually in a simple bowl, made with ${ingredientNames.join(', ')}. Appetizing, close-up, 45-degree angle.`,
    // 손은 손가락 수나 칼 잡는 모양이 어색하게 나와, 사람 없이 재료와 도구만 그린다 (2026-12-05)
    `BOTTOM PART: exactly 6 equal landscape panels, 2 columns x 3 rows, read left to right then top to bottom. Each panel shows the result of ONE step for "${title}", filling the panel, plain uncluttered background, only the food with the pan, cutting board, bowl or a utensil resting on its own. Absolutely no hands or people in any panel:`,
    ...panels,
  ].join('\n');
}

// 시험(2026-12-01): 중간 품질 9초, 낮은 품질은 칸 모서리에 숫자가 찍혀 쓰지 않는다
// 받을 때는 PNG(압축 없음)로 받고, 자른 뒤 webp로 한 번만 압축한다. 요금은 크기와 품질로만 정해진다
export async function generateSheetImage(prompt: string): Promise<ImageResult> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) return { status: 'unavailable' };
  try {
    const res = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        prompt,
        size: '1024x1536',
        quality: 'medium',
        output_format: 'png',
        n: 1,
      }),
      // 보통 10초 안팎이지만 몰릴 때를 생각해 넉넉히 기다린다
      signal: AbortSignal.timeout(120_000),
    });
    if (!res.ok) {
      // 응답 본문에 요청 내용이 섞일 수 있어 상태만 남긴다
      console.error('레시피 그림 만들기 실패:', res.status);
      return { status: 'failed' };
    }
    const json = (await res.json()) as { data?: { b64_json?: string }[] };
    const b64 = json.data?.[0]?.b64_json;
    if (!b64) return { status: 'failed' };
    return {
      status: 'ok',
      mime: 'image/png',
      content: Buffer.from(b64, 'base64'),
    };
  } catch (error) {
    console.error('레시피 그림 만들기 실패:', (error as Error).name);
    return { status: 'failed' };
  }
}
