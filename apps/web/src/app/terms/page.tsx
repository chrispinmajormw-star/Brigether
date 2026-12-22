import type { Metadata } from 'next';
import Link from 'next/link';
import { LegalPage, type Highlight } from '@/components/LegalPage';

export const metadata: Metadata = { title: 'Terms of Use · Brigether' };

const CONTACT = 'estemsolmw@yahoo.com';

const SHORT: Highlight[] = [
  { icon: 'user', title: 'Ages 13 and up', text: 'Under the age of majority? Ask a parent or guardian.' },
  { icon: 'users', title: 'Be respectful', text: 'No harassment, hate, spam or illegal content.' },
  { icon: 'record', title: 'Record only with consent', text: 'Recordings stay on the host\u2019s device.' },
  { icon: 'file', title: 'Your content stays yours', text: 'We only carry it to the people in your meeting.' },
];

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use" updated="21 December 2026" highlights={SHORT}>
      <p>
        These terms apply when you use Brigether, the video meeting service run by <strong>estemsol</strong>, on the web
        or in the Brigether app. By creating an account or joining a meeting, you agree to them. Please also read our{' '}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>1. Who can use Brigether</h2>
      <p>
        You must be at least 13 years old to use Brigether. If you are under the age of majority where you live, you
        should have permission from a parent or guardian.
      </p>

      <h2>2. Your account</h2>
      <ul>
        <li>Give accurate information and keep your password private.</li>
        <li>You are responsible for what happens under your account. Tell us at once if you think someone else has used it.</li>
        <li>You can delete your account at any time in Settings.</li>
      </ul>

      <h2>3. Hosting meetings</h2>
      <p>
        As a host you decide who is admitted, and you can mute or remove people. You are responsible for the people
        you invite and for using their email addresses only to invite them to your meetings.
      </p>
      <p>
        If you record a meeting, the recording is saved on your own device and everyone sees a REC sign. You are
        responsible for having the consent the law requires, and for keeping and sharing the recording lawfully.
      </p>

      <h2>4. Acceptable use</h2>
      <p>When you use Brigether, you must not:</p>
      <ul>
        <li>break the law, or help anyone else to do so;</li>
        <li>harass, threaten, bully or abuse other people, or share hateful, sexual or violent content;</li>
        <li>record or share a meeting without the consent required by law;</li>
        <li>send spam or unwanted invitations;</li>
        <li>share content you do not have the right to share;</li>
        <li>try to break into, overload, or interfere with Brigether or other people&rsquo;s accounts or meetings.</li>
      </ul>
      <p>We may suspend or remove accounts that break these rules.</p>

      <h2>5. Your content</h2>
      <p>
        You keep ownership of what you say and share in meetings. You give us only the permission needed to carry it
        to the other participants while the meeting is happening. We do not record meetings on our servers.
      </p>

      <h2>6. Availability</h2>
      <p>
        We work to keep Brigether reliable, but it is provided &ldquo;as is&rdquo; and may sometimes be slow,
        interrupted or changed. Call quality depends on your internet connection and device. We may update, pause or
        stop features at any time.
      </p>

      <h2>7. Liability</h2>
      <p>
        To the extent the law allows, estemsol is not liable for indirect or consequential losses, or for loss of data,
        business or profit arising from your use of Brigether. Nothing in these terms limits rights you have under
        consumer protection law that cannot be limited.
      </p>

      <h2>8. Changes to these terms</h2>
      <p>
        We may update these terms. We will change the date at the top of this page, and for important changes we will
        let you know in the app or by email. If you keep using Brigether after a change, the new terms apply.
      </p>

      <h2>9. Governing law</h2>
      <p>These terms are governed by the laws of Malawi.</p>

      <h2>10. Contact</h2>
      <p>estemsol &middot; <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
    </LegalPage>
  );
}
