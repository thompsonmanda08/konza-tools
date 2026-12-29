import { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import InvoicePage from '@/app/(tools)/invoice/page';
import { formatDate } from '@/lib/dates';
import { downloadBlob } from '@/lib/files';
import { wrap } from '@/lib/pdf-text';
import {
  checkInvoice,
  formatMoney,
  type InvoiceForm,
  lineAmount,
} from '@/tools/invoice/check-invoice';
import { drawInvoice } from '@/tools/invoice/draw-invoice';

vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));

const form: InvoiceForm = {
  kind: 'invoice',
  business: {
    name: 'Mwansa Hardware',
    phone: '0971234567',
    address: 'Plot 5, Kitwe',
    tpin: '1234567890',
  },
  customer: 'Banda Builders',
  customerDetails: '',
  number: '001',
  date: '2026-12-18',
  until: '2026-12-31',
  items: [{ description: 'Cement', quantity: '2', price: '185.50' }],
  note: 'Pay to 0971234567',
};

afterEach(() => localStorage.clear());

describe('money', () => {
  it.each([
    ['2', '185.50', 'K371.00'],
    ['1', '0', 'K0.00'],
    ['0.5', '0.05', 'K0.03'],
    ['3', '0.1', 'K0.30'],
    ['1.255', '100', 'K125.50'],
    ['10', '1,500', 'K15,000.00'],
    ['1', 'K 1,234,567.89', 'K1,234,567.89'],
  ])('%s at %s is %s', (quantity, price, amount) => {
    expect(formatMoney(lineAmount({ description: '', quantity, price })!)).toBe(
      amount,
    );
  });

  it.each([
    ['', '5'],
    ['0', '5'],
    ['-1', '5'],
    ['1', ''],
    ['1', '1.555'],
    ['1', '1,50'],
    ['1', 'five'],
    ['1', '12345678'],
  ])('refuses %s at "%s"', (quantity, price) => {
    expect(lineAmount({ description: '', quantity, price })).toBeNull();
  });
});

it('writes dates the same in every time zone', () => {
  expect(formatDate('2026-12-01')).toBe('1 December 2026');
});

describe('checkInvoice', () => {
  it('adds the items up', () => {
    const items = [...form.items, { ...form.items[0], quantity: '1' }];

    expect(formatMoney(checkInvoice({ ...form, items }).total)).toBe('K556.50');
  });

  it('says which item is wrong', () => {
    const items = [...form.items, { ...form.items[0], price: 'x' }];

    expect(() => checkInvoice({ ...form, items })).toThrow('Item 2');
  });

  it('refuses a due date before the date, but a receipt has none', () => {
    const late = { ...form, until: '2026-12-01' };

    expect(() => checkInvoice(late)).toThrow('Due date is before');
    expect(checkInvoice({ ...late, kind: 'receipt' }).until).toBe('');
  });

  it('refuses a total that does not fit', () => {
    const items = [{ description: 'x', quantity: '9999', price: '9999999' }];

    expect(() => checkInvoice({ ...form, items })).toThrow('too large');
  });
});

it('wrap breaks lines, long words and paragraphs', () => {
  const lines = (text: string) => wrap(text, 5, (part) => part.length);

  expect(lines('ab cd ef')).toEqual(['ab cd', 'ef']);
  expect(lines('a bcdefgh i')).toEqual(['a', 'bcdef', 'gh i']);
  expect(lines('ab\n\ncd')).toEqual(['ab', '', 'cd']);
});

describe('drawInvoice', () => {
  async function draw(change: Partial<InvoiceForm> = {}) {
    const drawText = vi.spyOn(PDFPage.prototype, 'drawText');
    const { blob, pages } = await drawInvoice(
      checkInvoice({ ...form, ...change }),
    );
    const { length } = (
      await PDFDocument.load(await blob.arrayBuffer())
    ).getPages();

    expect(length).toBe(pages);

    return {
      pages,
      words: drawText.mock.calls.map(([text]) => text),
      lowest: Math.min(
        ...drawText.mock.calls
          .map(([, options]) => options!.y!)
          .filter((y) => y !== 40), // the footer
      ),
    };
  }

  it('writes everything on an invoice', async () => {
    const { words, pages } = await draw();

    expect(pages).toBe(1);
    for (const text of [
      'Mwansa Hardware',
      'TPIN 1234567890',
      'Invoice',
      'No. 001',
      'Date: 18 December 2026',
      'Due date: 31 December 2026',
      'Bill to',
      'Banda Builders',
      'Cement',
      'K185.50',
      'Total due',
      'K371.00',
      'Pay to 0971234567',
      'This is not a ZRA tax invoice.',
    ]) {
      expect(words).toContain(text);
    }
  });

  it('a receipt and a quotation use their own words', async () => {
    const receipt = (await draw({ kind: 'receipt' })).words;

    expect(receipt).toContain('Received from');
    expect(receipt).toContain('Total paid');
    expect(receipt.join()).not.toContain('Due');
    vi.restoreAllMocks();
    const quotation = (await draw({ kind: 'quotation' })).words;

    expect(quotation).toContain('Valid until: 31 December 2026');
    expect(quotation.join()).not.toContain('tax invoice');
  });

  it('continues a long list on new pages, above the footer', async () => {
    const items = Array.from({ length: 60 }, (_, index) => ({
      description: `Item ${index} ${'long name '.repeat(8)}`,
      quantity: '1',
      price: '1',
    }));
    const { pages, words, lowest } = await draw({
      items,
      note: 'line\n'.repeat(50),
    });

    expect(pages).toBeGreaterThan(2);
    expect(words).toContain(`Page 1 of ${pages}`);
    expect(
      words.filter((word) => word === 'Description').length,
    ).toBeGreaterThan(2);
    expect(lowest).toBeGreaterThanOrEqual(72);
  });

  it('names characters the PDF cannot show', async () => {
    await expect(draw({ customer: 'Ŋoma 😀' })).rejects.toThrow('Ŋ 😀');
    await expect(draw({ customer: 'Café – “Zoë”' })).resolves.toBeDefined();
  });
});

