import type { Metadata } from "next";
import { LegalPage, LegalPart } from "@/components/legal-page";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: `Terms | ${APP_NAME}`,
  description: `What you agree to when you connect Spotify to ${APP_NAME}, what the app promises and what it does not.`,
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms" updated="25 December 2026" numbered
      short={[
        "The app reads your Spotify lists and remembers them for you.",
        "It is an independent project, not Spotify’s. It may be wrong, or be down.",
        "Behave decently, and don’t try to get at other people’s data.",
      ]}
    >
      <LegalPart id="agreeing" title="Agreeing">
        <p>By connecting your Spotify account you agree to these terms and to the <a href="/privacy">privacy policy</a>. If you don’t agree, don’t connect.</p>
      </LegalPart>
      <LegalPart id="does" title="What the app does">
        <p>It shows your top artists, songs and albums as Spotify ranks them, saves copies of the lists, and shows how they change. Friends can see your lists if you allow it. With Spotify Premium you can play songs.</p>
      </LegalPart>
      <LegalPart id="account" title="Your Spotify account">
        <p>You need one, and Spotify’s own terms apply to it. Spotify can limit which accounts may use the app.</p>
      </LegalPart>
      <LegalPart id="friends" title="Friends">
        <p>You ask, the other person accepts. You choose who sees your lists, and can remove a friend at any time.</p>
      </LegalPart>
      <LegalPart id="not" title="What you may not do">
        <ul>
          <li>Use the app for anything illegal, try to reach other people’s data, or disturb the service.</li>
          <li>Modify, or make derivative works from, the Spotify Platform, Spotify’s service or Spotify’s content.</li>
          <li>Decompile, reverse engineer, disassemble or otherwise reduce them to source code or another human-perceivable form, as far as the law allows this prohibition.</li>
        </ul>
      </LegalPart>
      <LegalPart id="owns" title="Who owns what">
        <p>The app’s code is open source under the <a href="https://github.com/Berkay2002/statsforspotify/blob/main/LICENSE">MIT licence</a>. Music, covers, names and pictures belong to their owners and come from Spotify. Spotify is a trademark of Spotify AB.</p>
      </LegalPart>
      <LegalPart id="guarantees" title="No guarantees">
        <p>The app is provided as it is. We don’t promise that it is always up, free of errors or right.</p>
        <p>We make no warranties or representations on behalf of Spotify, and disclaim all implied warranties for the Spotify Platform, Spotify’s service and Spotify’s content, including merchantability, fitness for a particular purpose and non-infringement.</p>
      </LegalPart>
      <LegalPart id="responsibility" title="Responsibility">
        <p>We are responsible for this app. Spotify and other third parties are not liable for it. As far as the law allows, we are not liable for indirect losses from using it, or not being able to. Your rights as a consumer are not affected.</p>
      </LegalPart>
      <LegalPart id="spotify" title="Spotify’s rights in this agreement">
        <p>Spotify is a third party beneficiary of these terms and may enforce them directly.</p>
      </LegalPart>
      <LegalPart id="ending" title="Ending it">
        <p>You can delete your account <a href="/profile">in your settings</a> whenever you like. We can close accounts that break these terms.</p>
      </LegalPart>
      <LegalPart id="changes" title="Changes">
        <p>If we change the terms, the new date is shown here. For important changes, we tell you in the app first.</p>
      </LegalPart>
      <LegalPart id="contact" title="Contact">
        <p><a href="https://github.com/Berkay2002/statsforspotify/issues">Open an issue on GitHub</a>. Don’t write private details there; it is public.</p>
      </LegalPart>
    </LegalPage>
  );
}
