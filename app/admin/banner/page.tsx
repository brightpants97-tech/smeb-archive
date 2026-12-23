import BannerEditor from './BannerEditor';

export const metadata = {
  title: '홈 상단 배너 관리 | 스맵 아카이브',
  robots: { index: false, follow: false },
};

export default function BannerAdmin() {
  return <BannerEditor />;
}
