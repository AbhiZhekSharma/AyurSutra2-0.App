import { Prisma } from '@prisma/client';

// Only the inbox adapter is enabled. External adapters get an opaque delivery key
// and a generic preview. Contact details must be resolved after channel consent.
type ExternalChannel = 'EMAIL' | 'SMS' | 'PUSH';
export interface ExternalReminderAdapter {
  channel: ExternalChannel;
  send(request: { deliveryKey:string; recipientId:string; preview:string }): Promise<{providerReceipt:string}>;
}
export function localPreview(channel:ExternalChannel, language:string) {
  return { channel, status:'PREVIEW_ONLY' as const, preview:language==='hi'?'आपके आयुरसूत्र पोर्टल में एक संदेश है।':'You have a message in your AyurSutra portal.' };
}
export function deliverInApp(tx:Prisma.TransactionClient, job:{id:string;userId:string}, availableAt:Date) {
  return tx.notification.upsert({where:{reminderId:job.id},create:{userId:job.userId,kind:'CARE_REMINDER',reminderId:job.id,availableAt},update:{}});
}
