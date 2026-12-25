import { NeedsJavaScript } from "@/components/ui/empty-bands";
import "./detail.css";

/** Stands where the name, the picture and the band will come. */
export function DetailLoading() {
  return (
    <div className="bleed detail detail-loading">
      <div role="status" aria-label="Loading" aria-busy="true">
        <div className="detail-head">
          <div className="detail-name"><span /></div>
          <div className="detail-picture"><span /></div>
          <div className="detail-actions" />
          <div className="detail-tabs" />
        </div>
        <div className="detail-band"><span /></div>
      </div>
      <NeedsJavaScript />
    </div>
  );
}
