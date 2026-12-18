import { VALID_YEARS } from '@/app/lib/rewind-videos';
import CategoryEditor from './CategoryEditor';

export const metadata = {
  title: '업로드 캘린더 카테고리 관리',
  robots: { index: false, follow: false },
};

export default function RewindAdmin() {
  return <CategoryEditor years={[...VALID_YEARS].reverse()} />;
}
