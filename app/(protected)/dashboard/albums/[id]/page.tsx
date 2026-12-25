import { DetailPage, type DetailProps } from "@/components/detail/detail-page";

export default function AlbumDetailPage(props: DetailProps) {
  return <DetailPage type="album" {...props} />;
}
