import { featureCases, tokenCases, defaultOffCases, t2iFeatureCases } from '@/lib/checks.mjs';
import { testDescriptions } from '@/lib/test-descriptions.mjs';
import protocols from '@/config/protocols';

const textFeatureCases = featureCases.filter(([id]) => !id.startsWith('t2i_'));

export async function GET() {
  return Response.json({
    featureCases,
    textFeatureCases,
    t2iFeatureCases,
    tokenCases,
    testDescriptions,
    defaultOffCases: [...defaultOffCases],
  });
}
