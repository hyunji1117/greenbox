// app/api/fridges/[id]/notes/notify.ts
// 알림장 알림: 새 글과 새 댓글을 쓴 사람을 뺀 가족에게 알린다 (알림을 끈 사람 빼고, 같은 냉장고에서 5분 안에는 한 번만)
// 알림이 실패해도 글과 댓글은 남았으므로 오류는 기록만 한다

import { getNamesForNotice } from '@/app/lib/fridges/sharing';
import { claimNoteRecipients } from '@/app/lib/notes/store';
import { sendPushToUsers } from '@/app/lib/push/sendToUsers';

export async function notifyBoard(
  fridgeId: string,
  userId: string,
  body: (userName: string) => string,
): Promise<void> {
  try {
    const recipients = await claimNoteRecipients(fridgeId, userId);
    if (recipients.length === 0) return;
    const { fridgeName, userName } = await getNamesForNotice(fridgeId, userId);
    await sendPushToUsers(recipients, {
      title: `${fridgeName} 알림장`,
      body: body(userName),
      url: '/?tab=fridge',
    });
  } catch (error) {
    console.error('[notes] 알림 실패', error);
  }
}
