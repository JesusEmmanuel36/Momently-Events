import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("DGmM0IFaC1WHOV4pt3VI");
 return children;
}
