import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("ZJ9a4DX3Iwu0rzpjxLaI");
 return children;
}
