import {DemosPage} from './DemosPage';
import {DEMO_QUERY_PARAM, DEMOS} from './constants';

interface DemosRouteProps {
  searchParams: Promise<{[DEMO_QUERY_PARAM]?: string | string[]}>;
}

export default async function DemosRoute({searchParams}: DemosRouteProps) {
  const {[DEMO_QUERY_PARAM]: requestedSlug} = await searchParams;
  return (
    <DemosPage
      demos={DEMOS}
      requestedSlug={
        typeof requestedSlug === 'string' ? requestedSlug : undefined
      }
    />
  );
}
