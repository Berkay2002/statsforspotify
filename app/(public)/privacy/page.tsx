import type { Metadata } from "next";
import { LegalPage, LegalPart } from "@/components/legal-page";
import { StatisticsChoice } from "@/components/ui/cookies";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: `Privacy policy, ${APP_NAME}`,
  description: `What ${APP_NAME} reads from Spotify, what it saves, who can see your lists, and how you delete everything.`,
};

const permissions = [
  { why: "Your top artists and songs", names: "user-top-read" },
  { why: "Which artists you follow, and following or unfollowing one when you press the button", names: "user-follow-read, user-follow-modify" },
  { why: "What your Spotify plays and on which device, and sending it play, pause, next and the like when you press", names: "user-read-playback-state, user-modify-playback-state" },
  { why: "Your email address, to recognise your account", names: "user-read-email" },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy policy" updated="26 December 2026"
      short={[
        `${APP_NAME} reads your top artists and songs from Spotify, and saves a copy so you can see how they change.`,
        "You decide who sees your lists: everyone, only friends, or nobody.",
        "You can export your lists and delete everything yourself, at any time.",
        "We don’t sell anything about you and show no adverts.",
      ]}
    >
      <LegalPart id="collect" title="What we collect">
        <p>When you connect your Spotify account to {APP_NAME} we receive and save:</p>
        <ul>
          <li>Your Spotify user ID, your name and picture there, and the email address if Spotify sends it.</li>
          <li>Your top artists, songs and albums for three periods, with the date we read them. That happens when you open the app, and once every morning for as long as Spotify is connected. We may also keep totals per artist that are counted from these lists.</li>
          <li>A key from Spotify that lets the app do what you allowed.</li>
          <li>What you do here: your friends in this app and who may see your lists.</li>
        </ul>
        <p>If you choose the file with your listening history that Spotify can send you, your browser counts your earlier top lists from it. Only those lists and their dates are sent to us and saved. The file itself, with every time you played something and where, never leaves your device.</p>
        <p>While the app is open, we ask Spotify what you are playing and on which device, and show it here. Play, pause, next and the other buttons are sent to your Spotify only when you press them. We save none of this.</p>
      </LegalPart>
      <LegalPart id="use" title="What we use it for">
        <p>To show you your lists and how they have moved. To show them to the people you choose. To show what your Spotify plays, and steer it when you press. Nothing else. Our collection and use of your data follow this policy.</p>
      </LegalPart>
      <LegalPart id="permissions" title="What we ask Spotify for">
        <dl>{permissions.map(({ why, names }) => <div key={names}><dt>{why}</dt><dd translate="no">{names}</dd></div>)}</dl>
        <p>We don’t read your playlists or saved songs, and never post anything.</p>
      </LegalPart>
      <LegalPart id="who" title="Who sees your lists">
        <p>You choose <a href="/profile">in your settings</a>:</p>
        <dl>
          <div><dt>Everyone</dt><dd>Everyone who is signed in here sees your lists, older ones too.</dd></div>
          <div><dt>Only friends</dt><dd>Your friends here see your lists, older ones too. You are friends when one has asked and the other has said yes. New accounts start here.</dd></div>
          <div><dt>Only me</dt><dd>Nobody but you.</dd></div>
        </dl>
        <p>Whatever you choose, other people can find you by your name here and see your picture.</p>
      </LegalPart>
      <LegalPart id="help" title="Who helps us">
        <p>Supabase stores the data and handles sign-in. Vercel runs the site. Spotify provides the lists and the pictures. GitHub keeps an encrypted copy of the data for five days when we make one before larger changes. They handle data only to provide the service. We don’t sell your data or pass it on for advertising.</p>
      </LegalPart>
      <LegalPart id="browser" title="Cookies and your browser">
        <dl>
          <div><dt>Needed</dt><dd>The cookies that keep you signed in (Supabase), and one that holds Spotify’s key for its first hour.</dd></div>
          <div><dt>Your choices</dt><dd>Light or dark mode, whether you see what’s playing, whether you have closed a message, and whether we may measure your visits.</dd></div>
        </dl>
        <p>No advertising cookies. You can clear everything in your browser’s settings.</p>
        <div>
          <h3 id="statistics" className="font-semibold">Measure my visits</h3>
          <p>Off unless you turn it on. Then Vercel Analytics and Speed Insights tell us how the site is used and how fast it is.</p>
          <StatisticsChoice labelledBy="statistics" />
        </div>
      </LegalPart>
      <LegalPart id="keep" title="How long we keep it">
        <p>Your saved lists stay for as long as you use the app, because the history is the point. You end it yourself <a href="/profile">in your settings</a>:</p>
        <dl>
          <div><dt>Deleting your saved lists</dt><dd>All lists go. Spotify stays connected, so new ones are saved.</dd></div>
          <div><dt>Taking out the lists from your file</dt><dd>Only the lists from Spotify’s file go.</dd></div>
          <div><dt>Disconnecting Spotify</dt><dd>Our key and all lists go. Your profile and your friends here stay.</dd></div>
          <div><dt>Deleting your account</dt><dd>Everything goes.</dd></div>
        </dl>
        <p>All of this happens at once, or within five days at the latest. If you remove the app on Spotify’s side instead, tell us or delete your account here as well, because Spotify doesn’t tell us.</p>
      </LegalPart>
      <LegalPart id="rights" title="Your rights">
        <p>You can see, correct, export, limit and delete your data, object to how it is used, and withdraw your consent, under the EU’s data protection regulation (GDPR). Most of it is in your settings. You can also complain to the data protection authority in your country.</p>
      </LegalPart>
      <LegalPart id="disconnect" title="How to disconnect">
        <p>1. Open <a href="/profile">your settings</a> and press “Disconnect”.</p>
        <p>2. To remove the app on Spotify’s side too, open <a href="https://www.spotify.com/account/apps/">spotify.com/account/apps</a> and press “Remove access”.</p>
      </LegalPart>
      <LegalPart id="contact" title="Contact">
        <p>Questions about your data: <a href="https://github.com/Berkay2002/statsforspotify/issues">open an issue on GitHub</a>. Don’t write private details there; it is public.</p>
      </LegalPart>
    </LegalPage>
  );
}
