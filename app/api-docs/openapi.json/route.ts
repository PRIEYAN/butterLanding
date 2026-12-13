import { openApi } from '../../../lib/api-docs';

export const dynamic = 'force-static';

export function GET() {
  return Response.json(openApi);
}
