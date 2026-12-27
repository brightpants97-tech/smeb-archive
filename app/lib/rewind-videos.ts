export const VALID_YEARS = [2021, 2022, 2023, 2024, 2025, 2026];

export interface Video {
  id: string; title: string; thumbnail: string; largeThumbnail?: string;
  publishedAt: string; views: number;
  guestChannel?: string;
  manual?: boolean;
  link?: string;
}

export async function fetchYTVideos(year: number): Promise<Video[]> {
  try {
    const KEY = process.env.YOUTUBE_API_KEY!;
    const CH  = process.env.YOUTUBE_CHANNEL_ID!;
    const yearStr   = String(year);
    const afterISO  = `${year}-01-01T00:00:00Z`;
    const beforeISO = `${year}-12-31T23:59:59Z`;

    const chRes = await fetch(
      `https://www.googleapis.com/youtube/v3/channels?part=contentDetails&id=${CH}&key=${KEY}`,
      { next: { revalidate: 7200 } }
    );
    const chData = await chRes.json();
    const uploadPL = chData.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
    if (!uploadPL) return [];

    const allIds: string[] = [];
    let pageToken: string | undefined;
    let done = false;

    do {
      const p = new URLSearchParams({
        part: 'contentDetails', playlistId: uploadPL,
        maxResults: '50', key: KEY,
        ...(pageToken ? { pageToken } : {}),
      });
      const res  = await fetch(
        `https://www.googleapis.com/youtube/v3/playlistItems?${p}`,
        { next: { revalidate: 7200 } }
      );
      const data = await res.json();
      for (const item of data.items || []) {
        const vid = item.contentDetails?.videoId;
        const pub = item.contentDetails?.videoPublishedAt || '';
        if (!vid) continue;
        if (pub && pub < afterISO) { done = true; break; }
        if (pub >= afterISO && pub <= beforeISO) allIds.push(vid);
      }
      pageToken = done ? undefined : data.nextPageToken;
    } while (pageToken);

    const videos: Video[] = [];
    for (let i = 0; i < allIds.length; i += 50) {
      const ids = allIds.slice(i, i + 50).join(',');
      const res  = await fetch(
        `https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${ids}&key=${KEY}`,
        { next: { revalidate: 7200 } }
      );
      const data = await res.json();
      for (const item of data.items || []) {
        videos.push({
          id: item.id,
          title: item.snippet.title,
          thumbnail: item.snippet.thumbnails.high?.url || item.snippet.thumbnails.medium?.url || '',
          largeThumbnail: item.snippet.thumbnails.maxres?.url || item.snippet.thumbnails.standard?.url,
          publishedAt: item.snippet.publishedAt,
          views: parseInt(item.statistics?.viewCount || '0'),
        });
      }
    }
    return videos.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
  } catch (e) {
    console.error(`rewind YT ${year} error:`, e);
    return [];
  }
}
