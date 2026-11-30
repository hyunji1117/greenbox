// app/api/me/route.ts
// 로그인 사용자 프로필 (설정 화면, 앱 안의 내 이름 표시용)
// 탭과 상관없이 앱 전체에서 쓰므로 클라이언트에서 불러온다. 냉장고 첫 화면은 서버에서 함께 조회한다.
// DELETE: 계정 삭제 (앱의 마이 > 계정, 웹의 /account/delete). 되돌릴 수 없어 확인 문구를 함께 받는다

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auth, signOut } from '@/auth';
import { DELETE_CONFIRM_TEXT } from '@/app/lib/account/confirm';
import { deleteAccount } from '@/app/lib/account/deleteAccount';
import { getMyProfile } from '@/app/lib/user/profile';

export async function GET() {
  const session = await auth();
  if (!session?.registered) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }

  const profile = await getMyProfile(session.user.id);
  if (!profile) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json(profile, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}

const DeleteAccountSchema = z.object({
  confirm: z.literal(DELETE_CONFIRM_TEXT),
});

// 방침에 아직 동의하지 않았거나 예전 앱 버전이어도 지울 수 있어야 해서 로그인만 확인한다
export async function DELETE(request: Request) {
  const session = await auth();
  if (!session?.registered) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const body = DeleteAccountSchema.safeParse(
    await request.json().catch(() => null),
  );
  if (!body.success) {
    return NextResponse.json({ error: 'confirm_required' }, { status: 400 });
  }

  const result = await deleteAccount(session.user.id);
  console.info('[account-delete]', JSON.stringify(result));
  // 로그인 쿠키를 지운다. 지운 사용자를 가리키는 쿠키가 남으면 다음 요청이 없는 사용자로 들어온다
  await signOut({ redirect: false });
  return NextResponse.json(
    { deleted: true },
    { headers: { 'Cache-Control': 'private, no-store' } },
  );
}
