import { DetailPage, detailTitle, type DetailProps } from "@/components/detail/detail-page";

export const generateMetadata = (props: DetailProps) => detailTitle("track", props);

export default function TrackDetailPage(props: DetailProps) {
  return <DetailPage type="track" {...props} />;
}
