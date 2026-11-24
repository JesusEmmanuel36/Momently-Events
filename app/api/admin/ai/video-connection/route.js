import {requireAdmin} from '@/lib/auth/session';
import {assertSameOrigin} from '@/lib/security/same-origin';
import {apiError} from '@/lib/errors';
import {falVideoSettings,checkFalVideoConnection} from '@/lib/ai/fal-video';
export const runtime='nodejs';export const dynamic='force-dynamic';export const maxDuration=30;
const headers={'Cache-Control':'no-store'};
export async function GET(){try{await requireAdmin();return Response.json(falVideoSettings(),{headers})}catch(error){return apiError(error)}}
export async function POST(request){try{assertSameOrigin(request);await requireAdmin();return Response.json(await checkFalVideoConnection(),{headers})}catch(error){return apiError(error)}}
