import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("GZL5Hd14Kvu32nHsxZ4x");
 return children;
}
