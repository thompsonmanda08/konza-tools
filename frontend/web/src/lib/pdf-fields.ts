import type {
  PDFDict as Dict,
  PDFDocument,
  PDFFont,
  PDFObject,
  PDFPage,
  PDFTextField,
} from '@cantoo/pdf-lib';
import type { PDFPageProxy } from 'pdfjs-dist';

import { checkCharacters, FormProblem, printable } from '@/lib/pdf-text';

/** One input of the form. Fields with the same name share one value. */
export type Field = {
  name: string;
  /** The author's own words for it, for a screen reader. */
  label: string;
  kind: 'text' | 'check' | 'radio' | 'choice';
  /** In points, as shown. */
  left: number;
  top: number;
  width: number;
  height: number;
  /** Text, or the `option` that is on. Empty when a box is not ticked. */
  value: string;
  /** What a tick box or radio button stands for. */
  option?: string;
  /** What a list offers. */
  options?: { value: string; label: string }[];
  maxLength?: number;
  isMultiline?: boolean;
  /** Has a box for each letter. */
  isComb?: boolean;
  isReadOnly?: boolean;
};

// pdf.js does not describe these
type Widget = {
  subtype: string;
  fieldType?: string;
  fieldName?: string;
  alternativeText?: string;
  fieldValue?: string | string[] | null;
  rect: number[];
  hidden?: boolean;
  noHTML?: boolean;
  readOnly?: boolean;
  checkBox?: boolean;
  radioButton?: boolean;
  pushButton?: boolean;
  exportValue?: string;
  buttonValue?: string | null;
  options?: { exportValue: string; displayValue: string }[];
  maxLen?: number;
  multiLine?: boolean;
  comb?: boolean;
};

/** The inputs on one page, turned by `turn` as well as by the page itself. */
export async function readFields(
  page: PDFPageProxy,
  turn: number,
): Promise<Field[]> {
  const viewport = page.getViewport({
    scale: 1 / page.userUnit,
    rotation: (page.rotate + turn) % 360,
  });
  const widgets = (await page.getAnnotations()) as Widget[];

  return widgets.flatMap((widget): Field[] => {
    const { fieldType, fieldName, fieldValue } = widget;

    if (
      widget.subtype !== 'Widget' ||
      !fieldName ||
      widget.hidden ||
      widget.noHTML ||
      widget.pushButton
    ) {
      return [];
    }

    const [left, bottom, right, top] = widget.rect;
    const [x1, y1] = viewport.convertToViewportPoint(left, bottom);
    const [x2, y2] = viewport.convertToViewportPoint(right, top);
    const value = Array.isArray(fieldValue) ? fieldValue[0] : fieldValue;
    const field = {
      name: fieldName,
      label: widget.alternativeText || fieldName,
      left: Math.min(x1, x2),
      top: Math.min(y1, y2),
      width: Math.abs(x2 - x1),
      height: Math.abs(y2 - y1),
      value: value ?? '',
      isReadOnly: widget.readOnly,
    };

    if (fieldType === 'Tx') {
      return [
        {
          ...field,
          kind: 'text',
          maxLength: widget.maxLen || undefined,
          isMultiline: widget.multiLine,
          isComb: widget.comb,
        },
      ];
    }
    if (fieldType === 'Ch') {
      return [
        {
          ...field,
          kind: 'choice',
          options: widget.options?.map(({ exportValue, displayValue }) => ({
            value: exportValue,
            label: displayValue,
          })),
        },
      ];
    }
    if (fieldType === 'Btn') {
      return [
        {
          ...field,
          kind: widget.radioButton ? 'radio' : 'check',
          value: value === 'Off' ? '' : field.value,
          option:
            (widget.radioButton ? widget.buttonValue : widget.exportValue) ??
            '',
        },
      ];
    }

    return []; // a place for a certificate signature
  });
}

const FONT_SIZE = /([\d.]+)(\s+Tf)/;

/**
 * Draws the text of a field no larger than its box. The size that the author
 * chose stays in the form: pdf-lib would put the size it used in its place, and
 * a longer text would not fit later.
 */
