import { DetailPage, type DetailProps } from "@/components/detail/detail-page";

export default function ArtistDetailPage(props: DetailProps) {
  return <DetailPage type="artist" {...props} />;
}
