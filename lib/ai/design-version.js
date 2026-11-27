import {ConflictError} from '../errors.js';
// Bump when the generated design gains fields that an older strict client rejects.
export const DESIGN_CLIENT_VERSION='2026-11-25-envelope-content';
export function assertDesignClientVersion(request){if(request.headers.get('x-momently-design-version')!==DESIGN_CLIENT_VERSION)throw new ConflictError('El creador abierto usa una versión anterior. Conserva tu borrador y recarga esta página para actualizarlo antes de generar. No se inició ninguna generación.');}
