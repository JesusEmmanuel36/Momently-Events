import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("0L9YdwgcmAvACRNNgtQ5");
 return children;
}
