import { featureCases, tokenCases } from '@/lib/checks.mjs';
import { testDescriptions } from '@/lib/test-descriptions.mjs';

export async function GET() {
  return Response.json({ featureCases, tokenCases, testDescriptions });
}