function drawText(
  field: PDFTextField,
  font: PDFFont,
  { PDFName }: Pick<typeof import('@cantoo/pdf-lib'), 'PDFName'>,
) {
  const text = field.getText() ?? '';
  const form = field.acroField;
  const look = form.getDefaultAppearance() || '/Helv 0 Tf 0 g';
  const looks = form
    .getWidgets()
    .map((widget) => ({ widget, own: widget.DA() }));

  for (const { widget } of looks) {
    const own = widget.getDefaultAppearance() || look;
    const box = widget.getRectangle();
    const edge = (widget.getBorderStyle()?.getWidth() ?? 0) + 1;
    const isSideways =
      (widget.getAppearanceCharacteristics()?.getRotation() ?? 0) % 180 !== 0;
    const [width, height] = (
      isSideways ? [box.height, box.width] : [box.width, box.height]
    ).map((side) => side - edge * 2);
    let size = Number(FONT_SIZE.exec(own)?.[1] ?? 0);

    if (field.isMultiline()) {
      // Counted here, because pdf-lib needs minutes for a long text
      const space = font.widthOfTextAtSize(' ', 1);
      const lines = text
        .split(/[\n\r]/)
        .map((line) =>
          line.split(' ').map((word) => font.widthOfTextAtSize(word, 1)),
        );
      const isTooLarge = () => {
        let count = 0;

        for (const words of lines) {
          let used = Infinity;

          for (const word of words) {
            if (word * size >= width) return true;
            used += (space + word) * size;
            if (used >= width) {
              count++;
              used = word * size;
            }
          }
        }

        return count * font.heightAtSize(size) * 1.2 > height;
      };

      size ||= 12;
      while (size > 4 && isTooLarge()) size = Math.max(4, size - 0.5);
      if (isTooLarge()) {
        throw new FormProblem(
          `"${field.getName()}" has no space for so much text.`,
        );
      }
    } else if (
      !field.isCombed() &&
      font.widthOfTextAtSize(text, size) > width
    ) {
      size = 0; // pdf-lib finds one that fits
    }
    widget.setDefaultAppearance(own.replace(FONT_SIZE, `${size}$2`));
  }
  field.updateAppearances(font);
  for (const { widget, own } of looks) {
    if (own) widget.dict.set(PDFName.of('DA'), own);
    else widget.dict.delete(PDFName.of('DA'));
  }
}

const HIDDEN = 2 | 32; // hidden everywhere, or on a screen

/** The fields and other notes that lie on a page. */
function annotationsOf(page: PDFPage, { PDFDict }: { PDFDict: typeof Dict }) {
  return (page.node.Annots()?.asArray() ?? []).flatMap((reference) => {
    const annotation = page.doc.context.lookup(reference);

    return annotation instanceof PDFDict ? [annotation] : [];
  });
}

/**
 * Gets the fields ready to become plain content. pdf-lib draws the ones that
 * are hidden too, loses a drawing that does not start at zero, and draws empty
 * boxes for letters that the font lacks.
 */
export async function prepareFields(
  pdf: PDFDocument,
  font: PDFFont,
): Promise<void> {
  const {
    PDFArray,
    PDFDict,
    PDFDropdown,
    PDFName,
    PDFNumber,
    PDFOptionList,
    PDFRawStream,
    PDFTextField,
  } = await import('@cantoo/pdf-lib');
  const name = (key: string) => PDFName.of(key);
  const isHidden = (widget: Dict) =>
    ((widget.lookupMaybe(name('F'), PDFNumber)?.asNumber() ?? 0) & HIDDEN) !==
    0;

  for (const field of pdf.getForm().getFields()) {
    if (
      !field.needsAppearancesUpdate() ||
      field.acroField.getWidgets().every(({ dict }) => isHidden(dict))
    ) {
      continue;
    }
    if (field instanceof PDFTextField) {
      checkCharacters(font, [field.getText() ?? '']);
      drawText(field, font, { PDFName });
      continue;
    }
    if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      checkCharacters(font, field.getSelected());
    }
    field.defaultUpdateAppearances(font);
  }

  /** The same drawing, moved and sized to start at zero and fill the field. */
  const fit = (reference: PDFObject, widget: Dict): PDFObject => {
    const found: unknown = pdf.context.lookup(reference);

    if (!(found instanceof PDFRawStream)) return reference;
    const numbers = (dict: Dict, key: string) =>
      dict
        .lookupMaybe(name(key), PDFArray)
        ?.asArray()
        .map((item) => pdf.context.lookup(item, PDFNumber).asNumber());
    const [x1, y1, x2, y2] = numbers(found.dict, 'BBox') ?? [0, 0, 0, 0];
    const [a, b, c, d, e, f] = numbers(found.dict, 'Matrix') ?? [
      1, 0, 0, 1, 0, 0,
    ];
    const corners = [
      [x1, y1],
      [x2, y1],
      [x1, y2],
      [x2, y2],
    ];
    const xs = corners.map(([x, y]) => a * x + c * y + e);
    const ys = corners.map(([x, y]) => b * x + d * y + f);
    const [left, bottom] = [Math.min(...xs), Math.min(...ys)];
    const width = Math.max(...xs) - left;
    const height = Math.max(...ys) - bottom;

    if (!width || !height) return reference;
    const box = widget.lookup(name('Rect'), PDFArray).asRectangle();
    const wide = box.width / width;
    const high = box.height / height;
    const copy = found.clone();

    copy.dict.set(
      name('Matrix'),
      pdf.context.obj([
        a * wide,
        b * high,
        c * wide,
        d * high,
        (e - left) * wide,
        (f - bottom) * high,
      ]),
    );

    return pdf.context.register(copy);
  };

  for (const page of pdf.getPages()) {
    for (const widget of annotationsOf(page, { PDFDict })) {
      const drawings = widget.lookupMaybe(name('AP'), PDFDict);
      const normal = drawings?.get(name('N'));

      if (widget.lookup(name('Subtype')) !== name('Widget') || !normal) {
        continue;
      }
      if (isHidden(widget)) {
        widget.delete(name('AP'));
        continue;
      }
      const states = pdf.context.lookup(normal);
      const fitted = pdf.context.obj({});

      if (states instanceof PDFDict) {
        for (const [state, reference] of states.entries()) {
          fitted.set(state, fit(reference, widget));
        }
      }
      const drawn = states instanceof PDFDict ? fitted : fit(normal, widget);

      widget.set(name('AP'), pdf.context.obj({ N: drawn }));
    }
  }
}

