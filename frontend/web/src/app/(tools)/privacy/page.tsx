import type { Metadata } from 'next';

import { LegalPage } from '@/components/layout/legal-page';

export const metadata: Metadata = { title: 'Privacy policy' };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="19 December 2026">
      <p>
        Konza has no accounts and no database. Your files stay on your device.
        This page lists the few places where information about you is used.
      </p>

      <h2>Your files and what you type</h2>
      <p>
        The tools work inside your browser. Your files, and what you type into a
        tool, are not sent to us, except when you ask for writing help, as the
        next part explains. They are held in your device&apos;s memory and are
        gone when you close the page. Files you download stay on your device
        until you delete them.
      </p>

      <h2>Writing help in the CV tool</h2>
      <p>
        Where the CV tool offers to fit your words to a job, this happens only
        when you press its button. Our server then passes the job advert and
        what you typed about your work, education, skills, languages and
        yourself to Anthropic, the company whose AI does the writing. For a
        letter, it also passes the job, the company and your draft. The boxes
        for your name, phone, email, address, references and the reader&apos;s
        name are not sent, so please do not type those details in other boxes.
        We do not save or log the text. Anthropic is outside Zambia and may keep
        the text for a limited time under its own policy. To limit how often the
        button is used, our server holds your internet (IP) address in its
        memory for about 10 minutes.
      </p>

      <h2>When you pay</h2>
      <ul>
        <li>
          You enter a mobile money number. Our server passes it to Lipila, the
          company that handles the payment, with the amount and a random
          reference.
        </li>
        <li>
          We do not write your number to a database, a file or a log. To stop
          people from sending many payment prompts, our server holds your number
          and your internet (IP) address in its memory for a short time, about
          10 minutes.
        </li>
        <li>
          When you use a payment, our server holds its random reference and the
          time in its memory for about a day, so that one payment is not used
          many times. It does not hold your number with it.
        </li>
        <li>
          Lipila and your mobile network keep their own record of the payment
          under their own policies. We can see payments made to us in our Lipila
          account, including the number, amount, time and reference. We use this
          to answer questions about payments, to make refunds and to keep the
          accounts that the law requires.
        </li>
        <li>
          We never see or ask for your mobile money PIN. Enter it only in the
          prompt from your network.
        </li>
      </ul>

      <h2>What is saved on your device</h2>
      <ul>
        <li>
          When you pay, your browser saves the payment reference so that you do
          not pay twice if the page closes. It is removed when you download, or
          when we learn that the payment failed. It does not contain your number
          or your files.
        </li>
        <li>
          When you make an invoice, quotation or receipt, your browser can
          remember the business name, address and TPIN you typed. Untick the box
          on that page if you do not want this, and they are removed when you
          make the next document. Phone numbers, customers, items and amounts
          are not saved.
        </li>
      </ul>
      <p>
        These stay in your browser and are not sent to us. You can remove them
        at any time by clearing this site&apos;s data. We use no cookies,
        adverts or tracking.
      </p>

      <h2>Technical records</h2>
      <p>
        The companies that host this site may keep short technical logs, such as
        IP addresses and the pages requested, to keep the service running and
        safe.
      </p>

      <h2>If you email us</h2>
      <p>
        We receive your email address and what you write. We use them only to
        help you. Please do not send us your PIN or private files.
      </p>

      <h2>Your rights</h2>
      <p>
        Under Zambia&apos;s Data Protection Act you can ask what information we
        have about you, and ask us to correct or delete it. Because we keep so
        little, this will normally be only emails and payment records. You can
        also complain to the Data Protection Commissioner.
      </p>

      <h2>Changes</h2>
      <p>
        If this policy changes, we will update this page and the date at the
        top.
      </p>
    </LegalPage>
  );
}
