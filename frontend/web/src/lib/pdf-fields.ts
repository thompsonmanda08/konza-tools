import type { PDFDocument, PDFFont } from '@cantoo/pdf-lib';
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

/** Writes values into the form, and draws them with our own font. */
export async function fillFields(
  pdf: PDFDocument,
  values: Record<string, string>,
  font: PDFFont,
): Promise<void> {
  const {
    PDFCheckBox,
    PDFDropdown,
    PDFHexString,
    PDFName,
    PDFOptionList,
    PDFRadioGroup,
    PDFTextField,
  } = await import('@cantoo/pdf-lib');
  const form = pdf.getForm();

  for (const [name, value] of Object.entries(values)) {
    const field = form.getFieldMaybe(name);
    const text = printable(value);

    if (field instanceof PDFTextField) {
      const limit = field.getMaxLength();

      checkCharacters(font, [text]);
      if (limit !== undefined && text.length > limit) {
        throw new FormProblem(`"${name}" has space for ${limit} letters.`);
      }
      field.setText(text);
      field.updateAppearances(font);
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
      const names = field.acroField.getExportValues();
      const buttons = field.acroField.getWidgets().map((widget, index) => {
        const on = widget.getOnValue();

        return { widget, on, name: (names?.[index] ?? on)?.decodeText() };
      });
      const off = PDFName.of('Off');
      const chosen = value && buttons.find((button) => button.name === value);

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