/**
 * Writes values into the form, and draws them with our own font. Leaves out
 * fields that are on none of the `pages`.
 */
export async function fillFields(
  pdf: PDFDocument,
  values: Record<string, string>,
  font: PDFFont,
  pages: PDFPage[],
): Promise<void> {
  const {
    PDFCheckBox,
    PDFDict,
    PDFDropdown,
    PDFHexString,
    PDFName,
    PDFOptionList,
    PDFRadioGroup,
    PDFTextField,
  } = await import('@cantoo/pdf-lib');
  const gone = new Set(
    pdf
      .getPages()
      .filter((page) => !pages.includes(page))
      .flatMap((page) => annotationsOf(page, { PDFDict })),
  );
  const all = pdf.getForm().getFields();
  // Two fields can have the same name, in a badly merged file
  const todo = Object.entries(values).flatMap(([name, value]) => {
    const fields = all.filter((field) => field.getName() === name);

    return (fields.length > 0 ? fields : [undefined]).map(
      (field) => [name, value, field] as const,
    );
  });

  for (const [name, value, field] of todo) {
    const widgets = field?.acroField.getWidgets() ?? [];

    if (widgets.length > 0 && widgets.every(({ dict }) => gone.has(dict))) {
      continue;
    }
    const text = printable(value);

    if (field instanceof PDFTextField) {
      const limit = field.getMaxLength();

      checkCharacters(font, [text]);
      if (limit !== undefined && text.length > limit) {
        throw new FormProblem(`"${name}" has space for ${limit} letters.`);
      }
      field.setText(text);
      drawText(field, font, { PDFName });
    } else if (field instanceof PDFDropdown || field instanceof PDFOptionList) {
      const option = field.acroField
        .getOptions()
        .find((item) => item.value.decodeText() === value);

      if (option) field.select((option.display ?? option.value).decodeText());
      else field.clear();
      field.updateAppearances(font);
      // The reader shows the words; the form itself keeps the short value
      if (option) {
        field.acroField.dict.set(PDFName.of('V'), PDFHexString.fromText(value));
      }
    } else if (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) {
      // By hand, because pdf-lib allows only one box for each name. Acrobat
      // stores a number in each button, and keeps its real value in a list
      if (widgets.some((widget) => !widget.getOnValue())) {
        field.defaultUpdateAppearances(); // the file does not draw the box
      }
      const names = field.acroField.getExportValues();
      const buttons = field.acroField.getWidgets().map((widget, index) => {
        const on = widget.getOnValue();

        return { widget, on, name: (names?.[index] ?? on)?.decodeText() };
      });
      const off = PDFName.of('Off');
      const chosen = value && buttons.find((button) => button.name === value);

      if (value && !(chosen && chosen.on)) {
        throw new FormProblem(
          `Could not tick "${name}". Leave it empty, and put a tick on the page with Add tick.`,
        );
      }
      field.acroField.dict.set(PDFName.of('V'), (chosen && chosen.on) || off);
      for (const { widget, on, name: own } of buttons) {
        widget.setAppearanceState(on && value && own === value ? on : off);
      }
    } else {
      throw new FormProblem(
        `Could not fill in "${name}". Empty it, and put your text on the page with Add text.`,
      );
    }
  }
}
