// app/lib/speech/addCommand.ts
// 말로 넣을 때 이름만 말하지 않고 "당근 추가해줘"처럼 부탁하는 말까지 하게 된다. 이름만 남긴다 (2026-12-29 테스트)

// "냉장고에 당근 넣어 줘"의 앞부분
const PLACE =
  /^(?:우리\s*)?(?:김치\s*냉장고|냉장고|냉장실|냉동실|냉동고|실온|상온|장바구니|(?:장\s*볼\s*|장보기\s*)?(?:리스트|목록)|여기)에(?:다가?)?\s+/u;

// "추가해 줘", "넣어 주세요", "담을래", "사야 돼"처럼 끝에 붙는 부탁하는 말
const REQUEST =
  /\s*(?:(?:추가|등록|입력|저장)(?:\s*(?:해|하|할|시켜|좀|부탁).*)?|(?:넣|담)(?:어|아|을|자).*|(?<=\s)(?:적어|사야|부탁).*|(?<=\s)(?:줘|주세요))$/u;

const hasFinalConsonant = (char: string) =>
  (char.charCodeAt(0) - 0xac00) % 28 > 0;

// "당근을" → "당근", "오이를" → "오이". 받침에 맞는 조사일 때만 뗀다
export function dropObjectParticle(name: string): string {
  const last = name.at(-1);
  const before = name.at(-2);
  if (!before || !/[가-힣]/u.test(before)) return name;
  const isParticle = hasFinalConsonant(before) ? last === '을' : last === '를';
  return isParticle ? name.slice(0, -1) : name;
}

export function stripAddCommand(spoken: string): string {
  const heard = spoken.trim();
  const asked = heard.replace(REQUEST, '');
  // 부탁하는 말이 없으면 이름만 말한 것이라 그대로 둔다
  if (asked === heard) return heard;
  const name = dropObjectParticle(
    asked
      .replace(PLACE, '')
      .replace(/\s+(?:좀|더|좀\s*더)$/u, '')
      .trim(),
  );
  // 이름 없이 "추가해줘"만 말했으면 들은 그대로 보여 주고 다시 묻는다
  return name || heard;
}
