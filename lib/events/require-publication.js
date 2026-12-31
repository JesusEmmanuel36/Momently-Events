import 'server-only';
import {cache} from 'react';
import {notFound} from 'next/navigation';
import {getAdminDb} from '../firebase/admin.js';

// Legacy invitation pages must honor the same publication state as AI invitations.
// Request-scoped memoization avoids duplicate reads; no cross-request stale cache.
export const requireEventPublication = cache(async function requireEventPublication(eventId) {
 const db = getAdminDb();
 const [event] = await db.getAll(db.collection('events').doc(eventId), {fieldMask: ['status']});
 if (!event.exists || event.data().status !== 'published') notFound();
});
