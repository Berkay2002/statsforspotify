import { DetailPage, detailTitle, type DetailProps } from "@/components/detail/detail-page";

export const generateMetadata = (props: DetailProps) => detailTitle("album", props);

export default function AlbumDetailPage(props: DetailProps) {
  return <DetailPage type="album" {...props} />;
}
