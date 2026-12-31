import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("nr7GoRpfUnQlmvu6sp4U");
 return children;
}
