import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("GTcsg0m7sHZ5ZwJF8mud");
 return children;
}
