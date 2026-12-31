import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("Ke16ichivF6VxVkD4Tjg");
 return children;
}
