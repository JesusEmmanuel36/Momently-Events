import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("2bRA1Lr44CGdQgO4xl7p");
 return children;
}