describe('the screen', () => {
  const type = (label: string | RegExp, value: string) =>
    fireEvent.change(
      screen.getByLabelText(label, { selector: 'input, textarea' }),
      { target: { value } },
    );
  const click = (name: string) =>
    userEvent.click(screen.getByRole('button', { name }));

  /** From the first step, with the business filled in, to the last. */
  async function fillIn() {
    await click('Next: Customer');
    type(/Customer name/, 'Banda');
    type(/^(Invoice|Quotation|Receipt) number/, 'A/7');
    await click('Next: Items');
    type(/^Item 1/, 'Cement');
    type(/Price each/, '185.50');
  }

  it('makes a receipt, and remembers only the business', async () => {
    const { unmount } = render(<InvoicePage />);

    await userEvent.click(screen.getByRole('radio', { name: 'Receipt' }));
    type(/Business name/, 'Mwansa Hardware');
    type('Phone', '0971234567');
    await click('Next: Customer');
    expect(screen.getByLabelText(/^Date/)).not.toHaveValue('');
    expect(screen.queryByLabelText('Due date')).toBeNull();
    await click('Back');
    await fillIn();
    await click('Add an item');
    await click('Remove item 2');
    expect(screen.getAllByText('K185.50')).toHaveLength(2);
    await click('Make the receipt');
    await userEvent.click(
      await screen.findByRole('button', { name: 'Download receipt-A-7.pdf' }),
    );
    expect(downloadBlob).toHaveBeenCalledWith(
      expect.any(Blob),
      'receipt-A-7.pdf',
    );
    expect(Object.keys(localStorage)).toEqual(['konza-business']);
    expect(localStorage.getItem('konza-business')).toBe(
      '{"name":"Mwansa Hardware","address":"","tpin":""}',
    );

    // Back to the form, as it was
    await click('Change the receipt');
    expect(screen.queryByRole('button', { name: /Download/ })).toBeNull();
    expect(screen.getByLabelText(/^Item 1/, { selector: 'input' })).toHaveValue(
      'Cement',
    );

    unmount();
    render(<InvoicePage />);
    expect(screen.getByLabelText(/Business name/)).toHaveValue(
      'Mwansa Hardware',
    );
    await userEvent.click(screen.getByRole('checkbox'));
    await fillIn();
    await click('Make the invoice');
    await screen.findByRole('button', { name: 'Download invoice-A-7.pdf' });
    expect(localStorage).toHaveLength(0);
  });

  it('ignores a phone number that an older version saved', () => {
    localStorage.setItem(
      'konza-business',
      '{"name":"Mwansa Hardware","phone":"0971234567"}',
    );
    render(<InvoicePage />);
    expect(screen.getByLabelText(/Business name/)).toHaveValue(
      'Mwansa Hardware',
    );
    expect(screen.getByLabelText('Phone')).toHaveValue('');
  });

  it('says what to fix', async () => {
    localStorage.setItem('konza-business', 'not JSON');
    render(<InvoicePage />);
    type(/Business name/, 'Mwansa Hardware');
    await fillIn();
    type(/Price each/, 'cheap');
    await click('Make the invoice');
    expect(await screen.findByRole('alert')).toHaveTextContent('Item 1');
    expect(screen.queryByRole('button', { name: /Download/ })).toBeNull();
  });

  it('works when storage is blocked', async () => {
    const blocked = () => {
      throw new Error('blocked');
    };

    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    render(<InvoicePage />);
    type(/Business name/, 'Mwansa Hardware');
    await fillIn();
    await click('Make the invoice');
    expect(
      await screen.findByRole('button', { name: 'Download invoice-A-7.pdf' }),
    ).toBeInTheDocument();
  });
});
