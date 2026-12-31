import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("tdnKcIhwt2Fjf4BvaW8a");
 return children;
}
