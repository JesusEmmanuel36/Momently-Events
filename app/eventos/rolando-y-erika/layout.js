import {requireEventPublication} from '@/lib/events/require-publication';

export const dynamic = 'force-dynamic';

export default async function InvitationLayout({children}) {
 await requireEventPublication("YmJ1z9Fn0TVI7bZraq9e");
 return children;
}
