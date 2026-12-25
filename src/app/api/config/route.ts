import { featureCases, tokenCases, defaultOffCases, t2iFeatureCases, videoFeatureCases } from '@/lib/checks/index.mjs';
import { testDescriptions } from '@/lib/test-descriptions.mjs';

const textFeatureCases = (featureCases as Array<[string, string]>).filter(([id]) => !id.startsWith('t2i_') && !id.startsWith('video_'));

export async function GET() {
  return Response.json({
    featureCases,
    textFeatureCases,
    t2iFeatureCases,
    videoFeatureCases,
    tokenCases,
    testDescriptions,
    defaultOffCases: [...defaultOffCases],
  });
}
