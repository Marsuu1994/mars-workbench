import type {Metadata} from 'next';
import {getTranslations} from 'next-intl/server';
import {
  countDumpEntriesAction,
  fetchDumpEntriesAction,
} from '@/actions/dumpActions';
import {getTodayDate} from '@/utils/dateUtils';
import {toDumpPageProps} from '@/utils/dump';
import {buildAppleWebApp, DUMP_MANIFEST_PATH} from '@/utils/webApp';
import {DumpPage} from '@/components/domain/dump/DumpPage';

/** Added to the home screen from here, the app gets its own Dump icon. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('Dump');

  return {
    manifest: DUMP_MANIFEST_PATH,
    appleWebApp: buildAppleWebApp(t('title')),
  };
}

export default async function KanbanDumpPage() {
  // Dump is plan-independent — no ensureSynced
  const [feed, totalCount] = await Promise.all([
    fetchDumpEntriesAction({}),
    countDumpEntriesAction(),
  ]);

  return <DumpPage {...toDumpPageProps(feed, totalCount, getTodayDate())} />;
}
