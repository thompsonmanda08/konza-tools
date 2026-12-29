import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { decodeQR } from 'qr/decode.js';

import QrPage from '@/app/(tools)/qr-code/page';
import { downloadBlob } from '@/lib/files';
import { makeQr, qrName, readContent } from '@/tools/qr-code/make-qr';

vi.mock('@/lib/files', async (original) => ({
  ...(await original<typeof import('@/lib/files')>()),
  downloadBlob: vi.fn(),
}));

/** jsdom cannot draw, so this keeps the pixels that the tool fills in. */
let picture: { width: number; height: number; data: Uint8ClampedArray };

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    function (this: HTMLCanvasElement) {
      const { width, height } = this;
      const data = new Uint8ClampedArray(width * height * 4);

      picture = { width, height, data };

      const context = {
        fillStyle: '',
        fillRect(x: number, y: number, w: number, h: number) {
          const shade = context.fillStyle === '#fff' ? 255 : 0;

          for (let row = y; row < y + h; row += 1) {
            for (let at = row * width + x; at < row * width + x + w; at += 1) {
              data.set([shade, shade, shade, 255], at * 4);
            }
          }
        },
      };

      return context as unknown as RenderingContext;
    } as typeof HTMLCanvasElement.prototype.getContext,
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
    (done, type) => done(new Blob(['png'], { type })),
  );
  vi.stubGlobal(
    'URL',
    Object.assign(URL, {
      createObjectURL: vi.fn(() => 'blob:qr'),
      revokeObjectURL: vi.fn(),
    }),
  );
});

describe('readContent', () => {
  it.each([
    ['konza.com/page', 'https://konza.com/page'],
    [' http://konza.com/a?b=c#d ', 'http://konza.com/a?b=c#d'],
    ['wa.me/260971234567', 'https://wa.me/260971234567'],
    ['HTTPS://Konza.com/Page', 'https://konza.com/Page'],
  ])('reads the link %s', (typed, content) => {
    expect(readContent('link', typed)).toBe(content);
  });

  it.each(['', 'hello', 'two words', 'mailto:a@b.com', 'javascript:alert(1)'])(
    'refuses "%s" as a link',
    (typed) => {
      expect(() => readContent('link', typed)).toThrow('not a web link');
    },
  );

  it('keeps text as it is, unless it is empty or too long', () => {
    expect(readContent('text', ' konza.com\nhello ')).toBe('konza.com\nhello');
    expect(() => readContent('text', '  ')).toThrow('Write the text');
    expect(() => readContent('text', 'x'.repeat(501))).toThrow('too long');
  });
});

it('qrName makes a short, safe file name', () => {
  expect(qrName('https://www.konza.com/page?a=1')).toBe(
    'qr-konza-com-page-a-1.png',
  );
  expect(qrName('!!!')).toBe('qr-code.png');
  expect(qrName('word '.repeat(50)).length).toBeLessThan(40);
});

describe('makeQr', () => {
  it.each([
    'https://wa.me/260971234567',
    '0971234567',
    'Mwaiseni! Ŋoma, café 😀\nTill 12345',
    '漢'.repeat(500),
  ])('a scanner reads back %s', async (content) => {
    const { size } = await makeQr(content);

    expect(size).toBeGreaterThanOrEqual(1000);
    expect(picture.width).toBe(size);
    expect(decodeQR(picture)).toBe(content);
  });

  it('fails when the browser cannot draw or save', async () => {
    vi.mocked(HTMLCanvasElement.prototype.toBlob).mockImplementation((done) =>
      done(null),
    );
    await expect(makeQr('a')).rejects.toThrow('cannot save');
    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    await expect(makeQr('a')).rejects.toThrow('cannot draw');
  });
});

describe('the screen', () => {
  const type = (value: string) =>
    fireEvent.change(screen.getByRole('textbox'), { target: { value } });
  const make = () =>
    userEvent.click(screen.getByRole('button', { name: 'Make the QR code' }));

  it('makes a code for a link, and goes back to change it', async () => {
    render(<QrPage />);
    type('konza.com');
    await make();
    expect(await screen.findByText('https://konza.com/')).toBeInTheDocument();
    expect(screen.getByAltText('Your QR code')).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole('button', { name: 'Download qr-konza-com.png' }),
    );
    expect(downloadBlob).toHaveBeenCalledWith(
      expect.any(Blob),
      'qr-konza-com.png',
    );
    await userEvent.click(
      screen.getByRole('button', { name: 'Change the code' }),
    );
    expect(screen.queryByAltText('Your QR code')).toBeNull();
    expect(screen.getByRole('textbox')).toHaveValue('konza.com');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:qr');
  });

  it('shows the code at once when payments are on', async () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ amount: '5.00' })),
    );
    render(<QrPage />);
    type('konza.com');
    await make();
    expect(await screen.findByText('https://konza.com/')).toBeInTheDocument();
    expect(screen.getByAltText('Your QR code')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Mobile money number/)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('says what to fix', async () => {
    render(<QrPage />);
    type('hello');
    await make();
    expect(await screen.findByRole('alert')).toHaveTextContent('choose Text');

    vi.mocked(HTMLCanvasElement.prototype.getContext).mockReturnValue(null);
    type('konza.com');
    await make();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not make the QR code',
    );
  });
});
