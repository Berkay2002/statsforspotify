import { DetailPage, detailTitle, type DetailProps } from "@/components/detail/detail-page";

export const generateMetadata = (props: DetailProps) => detailTitle("artist", props);

export default function ArtistDetailPage(props: DetailProps) {
  return <DetailPage type="artist" {...props} />;
}
