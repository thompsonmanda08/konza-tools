import type { Metadata } from 'next';
import Link from 'next/link';

import { LegalPage } from '@/components/layout/legal-page';

export const metadata: Metadata = { title: 'Terms of use' };

export default function TermsPage() {
  return (
    <LegalPage title="Terms of use" updated="23 December 2026">
      <p>
        These terms apply when you use Konza. If you do not agree with them,
        please do not use it.
      </p>

      <h2>What Konza does</h2>
      <p>
        Konza is a set of small tools for files and documents. They work in your
        browser, with no account. Nothing is saved for you: download your result
        before you close the page, because we cannot get it back.
      </p>

      <h2>Paying</h2>
      <ul>
        <li>
          Where a tool is paid for, you see the price in kwacha before you pay.
          You pay for one use: one result, or the set of results made together.
        </li>
        <li>
          Use your payment within 24 hours. After that it cannot be used, and
          you have to pay again.
        </li>
        <li>
          You pay with mobile money through Lipila, and approve the payment with
          your PIN. Use only a number that is yours or that you have permission
          to use. Your network may charge its own fees.
        </li>
        <li>
          Check the result details on the page before you pay. After paying you
          can download the result as often as you like until you leave the page
          or make a new one.
        </li>
        <li>
          If the page closes before you download, open Konza in the same browser
          on the same device and make the result again within the 24 hours. Your
          payment still counts, unless you have cleared the browser&apos;s data.
        </li>
      </ul>

      <h2>Payments are final</h2>
      <p>
        We do not give refunds, also not for a payment that was not used within
        24 hours. Check the result details on the page before you pay. If a
        payment went through but you cannot download, email us with the payment
        reference and we will help you get your result. Nothing here removes
        rights you have by law.
      </p>

      <h2>Your files</h2>
      <p>
        Your files stay yours. Use only files that you have the right to use,
        and do not use Konza to forge documents, deceive people or break the
        law. Do not try to damage the service or send payment prompts to other
        people.
      </p>

      <h2>No guarantee</h2>
      <p>
        Keep your original files and check every result before you rely on it.
        We work to keep the tools correct and available, but we cannot promise
        that they will always work or suit every purpose. As far as the law
        allows, our responsibility for a loss is limited to the amount you paid
        for that use.
      </p>

      <h2>Writing help</h2>
      <p>
        Where the CV tool offers writing help, the text comes from AI and can be
        wrong. Read it and correct it before you use it. You are responsible for
        what your CV or letter says.
      </p>

      <h2>Invoices and tax</h2>
      <p>
        Invoices, quotations and receipts made with Konza are not tax invoices.
        If the law requires your business to use the Zambia Revenue
        Authority&apos;s Smart Invoice, you must still use it. You are
        responsible for what you write on a document.
      </p>

      <h2>Privacy</h2>
      <p>
        The{' '}
        <Link className="underline" href="/privacy">
          privacy policy
        </Link>{' '}
        explains what happens to your information.
      </p>

      <h2>Changes and law</h2>
      <p>
        We may change these terms. The version on this page when you pay is the
        one that applies. The laws of Zambia apply.
      </p>
    </LegalPage>
  );
}
