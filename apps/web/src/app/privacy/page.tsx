import type { Metadata } from 'next';
import { LegalPage, type Highlight } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Privacy Policy · Brigether' };

const CONTACT = 'estemsolmw@yahoo.com';

const SHORT: Highlight[] = [
  { icon: 'ban', title: 'We never sell your data', text: 'No advertising, no tracking cookies.' },
  { icon: 'record', title: 'No recordings on our servers', text: 'Chat is not saved after a meeting ends.' },
  { icon: 'lock', title: 'Your notes are private', text: 'Only you can see the notes you write.' },
  { icon: 'trash', title: 'Delete everything any time', text: 'In Settings, Account and data.' },
];

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="22 December 2026" highlights={SHORT}>
      <p>
        Brigether is a video meeting service run by <strong>estemsol</strong> (&ldquo;we&rdquo;, &ldquo;us&rdquo;).
        This policy explains what information we collect when you use Brigether on the web or in the Brigether app,
        how we use it, and the choices you have. If you have any question, write to{' '}
        <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.
      </p>

      <h2>1. Information we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your name, email address and password. We store your password only as a secure one-way hash; we can never see it.</li>
        <li><strong>Meetings you create:</strong> the meeting name, code, scheduled time, time zone, and the email addresses of people you invite.</li>
        <li><strong>Invitation answers:</strong> whether you said you are going to a meeting you were invited to. The host and other invitees see how many people are going.</li>
        <li><strong>Your meeting notes:</strong> notes you write in a meeting are private to you and saved with your account. Guests&rsquo; notes stay in their own browser.</li>
        <li><strong>Guest name:</strong> if you join without an account, the display name you type is shared with the people in that meeting.</li>
        <li><strong>Technical information:</strong> your IP address, browser and device type are processed by our service providers to deliver the service and keep it secure.</li>
        <li><strong>On your device:</strong> we keep your sign-in token and your settings (such as low-data mode and sounds) in your browser&rsquo;s local storage. We do not use advertising or tracking cookies.</li>
      </ul>

      <h2>2. Your calls, video and chat</h2>
      <p>
        Your camera, microphone, screen sharing and chat messages travel live between participants through our
        meeting server. They are encrypted in transit between your device and the server, but they are not
        end-to-end encrypted. <strong>Brigether does not record meetings on its servers, and chat messages are not
        saved after a meeting ends.</strong> For the host&rsquo;s meeting summary we keep an attendance register (the
        display name each person used and when they joined and left), poll totals (not who chose what), Q&amp;A
        questions as asked (anonymous ones stay anonymous) and the meeting agenda. Only the host can see the summary. A host may choose to record a meeting
        on their own computer: everyone in the meeting sees a red <strong>REC</strong> sign while this happens, and the
        recording stays on the host&rsquo;s device. Other participants could also record with their own tools, so only
        share what you are comfortable sharing.
      </p>

      <h2>3. Live captions</h2>
      <p>
        If the host turns on captions, your browser turns your own speech into text while your microphone is on, and
        that text is shown to everyone in the meeting. Brigether does not save captions. The transcription is done by
        your browser&rsquo;s built-in speech service; in Chrome and Edge this sends your speech to Google or Microsoft
        to be transcribed. If you do not want this, keep your microphone off or use a browser without captions.
      </p>

      <h2>4. Camera and microphone</h2>
      <p>
        Brigether asks for camera and microphone access only so you can take part in meetings. Both start switched off,
        and you choose when to turn them on. You can withdraw access at any time in your browser or phone settings.
      </p>

      <h2>5. How we use your information</h2>
      <ul>
        <li>To create and run your account and meetings, including letting the host admit, mute or remove people.</li>
        <li>To send meeting invitations and reminders to the people you invite, and service messages to you.</li>
        <li>To keep Brigether secure, prevent abuse, and fix problems.</li>
      </ul>
      <p>We do not sell your information and we do not use it for advertising.</p>

      <h2>6. Service providers</h2>
      <p>We use trusted providers to run Brigether. They process data only on our instructions:</p>
      <ul>
        <li><strong>Supabase</strong>: database for accounts and meetings (hosted in the European Union).</li>
        <li><strong>Render</strong>: runs our application server (European Union).</li>
        <li><strong>LiveKit Cloud</strong>: carries live audio, video and chat during meetings, using the server nearest to participants.</li>
        <li><strong>Cloudflare</strong>: issues secure meeting access tokens.</li>
        <li><strong>GitHub Pages</strong>: hosts the Brigether website.</li>
        <li><strong>Resend</strong>: sends invitation and reminder emails.</li>
        <li><strong>Sentry</strong>: receives technical error reports (what went wrong and on which page, browser and device type) so we can fix problems. Reports do not include your messages, audio, video or notes.</li>
        <li><strong>GitHub Actions</strong>: makes weekly encrypted backups of the database.</li>
      </ul>
      <p>Because these providers operate outside Malawi, your information may be transferred to and processed in other countries.</p>

      <h2>7. How long we keep it</h2>
      <p>
        We keep your account and meetings until you delete them. When you delete your account, we immediately delete
        your profile, the meetings you created and invitations sent to your email address. Copies may remain in encrypted
        backups for up to 90 days before they are deleted.
      </p>

      <h2>8. Your choices and rights</h2>
      <ul>
        <li><strong>Change your name</strong> in Settings at any time.</li>
        <li><strong>Delete your meetings</strong> or <strong>delete your account</strong> in Settings &rarr; Account and data.</li>
        <li>Ask us for a copy of your information, or to correct or delete it, by writing to <a href={`mailto:${CONTACT}`}>{CONTACT}</a>.</li>
      </ul>
      <p>We will respond in line with applicable data protection law, including Malawi&rsquo;s Data Protection Act, 2024.</p>

      <h2>9. Children</h2>
      <p>
        Brigether is not intended for children under 13, and we do not knowingly collect their information. If you
        believe a child under 13 has created an account, contact us and we will delete it.
      </p>

      <h2>10. Security</h2>
      <p>
        We use encrypted connections, hashed passwords and access controls to protect your information. No online
        service can be completely secure, so please use a strong password that you do not use elsewhere.
      </p>

      <h2>11. Changes to this policy</h2>
      <p>
        If we change this policy, we will update the date at the top of this page. For important changes we will
        let you know in the app or by email.
      </p>

      <h2>12. Contact</h2>
      <p>estemsol &middot; <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </LegalPage>
  );
}
